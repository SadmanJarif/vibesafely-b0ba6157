import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const DEFAULT_TTL_DAYS = 7;

/** List active share links for the caller. */
export const listMyShares = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ scanId: z.string().uuid().optional() }).parse(input ?? {}))
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("scan_shares")
      .select("id, token, scan_id, expires_at, revoked_at, created_at")
      .order("created_at", { ascending: false });
    if (data.scanId) q = q.eq("scan_id", data.scanId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Create a signed 7-day share link for a scan the caller owns. */
export const createShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      scanId: z.string().uuid(),
      ttlDays: z.number().int().min(1).max(30).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { generateShareToken, signShareToken } = await import("@/lib/trust.server");
    const token = generateShareToken();
    const sig = signShareToken(token);
    const ttl = data.ttlDays ?? DEFAULT_TTL_DAYS;
    const expires_at = new Date(Date.now() + ttl * 24 * 60 * 60 * 1000).toISOString();

    const { data: row, error } = await context.supabase
      .from("scan_shares")
      .insert({
        token,
        scan_id: data.scanId,
        created_by: context.userId,
        expires_at,
      })
      .select("id, token, scan_id, expires_at, created_at")
      .single();
    if (error) throw new Error(error.message);
    return { ...row, sig };
  });

/** Revoke a share link the caller created. */
export const revokeShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("scan_shares")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** PUBLIC — verify a signed share token and return the FULL scan payload.
 *  Anyone with a valid, non-revoked, non-expired token+signature can read. */
export const getSharedReport = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z.object({
      token: z.string().min(8).max(128),
      sig: z.string().min(8).max(128),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const { verifyShareSignature } = await import("@/lib/trust.server");
    if (!verifyShareSignature(data.token, data.sig)) {
      throw new Error("Invalid signature");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: share, error: shareErr } = await supabaseAdmin
      .from("scan_shares")
      .select("id, scan_id, expires_at, revoked_at")
      .eq("token", data.token)
      .maybeSingle();
    if (shareErr) throw new Error(shareErr.message);
    if (!share) throw new Error("Share link not found");
    if (share.revoked_at) throw new Error("This share link has been revoked");
    if (new Date(share.expires_at).getTime() < Date.now()) {
      throw new Error("This share link has expired");
    }

    const { data: scan, error } = await supabaseAdmin
      .from("scans")
      .select(
        "id, url, type, status, created_at, finished_at, results, score, grade, engine_versions, engines_failed, correlated_findings",
      )
      .eq("id", share.scan_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!scan) throw new Error("Scan not found");

    let host = "";
    try { host = new URL(scan.url).host; } catch { host = scan.url; }
    return {
      share: { expires_at: share.expires_at },
      scan: { ...scan, host },
    };
  });