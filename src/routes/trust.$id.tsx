import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck, ShieldAlert, ExternalLink, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import { getPublicScanSummary } from "@/lib/public-scans.functions";

const summaryQuery = (id: string) =>
  queryOptions({
    queryKey: ["public-scan", id],
    queryFn: () => getPublicScanSummary({ data: { id } }),
  });

export const Route = createFileRoute("/trust/$id")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(summaryQuery(params.id)),
  head: ({ loaderData }) => {
    const d = loaderData as Awaited<ReturnType<typeof getPublicScanSummary>> | undefined;
    const title = d
      ? `${d.passed ? "Secure" : "Scan report"} — ${d.host} · VibeSafely`
      : "Trust report — VibeSafely";
    const desc = d
      ? d.passed
        ? `${d.host} passed VibeSafely's ${d.type} scan with no critical or high issues.`
        : `VibeSafely scan of ${d.host}: ${d.counts.critical} critical, ${d.counts.high} high, ${d.counts.medium} medium, ${d.counts.low} low.`
      : "Independent security scan report by VibeSafely.";
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
      ],
    };
  },
  component: TrustPage,
  errorComponent: ({ error }) => (
    <div className="p-10 text-center text-muted-foreground">{String(error?.message ?? error)}</div>
  ),
  notFoundComponent: () => <div className="p-10 text-center">Report not found.</div>,
});

function TrustPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(summaryQuery(id));
  const [copied, setCopied] = useState<"badge" | "link" | null>(null);

  if (!data) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="mx-auto max-w-2xl px-6 py-20 text-center">
          <h1 className="font-mono text-2xl font-semibold">Report not found</h1>
          <p className="mt-2 text-muted-foreground">This scan may have been deleted.</p>
        </main>
      </div>
    );
  }

  const badgeUrl = typeof window !== "undefined"
    ? `${window.location.origin}/api/public/badge/${data.id}.svg`
    : `/api/public/badge/${data.id}.svg`;
  const pageUrl = typeof window !== "undefined" ? window.location.href : "";
  const embed = `<a href="${pageUrl}"><img src="${badgeUrl}" alt="VibeSafely scan ${data.passed ? "passed" : "report"}" height="28" /></a>`;

  async function copy(text: string, kind: "badge" | "link") {
    await navigator.clipboard.writeText(text);
    setCopied(kind);
    toast.success("Copied");
    setTimeout(() => setCopied(null), 1500);
  }

  const passed = data.passed;
  const Icon = passed ? ShieldCheck : ShieldAlert;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className={`rounded-2xl border p-8 ${passed ? "border-accent/40 bg-accent/5" : "border-border/60 bg-card"}`}>
          <div className="flex items-start gap-4">
            <span className={`inline-flex h-12 w-12 items-center justify-center rounded-xl ${passed ? "bg-accent/20 text-accent" : "bg-destructive/20 text-destructive"}`}>
              <Icon className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                VibeSafely · {data.type} scan
              </p>
              <h1 className="mt-1 font-mono text-2xl font-semibold tracking-tight break-all">
                {data.host}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {data.status === "complete"
                  ? passed
                    ? "Passed with no critical or high-severity findings."
                    : `Completed with ${data.counts.critical} critical and ${data.counts.high} high-severity findings.`
                  : `Scan status: ${data.status}.`}
              </p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                Scanned {new Date(data.finished_at ?? data.created_at).toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-4">
          {([
            ["critical", data.counts.critical, "text-destructive"],
            ["high", data.counts.high, "text-destructive/80"],
            ["medium", data.counts.medium, "text-primary"],
            ["low", data.counts.low, "text-muted-foreground"],
          ] as const).map(([label, n, cls]) => (
            <div key={label} className="rounded-xl border border-border/60 bg-card p-4">
              <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
              <p className={`mt-1 font-mono text-3xl font-semibold ${cls}`}>{n}</p>
            </div>
          ))}
        </div>

        <section className="mt-10 rounded-2xl border border-border/60 bg-card p-6">
          <h2 className="font-mono text-lg font-semibold">Embed this badge</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add a VibeSafely badge to your site, footer, or README to signal you scan for vulnerabilities.
          </p>
          <div className="mt-4 flex items-center gap-3 rounded-lg border border-border/60 bg-background p-4">
            <img src={badgeUrl} alt="VibeSafely badge" height={28} className="h-7" />
            <span className="font-mono text-xs text-muted-foreground">live preview</span>
          </div>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-border/60 bg-background p-4 text-xs">
{embed}
          </pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => copy(embed, "badge")}>
              <Copy className="h-4 w-4" /> {copied === "badge" ? "Copied" : "Copy embed"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => copy(pageUrl, "link")}>
              <Copy className="h-4 w-4" /> {copied === "link" ? "Copied" : "Copy link"}
            </Button>
            <Button asChild size="sm" variant="ghost">
              <a href={badgeUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" /> SVG
              </a>
            </Button>
          </div>
        </section>

        <p className="mt-10 text-center font-mono text-xs text-muted-foreground">
          Want your own scan?{" "}
          <Link to="/" className="text-primary hover:underline">vibesafely.app</Link>
        </p>
      </main>
    </div>
  );
}