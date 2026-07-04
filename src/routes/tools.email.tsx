import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { emailDns } from "@/lib/tools.functions";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";

export const Route = createFileRoute("/tools/email")({
  head: () => ({
    meta: [
      { title: "Email Security Checker — Free Security Tools · VibeSafely" },
      { name: "description", content: "Check SPF, DMARC, and MX records for any domain. Protect against email spoofing and phishing." },
    ],
  }),
  component: EmailTool,
});

function EmailTool() {
  const fn = useServerFn(emailDns);
  const [domain, setDomain] = useState("");
  const m = useMutation({ mutationFn: (d: string) => fn({ data: { domain: d } }) });

  return (
    <ToolShell
      eyebrow="tool · 06"
      title="Email Security Checker"
      description="Check SPF, DMARC, and MX records for any domain. Weak or missing records let attackers spoof your email."
    >
      <form onSubmit={(e) => { e.preventDefault(); m.mutate(domain); }} className="flex flex-wrap gap-3">
        <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.com" className="min-w-[220px] flex-1" required />
        <Button type="submit" disabled={m.isPending || !domain} className="font-mono">
          {m.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "check"}
        </Button>
      </form>

      {m.error && <ResultCard tone="bad"><div className="mt-4 text-sm">{(m.error as Error).message}</div></ResultCard>}

      {m.data && (
        <div className="mt-6 space-y-4">
          <Row
            label="SPF"
            value={m.data.spf}
            good="SPF record found."
            bad="No SPF record — anyone can send email as this domain."
          />
          <Row
            label="DMARC"
            value={m.data.dmarc}
            good="DMARC record found."
            bad="No DMARC record — spoofing has no enforcement policy."
            warn={m.data.dmarc && !/p=(reject|quarantine)/i.test(m.data.dmarc) ? "DMARC policy is p=none (monitor only). Consider quarantine or reject." : null}
          />
          <ResultCard tone={m.data.mx.length ? "good" : "warn"}>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">MX records</div>
            {m.data.mx.length === 0 ? (
              <p className="mt-2 text-sm">No MX records — this domain cannot receive email.</p>
            ) : (
              <ul className="mt-2 space-y-1 font-mono text-xs">
                {m.data.mx.map((mx) => <li key={mx}>{mx}</li>)}
              </ul>
            )}
          </ResultCard>
        </div>
      )}
    </ToolShell>
  );
}

function Row({ label, value, good, bad, warn }: { label: string; value: string | null; good: string; bad: string; warn?: string | null }) {
  const tone = value ? (warn ? "warn" : "good") : "bad";
  return (
    <ResultCard tone={tone}>
      <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
        {tone === "good" ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <AlertTriangle className="h-4 w-4 text-destructive" />}
        {label}
      </div>
      <div className="mt-2 text-sm">{value ? warn ?? good : bad}</div>
      {value && <pre className="mt-2 overflow-x-auto rounded-sm bg-background/50 p-3 font-mono text-xs">{value}</pre>}
    </ResultCard>
  );
}