// Server-only helper — loads scanner config from app_settings with defaults.
// Called from scan-runner.server.ts before dispatching a scan.
import type { EngineName } from "@/lib/engines/types";

export type ProbeDepth = "shallow" | "normal" | "deep";
export type Sensitivity = "low" | "medium" | "high";

export interface ScannerConfig {
  probe_depth: ProbeDepth;
  sensitivity: Sensitivity;
  enabled_engines: Record<EngineName, boolean>;
}

// Every non-AI engine defaults to enabled. `ai-reviewer` is always on
// (final report generator) but users can flip it here if they want to
// suppress AI-generated summaries.
export const DEFAULT_SCANNER_CONFIG: ScannerConfig = {
  probe_depth: "normal",
  sensitivity: "medium",
  enabled_engines: {
    recon: true,
    transport: true,
    headers: true,
    "surface-crawl": true,
    secrets: true,
    baas: true,
    "auth-surface": true,
    api: true,
    "client-hygiene": true,
    "ai-ide": true,
    "ai-reviewer": true,
  },
};

export function coerceScannerConfig(raw: unknown): ScannerConfig {
  const merged: ScannerConfig = {
    ...DEFAULT_SCANNER_CONFIG,
    enabled_engines: { ...DEFAULT_SCANNER_CONFIG.enabled_engines },
  };
  if (!raw || typeof raw !== "object") return merged;
  const r = raw as Partial<ScannerConfig>;
  if (r.probe_depth === "shallow" || r.probe_depth === "normal" || r.probe_depth === "deep") {
    merged.probe_depth = r.probe_depth;
  }
  if (r.sensitivity === "low" || r.sensitivity === "medium" || r.sensitivity === "high") {
    merged.sensitivity = r.sensitivity;
  }
  if (r.enabled_engines && typeof r.enabled_engines === "object") {
    for (const [k, v] of Object.entries(r.enabled_engines)) {
      if (k in merged.enabled_engines) {
        merged.enabled_engines[k as EngineName] = Boolean(v);
      }
    }
  }
  return merged;
}

// Multipliers derived from user-facing knobs.
// probe_depth scales the per-attempt time budget (more time = more probes).
// sensitivity scales retries and per-fetch timeouts.
export function budgetMultipliers(cfg: ScannerConfig) {
  const depth =
    cfg.probe_depth === "shallow" ? 0.6 : cfg.probe_depth === "deep" ? 1.4 : 1.0;
  const sens =
    cfg.sensitivity === "low" ? 0.75 : cfg.sensitivity === "high" ? 1.3 : 1.0;
  return { depth, sens };
}
