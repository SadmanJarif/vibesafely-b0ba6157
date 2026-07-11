// Public-API key handling. Tokens look like:
//   vs_<prefix8>.<secret40>
// where the whole thing is what the caller sends. We store SHA-256 of the
// full token (hex) in api_keys.hash and index it — one row lookup per
// request. The prefix is kept plaintext so users can identify a key in the
// UI without seeing the secret again.

export type ApiCaller = {
  userId: string;
  keyId: string;
};

const TOKEN_RE = /^vs_[a-z0-9]{8}\.[a-z0-9]{40}$/i;

function randomBase36(len: number): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

export function mintApiToken(): { token: string; prefix: string } {
  const prefix = randomBase36(8);
  const secret = randomBase36(40);
  return { token: `vs_${prefix}.${secret}`, prefix };
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function extractBearer(request: Request): string | null {
  const raw = request.headers.get("authorization");
  if (!raw) return null;
  const m = /^Bearer\s+(.+)$/i.exec(raw.trim());
  if (!m) return null;
  const token = m[1].trim();
  return TOKEN_RE.test(token) ? token : null;
}

// Verify a bearer token against api_keys. Returns { userId, keyId } on
// success. Updates last_used_at best-effort. Requires supabaseAdmin because
// callers are unauthenticated at the HTTP level.
export async function authenticateApiRequest(request: Request): Promise<ApiCaller | null> {
  const token = extractBearer(request);
  if (!token) return null;
  const hash = await sha256Hex(token);

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("api_keys")
    .select("id, user_id, revoked_at")
    .eq("hash", hash)
    .maybeSingle();
  if (error || !data) return null;
  if (data.revoked_at) return null;

  // Fire-and-forget last-used bump. Never block or fail the request.
  void supabaseAdmin
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id)
    .then(() => {}, () => {});

  return { userId: data.user_id, keyId: data.id };
}

// Minimal in-memory rate limiter. Per-worker instance — good enough as a
// friendly ceiling, not a hard security control. 60 req/min per key.
const BUCKETS = new Map<string, { count: number; resetAt: number }>();
const LIMIT = 60;
const WINDOW_MS = 60_000;

export function rateLimitCheck(keyId: string): {
  ok: boolean;
  remaining: number;
  resetAt: number;
} {
  const now = Date.now();
  const b = BUCKETS.get(keyId);
  if (!b || b.resetAt < now) {
    const next = { count: 1, resetAt: now + WINDOW_MS };
    BUCKETS.set(keyId, next);
    return { ok: true, remaining: LIMIT - 1, resetAt: next.resetAt };
  }
  b.count += 1;
  const remaining = Math.max(0, LIMIT - b.count);
  return { ok: b.count <= LIMIT, remaining, resetAt: b.resetAt };
}

export function apiErrorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}