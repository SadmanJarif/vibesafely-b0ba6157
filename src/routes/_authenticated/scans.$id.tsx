import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Share2, Copy, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { SeverityPill } from "@/components/SeverityPill";
import { StatusDot } from "@/components/StatusDot";
import { getScan } from "@/lib/scans.functions";

export const Route = createFileRoute("/_authenticated/scans/$id")({
  head: () => ({ meta: [{ title: "Scan — VibeSafely" }] }),
  component: ScanDetail,
  errorComponent: ({ error }) => <div className="p-10 text-center">Error: {String(error?.message ?? error)}</div>,
  notFoundComponent: () => <div className="p-10 text-center">Scan not found</div>,
});

type Finding = {
  id?: string;
  title: string;
  severity?: "low" | "medium" | "high" | "critical" | string;
  description?: string;
  fix_prompt?: string;
};

function ScanDetail() {
  const { id } = Route.useParams();
  const getFn = useServerFn(getScan);

  const { data: scan, isLoading } = useQuery({
    queryKey: ["scan", id],
    queryFn: () => getFn({ data: { id } }),
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "pending" || s === "running" ? 3000 : false;
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-4xl px-6 py-10">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 font-mono text-[12px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> back to workspace
        </Link>

        {isLoading || !scan ? (
          <p className="mt-10 font-mono text-sm text-muted-foreground">loading…</p>
        ) : (
          <>
            <div className="mt-6 border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                  scan · {scan.type}
                </span>
                <StatusDot status={scan.status} />
              </div>
              <div className="p-6">
                <h1 className="font-display text-3xl tracking-tight break-all">{scan.url}</h1>
                <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                  started · {new Date(scan.created_at).toLocaleString()}
                </p>
                {scan.status === "complete" && (
                  <div className="mt-5">
                    <Button asChild size="sm" variant="outline" className="font-mono">
                      <Link to="/trust/$id" params={{ id: scan.id }} target="_blank">
                        <Share2 className="h-4 w-4" /> public trust page
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {scan.error && (
              <div className="mt-6 border border-destructive/50 bg-destructive/10 p-4 font-mono text-sm text-destructive">
                ! {scan.error}
              </div>
            )}

            {scan.status === "complete" && scan.results ? (
              <FindingList results={scan.results} />
            ) : scan.status === "pending" || scan.status === "running" ? (
              <div className="mt-10 border border-dashed border-border p-10 text-center">
                <div className="font-mono text-sm text-primary">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-primary align-middle" /> scan in progress…
                </div>
                <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">this page auto-refreshes</p>
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}

function FindingList({ results }: { results: any }) {
  const findings: Finding[] = Array.isArray(results?.findings) ? results.findings : [];
  if (findings.length === 0) {
    return (
      <div className="mt-8 border border-primary/40 bg-primary/5 p-8">
        <CheckCircle2 className="h-6 w-6 text-primary" />
        <h2 className="mt-4 font-display text-3xl tracking-tight">No issues detected.</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Run a Deep Scan for more thorough coverage including authenticated flows and forms.
        </p>
      </div>
    );
  }

  const order = ["critical", "high", "medium", "low", "info"] as const;
  const sorted = [...findings].sort(
    (a, b) => order.indexOf((a.severity ?? "info") as any) - order.indexOf((b.severity ?? "info") as any),
  );
  const counts = order.reduce<Record<string, number>>((acc, k) => {
    acc[k] = findings.filter((f) => (f.severity ?? "info") === k).length;
    return acc;
  }, {});

  return (
    <div className="mt-10">
      {/* summary */}
      <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border md:grid-cols-5">
        {order.map((k) => (
          <div key={k} className="bg-card p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{k}</div>
            <div className="mt-1 font-display text-3xl">{counts[k] ?? 0}</div>
          </div>
        ))}
      </div>

      <div className="mt-8 space-y-3">
        {sorted.map((f, i) => (
          <FindingCard key={f.id ?? i} f={f} />
        ))}
      </div>
    </div>
  );
}

function FindingCard({ f }: { f: Finding }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (!f.fix_prompt) return;
    await navigator.clipboard.writeText(f.fix_prompt);
    setCopied(true);
    toast.success("Fix prompt copied");
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <div className="border border-border bg-card">
      <div className="flex items-start justify-between gap-3 border-b border-border p-5">
        <div>
          <SeverityPill severity={f.severity} />
          <h3 className="mt-3 font-display text-xl tracking-tight">{f.title}</h3>
          {f.description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.description}</p>}
        </div>
      </div>
      {f.fix_prompt && (
        <div className="p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">fix prompt</span>
            <button
              onClick={copy}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground hover:text-primary"
            >
              <Copy className="h-3 w-3" /> {copied ? "copied" : "copy"}
            </button>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap border border-border bg-background p-4 font-mono text-[12px] leading-relaxed">{f.fix_prompt}</pre>
        </div>
      )}
    </div>
  );
}