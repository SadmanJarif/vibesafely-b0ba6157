import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkCouponBase, checkCouponForCheckout } from "@/lib/coupons.rules";
import { getEffectiveTier } from "@/lib/tier.server";

/**
 * Returns the current tier, subscription state, and usage for the caller.
 * Also returns the full list of active tiers so the UI can render the plan
 * picker in one round trip.
 */
export const getMyBilling = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const tier = await getEffectiveTier(supabase, userId);

    const { data: sub } = await supabase
      .from("user_subscriptions")
      .select("tier_slug, status, current_period_start, current_period_end, cancel_at_period_end, grace_used_this_period, creem_customer_id")
      .eq("user_id", userId)
      .maybeSingle();

    const { data: tiers } = await supabase
      .from("billing_tiers")
      .select("*")
      .eq("active", true)
      .order("sort_order", { ascending: true });

    // Current-period usage. If no active sub, fall back to calendar month.
    const nowIso = new Date().toISOString();
    const periodStart =
      sub?.current_period_start ??
      new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();

    const { data: usage } = await supabase
      .from("usage_periods")
      .select("scans_used, period_start, period_end")
      .eq("user_id", userId)
      .lte("period_start", nowIso)
      .order("period_start", { ascending: false })
      .limit(1)
      .maybeSingle();

    return {
      tier,
      tiers: tiers ?? [],
      subscription: sub,
      usage: usage ?? {
        scans_used: 0,
        period_start: periodStart,
        period_end: null,
      },
    };
  });

/**
 * Starts a Creem checkout for a paid tier. Returns the hosted checkout URL.
 */
export const startCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      tier_slug: z.string().min(1).max(60),
      return_path: z.string().max(200).default("/billing"),
      coupon_code: z.string().min(3).max(40).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    const { data: tier, error } = await supabase
      .from("billing_tiers")
      .select("*")
      .eq("slug", data.tier_slug)
      .eq("active", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!tier) throw new Error("Unknown tier");
    if (!tier.creem_product_id) {
      throw new Error(
        "This tier is not connected to a Creem product yet. Set CREEM_API_KEY and configure billing_tiers.creem_product_id.",
      );
    }

    const email = (claims?.email as string | undefined) ?? "";
    if (!email) throw new Error("No email on session — cannot start checkout.");

    const originHeader =
      (globalThis as any)?.["__lovable_request_origin"] ??
      process.env.SITE_URL ??
      "https://vibesafely.lovable.app";
    const returnPath = data.return_path.startsWith("/") ? data.return_path : "/billing";
    const successUrl = `${originHeader}${returnPath}?checkout=success`;

    // Validate coupon (if provided) with the same rules the redeem fn uses.
    let couponCode: string | undefined;
    if (data.coupon_code) {
      const code = data.coupon_code.trim().toUpperCase();
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: coupon } = await supabaseAdmin
        .from("coupons")
        .select("*")
        .eq("code", code)
        .maybeSingle();
      if (!coupon) throw new Error("Invalid coupon code.");
      if (!coupon.active) throw new Error("This coupon is no longer active.");
      if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now())
        throw new Error("This coupon has expired.");
      if (coupon.assigned_user_id && coupon.assigned_user_id !== userId)
        throw new Error("This coupon is not available for your account.");
      if (
        coupon.applies_to_plan_slug &&
        coupon.applies_to_plan_slug !== data.tier_slug
      )
        throw new Error(`This coupon only applies to the ${coupon.applies_to_plan_slug} plan.`);
      if (coupon.discount_type !== "percent" && coupon.discount_type !== "amount") {
        throw new Error("This coupon type must be redeemed from your billing page, not at checkout.");
      }
      couponCode = code;
    }

    const { createCheckout } = await import("@/lib/billing.server");
    const checkout = await createCheckout({
      productId: tier.creem_product_id,
      userId,
      email,
      successUrl,
      metadata: {
        tier_slug: tier.slug,
        ...(couponCode ? { coupon_code: couponCode } : {}),
      },
      discountCode: couponCode,
    });
    return { url: checkout.url, id: checkout.id };
  });

/**
 * Opens the Creem-hosted billing portal for the caller (manage payment
 * method, invoices, cancel).
 */
export const openBillingPortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ return_path: z.string().max(200).default("/billing") }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: sub } = await supabase
      .from("user_subscriptions")
      .select("creem_customer_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (!sub?.creem_customer_id) {
      throw new Error("No Creem customer for this account yet — subscribe to a paid tier first.");
    }
    const origin =
      process.env.SITE_URL ?? "https://vibesafely.lovable.app";
    const returnPath = data.return_path.startsWith("/") ? data.return_path : "/billing";
    const { createBillingPortalSession } = await import("@/lib/billing.server");
    const { url } = await createBillingPortalSession(
      sub.creem_customer_id,
      `${origin}${returnPath}`,
    );
    return { url };
  });