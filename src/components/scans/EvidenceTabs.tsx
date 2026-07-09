import { memo, useState } from "react";
import { Copy, Check } from "lucide-react";
import { toast } from "sonner";
import type { Evidence } from "@/lib/engines/types";

const KIND_LABEL: Record<Evidence["kind"], string> = {
  http_response: "response",
  header: "header",
  bundle_match: "bundle",
  dns: "dns",
  tls: "tls",
  baas_probe: "probe",
  reproduce_curl: "reproduce",
};

function EvidenceBody({ e }: { e: Evidence }) {
  const [copied, setCopied] = useState(false);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Copied");
      setTimeout(() => setCopied(false), 1400);
    } catch { /* clipboard unavailable */ }
  }

  const Row = ({ k, v }: { k: string; v: string | number | boolean | null | undefined }) => (
    <div className="grid grid-cols-[7rem_1fr] gap-3 border-b border-border/50 py-1.5 last:border-b-0">
      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{k}</span>
      <span className="min-w-0 break-all font-mono text-[11px] text-foreground">{String(v ?? "—")}</span>
    </div>
  );

  switch (e.kind) {
    case "http_response":
      return (
        <div>
          <Row k="url" v={e.url} />
          <Row k="status" v={e.status} />
          {e.snippet && (
            <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap border border-border bg-background p-3 font-mono text-[11px] leading-relaxed">
              {e.snippet}
            </pre>
          )}
        </div>
      );
    case "header":
      return (
        <div>
          <Row k="header" v={e.name} />
          <Row k="value" v={e.value ?? "(absent)"} />
          {e.source_url && <Row k="source" v={e.source_url} />}
        </div>
      );
    case "bundle_match":
      return (
        <div>
          <Row k="file" v={e.file_url} />
          <Row k="pattern" v={e.pattern} />
          {e.line != null && <Row k="line" v={e.line} />}
          <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap border border-border bg-background p-3 font-mono text-[11px] leading-relaxed">
            {e.match}
          </pre>
        </div>
      );
    case "dns":
      return (
        <div>
          <Row k="record" v={e.record} />
          <Row k="value" v={e.value} />
        </div>
      );
    case "tls":
      return (
        <div>
          <Row k="field" v={e.field} />
          <Row k="value" v={e.value} />
        </div>
      );
    case "baas_probe":
      return (
        <div>
          <Row k="provider" v={e.provider} />
          <Row k="endpoint" v={e.endpoint} />
          <Row k="readable" v={e.readable ? "yes" : "no"} />
          {e.sample && (
            <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap border border-border bg-background p-3 font-mono text-[11px] leading-relaxed">
              {e.sample}
            </pre>
          )}
        </div>
      );
    case "reproduce_curl":
      return (
        <div>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">command</span>
            <button
              type="button"
              aria-label="Copy reproduction command"
              onClick={() => copy(e.command)}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {copied ? <><Check className="h-3 w-3" /> copied</> : <><Copy className="h-3 w-3" /> copy</>}
            </button>
          </div>
          <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap border border-border bg-background p-3 font-mono text-[11px] leading-relaxed">
            {e.command}
          </pre>
          <div className="mt-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">expected</span>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-foreground">{e.expected}</p>
          </div>
        </div>
      );
  }
}

export const EvidenceTabs = memo(function EvidenceTabs({
  evidence,
}: {
  evidence: Evidence[];
}) {
  const [idx, setIdx] = useState(0);
  if (!evidence || evidence.length === 0) return null;
  const current = evidence[Math.min(idx, evidence.length - 1)];

  return (
    <div className="border border-border bg-background/60">
      <div
        role="tablist"
        aria-label="Evidence"
        className="flex flex-wrap gap-px overflow-hidden border-b border-border bg-border"
      >
        {evidence.map((e, i) => {
          const active = i === idx;
          return (
            <button
              key={i}
              role="tab"
              type="button"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => setIdx(i)}
              className={
                "flex items-center gap-2 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.18em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                (active
                  ? "bg-card text-foreground"
                  : "bg-card/60 text-muted-foreground hover:text-foreground")
              }
            >
              <span>{KIND_LABEL[e.kind]}</span>
              {evidence.length > 1 && (
                <span className="tabular-nums text-muted-foreground">{i + 1}</span>
              )}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" className="p-4">
        <EvidenceBody e={current} />
      </div>
    </div>
  );
});