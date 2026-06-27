// Server-only runner: executes a scan job and writes results.
// Lives in a *.server.ts file so it's never reachable from client bundles.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runStarterScan, runDeepScan, addFixPrompts } from "@/lib/scanner.server";

export async function runScanJob(
  scanId: string,
  url: string,
  type: "starter" | "deep" | "continuous",
) {
  try {
    await supabaseAdmin
      .from("scans")
      .update({ status: "running", started_at: new Date().toISOString(), error: null })
      .eq("id", scanId);

    const findings =
      type === "starter" ? await runStarterScan(url) : await runDeepScan(url);
    const withPrompts = await addFixPrompts(findings);

    const nextRunAt =
      type === "continuous"
        ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        : null;

    await supabaseAdmin
      .from("scans")
      .update({
        status: "complete",
        finished_at: new Date().toISOString(),
        next_run_at: nextRunAt,
        results: {
          findings: withPrompts,
          summary: {
            total: withPrompts.length,
            engine: type === "starter" ? "starter-v1" : "deep-v1",
            tier: type,
            ran_at: new Date().toISOString(),
          },
        } as unknown as never,
      })
      .eq("id", scanId);
  } catch (e) {
    await supabaseAdmin
      .from("scans")
      .update({
        status: "error",
        finished_at: new Date().toISOString(),
        error: (e as Error).message ?? "Scan failed",
      })
      .eq("id", scanId);
  }
}