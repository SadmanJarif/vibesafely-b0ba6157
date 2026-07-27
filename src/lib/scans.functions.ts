import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { waitUntilBackground } from "@/lib/wait-until";
import { assertScannable } from "@/lib/blocklist";
import { getBlockReasonInternal } from "@/lib/blocklist";

const urlSchema = z
  .string()
  .trim()
  .min(4)
  .max(2048)
  .refine((v) => /^https?:\/\//i.test(v), "URL must start with http:// or https://");

const scanTypeSchema = z.enum(["starter", "deep", "continuous"]);

function normalizeTargetUrl(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\/\//i.test(trimmed)) {
    throw new Error("URL must include a hostname after http:// or https://");
  }
  const url = new URL(trimmed);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("URL must start with http:// or https://");
  }
  if (!url.hostname) throw new Error("URL must include a hostname");
  return url.toString();
}

export const createScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        url: urlSchema,
        type: scanTypeSchema,
        authorization_ack: z.literal(true, {
          errorMap: () => ({
            message: "You must confirm you are authorized to scan this URL.",
          }),
        }),
        preset_id: z.string().uuid().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const now = new Date().toISOString();
    const targetUrl = normalizeTargetUrl(data.url);

    // Global blocklist: government, military, academic, healthcare, banking,
    // infrastructure and defense targets are refused and logged for audit.
    const blockReason = getBlockReasonInternal(targetUrl);
    if (blockReason) {
      const { logBlockedAttempt } = await import("@/lib/blocked-attempts.server");
      await logBlockedAttempt({ url: targetUrl, userId, source: "app", reason: blockReason });
      assertScannable(targetUrl);
    }

    // Second layer: AI classification catches protected organisations that sit
    // on ordinary .com/.org domains and never match a TLD or keyword rule.
    {
      const { classifyTargetWithAi, aiBlockReason } = await import("@/lib/blocklist-ai.server");
      const verdict = await classifyTargetWithAi(targetUrl);
      if (verdict.blocked) {
        const reason = aiBlockReason(verdict);
        const { logBlockedAttempt } = await import("@/lib/blocked-attempts.server");
        await logBlockedAttempt({ url: targetUrl, userId, source: "app", reason });
        const { BlockedDomainError } = await import("@/lib/blocklist");
        throw new BlockedDomainError(reason);
      }
    }

    // Verify the caller can read the requested preset (own or shared).
    // RLS will already enforce this, but we surface a clean error.
    let presetId: string | null = null;
    if (data.preset_id) {
      const { data: preset, error: presetErr } = await supabase
        .from("scanner_presets")
        .select("id")
        .eq("id", data.preset_id)
        .maybeSingle();
      if (presetErr) throw new Error(presetErr.message);
      if (!preset) throw new Error("Selected scanner preset not found.");
      presetId = preset.id;
    }

    await supabase
      .from("scans")
      .update({
        status: "error",
        finished_at: now,
        error: "Scan worker timed out before completion. Please start a fresh scan.",
        results: {
          summary: {
            progress: "scan timed out",
            probe_count: 0,
            last_error: "worker timeout",
            ran_at: now,
          },
        },
      })
      .eq("user_id", userId)
      .in("status", ["pending", "running"])
      .lt("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString());

    // throttle: max 5 pending+running scans per user
    const { count } = await supabase
      .from("scans")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("status", ["pending", "running"]);
    if ((count ?? 0) >= 5) {
      throw new Error("You have too many in-flight scans. Wait for current scans to finish.");
    }

    // Monthly quota (tier-based, hard block + 1 grace scan).
    const { consumeScanQuota } = await import("@/lib/tier.server");
    const quota = await consumeScanQuota(userId);
    if (!quota.allowed) {
      throw new Error(
        `Monthly scan quota reached (${quota.quota} on ${quota.tier_slug}). Upgrade your plan on /billing to run more scans.`,
      );
    }

    const { data: row, error } = await supabase
      .from("scans")
      .insert({
        user_id: userId,
        url: targetUrl,
        type: data.type,
        status: "running",
        started_at: now,
        authorization_ack_at: now,
        error: null,
        preset_id: presetId,
        results: {
          summary: {
            progress: "launching scanner",
            probe_count: 0,
            ran_at: now,
          },
        },
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    // Register with Cloudflare's ExecutionContext so the worker keeps the
    // scan running after the HTTP response goes out. Without waitUntil the
    // promise is killed and the row stays in "pending" forever.
    const job = runScanInBackground(row.id, targetUrl, data.type);
    const scheduled = waitUntilBackground(job, `scan:${row.id}`);
    if (!scheduled) await job;
    return { id: row.id };
  });

async function runScanInBackground(
  scanId: string,
  url: string,
  type: "starter" | "deep" | "continuous",
) {
  try {
    const { runScanJob } = await import("@/lib/scan-runner.server");
    await runScanJob(scanId, url, type);
  } catch (error) {
    const msg = (error as Error).message || "scanner bootstrap failed";
    console.error(`[scan:${scanId}] failed to start:`, error);
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const now = new Date().toISOString();
      await supabaseAdmin
        .from("scans")
        .update({
          status: "error",
          finished_at: now,
          error: `Scanner failed to start: ${msg}`,
          results: {
            summary: {
              progress: "scanner failed to start",
              probe_count: 0,
              last_error: msg,
              ran_at: now,
            },
          },
        })
        .eq("id", scanId)
        .in("status", ["pending", "running"]);
    } catch (persistError) {
      console.error(`[scan:${scanId}] failed to persist bootstrap error:`, persistError);
    }
  }
}

