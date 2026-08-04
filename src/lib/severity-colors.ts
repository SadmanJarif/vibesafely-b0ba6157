// Single source of truth for severity + status colors.
// Every surface (dashboard scan cards, legend, severity pills, status dots,
// score dial) reads from here so the same severity/status never renders in
// two different colors. All values are semantic design tokens.

export type SeverityKey = "critical" | "high" | "medium" | "low" | "info";
export type StatusKey = "pending" | "running" | "complete" | "error" | "cancelled";

export const SEVERITY_ORDER: SeverityKey[] = ["critical", "high", "medium", "low", "info"];

/** CSS color value per severity — use for inline `color`/`--accent` styles. */
export const SEVERITY_VAR: Record<SeverityKey, string> = {
  critical: "var(--sev-critical)",
  high: "var(--sev-high)",
  medium: "var(--sev-medium)",
  low: "var(--sev-low)",
  info: "var(--sev-info)",
};

export const SEVERITY_LABEL: Record<SeverityKey, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  info: "Info",
};

/** Tailwind text class per severity (matches SEVERITY_VAR). */
export const SEVERITY_TEXT: Record<SeverityKey, string> = {
  critical: "text-[var(--sev-critical)]",
  high: "text-[var(--sev-high)]",
  medium: "text-[var(--sev-medium)]",
  low: "text-[var(--sev-low)]",
  info: "text-[var(--sev-info)]",
};

/** Pill styles (bg + text + border) per severity. */
export const SEVERITY_PILL: Record<SeverityKey, string> = {
  critical: "bg-[var(--sev-critical)]/15 text-[var(--sev-critical)] border-[var(--sev-critical)]/40",
  high: "bg-[var(--sev-high)]/15 text-[var(--sev-high)] border-[var(--sev-high)]/40",
  medium: "bg-[var(--sev-medium)]/15 text-[var(--sev-medium)] border-[var(--sev-medium)]/40",
  low: "bg-[var(--sev-low)]/15 text-[var(--sev-low)] border-[var(--sev-low)]/40",
  info: "bg-[var(--sev-info)]/15 text-[var(--sev-info)] border-[var(--sev-info)]/40",
};

export function toSeverityKey(value?: string | null): SeverityKey {
  const k = (value ?? "info").toLowerCase();
  return (SEVERITY_ORDER as string[]).includes(k) ? (k as SeverityKey) : "info";
}

/** CSS color value per scan status. */
export const STATUS_VAR: Record<StatusKey, string> = {
  pending: "var(--muted-foreground)",
  running: "var(--primary)",
  complete: "var(--primary)",
  error: "var(--destructive)",
  cancelled: "var(--muted-foreground)",
};

export const STATUS_LABEL: Record<StatusKey, string> = {
  pending: "Pending",
  running: "Running",
  complete: "Completed",
  error: "Error",
  cancelled: "Cancelled",
};

/** Chip styles per status. */
export const STATUS_CHIP: Record<StatusKey, string> = {
  pending: "border-border bg-muted/40 text-muted-foreground",
  running: "border-primary/50 bg-primary/10 text-primary animate-pulse",
  complete: "border-primary/50 bg-primary/10 text-primary",
  error: "border-destructive/50 bg-destructive/10 text-destructive",
  cancelled: "border-border bg-muted/40 text-muted-foreground",
};

/** Dot + label classes per status (status dot on scan detail). */
export const STATUS_DOT: Record<StatusKey, { dot: string; label: string }> = {
  pending: { dot: "bg-muted-foreground", label: "text-muted-foreground" },
  running: { dot: "bg-primary animate-pulse", label: "text-primary" },
  complete: { dot: "bg-primary", label: "text-foreground" },
  error: { dot: "bg-destructive", label: "text-destructive" },
  cancelled: { dot: "bg-muted-foreground", label: "text-muted-foreground" },
};

export function toStatusKey(value?: string | null): StatusKey {
  const k = (value ?? "pending").toLowerCase();
  return k in STATUS_VAR ? (k as StatusKey) : "pending";
}

/** Grade → severity band, so the score dial matches the severity palette. */
export const GRADE_SEVERITY: Record<"A" | "B" | "C" | "D" | "F", SeverityKey> = {
  A: "info",
  B: "info",
  C: "medium",
  D: "high",
  F: "critical",
};

/**
 * Accent color for a scan row/card. Status wins first (error/in-flight),
 * then the worst open severity; a clean completed scan uses the primary
 * "healthy" accent. Deterministic — the same scan always gets the same color.
 */
export function accentForScan(scan: {
  status: string;
  severity_counts?: Partial<Record<SeverityKey, number>> | null;
}): string {
  const status = toStatusKey(scan.status);
  if (status === "error") return STATUS_VAR.error;
  if (status === "running" || status === "pending") return STATUS_VAR.running;
  const c = scan.severity_counts;
  for (const k of SEVERITY_ORDER) {
    if ((c?.[k] ?? 0) > 0) return SEVERITY_VAR[k];
  }
  return STATUS_VAR.complete;
}
