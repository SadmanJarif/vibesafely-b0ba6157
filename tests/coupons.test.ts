import { describe, expect, it } from "vitest";
import {
  checkCouponBase,
  checkCouponCaps,
  checkCouponForCheckout,
  type CouponRow,
} from "@/lib/coupons.rules";

function coupon(overrides: Partial<CouponRow> = {}): CouponRow {
  return {
    id: "c-1",
    code: "WELCOME",
    discount_type: "percent",
    discount_value: 20,
    applies_to_plan_slug: null,
    free_plan_days: null,
    max_redemptions: null,
    max_per_user: 1,
    expires_at: null,
    assigned_user_id: null,
    active: true,
    ...overrides,
  };
}

const USER = "user-alpha";
const OTHER = "user-beta";

describe("checkCouponBase", () => {
  it("rejects missing coupons", () => {
    expect(checkCouponBase(null, USER)).toMatch(/invalid/i);
  });
  it("rejects inactive coupons", () => {
    expect(checkCouponBase(coupon({ active: false }), USER)).toMatch(/no longer active/i);
  });
  it("rejects expired coupons", () => {
    const past = new Date(Date.now() - 1000).toISOString();
    expect(checkCouponBase(coupon({ expires_at: past }), USER)).toMatch(/expired/i);
  });
  it("accepts coupons whose expiry is in the future", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    expect(checkCouponBase(coupon({ expires_at: future }), USER)).toBeNull();
  });
  it("blocks a personalized coupon from a different user", () => {
    expect(checkCouponBase(coupon({ assigned_user_id: OTHER }), USER)).toMatch(
      /not available for your account/i,
    );
  });
  it("allows the assigned user to use a personalized coupon", () => {
    expect(checkCouponBase(coupon({ assigned_user_id: USER }), USER)).toBeNull();
  });
  it("accepts a fresh, unassigned coupon", () => {
    expect(checkCouponBase(coupon(), USER)).toBeNull();
  });
});

describe("checkCouponCaps", () => {
  it("blocks when the global cap has been hit", () => {
    const err = checkCouponCaps(coupon({ max_redemptions: 10 }), { global: 10, user: 0 });
    expect(err).toMatch(/redemption limit/i);
  });
  it("blocks when the per-user cap has been hit (default 1)", () => {
    const err = checkCouponCaps(coupon(), { global: 0, user: 1 });
    expect(err).toMatch(/already used/i);
  });
  it("respects a higher max_per_user", () => {
    const c = coupon({ max_per_user: 3 });
    expect(checkCouponCaps(c, { global: 0, user: 2 })).toBeNull();
    expect(checkCouponCaps(c, { global: 0, user: 3 })).toMatch(/already used/i);
  });
  it("treats null max_redemptions as unlimited", () => {
    expect(
      checkCouponCaps(coupon({ max_redemptions: null }), { global: 9999, user: 0 }),
    ).toBeNull();
  });
  it("passes when both caps have room", () => {
    expect(
      checkCouponCaps(coupon({ max_redemptions: 5 }), { global: 3, user: 0 }),
    ).toBeNull();
  });
});

describe("checkCouponForCheckout", () => {
  it("blocks free_plan and credits coupons at checkout", () => {
    expect(checkCouponForCheckout(coupon({ discount_type: "free_plan" }), "starter")).toMatch(
      /redeemed from your billing page/i,
    );
    expect(checkCouponForCheckout(coupon({ discount_type: "credits" }), "starter")).toMatch(
      /redeemed from your billing page/i,
    );
  });
  it("allows percent and amount coupons at checkout", () => {
    expect(
      checkCouponForCheckout(coupon({ discount_type: "percent" }), "starter"),
    ).toBeNull();
    expect(
      checkCouponForCheckout(coupon({ discount_type: "amount" }), "starter"),
    ).toBeNull();
  });
  it("blocks a coupon scoped to a different plan", () => {
    const err = checkCouponForCheckout(
      coupon({ discount_type: "percent", applies_to_plan_slug: "pro" }),
      "starter",
    );
    expect(err).toMatch(/only applies to the pro plan/i);
  });
  it("permits a coupon whose scoped plan matches the tier being purchased", () => {
    expect(
      checkCouponForCheckout(
        coupon({ discount_type: "percent", applies_to_plan_slug: "starter" }),
        "starter",
      ),
    ).toBeNull();
  });
});