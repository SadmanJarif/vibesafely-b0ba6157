import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ToolShell, ResultCard, KV } from "@/components/ToolShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { securityTxt } from "@/lib/tools.functions";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";

export const Route = createFileRoute("/tools/security-txt")({
  head: () => ({
    meta: [
      { title: "security.txt Validator — Free Security Tools · VibeSafely" },
      { name: "description", content: "Check whether a site publishes a valid security.txt for responsible vulnerability disclosure." },
    ],
  }),
  component: SecTxtTool,
});

function SecTxtTool() {
  const fn = useServerFn(securityTxt);
  const [host, setHost] = useState("");
  const m = useMutation({ mutationFn: (h: string) => fn({ data: { host: h } }) });

  return (
    <ToolShell
      eyebrow="tool · 10"
      title="security.txt Validator"
      description="Check if a website exposes a valid /.well-known/security.txt so researchers know where to report vulnerabilities."
    >
      <form onSubmit={(e) => { e.preventDefault(); m.mutate(host); }} className="flex flex-wrap gap-3">
        <Input value={host} onChange={(e) => setHost(e.target.value)} placeholder="example.com" className="min-w-[220px] flex-1" required />
        <Button type="submit" disabled={m.isPending || !host} className="font-mono">
          {m.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "check"}
        </Button>
      </form>

      {m.error && <ResultCard tone="bad"><div className="mt-4 text-sm">{(m.error as Error).message}</div></ResultCard>}

      {m.data && (
        <div className="mt-6 space-y-4">
          <ResultCard tone={m.data.found && m.data.hasContact && !m.data.expired ? "good" : m.data.found ? "warn" : "bad"}>
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              {m.data.found ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <AlertTriangle className="h-4 w-4 text-destructive" />}
              {m.data.found ? "security.txt found" : "not found"}
            </div>
            {m.data.found ? (
              <div className="mt-2">
                <KV k="location" v={<span className="font-mono text-xs">{m.data.url}</span>} />
                <KV k="contact present" v={m.data.hasContact ? "yes" : "no"} />
                <KV k="expires present" v={m.data.hasExpires ? "yes" : "no"} />
                <KV k="expired" v={m.data.expired == null ? "—" : m.data.expired ? "yes" : "no"} />
              </div>
            ) : (
              <p className="mt-2 text-sm">No file at /.well-known/security.txt or /security.txt. Publish one so researchers can reach you.</p>
            )}
          </ResultCard>

          {m.data.found && m.data.text && (
            <ResultCard>
              <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Contents</div>
              <pre className="mt-2 overflow-x-auto rounded-sm bg-background/50 p-3 font-mono text-xs">{m.data.text}</pre>
            </ResultCard>
          )}
        </div>
      )}
    </ToolShell>
  );
}