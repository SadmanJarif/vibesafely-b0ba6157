import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Share2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

const severityClasses: Record<string, string> = {
  critical: "bg-destructive text-destructive-foreground",
  high: "bg-destructive/80 text-destructive-foreground",
  medium: "bg-primary/30 text-primary",
  low: "bg-muted text-muted-foreground",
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
        <Link to="/dashboard" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>

        {isLoading || !scan ? (
          <p className="mt-10 text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <h1 className="font-mono text-2xl font-semibold tracking-tight break-all">{scan.url}</h1>
              <Badge variant="outline">{scan.type}</Badge>
              <Badge>{scan.status}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Started {new Date(scan.created_at).toLocaleString()}
            </p>

            {scan.status === "complete" && (
              <div className="mt-4">
                <Button asChild size="sm" variant="outline">
                  <Link to="/trust/$id" params={{ id: scan.id }} target="_blank">
                    <Share2 className="h-4 w-4" /> Public trust page & badge
                  </Link>
                </Button>
              </div>
            )}

            {scan.error && (
              <div className="mt-6 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
                {scan.error}
              </div>
            )}

            {scan.status === "complete" && scan.results ? (
              <FindingList results={scan.results} />
            ) : scan.status === "pending" || scan.status === "running" ? (
              <p className="mt-10 text-muted-foreground">Scan in progress… this page auto-refreshes.</p>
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
      <div className="mt-8 rounded-2xl border border-accent/40 bg-accent/10 p-6">
        <h2 className="font-mono text-lg font-semibold text-accent">No issues detected</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Run a Deep Scan for more thorough coverage including authenticated flows and forms.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-4">
      {findings.map((f, i) => (
        <div key={f.id ?? i} className="rounded-xl border border-border/60 bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-mono text-base font-semibold">{f.title}</h3>
            {f.severity && (
              <span className={`rounded-full px-2.5 py-1 font-mono text-xs ${severityClasses[String(f.severity)] ?? "bg-muted text-muted-foreground"}`}>
                {f.severity}
              </span>
            )}
          </div>
          {f.description && <p className="mt-2 text-sm text-muted-foreground">{f.description}</p>}
          {f.fix_prompt && (
            <div className="mt-3 rounded-md border border-border/60 bg-background p-3">
              <p className="font-mono text-xs uppercase text-muted-foreground">Fix prompt</p>
              <pre className="mt-2 whitespace-pre-wrap text-xs text-foreground">{f.fix_prompt}</pre>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}