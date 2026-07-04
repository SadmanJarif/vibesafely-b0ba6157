import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ToolShell, ResultCard, KV } from "@/components/ToolShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { sslCheck } from "@/lib/tools.functions";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/tools/ssl")({
  head: () => ({
    meta: [
      { title: "SSL Certificate Checker — Free Security Tools · VibeSafely" },
      { name: "description", content: "Check SSL certificate validity, expiry date, and TLS configuration. Get an instant security grade." },
    ],
  }),
  component: SslTool,
});

function grade(days: number | null, valid: boolean): { g: string; tone: "good" | "warn" | "bad" } {
  if (!valid) return { g: "F", tone: "bad" };
  if (days == null) return { g: "B", tone: "warn" };
  if (days < 0) return { g: "F", tone: "bad" };
  if (days < 7) return { g: "D", tone: "bad" };
  if (days < 30) return { g: "C", tone: "warn" };
  if (days < 60) return { g: "B", tone: "warn" };
  return { g: "A", tone: "good" };
}

function SslTool() {
  const fn = useServerFn(sslCheck);
  const [host, setHost] = useState("");
  const m = useMutation({ mutationFn: (h: string) => fn({ data: { host: h } }) });

  return (
    <ToolShell
      eyebrow="tool · 05"
      title="SSL Certificate Checker"
      description="Enter a domain to inspect its certificate: issuer, validity window, days remaining, and Subject Alternative Names."
    >
      <form onSubmit={(e) => { e.preventDefault(); m.mutate(host); }} className="flex flex-wrap gap-3">
        <Input value={host} onChange={(e) => setHost(e.target.value)} placeholder="example.com" className="min-w-[220px] flex-1" required />
        <Button type="submit" disabled={m.isPending || !host} className="font-mono">
          {m.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "check certificate"}
        </Button>
      </form>

      {m.error && <ResultCard tone="bad"><div className="mt-4 text-sm">{(m.error as Error).message}</div></ResultCard>}

      {m.data && (() => {
        const g = grade(m.data.daysLeft, m.data.valid);
        return (
          <div className="mt-6 space-y-4">
            <ResultCard tone={g.tone}>
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 place-items-center rounded-md border border-primary/60 bg-primary/10 font-display text-4xl font-bold text-primary">{g.g}</div>
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Certificate for {m.data.host}</div>
                  <div className="text-sm">{m.data.valid ? "Valid" : "Invalid"} · {m.data.daysLeft != null ? `${m.data.daysLeft} days remaining` : "expiry unknown"}</div>
                </div>
              </div>
            </ResultCard>
            <ResultCard>
              <KV k="issuer" v={m.data.issuer ?? "—"} />
              <KV k="subject" v={m.data.subject ?? "—"} />
              <KV k="valid from" v={m.data.validFrom ?? "—"} />
              <KV k="valid to" v={m.data.validTo ?? "—"} />
              <KV k="days left" v={m.data.daysLeft ?? "—"} />
            </ResultCard>
            {m.data.sans.length > 0 && (
              <ResultCard>
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Subject alternative names</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.data.sans.map((s) => <span key={s} className="rounded-sm border border-border bg-background/50 px-2 py-1 font-mono text-xs">{s}</span>)}
                </div>
              </ResultCard>
            )}
          </div>
        );
      })()}
    </ToolShell>
  );
}