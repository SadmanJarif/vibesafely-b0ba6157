import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowRight, Terminal, ShieldCheck, Lock, Eye, FileText } from "lucide-react";
import { lazy, Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import { LazyOnVisible } from "@/components/LazyOnVisible";
import { SectionSkeleton } from "@/components/SectionSkeleton";
import { getPublicStats } from "@/lib/public-stats.functions";

// Everything below the fold ships as its own JS chunk. It only mounts once
// the user scrolls near it, so the hero paints and hydrates without waiting
// on ~30KB+ of icons, framer-motion sections, table markup, and FAQ copy.
const LandingBelowFold = lazy(() => import("@/components/LandingBelowFold"));

const publicStatsQuery = queryOptions({
  queryKey: ["public-stats"],
  queryFn: () => getPublicStats(),
  staleTime: 5 * 60_000,
});

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(publicStatsQuery),
  head: () => ({
    meta: [
      { title: "VibeSafely — Security scans for AI-built apps" },
      {
        name: "description",
        content:
          "VibeSafely finds exposed keys, open databases and auth holes in apps built with Lovable, Bolt and Cursor — then hands you copy-paste fixes.",
      },
      { property: "og:title", content: "VibeSafely — Security scans for AI-built apps" },
      {
        property: "og:description",
        content: "One-click security scans + AI-generated fix prompts for vibe-coded apps.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vibesafely.lovable.app/" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "VibeSafely",
          applicationCategory: "SecurityApplication",
          operatingSystem: "Web",
          url: "https://vibesafely.lovable.app/",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          description:
            "Security scans for AI-built apps: finds exposed keys, open databases and auth holes, with copy-paste fixes.",
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            { "@type": "Question", name: "Do I need to install anything?", acceptedAnswer: { "@type": "Answer", text: "No. Paste a public URL — we scan from the outside, the way an attacker would." } },
            { "@type": "Question", name: "Will scanning break my app?", acceptedAnswer: { "@type": "Answer", text: "Starter and Deep scans only send safe, read-only requests at low rate. We never write data or attempt destructive payloads." } },
            { "@type": "Question", name: "What's in the free Starter Scan?", acceptedAnswer: { "@type": "Answer", text: "10 core checks: exposed keys, missing security headers, open CORS, public /.env or /.git, mixed content, and an RLS hint when we detect Supabase." } },
            { "@type": "Question", name: "Can I share the report?", acceptedAnswer: { "@type": "Answer", text: "Yes — every completed scan has a public trust page you can link from your footer or README." } },
            { "@type": "Question", name: "Is this a replacement for a real pentest?", acceptedAnswer: { "@type": "Answer", text: "No. We catch the high-volume, AI-codegen-shaped mistakes that ship daily. For SOC 2 / compliance, pair us with a human pentest once a year." } },
          ],
        }),
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { data: stats } = useSuspenseQuery(publicStatsQuery);
  const hasStats =
    !!stats &&
    (stats.completed_scans !== null ||
      stats.secrets_found !== null ||
      stats.exposed_tables_found !== null ||
      stats.median_scan_seconds !== null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content">
        {/* HERO */}
        <section className="relative overflow-hidden border-b border-border">
          <div className="absolute inset-0 grid-bg opacity-50 [mask-image:radial-gradient(ellipse_at_top,black,transparent_75%)]" />
          <div className="absolute inset-x-0 top-0 h-64 scanline opacity-40" />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-[1.1fr_0.9fr] md:py-32">
            <div>
              <div className="inline-flex items-center gap-2 border border-border bg-card px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                external attacker view · v1
              </div>
              <h1 className="mt-8 font-display text-6xl leading-[0.95] tracking-tight md:text-8xl">
                Ship the app.<br />
                <em className="text-primary">Skip the breach.</em>
              </h1>
              <p className="mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground">
                VibeSafely scans your AI-built site for exposed keys, open
                databases and auth holes — then hands you copy-paste fix prompts
                for Lovable, Bolt and Cursor.
              </p>
              <div className="mt-10 flex flex-wrap items-center gap-3">
                <Button asChild size="lg" className="font-mono">
                  <Link to="/auth" search={{ mode: "signup" }}>
                    run free scan <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="ghost" className="font-mono">
                  <Link to="/pricing">view pricing →</Link>
                </Button>
              </div>
              <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                10 checks · ~2 min · no card
              </p>
              {/* Legality + sample report + trust — inline, adjacent to CTA */}
              <div className="mt-8 grid gap-3 text-[12px] leading-relaxed text-muted-foreground sm:grid-cols-2">
                <div className="flex items-start gap-2 border border-border bg-card/40 p-3">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                  <span>
                    <strong className="text-foreground">Is this legal?</strong>{" "}
                    Only scan URLs you own or are authorized to test. Every
                    scan requires an authorization checkbox. See{" "}
                    <Link to="/responsible-use" className="text-primary underline">
                      Responsible Use
                    </Link>
                    .
                  </span>
                </div>
                <div className="flex items-start gap-2 border border-border bg-card/40 p-3">
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                  <span>
                    <strong className="text-foreground">See a real report:</strong>{" "}
                    <Link to="/trust/$id" params={{ id: "heydots" }} className="text-primary underline">
                      /trust/heydots →
                    </Link>
                  </span>
                </div>
              </div>
            </div>
            <ScanTerminal />
          </div>
        </section>

        {/* STATS STRIP — only shows when real numbers are credible.
            Otherwise we swap in an honest "how we handle your data" trust
            card so the section carries its weight without inventing metrics. */}
        {hasStats ? (
          <section className="border-b border-border bg-card/40" aria-label="Live platform stats">
            <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px overflow-hidden bg-border md:grid-cols-4">
              {[
                { k: "scans run", v: stats.completed_scans !== null ? stats.completed_scans.toLocaleString() : null },
                { k: "secrets found", v: stats.secrets_found !== null ? stats.secrets_found.toLocaleString() : null },
                { k: "exposed tables found", v: stats.exposed_tables_found !== null ? stats.exposed_tables_found.toLocaleString() : null },
                { k: "median scan time", v: stats.median_scan_seconds !== null ? `${stats.median_scan_seconds}s` : null },
              ]
                .filter((s) => s.v !== null)
                .map((s) => (
                  <div key={s.k} className="bg-background px-6 py-7">
                    <div className="font-display text-4xl tracking-tight text-foreground">{s.v}</div>
                    <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{s.k}</div>
                  </div>
                ))}
            </div>
          </section>
        ) : (
          <section className="border-b border-border bg-card/40" aria-label="How we handle your data">
            <div className="mx-auto max-w-6xl px-6 py-12">
              <div className="mb-6 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                how we handle your data
              </div>
              <div className="grid gap-px overflow-hidden border border-border bg-border md:grid-cols-4">
                {[
                  { icon: Lock, t: "Secrets truncated", b: "Detected keys stored as last-4 only. Never the full value." },
                  { icon: ShieldCheck, t: "Encrypted at rest", b: "TLS in transit. AES at rest. No plaintext credentials." },
                  { icon: Eye, t: "Read-only probes", b: "No writes. No brute force. No destructive payloads." },
                  { icon: FileText, t: "Delete anytime", b: "Every scan is one click to remove. Account deletion cascades." },
                ].map((c) => (
                  <div key={c.t} className="bg-background p-6">
                    <c.icon className="h-4 w-4 text-primary" strokeWidth={2.5} aria-hidden />
                    <div className="mt-4 font-display text-lg tracking-tight">{c.t}</div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{c.b}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/*
          Everything below ships as its own JS chunk and only mounts once
          the user scrolls near it. The offscreen placeholder is silent
          (aria-hidden) — we don't want to announce future content the
          user hasn't reached. When the chunk is actually resolving,
          SectionSkeleton politely announces the loading state and
          reserves layout so focus and scroll don't shift on mount.
        */}
        <LazyOnVisible
          rootMargin="600px 0px"
          minHeight={800}
          fallback={
            <div
              aria-hidden="true"
              style={{ minHeight: 800 }}
              className="border-b border-border bg-background"
            />
          }
        >
          <Suspense fallback={<SectionSkeleton label="Loading landing page sections" minHeight={800} />}>
            <LandingBelowFold />
          </Suspense>
        </LazyOnVisible>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 md:grid-cols-5">
          <div className="md:col-span-2">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 place-items-center border border-primary/60 bg-primary/10 font-mono text-[11px] font-bold text-primary">//</span>
              <span className="font-mono text-sm font-semibold">vibesafely<span className="text-primary">.</span></span>
            </Link>
            <p className="mt-4 max-w-sm text-sm text-muted-foreground">
              Security scans for AI-built apps. From the outside, fixes you can paste.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">product</div>
            <ul className="mt-4 space-y-2 font-mono text-[12px]">
              <li><Link to="/pricing" className="hover:text-foreground">pricing</Link></li>
              <li><Link to="/auth" className="hover:text-foreground">sign in</Link></li>
              <li><Link to="/auth" search={{ mode: "signup" }} className="hover:text-foreground">free scan</Link></li>
            </ul>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">about</div>
            <ul className="mt-4 space-y-2 font-mono text-[12px] text-muted-foreground">
              <li>built for solo founders</li>
              <li>not a pentest replacement</li>
              <li>© {new Date().getFullYear()} vibesafely</li>
            </ul>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">legal</div>
            <ul className="mt-4 space-y-2 font-mono text-[12px]">
              <li><Link to="/privacy" className="hover:text-foreground">privacy</Link></li>
              <li><Link to="/terms" className="hover:text-foreground">terms</Link></li>
              <li><Link to="/cookies" className="hover:text-foreground">cookies</Link></li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}


function ScanTerminal() {
  const lines = [
    { t: "$ vibesafely scan https://my-app.lovable.app", c: "text-muted-foreground" },
    { t: "→ probing headers ………………… ok", c: "text-foreground" },
    { t: "→ checking /.env …………………… leaked", c: "text-[var(--sev-critical)]" },
    { t: "→ scanning bundle …………… 2 keys", c: "text-[var(--sev-high)]" },
    { t: "→ rls probe ……………………… 1 table", c: "text-[var(--sev-high)]" },
    { t: "→ csp / cors ……………………… weak", c: "text-[var(--sev-medium)]" },
    { t: "✓ report ready · 4 critical", c: "text-primary" },
  ];
  return (
    <div className="relative">
      <div className="absolute -inset-4 -z-10 bg-primary/5 blur-2xl" />
      <div className="overflow-hidden rounded-md border border-border bg-card shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-border bg-background/50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-mono text-[11px] text-muted-foreground">vibesafely · live scan</span>
          </div>
          <div className="flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
            <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
            <span className="h-2 w-2 rounded-full bg-primary" />
          </div>
        </div>
        <div className="space-y-1.5 p-5 font-mono text-[12px] leading-relaxed">
          {lines.map((l, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.25 + i * 0.35, duration: 0.3 }}
              className={l.c}
            >
              {l.t}
            </motion.div>
          ))}
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={{ delay: 0.25 + lines.length * 0.35, duration: 1, repeat: Infinity }}
            className="inline-block h-3.5 w-1.5 translate-y-0.5 bg-primary"
          />
        </div>
      </div>
    </div>
  );
}
