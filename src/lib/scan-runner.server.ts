// Server-only runner: executes a scan job and writes results.
// Lives in a *.server.ts file so it's never reachable from client bundles.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runStarterScan, runDeepScan, addFixPrompts, generateScanSummary } from "@/lib/scanner.server";

type StoredFinding = { id: string; title: string; severity: string };

async function dispatchAlerts(scanRow: {
  id: string;
  user_id: string;
  url: string;
  type: string;
  findings: StoredFinding[];
}) {
  // Only alert on continuous scans — one-offs don't have a "new vs prior" signal.
  if (scanRow.type !== "continuous") return;

  // Find previous complete scan for the same user + url, before this row.
  const { data: prev } = await supabaseAdmin
    .from("scans")
    .select("results, created_at")
    .eq("user_id", scanRow.user_id)
    .eq("url", scanRow.url)
    .eq("status", "complete")
    .neq("id", scanRow.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const prevFindings = ((prev?.results as { findings?: StoredFinding[] } | null)?.findings) ?? [];
  const prevIds = new Set(prevFindings.map((f) => f.id));

  // Settings (may not exist; defaults to in-app critical+high).
  const { data: settings } = await supabaseAdmin
    .from("notification_settings")
    .select("*")
    .eq("user_id", scanRow.user_id)
    .maybeSingle();
  const watch = new Set(settings?.alert_severities ?? ["critical", "high"]);
  const inApp = settings?.in_app_enabled ?? true;
  const webhookEnabled = settings?.webhook_enabled ?? false;
  const webhookUrl = settings?.webhook_url ?? null;

  // Honor user dismissals: don't alert on findings they've already ignored.
  let host = "";
  try { host = new URL(scanRow.url).host; } catch { /* ignore */ }
  const { data: overrides } = await supabaseAdmin
    .from("finding_overrides")
    .select("finding_key, state")
    .eq("user_id", scanRow.user_id)
    .eq("host", host);
  const dismissed = new Set(
    (overrides ?? [])
      .filter((o) => o.state === "ignored" || o.state === "false_positive")
      .map((o) => o.finding_key),
  );

  const newAlerts = scanRow.findings.filter(
    (f) => !prevIds.has(f.id) && watch.has(f.severity) && !dismissed.has(f.id),
  );
  if (newAlerts.length === 0) return;

  if (inApp) {
    await supabaseAdmin.from("notifications").insert(
      newAlerts.map((f) => ({
        user_id: scanRow.user_id,
        scan_id: scanRow.id,
        title: f.title,
        body: `New ${f.severity} finding on ${host || scanRow.url}`,
        severity: f.severity,
      })),
    );
  }

  if (webhookEnabled && webhookUrl) {
    const text = `*VibeSafely alert* — ${newAlerts.length} new finding(s) on \`${host || scanRow.url}\`\n` +
      newAlerts.slice(0, 8).map((f) => `• [${f.severity}] ${f.title}`).join("\n");
    try {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(8_000),
      });
    } catch { /* webhook failures shouldn't break the scan */ }
  }
}

export async function runScanJob(
  scanId: string,
  url: string,
  type: "starter" | "deep" | "continuous",
) {
  try {
    const startedAt = new Date().toISOString();
    await supabaseAdmin
      .from("scans")
      .update({
        status: "running",
        started_at: startedAt,
        error: null,
        results: {
          summary: {
            progress: "launching scanner",
            probe_count: 0,
            ran_at: startedAt,
          },
        } as unknown as never,
      })
      .eq("id", scanId);

    // Progress writer — patches results.summary.progress so the dashboard's
    // 3-5s poll surfaces what the scanner is currently doing. Best-effort.
    let lastProgressAt = 0;
    let probeCount = 0;
    const writeProgress = async (label: string) => {
      probeCount += 1;
      const now = Date.now();
      if (now - lastProgressAt < 1500) return; // throttle
      lastProgressAt = now;
      try {
        await supabaseAdmin
          .from("scans")
          .update({
            results: {
              summary: {
                progress: label,
                probe_count: probeCount,
                ran_at: new Date().toISOString(),
              },
            } as unknown as never,
          })
          .eq("id", scanId);
      } catch { /* progress writes must never fail the scan */ }
    };

    const result = await withTimeout(
      type === "starter"
        ? runStarterScan(url, writeProgress)
        : runDeepScan(url, writeProgress),
      type === "deep" ? 90_000 : 45_000,
      `${type} scan exceeded its execution budget`,
    );
    await writeProgress("generating fix guidance");
    const withPrompts = await addFixPrompts(result.findings);
    await writeProgress("writing final report");
    const aiSummary = await generateScanSummary(url, withPrompts);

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
          _diag: result.diag,
          summary: {
            total: withPrompts.length,
            engine: type === "starter" ? "starter-v2" : "deep-v2",
            tier: type,
            ran_at: new Date().toISOString(),
            diag_count: result.diag.length,
            probe_count: probeCount,
            ai_summary: aiSummary,
          },
        } as unknown as never,
      })
      .eq("id", scanId);

    // Look up owner so we can dispatch alerts. Best-effort — never fails the scan.
    try {
      const { data: owner } = await supabaseAdmin
        .from("scans")
        .select("user_id, url, type")
        .eq("id", scanId)
        .maybeSingle();
      if (owner) {
        await dispatchAlerts({
          id: scanId,
          user_id: owner.user_id,
          url: owner.url,
          type: owner.type,
          findings: withPrompts as StoredFinding[],
        });
      }
    } catch { /* alerts must never fail the scan */ }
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

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timer = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timer]).finally(() => {
    if (timeout) clearTimeout(timeout);
  }) as Promise<T>;
}