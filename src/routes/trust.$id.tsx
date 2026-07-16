import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck, ShieldAlert, Copy, Download, Radar, Code2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import {
  getPublicScanSummary,
  getPublicScanBySlug,
  type PublicScanSummary,
} from "@/lib/public-scans.functions";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const summaryQuery = (idOrSlug: string) =>
  queryOptions({
    queryKey: ["public-scan", idOrSlug],
    queryFn: (): Promise<PublicScanSummary | null> =>
      UUID_RE.test(idOrSlug)
        ? getPublicScanSummary({ data: { id: idOrSlug } })
        : getPublicScanBySlug({ data: { slug: idOrSlug.toLowerCase() } }),
  });

export const Route = createFileRoute("/trust/$id")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(summaryQuery(params.id)),
  head: ({ loaderData }) => {
    const d = loaderData as PublicScanSummary | null | undefined;
    const title = d
      ? `${d.passed ? "Secure" : "Scan report"} — ${d.host} · VibeSafely`
      : "Trust report — VibeSafely";
    const desc = d
      ? d.passed
        ? `${d.host} passed VibeSafely's ${d.type} scan with no critical or high issues.`
        : `VibeSafely scan of ${d.host}: ${d.counts.critical} critical, ${d.counts.high} high, ${d.counts.medium} medium, ${d.counts.low} low.`
      : "Independent security scan report by VibeSafely.";
    const slug = d?.slug ?? d?.id;
    const url = slug
      ? `https://vibesafely.lovable.app/trust/${slug}`
      : undefined;
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "article" },
        ...(url ? [{ property: "og:url", content: url }] : []),
      ],
      ...(url ? { links: [{ rel: "canonical", href: url }] } : {}),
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
  const [copied, setCopied] = useState<"link" | "html" | "markdown" | "react" | null>(null);

  if (!data) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main id="main-content" className="mx-auto max-w-2xl px-6 py-20 text-center">
          <h1 className="font-mono text-2xl font-semibold">Report not found</h1>
          <p className="mt-2 text-muted-foreground">This scan may have been deleted.</p>
        </main>
      </div>
    );
  }

  const pageUrl = typeof window !== "undefined" ? window.location.href : "";

  async function copy(text: string, kind: "link" | "html" | "markdown" | "react") {
    await navigator.clipboard.writeText(text);
    setCopied(kind);
    toast.success("Copied");
    setTimeout(() => setCopied(null), 1500);
  }

  // The badge only exists for slug-mapped scans. If the report is anonymous
  // (UUID-only), we suppress the embed panel — hotlinking a raw scan id is
  // brittle and we don't mint badges for it.
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://vibesafely.lovable.app";
  const slug = data.slug;
  const badgeUrl = slug ? `${origin}/api/public/badge/${slug}` : null;
  const trustUrl = slug ? `${origin}/trust/${slug}` : pageUrl;

  const embedHtml = badgeUrl
    ? `<a href="${trustUrl}" target="_blank" rel="noopener noreferrer">\n  <img src="${badgeUrl}.svg" alt="Secured by VibeSafely" width="196" height="28" />\n</a>`
    : "";
  const embedMarkdown = badgeUrl
    ? `[![Secured by VibeSafely](${badgeUrl}.svg)](${trustUrl})`
    : "";
  const embedReact = badgeUrl
    ? `<a href="${trustUrl}" target="_blank" rel="noopener noreferrer">\n  <img src="${badgeUrl}.svg" alt="Secured by VibeSafely" width={196} height={28} />\n</a>`
    : "";

  const passed = data.passed;
  const Icon = passed ? ShieldCheck : ShieldAlert;
  const gradeTone =
    data.grade === "A" || data.grade === "B"
      ? "text-primary"
      : data.grade === "C"
      ? "text-[var(--sev-medium)]"
      : data.grade
      ? "text-destructive"
      : "text-muted-foreground";

  return (
    <div className="min-h-screen bg-background">
      <style>{`@media print {
        @page { margin: 16mm; }
        .no-print { display: none !important; }
        body { background: white !important; color: black !important; }
      }`}</style>
      <div className="no-print"><Navbar /></div>
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-14">
        <div className="no-print mb-6 flex justify-end">
          <Button size="sm" variant="outline" onClick={() => window.print()} className="font-mono">
            <Download className="h-4 w-4" /> download pdf
          </Button>
        </div>
        <div className={`border bg-card ${passed ? "border-primary/40" : "border-border"}`}>
          <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              vibesafely · {data.type} scan
            </span>
            <span className={`font-mono text-[11px] uppercase tracking-[0.2em] ${passed ? "text-primary" : "text-destructive"}`}>
              {passed ? "passed" : "review"}
            </span>
          </div>
          <div className="flex items-start gap-5 p-7">
            <span className={`grid h-12 w-12 place-items-center border ${passed ? "border-primary/40 bg-primary/10 text-primary" : "border-destructive/40 bg-destructive/10 text-destructive"}`}>
              <Icon className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl tracking-tight break-all">{data.host}</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {data.status === "complete"
                  ? passed
                    ? "Passed with no critical or high-severity findings."
                    : `Completed with ${data.counts.critical} critical and ${data.counts.high} high-severity findings.`
                  : `Scan status: ${data.status}.`}
              </p>
              <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                scanned · {new Date(data.finished_at ?? data.created_at).toLocaleString()}
              </p>
              {data.slug && (
                <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                  vanity url · /trust/{data.slug}
                </p>
              )}
            </div>
            <div className="hidden sm:flex flex-col items-end gap-1 border-l border-border pl-6">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">grade</span>
              <span className={`font-display text-6xl leading-none ${gradeTone}`}>
                {data.grade ?? "—"}
              </span>
              <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                {data.score ?? "—"} <span className="opacity-60">/100</span>
              </span>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden border border-border bg-border sm:grid-cols-4">
          {([
            ["critical", data.counts.critical, "text-[var(--sev-critical)]"],
            ["high", data.counts.high, "text-[var(--sev-high)]"],
            ["medium", data.counts.medium, "text-[var(--sev-medium)]"],
            ["low", data.counts.low, "text-muted-foreground"],
          ] as const).map(([label, n, cls]) => (
            <div key={label} className="bg-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
              <p className={`mt-2 font-display text-4xl ${cls}`}>{n}</p>
            </div>
          ))}
        </div>

        {data.engines.length > 0 && (
          <section className="mt-8 border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-5 py-2.5">
              <Radar className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                scan coverage · {data.engines.length} engines
              </span>
            </div>
            <ul className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3">
              {data.engines.map((e) => (
                <li
                  key={e}
                  className="bg-card px-5 py-3 font-mono text-[12px] tracking-tight text-foreground"
                >
                  {e}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="no-print mt-10 border border-border bg-card">
          <div className="border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            share this report
          </div>
          <div className="p-6">
            <p className="text-sm text-muted-foreground">
              Anyone with this link can view the sanitized public report.
            </p>
            <div className="mt-4">
              <Button size="sm" variant="outline" onClick={() => copy(pageUrl, "link")} className="font-mono">
                <Copy className="h-4 w-4" /> {copied === "link" ? "copied" : "copy link"}
              </Button>
            </div>
          </div>
        </section>

        {badgeUrl && (
          <section className="no-print mt-6 border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-5 py-2.5">
              <Code2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                embed the trust badge
              </span>
            </div>
            <div className="space-y-6 p-6">
              <div>
                <p className="text-sm text-muted-foreground">
                  Show customers you take security seriously. Paste the snippet into your site footer.
                </p>
                <div className="mt-4 flex items-center gap-4 rounded border border-border bg-background p-4">
                  <img
                    src={`${badgeUrl}.svg`}
                    alt="Secured by VibeSafely"
                    width={196}
                    height={28}
                  />
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                    live preview
                  </span>
                </div>
              </div>

              <EmbedSnippet
                label="html"
                code={embedHtml}
                copied={copied === "html"}
                onCopy={() => copy(embedHtml, "html")}
              />
              <EmbedSnippet
                label="markdown"
                code={embedMarkdown}
                copied={copied === "markdown"}
                onCopy={() => copy(embedMarkdown, "markdown")}
              />
              <EmbedSnippet
                label="react / jsx"
                code={embedReact}
                copied={copied === "react"}
                onCopy={() => copy(embedReact, "react")}
              />
            </div>
          </section>
        )}

        <p className="mt-12 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          want your own scan? <Link to="/" className="text-primary hover:underline">vibesafely.app</Link>
        </p>
      </main>
    </div>
  );
}

function EmbedSnippet({
  label,
  code,
  copied,
  onCopy,
}: {
  label: string;
  code: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          {label}
        </span>
        <button
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:text-primary"
        >
          <Copy className="h-3 w-3" /> {copied ? "copied" : "copy"}
        </button>
      </div>
      <pre className="overflow-x-auto whitespace-pre-wrap border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-foreground">
        {code}
      </pre>
    </div>
  );
}