import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { waitUntilBackground } from "@/lib/wait-until";

const urlSchema = z
  .string()
  .trim()
  .min(4)
  .max(2048)
  .refine((v) => /^https?:\/\//i.test(v), "URL must start with http:// or https://");

const scanTypeSchema = z.enum(["starter", "deep", "continuous"]);

export const createScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ url: urlSchema, type: scanTypeSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const now = new Date().toISOString();

    // throttle: max 5 pending+running scans per user
    const { count } = await supabase
      .from("scans")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("status", ["pending", "running"]);
    if ((count ?? 0) >= 5) {
      throw new Error("You have too many in-flight scans. Wait for current scans to finish.");
    }

    const { data: row, error } = await supabase
      .from("scans")
      .insert({
        user_id: userId,
        url: data.url,
        type: data.type,
        status: "running",
        started_at: now,
        error: null,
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
    waitUntilBackground(runScanInBackground(row.id, data.url, data.type), `scan:${row.id}`);
    return { id: row.id };
  });

async function runScanInBackground(
  scanId: string,
  url: string,
  type: "starter" | "deep" | "continuous",
) {
  const { runScanJob } = await import("@/lib/scan-runner.server");
  await runScanJob(scanId, url, type);
}

export const listMyScans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("scans")
      .select("id, url, type, status, created_at, finished_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data;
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
    // (2) scans stuck "running" past their execution budget + generous grace
    //     (worker died mid-flight — waitUntil dropped, network partition, etc).
    const nowMs = Date.now();
    const created = new Date(row?.created_at ?? 0).getTime();
    const started = row?.started_at ? new Date(row.started_at).getTime() : null;
    const budgetMs = row?.type === "deep" ? 90_000 : 45_000;
    const stuckPending = row?.status === "pending" && Number.isFinite(created) && nowMs - created > 4_000;
    const stuckRunning =
      row?.status === "running" && started != null && nowMs - started > budgetMs + 30_000;

    if (row && (stuckPending || stuckRunning)) {
        const startedAt = new Date().toISOString();
        const { data: rescued } = await supabase
          .from("scans")
          .update({
            status: "running",
            started_at: startedAt,
            error: stuckRunning
              ? "previous worker instance timed out — automatically restarted"
              : null,
            results: {
              summary: {
                progress: stuckRunning
                  ? "worker stalled — restarting scanner"
                  : "restarting scanner",
                probe_count: 0,
                ran_at: startedAt,
              },
            },
          })
          .eq("id", data.id)
          .in("status", stuckRunning ? ["running"] : ["pending"])
          .select("*")
          .maybeSingle();

        if (rescued) {
          waitUntilBackground(
            runScanInBackground(
              rescued.id,
              rescued.url,
              rescued.type as "starter" | "deep" | "continuous",
            ),
            `scan-rescue:${rescued.id}`,
          );
          return rescued;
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