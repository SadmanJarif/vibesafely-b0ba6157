/**
 * Thin Creem.io API client. Server-only.
 *
 * Docs: https://docs.creem.io — Creem is a merchant-of-record provider that
 * hosts checkout and billing portals and delivers subscription events over
 * signed webhooks.
 */

const CREEM_API_BASE = "https://api.creem.io/v1";

export class CreemNotConfiguredError extends Error {
  constructor() {
    super("Creem is not configured. Set CREEM_API_KEY (and CREEM_WEBHOOK_SECRET).");
    this.name = "CreemNotConfiguredError";
  }
}

function getApiKey(): string {
  const key = process.env.CREEM_API_KEY;
  if (!key) throw new CreemNotConfiguredError();
  return key;
}

async function creemFetch(path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${CREEM_API_BASE}${path}`, {
    ...init,
    headers: {
      "x-api-key": getApiKey(),
      "content-type": "application/json",
      accept: "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Creem ${path} failed [${res.status}]: ${text}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export type CheckoutInput = {
  productId: string;
  userId: string;
  email: string;
  successUrl: string;
  metadata?: Record<string, string>;
  discountCode?: string;
};

export async function createCheckout(input: CheckoutInput): Promise<{ url: string; id: string }> {
  const body: Record<string, unknown> = {
    product_id: input.productId,
    success_url: input.successUrl,
    customer: { email: input.email },
    metadata: {
      user_id: input.userId,
      ...(input.metadata ?? {}),
    },
  };
  if (input.discountCode) {
    body.discount_code = input.discountCode;
  }
  const res = await creemFetch("/checkouts", {
    method: "POST",
    body: JSON.stringify(body),
  });
  const url = res?.checkout_url ?? res?.url;
  const id = res?.id ?? res?.checkout_id;
  if (!url || !id) throw new Error("Creem checkout response missing url/id");
  return { url, id };
}

export async function createBillingPortalSession(
  customerId: string,
  returnUrl: string,
): Promise<{ url: string }> {
  const res = await creemFetch("/customers/billing-portal", {
    method: "POST",
    body: JSON.stringify({ customer_id: customerId, return_url: returnUrl }),
  });
  const url = res?.url ?? res?.portal_url;
  if (!url) throw new Error("Creem portal response missing url");
  return { url };
}

/**
 * Verifies a Creem webhook signature. Creem sends an HMAC-SHA256 hex digest
 * over the raw request body using CREEM_WEBHOOK_SECRET. We use a constant-time
 * comparison.
 */
export async function verifyCreemSignature(
  rawBody: string,
  signatureHeader: string | null,
): Promise<boolean> {
  const secret = process.env.CREEM_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;
  const { createHmac, timingSafeEqual } = await import("crypto");
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const provided = signatureHeader.trim().toLowerCase();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}