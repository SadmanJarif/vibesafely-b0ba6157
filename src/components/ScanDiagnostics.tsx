// Renders the "scan diagnostics" block on the scan detail page. Extracted
// into its own component so the page-level regression test can mount and
// inspect it without booting the full route.
export type DiagItem = { check: string; error: string };

export function ScanDiagnostics({ diag }: { diag: DiagItem[] }) {
  if (!Array.isArray(diag) || diag.length === 0) return null;
  return (
    <details className="no-print mt-8 border border-border bg-card" data-testid="scan-diagnostics">
      <summary className="cursor-pointer list-none px-4 py-3 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground">
        scan diagnostics · {diag.length} skipped check{diag.length === 1 ? "" : "s"}
      </summary>
      <ul className="space-y-1 border-t border-border p-4 font-mono text-[11px] text-muted-foreground">
        {diag.slice(0, 40).map((d, i) => (
          <li key={i} className="flex gap-3" data-testid="scan-diagnostics-row">
            <span className="shrink-0 text-foreground/70" data-testid="scan-diagnostics-check">{d.check}</span>
            <span className="truncate" data-testid="scan-diagnostics-error">— {d.error}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
