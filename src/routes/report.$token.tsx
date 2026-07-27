import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ShieldCheck, ShieldAlert, ExternalLink, Clock } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { getSharedReport } from "@/lib/scan-shares.functions";
import { isDomainBlocked, BLOCKED_SCAN_VIEW_MESSAGE } from "@/lib/blocklist";

const searchSchema = z.object({ sig: z.string().min(8).max(128).optional() });

const reportQuery = (token: string, sig: string) =>
  queryOptions({
    queryKey: ["shared-report", token, sig],
    queryFn: () => getSharedReport({ data: { token, sig } }),
  });

export const Route = createFileRoute("/report/$token")({
  validateSearch: (s) => searchSchema.parse(s),
  loaderDeps: ({ search: { sig } }) => ({ sig: sig ?? "" }),
  loader: ({ context, params, deps }) => {
    if (!deps.sig) return null;
    return context.queryClient.ensureQueryData(reportQuery(params.token, deps.sig));
  },
  head: ({ params }) => {
    const url = `https://vibesafely.lovable.app/report/${params.token}`;
    const title = "Private security report — VibeSafely";
    const desc = "View a time-limited, privately shared VibeSafely security scan report with findings, severity, and copy-paste fixes.";
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "robots", content: "noindex,nofollow" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: SharedReportPage,
  errorComponent: ({ error }) => (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="font-mono text-2xl font-semibold">Link unavailable</h1>
        <p className="mt-2 text-muted-foreground">{String(error?.message ?? error)}</p>
      </main>
    </div>
  ),
});

function SharedReportPage() {
  const { token } = Route.useParams();
  const { sig } = Route.useSearch();

  if (!sig) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main id="main-content" className="mx-auto max-w-2xl px-6 py-20 text-center">
          <h1 className="font-mono text-2xl font-semibold">Missing signature</h1>
          <p className="mt-2 text-muted-foreground">
            This share link is incomplete. Ask the sender for the full URL.
          </p>
        </main>
      </div>
    );
  }

  const { data } = useSuspenseQuery(reportQuery(token, sig));
  if (!data) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="mx-auto max-w-2xl px-6 py-20 text-center">
          <h1 className="font-mono text-2xl font-semibold">Report unavailable</h1>
        </main>
      </div>
    );
  }

  const { scan, share } = data;

  if (isDomainBlocked(String(scan.host ?? ""))) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="mx-auto max-w-2xl px-6 py-24 text-center">
          <h1 className="font-display text-3xl tracking-tight">
            This scan cannot be displayed
          </h1>
          <p className="mx-auto mt-4 max-w-xl font-mono text-[13px] leading-relaxed text-muted-foreground">
            {BLOCKED_SCAN_VIEW_MESSAGE}
          </p>
        </main>
      </div>
    );
  }

  const findings = Array.isArray((scan.results as { findings?: unknown[] })?.findings)
    ? ((scan.results as { findings: Array<Record<string, unknown>> }).findings)
    : [];
  const passed =
    scan.status === "complete" &&
    !findings.some((f) => f.severity === "critical" || f.severity === "high");
  const Icon = passed ? ShieldCheck : ShieldAlert;
  const expires = new Date(share.expires_at);
  const daysLeft = Math.max(0, Math.round((expires.getTime() - Date.now()) / 86400000));

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-6 flex items-center gap-2 border border-[var(--sev-medium)]/40 bg-[var(--sev-medium)]/10 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--sev-medium)]">
          <Clock className="h-3.5 w-3.5" aria-hidden />
          <span>
            private share · full report · expires {expires.toLocaleDateString()} ({daysLeft} day{daysLeft === 1 ? "" : "s"} left)
          </span>
        </div>

        <div className={`border bg-card ${passed ? "border-primary/40" : "border-border"}`}>
          <div className="flex items-start gap-5 p-7">
            <span
              className={`grid h-12 w-12 place-items-center border ${passed ? "border-primary/40 bg-primary/10 text-primary" : "border-destructive/40 bg-destructive/10 text-destructive"}`}
            >
              <Icon className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl tracking-tight break-all">{scan.host}</h1>
              <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                {scan.type} · {scan.status} · grade {scan.grade ?? "—"} · score {scan.score ?? "—"}/100
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                scanned {new Date(scan.finished_at ?? scan.created_at).toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <section className="mt-8 border border-border bg-card">
          <div className="border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            findings · {findings.length}
          </div>
          {findings.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No findings recorded.</p>
          ) : (
            <ul className="divide-y divide-border">
              {findings.map((f, i) => (
                <li key={i} className="p-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="font-display text-base tracking-tight">
                      {String(f.title ?? f.rule_id ?? "Finding")}
                    </h3>
                    <span
                      className={`font-mono text-[10px] uppercase tracking-[0.2em] ${
                        f.severity === "critical"
                          ? "text-[var(--sev-critical)]"
                          : f.severity === "high"
                          ? "text-[var(--sev-high)]"
                          : f.severity === "medium"
                          ? "text-[var(--sev-medium)]"
                          : "text-muted-foreground"
                      }`}
                    >
                      {String(f.severity ?? "info")}
                    </span>
                  </div>
                  {typeof f.description === "string" && (
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.description}</p>
                  )}
                  {typeof f.remediation === "string" && (
                    <p className="mt-3 border-l-2 border-primary/40 bg-primary/5 px-3 py-2 font-mono text-[12px] leading-relaxed">
                      {f.remediation}
                    </p>
                  )}
                  {f.evidence != null && (
                    <details className="mt-3">
                      <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                        evidence
                      </summary>
                      <pre className="mt-2 overflow-x-auto border border-border bg-background p-3 font-mono text-[11px]">
                        {typeof f.evidence === "string" ? f.evidence : JSON.stringify(f.evidence, null, 2)}
                      </pre>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-10 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          <ExternalLink className="inline h-3 w-3" /> report by{" "}
          <Link to="/" className="text-primary hover:underline">
            vibesafely
          </Link>
        </p>
      </main>
    </div>
  );
}