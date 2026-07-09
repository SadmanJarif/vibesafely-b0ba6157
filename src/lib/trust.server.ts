// Server-only HMAC helpers for signed share tokens. Never import from a
// client-reachable path — load with a dynamic import inside a server-fn or
// server-route handler body.
import { createHmac, timingSafeEqual, randomBytes } from "crypto";

function b64url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input) : input;
  return buf
    .toString("base64")
    .replace(/=+$/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function requireSecret(): string {
  const s = process.env.SHARE_SIGNING_SECRET;
  if (!s) throw new Error("SHARE_SIGNING_SECRET is not configured");
  return s;
}

/** Generate a random URL-safe token (26 chars ≈ 156 bits). */
export function generateShareToken(): string {
  return b64url(randomBytes(20));
}

/** Sign a token with the server secret; returns a compact HMAC signature. */
export function signShareToken(token: string): string {
  const mac = createHmac("sha256", requireSecret()).update(token).digest();
  return b64url(mac);
}

/** Verify a token+signature pair in constant time. */
export function verifyShareSignature(token: string, sig: string): boolean {
  if (!token || !sig) return false;
  const expected = signShareToken(token);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}