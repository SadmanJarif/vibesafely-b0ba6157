import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkCouponBase, checkCouponCaps } from "@/lib/coupons.rules";

/**
 * User-facing coupon redemption. Handles self-service coupon types:
 *   - free_plan  → grants tier for N days
 *   - credits    → tops up profiles.credits
 *   - percent / amount → returned as a preview; must be applied at checkout
 *
 * Enforces active, expiry, global and per-user redemption caps, and
 * assigned_user_id when the coupon is personalized.
 */
export const redeemCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ code: z.string().min(3).max(40) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const code = data.code.trim().toUpperCase();

    const { data: coupon } = await supabaseAdmin
      .from("coupons")
      .select("*")
      .eq("code", code)
      .maybeSingle();
    const baseErr = checkCouponBase(coupon as any, userId);
    if (baseErr) throw new Error(baseErr);
    const c = coupon!;

    // Redemption caps
    const { count: globalCount } = await supabaseAdmin
      .from("coupon_redemptions")
      .select("id", { count: "exact", head: true })
      .eq("coupon_id", c.id);
    const { count: userCount } = await supabaseAdmin
      .from("coupon_redemptions")
      .select("id", { count: "exact", head: true })
      .eq("coupon_id", c.id)
      .eq("user_id", userId);
    const capsErr = checkCouponCaps(c as any, {
      global: globalCount ?? 0,
      user: userCount ?? 0,
    });
    if (capsErr) throw new Error(capsErr);

    // Preview-only for Creem-side discounts
    if (coupon.discount_type === "percent" || coupon.discount_type === "amount") {
      return {
        ok: true,
        applied: false,
        preview: {
          code,
          discount_type: coupon.discount_type,
          discount_value: coupon.discount_value,
          applies_to_plan_slug: coupon.applies_to_plan_slug,
        },
        message:
          "Coupon validated. Enter it at checkout to apply the discount to your subscription.",
      };
    }

    // Self-service redemption paths
    if (coupon.discount_type === "credits") {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("credits")
        .eq("user_id", userId)
        .maybeSingle();
      const next = (prof?.credits ?? 0) + coupon.discount_value;
      const { error } = await supabaseAdmin
        .from("profiles")
        .update({ credits: next })
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
    } else if (coupon.discount_type === "free_plan") {
      const days = coupon.free_plan_days ?? 30;
      const endIso = new Date(Date.now() + days * 864e5).toISOString();
      const nowIso = new Date().toISOString();
      const { error } = await supabaseAdmin.from("user_subscriptions").upsert(
        {
          user_id: userId,
          tier_slug: coupon.applies_to_plan_slug ?? "starter",
          status: "active",
          current_period_start: nowIso,
          current_period_end: endIso,
          cancel_at_period_end: true,
          grace_used_this_period: false,
        } as any,
        { onConflict: "user_id" },
      );
      if (error) throw new Error(error.message);
    }

    await supabaseAdmin.from("coupon_redemptions").insert({
      coupon_id: coupon.id,
      user_id: userId,
      amount_cents: coupon.discount_value,
    });

    return {
      ok: true,
      applied: true,
      preview: null,
      message:
        coupon.discount_type === "credits"
          ? `Added ${coupon.discount_value} credits to your account.`
          : `Activated ${coupon.applies_to_plan_slug ?? "starter"} for ${coupon.free_plan_days ?? 30} days.`,
    };
  });