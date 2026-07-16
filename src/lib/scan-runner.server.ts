// Server-only runner: executes a scan job and writes results.
// Lives in a *.server.ts file so it's never reachable from client bundles.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runStarterScan, runDeepScan, addFixPrompts, generateScanSummary } from "@/lib/scanner.server";
import type { Finding as LegacyFinding } from "@/lib/scanner.server";
import { normalizeLegacyFindings } from "@/lib/engines/normalize";
import { correlate } from "@/lib/scan/correlator";
import { scoreBreakdown, countsBySeverity } from "@/lib/scan/scorer";
import { log } from "@/lib/scan/logger";
import {
  ENGINE_VERSIONS,
  enginesForTier,
  engineForLabel,
} from "@/lib/engines/registry.server";
import {
  coerceScannerConfig,
  budgetMultipliers,
  type ScannerConfig,
} from "@/lib/scanner-config.server";
import type {
  EngineFailure,
  EngineName,
  EngineProgressEntry,
  ProgressState,
  ScanSummary,
} from "@/lib/engines/types";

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
      const { safeFetch } = await import("@/lib/ssrf-guard");
      await safeFetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }, { timeoutMs: 8_000 });
    } catch { /* webhook failures shouldn't break the scan */ }
  }
}

export async function runScanJob(
  scanId: string,
  url: string,
  type: "starter" | "deep" | "continuous",
) {
  // Resolve scanner config in order:
  //   1. Preset attached to this scan row (per-scan choice)
  //   2. Global admin config in app_settings.scanner_config
  //   3. Hard-coded defaults
  let scannerConfig: ScannerConfig;
  try {
    const { data: scanCfgRow } = await supabaseAdmin
      .from("scans")
      .select("preset_id")
      .eq("id", scanId)
      .maybeSingle();
    let presetConfig: unknown = null;
    if (scanCfgRow?.preset_id) {
      const { data: preset } = await supabaseAdmin
        .from("scanner_presets")
        .select("config")
        .eq("id", scanCfgRow.preset_id)
        .maybeSingle();
      presetConfig = preset?.config ?? null;
    }
    if (presetConfig) {
      scannerConfig = coerceScannerConfig(presetConfig);
    } else {
      const { data: cfgRow } = await supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", "scanner_config")
        .maybeSingle();
      scannerConfig = coerceScannerConfig(cfgRow?.value ?? null);
    }
  } catch {
    scannerConfig = coerceScannerConfig(null);
  }
  const { depth: depthMul, sens: sensMul } = budgetMultipliers(scannerConfig);
  const baseBudget = type === "deep" ? 35_000 : 20_000;
  const attemptBudgetMs = Math.round(baseBudget * depthMul);
  const timeoutMs = Math.round(attemptBudgetMs + 4_000 * sensMul);
  const maxAttempts = scannerConfig.sensitivity === "high" ? 3 : scannerConfig.sensitivity === "low" ? 1 : 2;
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
  const runnerStart = Date.now();
  // Filter out engines the admin has disabled. `ai-reviewer` always runs
  // even when disabled, but the AI stage skips summary generation below.
  const allTierEngines = enginesForTier(type);
  const tierEngines = allTierEngines.filter(
    (e) => scannerConfig.enabled_engines[e] || e === "ai-reviewer",
  );
  const engineState = new Map<EngineName, EngineProgressEntry>();
  for (const name of tierEngines) {
    engineState.set(name, {
      name,
      status: "queued",
      started_at: null,
      ended_at: null,
      findings_count: 0,
    });
  }
  const engineFailures: EngineFailure[] = [];
  const buildProgress = (): ProgressState => ({
    engines: tierEngines.map((n) => engineState.get(n)!),
    updated_at: new Date().toISOString(),
  });
  const transitionEngine = (
    name: EngineName,
    status: EngineProgressEntry["status"],
    extra: Partial<EngineProgressEntry> = {},
  ) => {
    const cur = engineState.get(name);
    if (!cur) return;
    const nowIso = new Date().toISOString();
    engineState.set(name, {
      ...cur,
      status,
      started_at:
        cur.started_at ?? (status === "running" ? nowIso : cur.started_at),
      ended_at:
        status === "done" || status === "failed" ? nowIso : cur.ended_at,
      ...extra,
    });
  };

  await supabaseAdmin
    .from("scans")
    .update({
      status: "running",
      started_at: startedAt,
      error: null,
      grade: null,
      score: null,
      engine_versions: ENGINE_VERSIONS as unknown as never,
      engines_failed: [] as unknown as never,
      correlated_findings: [] as unknown as never,
      progress: buildProgress() as unknown as never,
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

  // Persist per-engine progress. Best-effort; never fails the scan.
  let lastProgressWrite = 0;
  const persistProgress = async (force = false) => {
    const now = Date.now();
    if (!force && now - lastProgressWrite < 800) return;
    lastProgressWrite = now;
    try {
      await updateIfCurrent({
        progress: buildProgress() as unknown as never,
        engines_failed: engineFailures as unknown as never,
      });
    } catch { /* ignore */ }
  };

  // Track which engine is "current" based on the last progress label.
  let currentEngine: EngineName | null = null;

  // Streaming findings buffer. Every unique finding the scanner emits
  // flows through here; on a short debounce we normalize into v2 shape
  // and write it into `results.findings_v2` so the live UI can pop
  // findings in engine-by-engine while the scan is still running.
  const streamedFindings: LegacyFinding[] = [];
  let lastFindingsWrite = 0;
  let findingsDirty = false;
  let host = "";
  try { host = new URL(url).host; } catch { /* ignore */ }

  const flushFindings = async (force = false) => {
    if (!findingsDirty && !force) return;
    const now = Date.now();
    if (!force && now - lastFindingsWrite < 900) return;
    lastFindingsWrite = now;
    findingsDirty = false;
    // Snapshot the current buffer so a concurrent onFinding push doesn't
    // race the normalize pass.
    const snapshot = streamedFindings.slice();
    let v2: ReturnType<typeof normalizeLegacyFindings>;
    try {
      v2 = normalizeLegacyFindings(snapshot, {
        host,
        nowIso: new Date().toISOString(),
      });
    } catch { return; /* best-effort */ }
    try {
      await updateIfCurrent({
        results: {
          findings: snapshot,
          findings_v2: v2,
          summary: {
            progress: `${snapshot.length} finding${snapshot.length === 1 ? "" : "s"} so far`,
            probe_count: probeCount,
            attempts: currentAttempt,
            max_attempts: maxAttempts,
            worker_restarts: workerRestarts,
            max_worker_restarts: maxWorkerRestarts,
            ran_at: new Date().toISOString(),
          },
        },
      });
    } catch { /* live streaming must never fail the scan */ }
  };

  const onFinding = (_f: LegacyFinding) => {
    streamedFindings.push(_f);
    findingsDirty = true;
    // Fire-and-forget: the debounce inside flushFindings keeps this cheap.
    void flushFindings();
  };

  // Progress writer — patches results.summary so the dashboard's poll
  // surfaces what the scanner is currently doing. Best-effort.
  let lastProgressAt = 0;
  let currentAttempt = 0;
  const writeProgress = async (label: string) => {
    probeCount += 1;
    // Attribute this label to an engine and transition state.
    const engine = engineForLabel(label);
    if (currentEngine && currentEngine !== engine) {
      transitionEngine(currentEngine, "done");
    }
    if (engine !== currentEngine) {
      transitionEngine(engine, "running");
      currentEngine = engine;
      log("info", scanId, engine, "engine.start", { label });
    }
    await persistProgress();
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
            ? runStarterScan(url, writeProgress, deadlineAt, onFinding)
            : runDeepScan(url, writeProgress, deadlineAt, onFinding),
          timeoutMs,
          `${type} scan exceeded its ${(timeoutMs / 1000) | 0}s execution budget`,
        );
        break;
      } catch (err) {
        const msg = (err as Error).message || "unknown scanner error";
        attemptErrors.push(msg);
        // If any engine was mid-flight when the attempt failed, mark it failed.
        if (currentEngine) {
          transitionEngine(currentEngine, "failed", { error: msg });
          engineFailures.push({
            engine: currentEngine,
            reason: msg,
            ms: Date.now() - runnerStart,
          });
          log("error", scanId, currentEngine, "engine.failed", { msg });
          currentEngine = null;
          await persistProgress(true);
        }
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

    // Mark the last streaming engine done — the AI reviewer stage picks up next.
    if (currentEngine) {
      transitionEngine(currentEngine, "done");
      currentEngine = null;
    }
    transitionEngine("ai-reviewer", "running");
    await persistProgress(true);
    // Final flush of the raw findings buffer before the AI stage runs, so
    // the UI has the complete list to render even if AI is slow.
    await flushFindings(true);

    const aiReviewerOn = scannerConfig.enabled_engines["ai-reviewer"];
    let withPrompts = result.findings;
    let aiSummary: string | null = null;
    if (aiReviewerOn) {
      await writeProgress("generating fix guidance");
      withPrompts = await addFixPrompts(result.findings);
      await writeProgress("writing final report");
      aiSummary = await generateScanSummary(url, withPrompts);
    } else {
      await writeProgress("ai reviewer disabled — skipping fix guidance");
    }
    transitionEngine("ai-reviewer", "done");

    // Any engines that never got a label are marked done (they had nothing to do)
    // — this keeps the live UI honest instead of leaving rows stuck queued.
    for (const name of tierEngines) {
      const cur = engineState.get(name)!;
      if (cur.status === "queued") transitionEngine(name, "done");
    }

    // Normalize into the v2 Finding contract, then correlate + score.
    const nowIso = new Date().toISOString();
    const v2Findings = normalizeLegacyFindings(
      withPrompts as LegacyFinding[],
      { host, nowIso },
    );
    // Attribute findings back to engines for the streaming counters.
    for (const f of v2Findings) {
      const cur = engineState.get(f.engine as EngineName);
      if (cur) {
        engineState.set(f.engine as EngineName, {
          ...cur,
          findings_count: cur.findings_count + 1,
        });
      }
    }
    const clusters = correlate(v2Findings);
    const breakdown = scoreBreakdown(v2Findings);
    const { score, grade } = breakdown;
    const summary: ScanSummary = {
      grade,
      score,
      counts_by_severity: countsBySeverity(v2Findings),
      clusters,
      engines_run: tierEngines,
      engines_failed: engineFailures,
      duration_ms: Date.now() - runnerStart,
    };
    log("info", scanId, "runner", "scan.done", {
      score,
      grade,
      findings: v2Findings.length,
      clusters: clusters.length,
      failed: engineFailures.length,
      ms: summary.duration_ms,
    });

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
        grade,
        score,
        engine_versions: ENGINE_VERSIONS as unknown as never,
        engines_failed: engineFailures as unknown as never,
        correlated_findings: clusters as unknown as never,
        progress: buildProgress() as unknown as never,
        results: {
          findings: withPrompts,
          findings_v2: v2Findings,
          summary_v2: summary,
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
            grade,
            score,
            score_version: breakdown.score_version,
            engine_scores: breakdown.engine_scores,
            total_deduction: breakdown.total_deduction,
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
    // Mark any still-running engine as failed for the live UI.
    if (currentEngine) {
      transitionEngine(currentEngine, "failed", { error: finalMsg });
      engineFailures.push({
        engine: currentEngine,
        reason: finalMsg,
        ms: Date.now() - runnerStart,
      });
    }
    for (const name of tierEngines) {
      const cur = engineState.get(name)!;
      if (cur.status === "queued") transitionEngine(name, "failed", { error: "scan aborted before engine ran" });
    }
    log("error", scanId, "runner", "scan.error", { msg: finalMsg });
    await updateIfCurrent({
        status: "error",
        finished_at: new Date().toISOString(),
        error: detail,
        engines_failed: engineFailures as unknown as never,
        progress: buildProgress() as unknown as never,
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