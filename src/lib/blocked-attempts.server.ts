import { getBlockReasonInternal, hostnameFrom } from "@/lib/blocklist";

/**
 * Records an attempt to scan a domain that the global blocklist refuses.
 * Fire-and-forget: logging must never break the request path.
 */
export async function logBlockedAttempt(params: {
  url: string;
  userId?: string | null;
  source?: "app" | "api" | "tools" | "roast";
  ip?: string | null;
  userAgent?: string | null;
  reason?: string | null;
}): Promise<void> {
  try {
    const reason = params.reason ?? getBlockReasonInternal(params.url);
    if (!reason) return;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("blocked_attempts").insert({
      user_id: params.userId ?? null,
      host: hostnameFrom(params.url) ?? "",
      url: params.url.slice(0, 2048),
      reason,
      source: params.source ?? "app",
      ip: params.ip ?? null,
      user_agent: params.userAgent?.slice(0, 512) ?? null,
    });
  } catch (e) {
    console.warn("[blocklist] failed to log blocked attempt", e);
  }
}