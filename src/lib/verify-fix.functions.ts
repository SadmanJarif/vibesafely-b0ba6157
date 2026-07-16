import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { safeFetch } from "@/lib/ssrf-guard";

/**
 * Verify Fix — targeted re-check for a single finding.
 *
 * Loads the finding from the scan's stored results (RLS scopes to the caller),
 * then performs a category-aware, safe, read-only HTTP probe to decide if the
 * specific issue is still present. On pass, upserts a `finding_overrides`
 * row with state='resolved' so the UI dims/hides it immediately.
 *
 * This is intentionally narrow: one URL, one check, ~10s timeout. It is NOT
 * a re-scan.
 */
export const verifyFinding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      scan_id: z.string().uuid(),
      finding_key: z.string().min(1).max(200),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: scan, error } = await supabase
      .from("scans")
      .select("id, url, results")
      .eq("id", data.scan_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!scan) throw new Error("Scan not found");

    type Fin = {
      id?: string;
      title?: string;
      category?: string;
      severity?: string;
      location?: string;
      evidence?: string;
    };
    const findings: Fin[] =
      (scan.results as { findings?: Fin[] } | null)?.findings ?? [];
    const f = findings.find((x) => x.id === data.finding_key);
    if (!f) throw new Error("Finding not present in this scan");

    const host = (() => {
      try { return new URL(scan.url).host; } catch { return null; }
    })();
    if (!host) throw new Error("Scan has no valid host");

    const target = pickProbeUrl(f, scan.url);
    let resolved = false;
    let reason = "";

    try {
      const res = await safeFetch(target, {
        method: probeMethod(f),
        headers: { "user-agent": "VibeSafely-Verify/1.0" },
      }, { timeoutMs: 10_000, maxRedirects: 3 });

      const verdict = await evaluate(f, res);
      resolved = verdict.resolved;
      reason = verdict.reason;
    } catch (e) {
      resolved = false;
      reason = `Probe failed: ${e instanceof Error ? e.message : String(e)}`;
    }

    if (resolved) {
      const { error: upErr } = await supabase
        .from("finding_overrides")
        .upsert(
          {
            user_id: userId,
            host,
            finding_key: data.finding_key,
            state: "resolved",
            title: f.title ?? null,
            reason: `Auto-verified: ${reason}`.slice(0, 500),
          },
          { onConflict: "user_id,host,finding_key" },
        );
      if (upErr) throw new Error(upErr.message);
    }

    return {
      resolved,
      reason,
      probed_url: target,
      checked_at: new Date().toISOString(),
    };
  });

function pickProbeUrl(f: { location?: string; category?: string }, scanUrl: string): string {
  if (f.location && /^https?:\/\//i.test(f.location)) return f.location;
  return scanUrl;
}

function probeMethod(f: { category?: string }): string {
  // Headers/transport/cookies/cors need response headers only — HEAD is cheaper
  // but many servers mishandle it, so stick with GET.
  return "GET";
}

async function evaluate(
  f: { category?: string; evidence?: string; title?: string },
  res: Response,
): Promise<{ resolved: boolean; reason: string }> {
  const cat = (f.category ?? "").toLowerCase();
  const title = (f.title ?? "").toLowerCase();

  // Headers: check the specific header referenced in the finding is now set.
  if (cat === "headers") {
    const header = guessHeader(title, f.evidence);
    if (header) {
      const val = res.headers.get(header);
      if (val && val.trim().length > 0) {
        return { resolved: true, reason: `${header} is now set` };
      }
      return { resolved: false, reason: `${header} still missing` };
    }
    return { resolved: false, reason: "Could not identify header to check — please re-scan" };
  }

  // Transport: HTTPS reachable + HSTS present is a good signal for
  // "missing HSTS" style findings.
  if (cat === "transport") {
    const hsts = res.headers.get("strict-transport-security");
    if (hsts) return { resolved: true, reason: "Strict-Transport-Security header present" };
    return { resolved: false, reason: "HSTS still missing" };
  }

  // Cookies: look for Set-Cookie hardening flags.
  if (cat === "cookies") {
    const cookies = res.headers.get("set-cookie") ?? "";
    const bad = /;\s*secure/i.test(cookies) === false || /;\s*httponly/i.test(cookies) === false;
    if (!cookies) return { resolved: true, reason: "No Set-Cookie observed on this response" };
    if (!bad) return { resolved: true, reason: "Cookie flags look hardened" };
    return { resolved: false, reason: "Cookie still missing Secure/HttpOnly" };
  }

  // CORS: verify wildcard + credentials combo is gone.
  if (cat === "cors") {
    const acao = res.headers.get("access-control-allow-origin");
    const acac = res.headers.get("access-control-allow-credentials");
    if (acao === "*" && (acac ?? "").toLowerCase() === "true") {
      return { resolved: false, reason: "Wildcard CORS + credentials still present" };
    }
    return { resolved: true, reason: "CORS configuration no longer permissive" };
  }

  // Secrets / files / client / other: fetch body and check the exact evidence
  // snippet is no longer served.
  const evidence = (f.evidence ?? "").trim();
  if (evidence.length >= 6) {
    let body = "";
    try { body = await res.text(); } catch { /* ignore */ }
    const needle = evidence.length > 200 ? evidence.slice(0, 200) : evidence;
    if (!body.includes(needle)) {
      return { resolved: true, reason: "Evidence snippet no longer present in response" };
    }
    return { resolved: false, reason: "Evidence snippet still present" };
  }

  // Files: 404/410 on a previously-exposed path is a pass.
  if (cat === "files") {
    if (res.status === 404 || res.status === 410 || res.status === 403) {
      return { resolved: true, reason: `Path now returns ${res.status}` };
    }
    return { resolved: false, reason: `Path still accessible (${res.status})` };
  }

  return {
    resolved: false,
    reason: "Automated verification not available for this finding — mark resolved manually if fixed",
  };
}

function guessHeader(title: string, evidence?: string): string | null {
  const hay = `${title} ${evidence ?? ""}`.toLowerCase();
  const candidates = [
    "content-security-policy",
    "strict-transport-security",
    "x-frame-options",
    "x-content-type-options",
    "referrer-policy",
    "permissions-policy",
    "cross-origin-opener-policy",
    "cross-origin-resource-policy",
    "cross-origin-embedder-policy",
  ];
  for (const h of candidates) if (hay.includes(h)) return h;
  if (hay.includes("csp")) return "content-security-policy";
  if (hay.includes("hsts")) return "strict-transport-security";
  if (hay.includes("clickjack") || hay.includes("frame")) return "x-frame-options";
  return null;
}