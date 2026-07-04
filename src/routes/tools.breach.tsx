import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { breachEmail } from "@/lib/tools.functions";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";

export const Route = createFileRoute("/tools/breach")({
  head: () => ({
    meta: [
      { title: "Data Breach Checker — Free Security Tools · VibeSafely" },
      { name: "description", content: "Check if your email has been exposed in a public data breach. Powered by XposedOrNot." },
    ],
  }),
  component: BreachTool,
});

function BreachTool() {
  const fn = useServerFn(breachEmail);
  const [email, setEmail] = useState("");
  const m = useMutation({ mutationFn: (e: string) => fn({ data: { email: e } }) });

  return (
    <ToolShell
      eyebrow="tool · 08"
      title="Data Breach Checker"
      description="We query the free XposedOrNot API to see if this email appears in any indexed public breach. We do not store the address."
    >
      <form onSubmit={(e) => { e.preventDefault(); m.mutate(email); }} className="flex flex-wrap gap-3">
        <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="you@example.com" className="min-w-[220px] flex-1" required />
        <Button type="submit" disabled={m.isPending || !email} className="font-mono">
          {m.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "check"}
        </Button>
      </form>

      {m.error && <ResultCard tone="bad"><div className="mt-4 text-sm">{(m.error as Error).message}</div></ResultCard>}

      {m.data && (
        <div className="mt-6">
          <ResultCard tone={m.data.breached ? "bad" : "good"}>
            <div className="flex items-start gap-2">
              {m.data.breached ? <AlertTriangle className="mt-0.5 h-5 w-5 text-destructive" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 text-primary" />}
              <div>
                <div className="font-display text-2xl leading-tight">
                  {m.data.breached ? `Found in ${m.data.sources.length} breach${m.data.sources.length === 1 ? "" : "es"}` : "No known breaches"}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {m.data.breached
                    ? "Rotate the password everywhere you used it and enable MFA."
                    : "This email doesn't appear in the XposedOrNot corpus. Absence of evidence ≠ evidence of absence."}
                </p>
                {m.data.sources.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {m.data.sources.map((s) => (
                      <span key={s} className="rounded-sm border border-destructive/40 bg-destructive/10 px-2 py-1 font-mono text-xs text-foreground">{s}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </ResultCard>
        </div>
      )}
    </ToolShell>
  );
}