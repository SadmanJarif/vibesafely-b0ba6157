import { STATUS_DOT, toStatusKey } from "@/lib/severity-colors";

export function StatusDot({ status }: { status: string }) {
  const m = STATUS_DOT[toStatusKey(status)];
  return (
    <span className={`inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ${m.label}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {status}
    </span>
  );
}