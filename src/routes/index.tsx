import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Search, ShieldCheck, Lock, Eye, FileText } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import { getPublicStats } from "@/lib/public-stats.functions";
import LandingBelowFold from "@/components/LandingBelowFold";
import { track } from "@/lib/analytics";
import { useAuth } from "@/hooks/useAuth";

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
  const { session } = useAuth();
  const signedIn = !!session;
  const starterHref = signedIn
    ? "/billing?first=1"
    : "/auth?mode=signup&next=%2Fbilling%3Ffirst%3D1";
  const [authorized, setAuthorized] = useState(false);
  const hasStats =
    !!stats &&
    (stats.completed_scans !== null ||
      stats.secrets_found !== null ||
      stats.exposed_tables_found !== null ||
      stats.median_scan_seconds !== null);
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />
      <main id="main-content">
        {/* HERO — centered, editorial with floating orbs */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
          <div aria-hidden className="absolute inset-x-0 top-0 h-64 scanline opacity-30" />
          <div aria-hidden className="orbs">
            <div className="orb left-[6%] top-[12%] h-64 w-64 bg-primary/40 sm:h-72 sm:w-72" />
            <div className="orb right-[8%] top-[55%] h-56 w-56 bg-[color:var(--primary-glow)]/30 [animation-delay:-6s]" />
            <div className="orb bottom-[6%] left-[38%] h-60 w-60 bg-primary/25 [animation-delay:-12s]" />
          </div>
          <div className="relative mx-auto max-w-4xl px-6 pt-24 pb-20 text-center md:pt-32 md:pb-28">
            {/* pill: built for */}
            <div className="mx-auto inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-card/80 px-4 py-1.5 font-mono text-[11px] text-muted-foreground backdrop-blur sm:text-[12px]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary shadow-[0_0_10px_var(--primary)]" />
              <span className="truncate text-foreground/90">
                Built for Lovable <span className="text-muted-foreground/60">·</span> Bolt{" "}
                <span className="text-muted-foreground/60">·</span> v0{" "}
                <span className="text-muted-foreground/60">·</span> Cursor{" "}
                <span className="text-muted-foreground/60">·</span> Replit
              </span>
            </div>

            {/* two-line headline */}
            <h1 className="mt-10 font-display text-[2.5rem] font-bold leading-[1.03] tracking-tight sm:text-5xl md:text-7xl">
              <span className="block text-foreground">Your AI Built It Fast.</span>
              <span className="mt-2 block grad-text">We Make It Safe.</span>
            </h1>

            <p className="mx-auto mt-8 max-w-2xl text-[15px] leading-relaxed text-muted-foreground md:text-lg">
              AI coding tools can accidentally expose secrets, databases, and
              authentication flaws. VibeSafely automatically scans your app, finds
              security risks, and gives you ready-to-use fix prompts for Lovable, Bolt,
              and Cursor.
            </p>

            {/* URL bar + CTA */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                track("cta_scan_hero", { location: "hero", signed_in: signedIn, authorized });
                window.location.href = starterHref;
              }}
              className="group relative mx-auto mt-10 flex max-w-2xl flex-col items-stretch gap-2 rounded-2xl border border-border bg-card/80 p-2 pl-2 shadow-[0_20px_60px_-30px_var(--primary)] backdrop-blur focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/40 sm:flex-row sm:items-center sm:pl-4 card-sheen"
            >
              <div className="flex items-center gap-2 pl-3 sm:pl-0">
                <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              </div>
              <input
                type="text"
                placeholder="https://your-app.com"
                aria-label="Your app URL"
                className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-1 py-3 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="submit"
                disabled={!authorized}
                aria-describedby="authorize-hint"
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-mono text-sm font-semibold text-primary-foreground shadow-[0_10px_30px_-12px_var(--primary)] transition-all hover:brightness-110 hover:shadow-[0_18px_40px_-12px_var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="whitespace-nowrap">Scan my site — free</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <label
              id="authorize-hint"
              className="mt-4 inline-flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1 font-mono text-xs text-muted-foreground focus-within:ring-2 focus-within:ring-ring"
            >
              <input
                type="checkbox"
                checked={authorized}
                onChange={(e) => setAuthorized(e.target.checked)}
                className="h-4 w-4 shrink-0 cursor-pointer accent-primary focus:outline-none"
              />
              I own or am authorized to scan this site
            </label>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono text-[13px] text-foreground/80">
              {[
                "Free first scan",
                "No credit card",
                "Read-only, non-destructive checks",
              ].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-primary" strokeWidth={3} aria-hidden />
                  {t}
                </span>
              ))}
            </div>

            <div className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              <Link
                to="/pricing"
                className="rounded-sm px-1 py-0.5 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                onClick={() => track("cta_view_pricing", { location: "hero" })}
              >
                view pricing →
              </Link>
            </div>

            {/* SCAN APPS BUILT WITH — brand logo strip */}
            <div className="mt-14" aria-label="Scan apps built with">
              <div className="text-center font-mono text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
                scan apps built with
              </div>
              <ul
                role="list"
                className="mx-auto mt-6 grid max-w-3xl grid-cols-4 gap-3 sm:grid-cols-6 sm:gap-4 md:grid-cols-8"
              >
                {[
                  { name: "Lovable", mark: "♥", tone: "text-rose-500" },
                  { name: "Bolt", mark: "⚡", tone: "text-amber-500" },
                  { name: "v0", mark: "v0", tone: "text-foreground" },
                  { name: "Cursor", mark: "✦", tone: "text-foreground" },
                  { name: "Replit", mark: "▮", tone: "text-orange-500" },
                  { name: "Windsurf", mark: "w", tone: "text-teal-500" },
                  { name: "Vercel", mark: "▲", tone: "text-foreground" },
                  { name: "Bolt.new", mark: "b", tone: "text-foreground" },
                  { name: "GitHub", mark: "⌥", tone: "text-foreground" },
                  { name: "Supabase", mark: "⚡", tone: "text-emerald-500" },
                  { name: "Firebase", mark: "🔥", tone: "text-orange-500" },
                  { name: "Netlify", mark: "◆", tone: "text-teal-500" },
                  { name: "Claude", mark: "✳", tone: "text-primary" },
                  { name: "Cloudflare", mark: "☁", tone: "text-orange-500" },
                  { name: "Render", mark: "◐", tone: "text-foreground" },
                  { name: "Stripe", mark: "S", tone: "text-indigo-500" },
                ].map((b) => (
                  <li key={b.name}>
                    <div
                      title={b.name}
                      aria-label={b.name}
                      className="group relative grid aspect-square place-items-center rounded-2xl border border-border bg-card/70 shadow-[0_10px_30px_-18px_var(--primary)] backdrop-blur transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card"
                    >
                      <span
                        className={`font-display text-2xl leading-none ${b.tone} transition-transform group-hover:scale-110`}
                        aria-hidden
                      >
                        {b.mark}
                      </span>
                      <span className="sr-only">{b.name}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* STATS STRIP — only shows when real numbers are credible.
            Otherwise we swap in an honest "how we handle your data" trust
            card so the section carries its weight without inventing metrics. */}
        {hasStats ? (
          <section aria-label="Live platform stats">
            <div className="mx-auto max-w-6xl px-6 py-14 md:py-16">
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
                {[
                  { k: "scans run", v: stats.completed_scans !== null ? stats.completed_scans.toLocaleString() : null },
                  { k: "secrets found", v: stats.secrets_found !== null ? stats.secrets_found.toLocaleString() : null },
                  { k: "exposed tables found", v: stats.exposed_tables_found !== null ? stats.exposed_tables_found.toLocaleString() : null },
                  { k: "median scan time", v: stats.median_scan_seconds !== null ? `${stats.median_scan_seconds}s` : null },
                ]
                  .filter((s) => s.v !== null)
                  .map((s) => (
                    <div
                      key={s.k}
                      className="rounded-2xl border border-border bg-card/50 p-5 card-sheen hover-lift-primary hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_20px_50px_-20px_var(--primary)] sm:p-6"
                    >
                      <div className="font-display text-3xl tracking-tight text-foreground sm:text-4xl">{s.v}</div>
                      <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:text-[11px]">{s.k}</div>
                    </div>
                  ))}
              </div>
            </div>
          </section>
        ) : (
          <section aria-label="How we handle your data">
            <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
              <div className="mb-8 flex items-center justify-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                how we handle your data
              </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
                {[
                  { icon: Lock, t: "Secrets truncated", b: "Detected keys stored as last-4 only. Never the full value." },
                  { icon: ShieldCheck, t: "Encrypted at rest", b: "TLS in transit. AES at rest. No plaintext credentials." },
                  { icon: Eye, t: "Read-only probes", b: "No writes. No brute force. No destructive payloads." },
                  { icon: FileText, t: "Delete anytime", b: "Every scan is one click to remove. Account deletion cascades." },
                ].map((c) => (
                  <div
                    key={c.t}
                    className="group rounded-2xl border border-border bg-card/50 p-6 card-sheen hover-lift-primary hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_20px_50px_-20px_var(--primary)]"
                  >
                    <div className="icon-tile mb-4 transition-transform group-hover:scale-105">
                      <c.icon className="h-4 w-4" strokeWidth={2.2} aria-hidden />
                    </div>
                    <div className="font-display text-base tracking-tight">{c.t}</div>
                    <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{c.b}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <LandingBelowFold hasStats={hasStats} stats={stats} />
      </main>
      <footer className="relative border-t border-border bg-background">
        <div className="absolute inset-0 grid-bg opacity-30 [mask-image:radial-gradient(ellipse_at_bottom,black,transparent_70%)]" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-6 py-16 md:py-20">
          <div className="grid gap-12 md:grid-cols-4">
            <div className="md:col-span-2">
              <Link to="/" className="group inline-flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-sm border border-primary/60 bg-primary/10 font-mono text-[12px] font-bold text-primary">
                  //
                </span>
                <span className="font-mono text-base font-semibold tracking-tight">
                  vibesafely<span className="text-primary">.</span>
                </span>
              </Link>
              <p className="mt-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
                Security scans + copy-paste fixes for apps built with Lovable, Bolt, Cursor and v0. Read-only, evidence-backed, shipped-safe.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 border border-border bg-card px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                status · all systems nominal
              </div>
            </div>
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-primary">
                <span className="text-muted-foreground">01/</span> platform
              </div>
              <ul className="mt-5 space-y-3 font-mono text-sm">
                <li><Link to="/pricing" className="text-foreground/80 transition-colors hover:text-primary">pricing</Link></li>
                <li><Link to="/tools" className="text-foreground/80 transition-colors hover:text-primary">tools</Link></li>
                <li><Link to="/auth" search={{ mode: "signup" }} className="text-foreground/80 transition-colors hover:text-primary">free scan</Link></li>
                <li><Link to="/auth" className="text-foreground/80 transition-colors hover:text-primary">sign in</Link></li>
              </ul>
            </div>
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-primary">
                <span className="text-muted-foreground">02/</span> company
              </div>
              <ul className="mt-5 space-y-3 font-mono text-sm">
                <li><Link to="/guides/is-lovable-secure" className="text-foreground/80 transition-colors hover:text-primary">guides</Link></li>
                <li><Link to="/responsible-use" className="text-foreground/80 transition-colors hover:text-primary">responsible use</Link></li>
                <li><a href="mailto:hello@vibesafely.app" className="text-foreground/80 transition-colors hover:text-primary">contact</a></li>
              </ul>
            </div>
          </div>
        </div>
        <div className="relative border-t border-border">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            <div>© {new Date().getFullYear()} vibesafely<span className="text-primary">.</span> — all rights reserved</div>
            <div className="flex flex-wrap items-center gap-6">
              <Link to="/privacy" className="transition-colors hover:text-primary">privacy</Link>
              <Link to="/terms" className="transition-colors hover:text-primary">terms</Link>
              <Link to="/cookies" className="transition-colors hover:text-primary">cookies</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
// keep placeholder imports usage clean (below-fold consumes stats)
void ShieldCheck; void Lock; void Eye; void FileText;