export const listMyScans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("scans")
      .select("id, url, type, status, created_at, finished_at, grade, score, results")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    // Trim the fat: only ship a severity summary rather than every finding.
    return (data ?? []).map((row) => {
      const findings =
        (row.results as { findings?: Array<{ severity?: string }> } | null)?.findings ?? [];
      const sev = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
      for (const f of findings) {
        const k = (f.severity ?? "info").toLowerCase() as keyof typeof sev;
        if (k in sev) sev[k] += 1;
      }
      const { results: _r, ...rest } = row;
      return { ...rest, severity_counts: sev, findings_count: findings.length };
    });
  });

export const getScan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: row, error } = await supabase
      .from("scans")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    // Auto-rescue: (1) scans stuck "pending" for >4s (worker never picked it up),
    // (2) scans stuck "running" past their execution window
    //     (worker died mid-flight — waitUntil dropped, network partition, etc).
    const nowMs = Date.now();
    const created = new Date(row?.created_at ?? 0).getTime();
    const started = row?.started_at ? new Date(row.started_at).getTime() : null;
    const budgetMs = row?.type === "deep" || row?.type === "continuous" ? 45_000 : 30_000;
    const stuckPending = row?.status === "pending" && Number.isFinite(created) && nowMs - created > 4_000;
    const stuckRunning =
      row?.status === "running" && started != null && nowMs - started > budgetMs;

    if (row && (stuckPending || stuckRunning)) {
        const summary = (row.results as { summary?: { worker_restarts?: number } } | null)?.summary;
        const workerRestarts = Number(summary?.worker_restarts ?? 0);
        if (workerRestarts >= 2) {
          const finishedAt = new Date().toISOString();
          const message = "Scan worker timed out after automatic retries. Please start a fresh scan.";
          const { data: failed } = await supabase
            .from("scans")
            .update({
              status: "error",
              finished_at: finishedAt,
              error: message,
              results: {
                summary: {
                  progress: "scan timed out",
                  probe_count: 0,
                  worker_restarts: workerRestarts,
                  max_worker_restarts: 2,
                  last_error: message,
                  ran_at: finishedAt,
                },
              },
            })
            .eq("id", data.id)
            .in("status", ["pending", "running"])
            .select("*")
            .maybeSingle();
          return failed ?? row;
        }

        const startedAt = new Date().toISOString();
        const { data: rescued } = await supabase
          .from("scans")
          .update({
            status: "running",
            started_at: startedAt,
            error: stuckRunning
              ? "scan worker stalled, so a fresh attempt started automatically"
              : null,
            results: {
              summary: {
                progress: stuckRunning
                  ? "worker stalled — restarting scanner"
                  : "restarting scanner",
                probe_count: 0,
                worker_restarts: workerRestarts + 1,
                max_worker_restarts: 2,
                ran_at: startedAt,
              },
            },
          })
          .eq("id", data.id)
          .in("status", stuckRunning ? ["running"] : ["pending"])
          .select("*")
          .maybeSingle();

        if (rescued) {
          const job = runScanInBackground(
            rescued.id,
            rescued.url,
            rescued.type as "starter" | "deep" | "continuous",
          );
          const scheduled = waitUntilBackground(job, `scan-rescue:${rescued.id}`);
          if (!scheduled) await job;
          const { data: refreshed } = await supabase
            .from("scans")
            .select("*")
            .eq("id", rescued.id)
            .maybeSingle();
          return refreshed ?? rescued;
        }
    }
    return row;
  });

export const cancelScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("scans")
      .update({ status: "cancelled", finished_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", userId)
      .in("status", ["pending", "running"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Thin, cheap poll of a scan's live per-engine progress. The scan detail
// page polls this at ~1s cadence while status = running, so keep the
// projection narrow.
export const getScanProgress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: row, error } = await supabase
      .from("scans")
      .select("id, status, grade, score, progress, engines_failed, finished_at")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

// Returns the immediate previous COMPLETE scan for the same user + URL,
// excluding the given scan. Used to render NEW / RESOLVED diff badges.
export const getPreviousScanFindings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: current, error: ce } = await supabase
      .from("scans")
      .select("url, created_at")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (ce) throw new Error(ce.message);
    if (!current) return { findings: [] as Array<{ id: string; title: string; severity: string }>, prevScanId: null as string | null, prevAt: null as string | null };

    const { data: prev, error: pe } = await supabase
      .from("scans")
      .select("id, results, finished_at")
      .eq("user_id", userId)
      .eq("url", current.url)
      .eq("status", "complete")
      .lt("created_at", current.created_at)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (pe) throw new Error(pe.message);

    const findings =
      ((prev?.results as { findings?: Array<{ id: string; title: string; severity: string }> } | null)?.findings) ?? [];
    return {
      findings: findings.map((f) => ({ id: f.id, title: f.title, severity: f.severity })),
      prevScanId: prev?.id ?? null,
      prevAt: prev?.finished_at ?? null,
    };
  });

/**
 * Permanently deletes a scan owned by the calling user. RLS enforces
 * ownership (`scans_delete_own`), and existing FK cascades wipe related
 * `scan_shares` and `notifications` rows automatically. Returns `{ ok }` so
 * the client can invalidate its list cache and navigate away.
 */
export const deleteScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error, count } = await supabase
      .from("scans")
      .delete({ count: "exact" })
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    if (!count) throw new Error("Scan not found or already deleted.");
    return { ok: true as const };
  });

/**
 * Bulk-delete scans owned by the calling user. Caps input at 100 to keep
 * the request bounded; RLS still filters to `auth.uid() = user_id`, and FK
 * cascades wipe related `scan_shares` and `notifications` rows. Returns
 * `{ deleted }` so the client can reconcile its cache and toast.
 */
export const deleteScans = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error, count } = await supabase
      .from("scans")
      .delete({ count: "exact" })
      .in("id", data.ids)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { deleted: count ?? 0 };
  });