import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Simple in-memory cache of the ip_blocks table. Rebuilt every 60s per worker
// instance. Not global — that is fine, workers are short-lived and we only
// need coarse-grained enforcement.
let ipBlockCache: { at: number; ips: Set<string>; expiring: Map<string, number> } | null = null;

async function loadIpBlocks() {
  const now = Date.now();
  if (ipBlockCache && now - ipBlockCache.at < 60_000) return ipBlockCache;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("ip_blocks")
      .select("ip, expires_at");
    const ips = new Set<string>();
    const expiring = new Map<string, number>();
    for (const r of data ?? []) {
      if (r.expires_at) {
        const t = new Date(r.expires_at).getTime();
        if (t < now) continue;
        expiring.set(r.ip, t);
      }
      ips.add(r.ip);
    }
    ipBlockCache = { at: now, ips, expiring };
  } catch {
    ipBlockCache = { at: now, ips: new Set(), expiring: new Map() };
  }
  return ipBlockCache;
}

const ipBlockMiddleware = createMiddleware().server(async ({ next, request }) => {
  try {
    const req: Request | undefined = request as any;
    const h = req?.headers;
    if (h) {
      const ip =
        h.get("cf-connecting-ip") ||
        h.get("x-real-ip") ||
        h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        "";
      if (ip) {
        const cache = await loadIpBlocks();
        if (cache.ips.has(ip)) {
          const exp = cache.expiring.get(ip);
          if (!exp || exp > Date.now()) {
            return new Response("Forbidden", { status: 403 });
          }
        }
      }
    }
  } catch {
    /* fail open — never wedge the app on an enforcement error */
  }
  return next();
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, ipBlockMiddleware],
}));
