import { SEVERITY_PILL, toSeverityKey } from "@/lib/severity-colors";

export function SeverityPill({ severity }: { severity?: string }) {
  const key = toSeverityKey(severity);
  const cls = SEVERITY_PILL[key];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {key}
    </span>
  );
}