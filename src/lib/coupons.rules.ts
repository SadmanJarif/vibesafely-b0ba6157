/**
 * Pure, framework-free coupon validation used by both the redeem server fn
 * (`coupons.functions.ts`) and the checkout server fn
 * (`billing.functions.ts`). Kept side-effect free so it can be unit tested
 * without Supabase, TanStack, or network deps.
 */

export type CouponRow = {
  id: string;
  code: string;
  discount_type: "percent" | "amount" | "free_plan" | "credits";
  discount_value: number;
  applies_to_plan_slug: string | null;
  free_plan_days: number | null;
  max_redemptions: number | null;
  max_per_user: number;
  expires_at: string | null;
  assigned_user_id: string | null;
  active: boolean;
};

export type RedemptionCounts = { global: number; user: number };

export function checkCouponBase(
  coupon: CouponRow | null | undefined,
  userId: string,
  now: number = Date.now(),
): string | null {
  if (!coupon) return "Invalid coupon code.";
  if (!coupon.active) return "This coupon is no longer active.";
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < now) {
    return "This coupon has expired.";
  }
  if (coupon.assigned_user_id && coupon.assigned_user_id !== userId) {
    return "This coupon is not available for your account.";
  }
  return null;
}

export function checkCouponCaps(
  coupon: CouponRow,
  counts: RedemptionCounts,
): string | null {
  if (coupon.max_redemptions && counts.global >= coupon.max_redemptions) {
    return "This coupon has reached its redemption limit.";
  }
  if (counts.user >= (coupon.max_per_user ?? 1)) {
    return "You have already used this coupon.";
  }
  return null;
}

export function checkCouponForCheckout(
  coupon: CouponRow,
  tierSlug: string,
): string | null {
  if (coupon.applies_to_plan_slug && coupon.applies_to_plan_slug !== tierSlug) {
    return `This coupon only applies to the ${coupon.applies_to_plan_slug} plan.`;
  }
  if (coupon.discount_type !== "percent" && coupon.discount_type !== "amount") {
    return "This coupon type must be redeemed from your billing page, not at checkout.";
  }
  return null;
}