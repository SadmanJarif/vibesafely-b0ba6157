// Server-only helpers for recurring per-domain scan schedules.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runScanJob } from "@/lib/scan-runner.server";

export type Frequency = "daily" | "weekly" | "monthly";

export const FREQUENCY_MS: Record<Frequency, number> = {
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
};

export function nextRunAt(frequency: Frequency, from: Date = new Date()): string {
  return new Date(from.getTime() + FREQUENCY_MS[frequency]).toISOString();
}

export type RiskLevel = "clear" | "low" | "medium" | "high" | "critical";

const RISK_ORDER: RiskLevel[] = ["clear", "low", "medium", "high", "critical"];

export function riskRank(level: RiskLevel): number {
  return RISK_ORDER.indexOf(level);
}

/** Derive an overall risk status from severity counts + score. */
export function riskLevelFrom(counts: Record<string, number>, score: number | null): RiskLevel {
  if ((counts.critical ?? 0) > 0) return "critical";
  if ((counts.high ?? 0) > 0) return "high";
  if ((counts.medium ?? 0) > 0) return "medium";
  if ((counts.low ?? 0) > 0) return "low";
  if (score !== null && score < 60) return "medium";
  return "clear";
}

type ScanResults = {
  findings?: Array<{ severity?: string }>;
  summary_v2?: { counts_by_severity?: Record<string, number> };
};

export function countsFromResults(results: unknown): Record<string, number> {
  const r = (results ?? {}) as ScanResults;
  if (r.summary_v2?.counts_by_severity) return r.summary_v2.counts_by_severity;
  const out: Record<string, number> = {};
  for (const f of r.findings ?? []) {
    const s = (f.severity ?? "info").toLowerCase();
    out[s] = (out[s] ?? 0) + 1;
  }
  return out;
}

export function changeSummary(
  host: string,
  prev: RiskLevel | null,
  next: RiskLevel,
  counts: Record<string, number>,
) {
  const direction =
    prev === null ? "baseline" : riskRank(next) > riskRank(prev) ? "worsened" : "improved";
  const title =
    direction === "baseline"
      ? `Monitoring started for ${host} — risk ${next}`
      : `${host} risk ${direction}: ${prev} → ${next}`;
  const body =
    `critical ${counts.critical ?? 0} · high ${counts.high ?? 0} · ` +
    `medium ${counts.medium ?? 0} · low ${counts.low ?? 0}`;
  return { direction, title, body };
}

async function notify(opts: {
  userId: string;
  scanId: string;
  host: string;
  title: string;
  body: string;
  severity: RiskLevel;
}) {
  const { data: settings } = await supabaseAdmin
    .from("notification_settings")
    .select("*")
    .eq("user_id", opts.userId)
    .maybeSingle();
  const inApp = settings?.in_app_enabled ?? true;

  if (inApp) {
    await supabaseAdmin.from("notifications").insert({
      user_id: opts.userId,
      scan_id: opts.scanId,
      title: opts.title,
      body: opts.body,
      severity: opts.severity === "clear" ? "low" : opts.severity,
    });
  }

  if (settings?.webhook_enabled && settings.webhook_url) {
    try {
      const { safeFetch } = await import("@/lib/ssrf-guard");
      await safeFetch(
        settings.webhook_url,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: `*VibeSafely* — ${opts.title}\n${opts.body}` }),
        },
        { timeoutMs: 8_000 },
      );
    } catch {
      /* webhook failures never break monitoring */
    }
  }
}

/** Run one schedule now: launch a scan, compare risk, notify on change. */
export async function runSchedule(schedule: {
  id: string;
  user_id: string;
  url: string;
  host: string;
  scan_type: "starter" | "deep" | "continuous";
  frequency: Frequency;
  last_risk_level: string | null;
}) {
  const startedAt = new Date().toISOString();
  const { data: created, error: insErr } = await supabaseAdmin
    .from("scans")
    .insert({
      user_id: schedule.user_id,
      url: schedule.url,
      type: schedule.scan_type,
      status: "running",
      started_at: startedAt,
      authorization_ack_at: startedAt,
      results: {
        summary: { progress: "launching scanner", probe_count: 0, ran_at: startedAt },
      },
    })
    .select("id")
    .single();

  if (insErr || !created) {
    await supabaseAdmin
      .from("scan_schedules")
      .update({
        consecutive_failures: 1,
        next_run_at: nextRunAt(schedule.frequency),
      })
      .eq("id", schedule.id);
    return { ok: false as const, error: insErr?.message ?? "could not create scan" };
  }

  try {
    await runScanJob(created.id, schedule.url, schedule.scan_type);
  } catch {
    /* the runner records its own error state */
  }

  const { data: row } = await supabaseAdmin
    .from("scans")
    .select("id, status, score, grade, results")
    .eq("id", created.id)
    .maybeSingle();

  if (!row || row.status !== "complete") {
    await supabaseAdmin
      .from("scan_schedules")
      .update({
        last_run_at: new Date().toISOString(),
        last_scan_id: created.id,
        next_run_at: nextRunAt(schedule.frequency),
        consecutive_failures: 1,
      })
      .eq("id", schedule.id);
    return { ok: false as const, scanId: created.id, error: "scan did not complete" };
  }

  const counts = countsFromResults(row.results);
  const level = riskLevelFrom(counts, row.score ?? null);
  const prev = (schedule.last_risk_level as RiskLevel | null) ?? null;
  const changed = prev !== level;

  await supabaseAdmin
    .from("scan_schedules")
    .update({
      last_run_at: new Date().toISOString(),
      last_scan_id: created.id,
      last_risk_level: level,
      last_score: row.score ?? null,
      last_grade: row.grade ?? null,
      last_critical: counts.critical ?? 0,
      last_high: counts.high ?? 0,
      consecutive_failures: 0,
      next_run_at: nextRunAt(schedule.frequency),
    })
    .eq("id", schedule.id);

  if (changed) {
    const { title, body } = changeSummary(schedule.host, prev, level, counts);
    await notify({
      userId: schedule.user_id,
      scanId: created.id,
      host: schedule.host,
      title,
      body,
      severity: level,
    });
  }

  return { ok: true as const, scanId: created.id, level, changed };
}

/** Run every schedule that is due. Used by the cron endpoint. */
export async function runDueSchedules(limit = 10) {
  const { data: due, error } = await supabaseAdmin
    .from("scan_schedules")
    .select("id, user_id, url, host, scan_type, frequency, last_risk_level")
    .eq("enabled", true)
    .lte("next_run_at", new Date().toISOString())
    .order("next_run_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);

  const results: Array<{ id: string; ok: boolean }> = [];
  for (const s of due ?? []) {
    const r = await runSchedule(s as never);
    results.push({ id: s.id, ok: r.ok });
  }
  return results;
}
