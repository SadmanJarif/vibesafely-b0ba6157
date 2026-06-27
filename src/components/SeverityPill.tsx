const styles: Record<string, string> = {
  critical: "bg-[var(--sev-critical)]/15 text-[var(--sev-critical)] border-[var(--sev-critical)]/40",
  high: "bg-[var(--sev-high)]/15 text-[var(--sev-high)] border-[var(--sev-high)]/40",
  medium: "bg-[var(--sev-medium)]/15 text-[var(--sev-medium)] border-[var(--sev-medium)]/40",
  low: "bg-muted text-muted-foreground border-border",
  info: "bg-[var(--sev-info)]/15 text-[var(--sev-info)] border-[var(--sev-info)]/40",
};

export function SeverityPill({ severity }: { severity?: string }) {
  const key = (severity ?? "info").toLowerCase();
  const cls = styles[key] ?? styles.info;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {key}
    </span>
  );
}