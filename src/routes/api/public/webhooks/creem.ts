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

        const periodStart: string | null =
          obj?.current_period_start ?? obj?.subscription?.current_period_start ?? null;
        const periodEnd: string | null =
          obj?.current_period_end ?? obj?.subscription?.current_period_end ?? null;
        const cancelAtEnd: boolean =
          Boolean(obj?.cancel_at_period_end ?? obj?.subscription?.cancel_at_period_end);

        const upsertBase: Record<string, unknown> = {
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
              {
                ...upsertBase,
                tier_slug: "free",
                status: "canceled",
                grace_used_this_period: false,
              },
              { onConflict: "user_id" },
            );
          return new Response("ok", { status: 200 });
        }

        if (!tierSlug) {
          // Payment event we can't map to a tier — record customer info and stop.
          await supabaseAdmin
            .from("user_subscriptions")
            .upsert(upsertBase, { onConflict: "user_id" });
          return new Response("ok (no tier match)", { status: 200 });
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
          },
          { onConflict: "user_id" },
        );

        return new Response("ok", { status: 200 });
      },
    },
  },
});