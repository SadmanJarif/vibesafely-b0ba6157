import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ToolShell, ResultCard, KV } from "@/components/ToolShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { corsTest } from "@/lib/tools.functions";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";

export const Route = createFileRoute("/tools/cors")({
  head: () => ({
    meta: [
      { title: "CORS Tester — Free Security Tools · VibeSafely" },
      { name: "description", content: "Test any URL for CORS misconfigurations. Detects Origin reflection, null-origin acceptance, and preflight issues." },
    ],
  }),
  component: CorsTool,
});

function verdict(r: Awaited<ReturnType<typeof corsTest>>): { tone: "good" | "warn" | "bad"; issues: string[] } {
  const issues: string[] = [];
  for (const a of r.attempts) {
    if (a.acao === "*") issues.push(`Wildcard ACAO on origin "${a.origin}".`);
    if (a.acao === a.origin && a.origin !== "null") issues.push(`Origin reflection: server echoed "${a.origin}" back.`);
    if (a.origin === "null" && (a.acao === "null" || a.acao === "*")) issues.push(`Accepts null origin (sandboxed iframes, file://).`);
    if (a.acao && a.acac === "true" && (a.acao === "*" || a.acao === a.origin)) {
      issues.push(`Credentials allowed with permissive origin — cross-site data theft possible.`);
    }
  }
  const tone: "good" | "warn" | "bad" = issues.some((i) => /credentials/i.test(i)) ? "bad" : issues.length ? "warn" : "good";
  return { tone, issues };
}

function CorsTool() {
  const fn = useServerFn(corsTest);
  const [url, setUrl] = useState("");
  const [origin, setOrigin] = useState("https://evil.example.com");
  const m = useMutation({ mutationFn: (d: { url: string; origin: string }) => fn({ data: d }) });

  return (
    <ToolShell
      eyebrow="tool · 02"
      title="CORS Tester"
      description="We probe your endpoint with a spoofed Origin header from our server and inspect the CORS response headers. Reflection or wildcard + credentials is dangerous."
    >
      <form
        onSubmit={(e) => { e.preventDefault(); m.mutate({ url, origin }); }}
        className="grid gap-3 sm:grid-cols-[1fr_auto]"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.example.com/me" required />
          <Input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Origin to test" />
        </div>
        <Button type="submit" disabled={m.isPending || !url} className="font-mono">
          {m.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "test"}
        </Button>
      </form>

      {m.error && <ResultCard tone="bad"><div className="text-sm">{(m.error as Error).message}</div></ResultCard>}

      {m.data && (() => {
        const v = verdict(m.data);
        return (
          <div className="mt-6 space-y-4">
            <ResultCard tone={v.tone}>
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                {v.tone === "good" ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <AlertTriangle className="h-4 w-4 text-destructive" />}
                Verdict
              </div>
              {v.issues.length === 0 ? (
                <p className="mt-2 text-sm">No obvious CORS misconfiguration detected on GET.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm">{v.issues.map((i) => <li key={i}>• {i}</li>)}</ul>
              )}
            </ResultCard>

            {m.data.attempts.map((a, i) => (
              <ResultCard key={i}>
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Origin: {a.origin}</div>
                <div className="mt-2">
                  <KV k="status" v={a.status} />
                  <KV k="access-control-allow-origin" v={a.acao ?? "—"} />
                  <KV k="access-control-allow-credentials" v={a.acac ?? "—"} />
                </div>
              </ResultCard>
            ))}

            {m.data.preflight && (
              <ResultCard>
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Preflight (OPTIONS)</div>
                <div className="mt-2">
                  <KV k="status" v={m.data.preflight.status} />
                  <KV k="allow-origin" v={m.data.preflight.acao ?? "—"} />
                  <KV k="allow-methods" v={m.data.preflight.acam ?? "—"} />
                  <KV k="allow-headers" v={m.data.preflight.acah ?? "—"} />
                </div>
              </ResultCard>
            )}
          </div>
        );
      })()}
    </ToolShell>
  );
}