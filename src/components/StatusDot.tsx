const map: Record<string, { dot: string; label: string }> = {
  pending: { dot: "bg-muted-foreground", label: "text-muted-foreground" },
  running: { dot: "bg-primary animate-pulse", label: "text-primary" },
  complete: { dot: "bg-primary", label: "text-foreground" },
  error: { dot: "bg-destructive", label: "text-destructive" },
  cancelled: { dot: "bg-muted-foreground", label: "text-muted-foreground" },
};

export function StatusDot({ status }: { status: string }) {
  const m = map[status] ?? map.pending;
  return (
    <span className={`inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ${m.label}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {status}
    </span>
  );
}