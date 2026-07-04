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
  const attemptBudgetMs = type === "deep" ? 35_000 : 20_000;
  const timeoutMs = attemptBudgetMs + 4_000;
  const maxAttempts = 2;
  const attemptErrors: string[] = [];
  let probeCount = 0;
  let result: Awaited<ReturnType<typeof runStarterScan>> | null = null;

  const { data: currentRow } = await supabaseAdmin
    .from("scans")
    .select("results")
    .eq("id", scanId)
    .maybeSingle();
  const priorSummary = (currentRow?.results as { summary?: { worker_restarts?: number; max_worker_restarts?: number } } | null)?.summary;
  const workerRestarts = Number(priorSummary?.worker_restarts ?? 0);
  const maxWorkerRestarts = Number(priorSummary?.max_worker_restarts ?? 2);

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
          attempts: 0,
          max_attempts: maxAttempts,
          worker_restarts: workerRestarts,
          max_worker_restarts: maxWorkerRestarts,
          ran_at: startedAt,
        },
      } as unknown as never,
    })
    .eq("id", scanId);

  const updateIfCurrent = async (patch: Record<string, unknown>) => {
    await supabaseAdmin
      .from("scans")
      .update(patch as never)
      .eq("id", scanId)
      .eq("started_at", startedAt)
      .eq("status", "running");
  };

  // Progress writer — patches results.summary so the dashboard's poll
  // surfaces what the scanner is currently doing. Best-effort.
  let lastProgressAt = 0;
  let currentAttempt = 0;
  const writeProgress = async (label: string) => {
    probeCount += 1;
    const now = Date.now();
    if (now - lastProgressAt < 1500) return;
    lastProgressAt = now;
    try {
      await updateIfCurrent({
          results: {
            summary: {
              progress: label,
              probe_count: probeCount,
              attempts: currentAttempt,
              max_attempts: maxAttempts,
              worker_restarts: workerRestarts,
              max_worker_restarts: maxWorkerRestarts,
              last_error: attemptErrors[attemptErrors.length - 1] ?? null,
              ran_at: new Date().toISOString(),
            },
          },
        });
    } catch { /* progress writes must never fail the scan */ }
  };

  try {
    for (currentAttempt = 1; currentAttempt <= maxAttempts; currentAttempt++) {
      try {
        if (currentAttempt > 1) {
          const backoff = 800 * (currentAttempt - 1);
          await writeProgress(
            `retrying after failure (attempt ${currentAttempt}/${maxAttempts})`,
          );
          await new Promise((r) => setTimeout(r, backoff));
          probeCount = 0; // reset per-attempt progress
        }
        const deadlineAt = Date.now() + attemptBudgetMs;
        result = await withTimeout(
          type === "starter"
            ? runStarterScan(url, writeProgress, deadlineAt)
            : runDeepScan(url, writeProgress, deadlineAt),
          timeoutMs,
          `${type} scan exceeded its ${(timeoutMs / 1000) | 0}s execution budget`,
        );
        break;
      } catch (err) {
        const msg = (err as Error).message || "unknown scanner error";
        attemptErrors.push(msg);
        // Persist the last error immediately so the UI reflects the retry.
        try {
          await updateIfCurrent({
              error: `attempt ${currentAttempt}/${maxAttempts} failed: ${msg}`,
              results: {
                summary: {
                  progress:
                    currentAttempt < maxAttempts
                      ? `attempt ${currentAttempt} failed — retrying`
                      : `attempt ${currentAttempt} failed`,
                  probe_count: probeCount,
                  attempts: currentAttempt,
                  max_attempts: maxAttempts,
                  worker_restarts: workerRestarts,
                  max_worker_restarts: maxWorkerRestarts,
                  last_error: msg,
                  ran_at: new Date().toISOString(),
                },
              },
            });
        } catch { /* best-effort */ }
        if (currentAttempt >= maxAttempts) throw err;
      }
    }

    if (!result) throw new Error("scan produced no result");

    await writeProgress("generating fix guidance");
    const withPrompts = await addFixPrompts(result.findings);
    await writeProgress("writing final report");
    const aiSummary = await generateScanSummary(url, withPrompts);

    const nextRunAt =
      type === "continuous"
        ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        : null;

    await updateIfCurrent({
        status: "complete",
        finished_at: new Date().toISOString(),
        next_run_at: nextRunAt,
        error: attemptErrors.length > 0
          ? `succeeded on attempt ${currentAttempt}/${maxAttempts} after: ${attemptErrors.join(" | ")}`
          : null,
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
            attempts: currentAttempt,
            max_attempts: maxAttempts,
            worker_restarts: workerRestarts,
            max_worker_restarts: maxWorkerRestarts,
            attempt_errors: attemptErrors,
            ai_summary: aiSummary,
          },
        },
      });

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
    const finalMsg = (e as Error).message ?? "Scan failed";
    const detail = attemptErrors.length > 0
      ? `Failed after ${attemptErrors.length}/${maxAttempts} attempts. Last error: ${finalMsg}`
      : finalMsg;
    await updateIfCurrent({
        status: "error",
        finished_at: new Date().toISOString(),
        error: detail,
        results: {
          summary: {
            progress: "scan failed",
            probe_count: probeCount,
            attempts: attemptErrors.length,
            max_attempts: maxAttempts,
            worker_restarts: workerRestarts,
            max_worker_restarts: maxWorkerRestarts,
            last_error: finalMsg,
            attempt_errors: attemptErrors,
            ran_at: new Date().toISOString(),
          },
        },
      });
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