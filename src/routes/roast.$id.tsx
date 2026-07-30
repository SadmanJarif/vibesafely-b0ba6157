import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowRight, Lock, Share2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { GradeStamp, type Grade } from "@/components/roast/GradeStamp";
import { Button } from "@/components/ui/button";
import { getRoast } from "@/lib/roast.functions";
import type { RoastBreakdown } from "@/lib/roast.server";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/roast/$id")({
  loader: async ({ params }) => {
    const roast = await getRoast({ data: { id: params.id } });
    if (!roast) throw notFound();
    return roast;
  },
  head: ({ loaderData }) => {
    const host = loaderData?.host ?? "your app";
    const title = `${host} scored ${loaderData?.grade ?? "?"} — VibeSafely roast`;
    const description = loaderData?.verdict ?? "A free security roast of a vibe-coded app.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: RoastDetail,
});

const SEVERITY_ORDER = ["critical", "high", "medium", "low"] as const;

const SEVERITY_TONE: Record<string, string> = {
  critical: "border-destructive/50 bg-destructive/10 text-destructive",
  high: "border-orange-500/40 bg-orange-500/10 text-orange-400",
  medium: "border-yellow-500/40 bg-yellow-500/10 text-yellow-400",
  low: "border-border/60 bg-muted/30 text-muted-foreground",
};

function BreakdownSection({ breakdown }: { breakdown: RoastBreakdown }) {
  const max = Math.max(1, ...breakdown.deductions.map((d) => d.points));
  return (
    <section className="mt-6 rounded-2xl border border-border/70 bg-card/60 p-6 backdrop-blur">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        Why this grade
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-foreground">{breakdown.reason}</p>
      <p className="mt-2 font-mono text-xs text-muted-foreground">
        100 − {breakdown.total_deduction} = {breakdown.score} · band {breakdown.band}
      </p>

      {breakdown.deductions.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Where the points went
          </h3>
          <ul className="mt-3 space-y-3">
            {breakdown.deductions.map((d) => (
              <li key={d.label}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="capitalize text-foreground">{d.label}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    −{d.points} pts · {d.count} signal{d.count === 1 ? "" : "s"}
                    {d.capped ? " · capped" : ""}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted/40">
                  <div
                    className="h-full rounded-full bg-primary/70"
                    style={{ width: `${Math.round((d.points / max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {breakdown.signals.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Key signals from the scan
          </h3>
          <ul className="mt-3 space-y-2">
            {breakdown.signals.map((s) => (
              <li
                key={`${s.severity}-${s.title}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-card/40 px-3 py-2"
              >
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide",
                    SEVERITY_TONE[s.severity] ?? SEVERITY_TONE.low,
                  )}
                >
                  {s.severity}
                </span>
                <span className="text-sm text-foreground">{s.title}</span>
                <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                  {s.category}
                </span>
              </li>
            ))}
          </ul>
          {breakdown.hidden_signals > 0 && (
            <p className="mt-3 flex items-center gap-2 font-mono text-xs text-muted-foreground">
              <Lock className="h-3 w-3" aria-hidden />
              {breakdown.hidden_signals} more signal{breakdown.hidden_signals === 1 ? "" : "s"} in
              the full report
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function RoastDetail() {
  const roast = Route.useLoaderData();
  const counts = (roast.counts ?? {}) as Record<string, number>;
  const categories = (roast.categories ?? []) as string[];
  const breakdown = (roast.breakdown ?? null) as RoastBreakdown | null;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="relative overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
        />
        <div className="relative mx-auto max-w-3xl px-6 pt-24 pb-28">
          <div className="flex flex-col items-center text-center">
            <GradeStamp grade={roast.grade as Grade} />
            <p className="mt-6 font-mono text-sm text-muted-foreground">{roast.host}</p>
            <h1 className="mt-3 font-display text-2xl font-bold leading-snug tracking-tight sm:text-4xl">
              “{roast.verdict}”
            </h1>
            <p className="mt-4 text-sm text-muted-foreground">
              Posture score <span className="font-mono text-foreground">{roast.score}/100</span> ·{" "}
              {roast.findings_count} issue{roast.findings_count === 1 ? "" : "s"} observed
            </p>
          </div>

          <section className="mt-12 rounded-2xl border border-border/70 bg-card/60 p-6 backdrop-blur">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              One real technical fact
            </h2>
            <p className="mt-3 font-mono text-sm leading-relaxed text-foreground">
              {roast.technical_fact}
            </p>
          </section>

          {breakdown && <BreakdownSection breakdown={breakdown} />}

          <section className="mt-6 grid gap-3 sm:grid-cols-4">
            {SEVERITY_ORDER.map((sev) => (
              <div
                key={sev}
                className="rounded-xl border border-border/60 bg-card/40 p-4 text-center"
              >
                <div className="font-display text-2xl font-bold tabular-nums">
                  {counts[sev] ?? 0}
                </div>
                <div className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">
                  {sev}
                </div>
              </div>
            ))}
          </section>

          {categories.length > 0 && (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {categories.map((c) => (
                <span
                  key={c}
                  className="rounded-full border border-border/60 bg-card/40 px-3 py-1 font-mono text-xs text-muted-foreground"
                >
                  {c}
                </span>
              ))}
            </div>
          )}

          {/* Deep Roast paywall — the roast is the teaser, detail is paid. */}
          <section className="relative mt-10 overflow-hidden rounded-2xl border border-primary/30 bg-card/70 p-8 text-center backdrop-blur">
            <Lock className="mx-auto h-5 w-5 text-primary" aria-hidden />
            <h2 className="mt-4 font-display text-xl font-bold tracking-tight sm:text-2xl">
              Deep Roast — every finding, with the fix
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
              The full report names each issue, shows the evidence we saw, and hands you a
              copy-paste fix prompt for Lovable, Bolt or Cursor. $5, one-off.
            </p>
            <Button asChild size="lg" className="mt-6">
              <Link to="/billing" search={{ first: 1 }}>
                Unlock the full report — $5
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </section>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4 text-sm text-muted-foreground">
            <Link to="/roast" className="inline-flex items-center gap-2 text-primary underline underline-offset-4">
              <Share2 className="h-4 w-4" aria-hidden />
              Roast another app
            </Link>
            <Link to="/launch-board" className="text-primary underline underline-offset-4">
              Launch Board
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}