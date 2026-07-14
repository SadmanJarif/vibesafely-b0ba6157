import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCheckout } from "@/lib/billing.server";

/**
 * Verifies that createCheckout forwards user_id, tier_slug, and coupon_code
 * to Creem via `metadata`, and includes `discount_code` at the top level
 * when a coupon is provided.
 *
 * We stub CREEM_API_KEY and global.fetch so no network hit occurs.
 */

const ORIGINAL_KEY = process.env.CREEM_API_KEY;

beforeEach(() => {
  process.env.CREEM_API_KEY = "test_key";
});

afterEach(() => {
  if (ORIGINAL_KEY === undefined) delete process.env.CREEM_API_KEY;
  else process.env.CREEM_API_KEY = ORIGINAL_KEY;
  vi.restoreAllMocks();
});

function stubFetchCapture() {
  const captured: { url: string; body: any; headers: any } = {
    url: "",
    body: null,
    headers: null,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      captured.url = url;
      captured.headers = init.headers;
      captured.body = init.body ? JSON.parse(init.body as string) : null;
      return new Response(
        JSON.stringify({ id: "co_123", checkout_url: "https://creem.io/pay/xyz" }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as any,
  );
  return captured;
}

describe("createCheckout", () => {
  it("forwards user_id and tier_slug through metadata", async () => {
    const captured = stubFetchCapture();
    const res = await createCheckout({
      productId: "prod_1",
      userId: "user-alpha",
      email: "alpha@example.com",
      successUrl: "https://app.example/billing?checkout=success",
      metadata: { tier_slug: "starter" },
    });
    expect(res).toEqual({ id: "co_123", url: "https://creem.io/pay/xyz" });
    expect(captured.url).toContain("/checkouts");
    expect(captured.body.product_id).toBe("prod_1");
    expect(captured.body.customer.email).toBe("alpha@example.com");
    expect(captured.body.metadata).toEqual({
      user_id: "user-alpha",
      tier_slug: "starter",
    });
    expect(captured.body.discount_code).toBeUndefined();
  });

  it("passes the coupon code to Creem as discount_code and in metadata", async () => {
    const captured = stubFetchCapture();
    await createCheckout({
      productId: "prod_1",
      userId: "user-alpha",
      email: "alpha@example.com",
      successUrl: "https://app.example/billing?checkout=success",
      metadata: { tier_slug: "starter", coupon_code: "WELCOME20" },
      discountCode: "WELCOME20",
    });
    expect(captured.body.discount_code).toBe("WELCOME20");
    expect(captured.body.metadata.coupon_code).toBe("WELCOME20");
    expect(captured.body.metadata.user_id).toBe("user-alpha");
    expect(captured.body.metadata.tier_slug).toBe("starter");
  });

  it("sends the API key via the x-api-key header", async () => {
    const captured = stubFetchCapture();
    await createCheckout({
      productId: "prod_1",
      userId: "u",
      email: "u@example.com",
      successUrl: "https://app.example/billing",
    });
    const h = captured.headers as Record<string, string>;
    expect(h["x-api-key"]).toBe("test_key");
  });

  it("throws when Creem responds with an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad request", { status: 400 })) as any,
    );
    await expect(
      createCheckout({
        productId: "prod_1",
        userId: "u",
        email: "u@example.com",
        successUrl: "https://app.example/billing",
      }),
    ).rejects.toThrow(/Creem \/checkouts failed/);
  });
});