// Structured server-side scanner logs. Emitted as single-line JSON so log
// aggregation can parse `{ level, scan_id, engine, ms, msg }`.

import type { EngineName } from "@/lib/engines/types";

type Level = "debug" | "info" | "warn" | "error";

export function log(
  level: Level,
  scan_id: string,
  engine: EngineName | "runner",
  msg: string,
  extra?: Record<string, unknown>,
) {
  const line = { level, scan_id, engine, msg, ...extra };
  const fn =
    level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  try { fn(JSON.stringify(line)); } catch { fn(line); }
}