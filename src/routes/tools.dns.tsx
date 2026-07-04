import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { dnsSecurity } from "@/lib/tools.functions";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";

export const Route = createFileRoute("/tools/dns")({
  head: () => ({
    meta: [
      { title: "DNS Security Checker — Free Security Tools · VibeSafely" },
      { name: "description", content: "Check DNSSEC configuration and CAA records for any domain. Prevent DNS hijacking and unauthorized certificates." },
    ],
  }),
  component: DnsTool,
});

function DnsTool() {
  const fn = useServerFn(dnsSecurity);
  const [d, setD] = useState("");
  const m = useMutation({ mutationFn: (dom: string) => fn({ data: { domain: dom } }) });

  return (
    <ToolShell
      eyebrow="tool · 09"
      title="DNS Security Checker"
      description="Check DNSSEC signing and CAA records to prevent DNS hijacking and unauthorized certificate issuance."
    >
      <form onSubmit={(e) => { e.preventDefault(); m.mutate(d); }} className="flex flex-wrap gap-3">
        <Input value={d} onChange={(e) => setD(e.target.value)} placeholder="example.com" className="min-w-[220px] flex-1" required />
        <Button type="submit" disabled={m.isPending || !d} className="font-mono">
          {m.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "check"}
        </Button>
      </form>

      {m.error && <ResultCard tone="bad"><div className="mt-4 text-sm">{(m.error as Error).message}</div></ResultCard>}

      {m.data && (
        <div className="mt-6 space-y-4">
          <ResultCard tone={m.data.dnssec ? "good" : "bad"}>
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              {m.data.dnssec ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <AlertTriangle className="h-4 w-4 text-destructive" />}
              DNSSEC
            </div>
            <p className="mt-2 text-sm">
              {m.data.dnssec
                ? `Signed. DNSKEY: ${m.data.dnskeyCount}, DS: ${m.data.dsCount}.`
                : "Not signed. DNS responses can be forged in transit — attackers on the path can redirect your domain."}
            </p>
          </ResultCard>
          <ResultCard tone={m.data.caa.length ? "good" : "warn"}>
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              {m.data.caa.length ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <AlertTriangle className="h-4 w-4 text-destructive" />}
              CAA records
            </div>
            {m.data.caa.length === 0 ? (
              <p className="mt-2 text-sm">No CAA records — any CA can issue certificates for this domain.</p>
            ) : (
              <ul className="mt-2 space-y-1 font-mono text-xs">
                {m.data.caa.map((c) => <li key={c}>{c}</li>)}
              </ul>
            )}
          </ResultCard>
        </div>
      )}
    </ToolShell>
  );
}