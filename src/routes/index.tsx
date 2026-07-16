import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Search, ShieldCheck, Lock, Eye, FileText, Twitter, Github, Linkedin } from "lucide-react";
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
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content">
        {/* HERO — centered, editorial */}
        <section className="relative overflow-hidden border-b border-border">
          <div aria-hidden className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
          <div aria-hidden className="absolute inset-x-0 top-0 h-64 scanline opacity-30" />
          <div className="relative mx-auto max-w-4xl px-6 pt-24 pb-20 text-center md:pt-32 md:pb-28">
            {/* pill: built for */}
            <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-4 py-1.5 font-mono text-[12px] text-muted-foreground backdrop-blur">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary shadow-[0_0_10px_var(--primary)]" />
              <span className="text-foreground/90">
                Built for Lovable <span className="text-muted-foreground/60">·</span> Bolt{" "}
                <span className="text-muted-foreground/60">·</span> v0{" "}
                <span className="text-muted-foreground/60">·</span> Cursor{" "}
                <span className="text-muted-foreground/60">·</span> Replit
              </span>
            </div>

            {/* two-line headline */}
            <h1 className="mt-10 font-display text-5xl font-bold leading-[1.02] tracking-tight md:text-7xl">
              <span className="block text-foreground">Your AI Built It Fast.</span>
              <span className="mt-2 block text-primary">We Make It Safe.</span>
            </h1>

            <p className="mx-auto mt-8 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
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
              className="mx-auto mt-10 flex max-w-2xl items-center gap-2 rounded-2xl border border-border bg-card/80 p-2 pl-4 shadow-[0_20px_60px_-30px_var(--primary)] backdrop-blur"
            >
              <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              <input
                type="text"
                placeholder="https://your-app.com"
                aria-label="Your app URL"
                className="min-w-0 flex-1 bg-transparent px-1 py-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="submit"
                disabled={!authorized}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-5 py-3 font-mono text-sm font-semibold text-primary-foreground transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Scan my site — free <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <label className="mt-4 inline-flex cursor-pointer select-none items-center gap-2 font-mono text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={authorized}
                onChange={(e) => setAuthorized(e.target.checked)}
                className="h-4 w-4 shrink-0 cursor-pointer accent-primary"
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
              <Link to="/pricing" className="hover:text-foreground" onClick={() => track("cta_view_pricing", { location: "hero" })}>
                view pricing →
              </Link>
            </div>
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

        <LandingBelowFold hasStats={hasStats} stats={stats} />
      </main>
      <footer className="px-4 pt-10 pb-4 sm:px-6">
        <div className="mx-auto max-w-6xl rounded-3xl border border-border bg-card/60 p-8 shadow-[0_20px_60px_-30px_var(--primary)] backdrop-blur md:p-12">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <Link to="/" className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-primary/50 bg-primary/10 font-mono text-[13px] font-bold text-primary">vs</span>
                <span className="flex flex-col leading-tight">
                  <span className="font-display text-base font-semibold text-foreground">Vibesafely</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">security console</span>
                </span>
              </Link>
              <p className="mt-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
                Vibesafely turns AI-built apps into shipped-safe ones: read-only scans, evidence-backed findings, and copy-paste fixes rendered in one workspace.
              </p>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">platform</div>
              <ul className="mt-5 space-y-3 text-sm">
                <li><Link to="/pricing" className="text-foreground/80 hover:text-foreground">Pricing</Link></li>
                <li><Link to="/tools" className="text-foreground/80 hover:text-foreground">Tools</Link></li>
                <li><Link to="/auth" search={{ mode: "signup" }} className="text-foreground/80 hover:text-foreground">Free scan</Link></li>
                <li><Link to="/auth" className="text-foreground/80 hover:text-foreground">Sign in</Link></li>
              </ul>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">company</div>
              <ul className="mt-5 space-y-3 text-sm">
                <li><Link to="/guides/is-lovable-secure" className="text-foreground/80 hover:text-foreground">Guides</Link></li>
                <li><Link to="/responsible-use" className="text-foreground/80 hover:text-foreground">Responsible use</Link></li>
                <li><a href="mailto:hello@vibesafely.app" className="text-foreground/80 hover:text-foreground">Contact</a></li>
              </ul>
              <div className="mt-6 flex items-center gap-2">
                {[
                  { Icon: Twitter, href: "https://twitter.com", label: "Twitter" },
                  { Icon: Github, href: "https://github.com", label: "GitHub" },
                  { Icon: Linkedin, href: "https://linkedin.com", label: "LinkedIn" },
                ].map(({ Icon, href, label }) => (
                  <a
                    key={label}
                    href={href}
                    aria-label={label}
                    target="_blank"
                    rel="noreferrer"
                    className="grid h-9 w-9 place-items-center rounded-full border border-border bg-background/40 text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-4 flex max-w-6xl flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card/40 px-6 py-4 text-xs text-muted-foreground backdrop-blur">
          <div>© {new Date().getFullYear()} Vibesafely — All rights reserved.</div>
          <div className="flex flex-wrap items-center gap-6">
            <Link to="/privacy" className="hover:text-foreground">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-foreground">Terms of Service</Link>
            <Link to="/cookies" className="hover:text-foreground">Cookies</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
// keep placeholder imports usage clean (below-fold consumes stats)
void ShieldCheck; void Lock; void Eye; void FileText;
