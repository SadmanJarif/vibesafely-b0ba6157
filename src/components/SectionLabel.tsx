export function SectionLabel({ children, n }: { children: React.ReactNode; n?: string }) {
  return (
    <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
      {n && <span className="text-primary">{n}</span>}
      <span>{children}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}