import { createFileRoute } from "@tanstack/react-router";
import { verifyCreemSignature } from "@/lib/billing.server";

/**
 * Creem.io webhook receiver.
 *
 * Reads the raw body first (signature verification requires byte-for-byte
 * input), verifies HMAC, then updates user_subscriptions. Uses supabaseAdmin
 * because the webhook must write to another user's row.
 *
 * Configure in Creem dashboard:
 *   URL:    https://<your-app>.lovable.app/api/public/webhooks/creem
 *   Secret: same value as CREEM_WEBHOOK_SECRET
 */
export const Route = createFileRoute("/api/public/webhooks/creem")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const signature =
          request.headers.get("creem-signature") ??
          request.headers.get("x-creem-signature") ??
          request.headers.get("x-signature");

        const ok = await verifyCreemSignature(raw, signature);
        if (!ok) {
          return new Response("invalid signature", { status: 401 });
        }

        let event: any;
        try {
          event = JSON.parse(raw);
        } catch {
          return new Response("invalid json", { status: 400 });
        }

        const type: string = event?.event_type ?? event?.type ?? "";
        const obj = event?.data ?? event?.object ?? event;
        const metadata: Record<string, string> =
          obj?.metadata ?? event?.metadata ?? {};
        const userId: string | undefined =
          metadata.user_id ?? metadata.userId ?? obj?.customer?.metadata?.user_id;
        const customerId: string | undefined =
          obj?.customer_id ?? obj?.customer?.id;
        const subscriptionId: string | undefined =
          obj?.subscription_id ?? obj?.subscription?.id ?? obj?.id;

        if (!userId) {
          // Nothing we can safely reconcile without a user_id in metadata.
          return new Response("ok (no user_id in metadata)", { status: 200 });
        }

        const { supabaseAdmin } = await import(
          "@/integrations/supabase/client.server"
        );

        // Resolve tier slug: prefer metadata, otherwise look up by product id.
        let tierSlug: string | null =
          (metadata.tier_slug as string | undefined) ?? null;
        const productId: string | undefined =
          obj?.product_id ??
          obj?.subscription?.product_id ??
          obj?.items?.[0]?.product_id;
        if (!tierSlug && productId) {
          const { data: tier } = await supabaseAdmin
            .from("billing_tiers")
            .select("slug")
            .eq("creem_product_id", productId)
            .maybeSingle();
          tierSlug = tier?.slug ?? null;
        }

        // Record a purchase row for any paid event with an amount attached.
        const amountCents: number | null =
          obj?.amount_total ?? obj?.amount ?? obj?.total ?? obj?.amount_paid ?? null;
        const currency: string =
          (obj?.currency as string | undefined) ?? "usd";
        const orderId: string | undefined =
          obj?.order_id ?? obj?.id ?? obj?.checkout_id;
        const couponCode: string | undefined =
          metadata.coupon_code ?? obj?.discounts?.[0]?.code;
        const isPaidEvent =
          type.includes("payment.succeeded") ||
          type.includes("checkout.completed") ||
          type.includes("invoice.paid") ||
          type.includes("subscription.created");
        const isRefundEvent =
          type.includes("refund") || type.includes("payment.refunded");

        if ((isPaidEvent || isRefundEvent) && orderId && amountCents != null) {
          let couponId: string | null = null;
          if (couponCode) {
            const { data: c } = await supabaseAdmin
              .from("coupons")
              .select("id")
              .eq("code", couponCode.toUpperCase())
              .maybeSingle();
            couponId = c?.id ?? null;
          }
          await supabaseAdmin.from("purchases").upsert(
            {
              user_id: userId,
              plan_slug: tierSlug,
              amount_cents: amountCents,
              currency,
              creem_order_id: orderId,
              coupon_id: couponId,
              status: isRefundEvent ? "refunded" : "paid",
              meta: { event_type: type },
            } as any,
            { onConflict: "creem_order_id" },
          );

          // One-time $5 Starter purchase → grant exactly 1 Deep-scan credit.
          // Idempotent: we key the note on the Creem order id so replays don't
          // double-grant.
          if (isPaidEvent && tierSlug === "starter") {
            const note = `starter one-time purchase · order ${orderId}`;
            const { data: existingGrant } = await supabaseAdmin
              .from("credit_grants")
              .select("id")
              .eq("user_id", userId)
              .eq("note", note)
              .maybeSingle();
            if (!existingGrant) {
              await supabaseAdmin.from("credit_grants").insert({
                user_id: userId,
                amount: 1,
                note,
              } as any);
            }
          }

          if (couponId && isPaidEvent) {
            await supabaseAdmin.from("coupon_redemptions").insert({
              coupon_id: couponId,
              user_id: userId,
              order_id: orderId,
              amount_cents: amountCents,
            } as any);
            await supabaseAdmin.from("admin_audit").insert({
              admin_id: null,
              action: "coupon.redeem",
              target_user_id: userId,
              payload: {
                coupon_id: couponId,
                code: couponCode?.toUpperCase(),
                discount_applied_cents: amountCents,
                currency,
                creem_order_id: orderId,
                plan_slug: tierSlug,
                applied: true,
                redeemed_at: new Date().toISOString(),
                source: "checkout",
              },
            });
          }
        }

        const periodStart: string | null =
          obj?.current_period_start ?? obj?.subscription?.current_period_start ?? null;
        const periodEnd: string | null =
          obj?.current_period_end ?? obj?.subscription?.current_period_end ?? null;
        const cancelAtEnd: boolean =
          Boolean(obj?.cancel_at_period_end ?? obj?.subscription?.cancel_at_period_end);

        const upsertBase = {
          user_id: userId,
          creem_customer_id: customerId ?? null,
          creem_subscription_id: subscriptionId ?? null,
          current_period_start: periodStart,
          current_period_end: periodEnd,
          cancel_at_period_end: cancelAtEnd,
        };

        if (
          type.includes("subscription.canceled") ||
          type.includes("subscription.deleted") ||
          type.includes("subscription.expired")
        ) {
          await supabaseAdmin
            .from("user_subscriptions")
            .upsert(
              ({
                ...upsertBase,
                tier_slug: "free",
                status: "canceled",
                grace_used_this_period: false,
              } as any),
              { onConflict: "user_id" },
            );
          return new Response("ok", { status: 200 });
        }

        if (!tierSlug) {
          // Payment event we can't map to a tier — record customer info and stop.
          await supabaseAdmin
            .from("user_subscriptions")
            .upsert(upsertBase as any, { onConflict: "user_id" });
          return new Response("ok (no tier match)", { status: 200 });
        }

        // Starter is a one-time $5 purchase — access is delivered via the
        // credit_grants row above. Do NOT flip the subscription tier or clobber
        // legacy_free; just record the Creem customer id and return.
        if (tierSlug === "starter") {
          await supabaseAdmin
            .from("user_subscriptions")
            .upsert(upsertBase as any, { onConflict: "user_id" });
          return new Response("ok (starter one-time)", { status: 200 });
        }

        const status: "active" | "trialing" | "past_due" | "paused" | "active" =
          type.includes("payment.failed") || type.includes("past_due")
            ? "past_due"
            : type.includes("trial")
              ? "trialing"
              : type.includes("paused")
                ? "paused"
                : "active";

        // If the period rolled over, clear the grace flag.
        const { data: existing } = await supabaseAdmin
          .from("user_subscriptions")
          .select("current_period_start")
          .eq("user_id", userId)
          .maybeSingle();
        const graceReset =
          existing?.current_period_start &&
          periodStart &&
          existing.current_period_start !== periodStart;

        await supabaseAdmin.from("user_subscriptions").upsert(
          {
            ...upsertBase,
            tier_slug: tierSlug,
            status,
            ...(graceReset ? { grace_used_this_period: false } : {}),
          } as any,
          { onConflict: "user_id" },
        );

        return new Response("ok", { status: 200 });
      },
    },
  },
});