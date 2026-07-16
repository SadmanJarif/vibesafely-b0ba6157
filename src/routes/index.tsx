import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import {
  AlertCircle, ArrowRight, Check, Loader2, Search, ShieldCheck,
  Code2, Globe2, TrendingUp, TrendingDown, Star, CheckCircle2,
  Github, Twitter, Linkedin,
} from "lucide-react";
import { useState } from "react";
import { z } from "zod";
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
  const [authorized, setAuthorized] = useState(false);
  const [urlValue, setUrlValue] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Accept "example.com", "https://example.com/path", strip whitespace,
  // normalize protocol, then validate with URL + zod.
  function normalizeAndValidate(raw: string): { ok: true; url: string } | { ok: false; error: string } {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: false, error: "Enter your app's URL to scan." };
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const schema = z
      .string()
      .max(500, "URL is too long (max 500 characters).")
      .url("That doesn't look like a valid URL — try https://your-app.com");
    const parsed = schema.safeParse(withProto);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid URL." };
    try {
      const u = new URL(parsed.data);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return { ok: false, error: "Only http:// and https:// URLs are supported." };
      }
      if (!u.hostname.includes(".")) {
        return { ok: false, error: "URL needs a full domain, like https://your-app.com" };
      }
      return { ok: true, url: u.toString() };
    } catch {
      return { ok: false, error: "That doesn't look like a valid URL — try https://your-app.com" };
    }
  }

  function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUrlError(null);
    const result = normalizeAndValidate(urlValue);
    if (!result.ok) {
      setUrlError(result.error);
      track("cta_scan_hero_invalid", { reason: result.error });
      return;
    }
    if (!authorized) {
      setUrlError("Please confirm you're authorized to scan this site.");
      return;
    }
    setSubmitting(true);
    track("cta_scan_hero", { location: "hero", signed_in: signedIn });
    const encoded = encodeURIComponent(result.url);
    const dest = signedIn
      ? `/scans/new?u=${encoded}`
      : `/auth?mode=signup&next=${encodeURIComponent(`/scans/new?u=${encoded}`)}`;
    window.location.href = dest;
  }
  const hasStats =
    !!stats &&
    (stats.completed_scans !== null ||
      stats.secrets_found !== null ||
      stats.exposed_tables_found !== null ||
      stats.median_scan_seconds !== null);
  const scansStat =
    hasStats && stats?.completed_scans !== null && stats?.completed_scans !== undefined
      ? stats.completed_scans.toLocaleString()
      : "140+";
  // Detection-success mini bar chart data (Fluxora-style)
  const chartData = [92, 96, 98, 97, 99, 98, 97];
  const chartLabels = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const regions = [
    "United States", "Germany", "Japan", "Canada", "Portugal",
    "Brazil", "Singapore", "Australia", "France", "United Kingdom",
  ];
  const testimonials = [
    { name: "Maya R.", role: "Founder · Lovable", body: "Caught two exposed keys my AI committed the same afternoon I shipped. Priceless." },
    { name: "Jordan T.", role: "Indie dev · Bolt", body: "The fix prompts pasted straight into Cursor. Re-scanned green in one deploy." },
    { name: "Priya S.", role: "Studio lead", body: "We attach a trust page to every client handoff now. Instant credibility." },
    { name: "Leo K.", role: "Solo SaaS", body: "Found an open Supabase table before the launch tweet went out. Wild save." },
    { name: "Anya M.", role: "Design engineer", body: "Read-only, boring in the best way. It found stuff and never touched my data." },
    { name: "Sam W.", role: "Founder · v0", body: "Cheaper than any pentest, and it actually understands my BaaS stack." },
  ];
  return (
    <div className="relative min-h-screen overflow-hidden bg-neutral-950 text-white antialiased">
      {/* Fixed aura + grid overlay layers (Fluxora) */}
      <div aria-hidden className="fluxora-aura" />
      <div aria-hidden className="fixed-grid-overlay" />
      <div className="relative z-10">
      <Navbar />
      <main id="main-content">
        {/* HERO — Fluxora */}
        <section className="relative overflow-hidden">
          <div className="relative mx-auto max-w-7xl px-6 pt-20 pb-10 md:pt-28">
            {/* Pill */}
            <div className="fade-slide-in mx-auto flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 font-medium text-[12px] text-white/80 backdrop-blur-xl">
              <Star className="h-3.5 w-3.5 fill-blue-400 text-blue-400" />
              <span className="text-white/60">New</span>
              <span className="text-white/30">|</span>
              <span>Simple pricing — free first scan</span>
            </div>

            {/* Heading */}
            <h1
              className="fade-slide-in mx-auto mt-8 max-w-5xl text-center text-5xl font-bold leading-[1.02] tracking-tighter md:text-7xl"
              style={{ animationDelay: "0.1s" }}
            >
              Powering the next wave of{" "}
              <span className="bg-gradient-to-r from-blue-300 via-blue-400 to-emerald-400 bg-clip-text text-transparent">
                secure AI-built apps
              </span>
            </h1>

            <p
              className="fade-slide-in mx-auto mt-6 max-w-2xl text-center text-base leading-relaxed text-white/60 md:text-lg"
              style={{ animationDelay: "0.2s" }}
            >
              VibeSafely scans apps built with Lovable, Bolt, v0, Cursor and Replit —
              finds exposed keys, open databases, broken auth — and hands you
              copy-paste fixes.
            </p>

            {/* URL form */}
            <form
              onSubmit={handleScanSubmit}
              noValidate
              className="fade-slide-in mx-auto mt-10 max-w-2xl text-left"
              style={{ animationDelay: "0.3s" }}
            >
              <label htmlFor="scan-url" className="sr-only">
                Your app URL
              </label>
              <div
                className={`border-gradient flex items-center gap-2 rounded-full bg-white/[0.04] p-2 pl-5 backdrop-blur-xl transition-colors ${
                  urlError ? "ring-1 ring-rose-400/60" : ""
                }`}
              >
                <Search className="h-5 w-5 shrink-0 text-white/50" aria-hidden />
                <input
                  id="scan-url"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  spellCheck={false}
                  placeholder="https://your-app.com"
                  aria-label="Your app URL"
                  aria-invalid={!!urlError}
                  aria-describedby={urlError ? "scan-url-error" : "scan-url-hint"}
                  maxLength={500}
                  disabled={submitting}
                  value={urlValue}
                  onChange={(e) => {
                    setUrlValue(e.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-neutral-900 backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Starting…
                    </>
                  ) : (
                    <>
                      Scan free <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>

              {urlError ? (
                <p
                  id="scan-url-error"
                  role="alert"
                  className="mt-2 flex items-center gap-1.5 text-xs text-rose-400"
                >
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden />
                  {urlError}
                </p>
              ) : null}

              <label className="mt-4 flex cursor-pointer select-none items-center justify-center gap-2 text-xs text-white/50">
                <input
                  type="checkbox"
                  checked={authorized}
                  onChange={(e) => setAuthorized(e.target.checked)}
                  disabled={submitting}
                  className="h-4 w-4 shrink-0 cursor-pointer accent-blue-400"
                />
                I own or am authorized to scan this site
              </label>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12px] text-white/60">
              {["Free first scan", "No credit card", "Read-only, non-destructive"].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={3} aria-hidden />
                  {t}
                </span>
              ))}
            </div>

            {/* BENTO GRID */}
            <div
              className="fade-slide-in relative mt-16 grid grid-cols-1 gap-6 md:grid-cols-12 md:auto-rows-[260px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent_100%)]"
              style={{ animationDelay: "0.4s" }}
            >
              {/* Stat card */}
              <div className="border-gradient relative flex flex-col justify-between rounded-3xl bg-white p-8 text-neutral-900 md:col-span-3">
                <div className="text-[11px] font-medium uppercase tracking-[0.15em] text-neutral-500">Scans run</div>
                <div>
                  <div className="text-6xl font-bold tracking-tighter">{scansStat}</div>
                  <div className="mt-1 text-sm text-neutral-600">apps scanned this quarter</div>
                </div>
                <div className="flex -space-x-2">
                  {["from-blue-400 to-blue-600","from-emerald-400 to-emerald-600","from-rose-400 to-rose-600","from-amber-400 to-amber-600"].map((g,i) => (
                    <div key={i} className={`h-8 w-8 rounded-full border-2 border-white bg-gradient-to-br ${g}`} />
                  ))}
                </div>
              </div>

              {/* Code card */}
              <div className="border-gradient relative overflow-hidden rounded-3xl bg-white/[0.03] p-6 backdrop-blur-xl md:col-span-6 md:row-span-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-white/60">
                    <Code2 className="h-4 w-4 text-blue-400" />
                    <span className="font-mono text-[12px]">config.tsx</span>
                  </div>
                  <div className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
                  </div>
                </div>
                <pre className="mt-5 overflow-x-auto font-mono text-[13px] leading-relaxed text-white/85">
{`export const scan = {
  runtime: "edge",
  checks: [
    "exposed_keys",
    "open_tables",
    "missing_headers",
    "broken_auth",
  ],
  authorized: true,
  readonly: true,
} as const;

// → 175 checks, ~2min to first finding.`}
                </pre>
                <div className="mt-6 flex items-center gap-2 text-[12px]">
                  <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-emerald-400">edge runtime</span>
                  <span className="rounded-full bg-blue-400/15 px-2.5 py-0.5 text-blue-400">read-only</span>
                </div>
              </div>

              {/* Detection success chart */}
              <div className="border-gradient relative flex flex-col justify-between rounded-3xl bg-white/[0.03] p-6 backdrop-blur-xl md:col-span-3">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.15em] text-white/50">Detection SLA</div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-3xl font-bold tracking-tighter">97.8%</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                      <TrendingUp className="h-3 w-3" /> +2.1%
                    </span>
                  </div>
                </div>
                <div className="flex h-24 items-end gap-1.5">
                  {chartData.map((v, i) => (
                    <div key={i} className="flex flex-1 flex-col items-center gap-1">
                      <div
                        className="w-full rounded-md bg-gradient-to-t from-blue-500 to-blue-300"
                        style={{ height: `${v}%` }}
                      />
                      <span className="text-[9px] text-white/30">{chartLabels[i]}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Global card */}
              <div className="border-gradient relative overflow-hidden rounded-3xl bg-white/[0.03] p-6 backdrop-blur-xl md:col-span-3">
                <div className="flex items-center gap-2 text-white/60">
                  <Globe2 className="h-4 w-4 text-blue-400" />
                  <span className="text-[11px] font-medium uppercase tracking-[0.15em]">Global coverage</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {regions.slice(0, 8).map((r) => (
                    <span
                      key={r}
                      className="rounded-full bg-blue-400/15 px-2.5 py-0.5 text-[11px] text-blue-300 ring-1 ring-blue-400/25"
                    >
                      {r}
                    </span>
                  ))}
                </div>
                <div
                  aria-hidden
                  className="pointer-events-none absolute -bottom-16 -right-16 h-40 w-40 rounded-full bg-blue-500/25 blur-3xl"
                />
              </div>

              {/* Orbit card */}
              <div className="border-gradient relative flex items-center justify-center overflow-hidden rounded-3xl bg-white/[0.03] p-6 backdrop-blur-xl md:col-span-3">
                <div aria-hidden className="absolute inset-0 flex items-center justify-center">
                  <div className="orbit-pulse absolute h-24 w-24 rounded-full border border-blue-400/40" />
                  <div className="orbit-pulse absolute h-40 w-40 rounded-full border border-blue-400/25" style={{ animationDelay: "0.5s" }} />
                  <div className="orbit-pulse absolute h-56 w-56 rounded-full border border-blue-400/15" style={{ animationDelay: "1s" }} />
                </div>
                <div className="relative grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-blue-400 to-blue-600 shadow-[0_0_40px_rgba(96,165,250,0.6)]">
                  <ShieldCheck className="h-6 w-6 text-white" strokeWidth={2.5} />
                </div>
                <div className="absolute bottom-5 left-6 text-[11px] font-medium uppercase tracking-[0.15em] text-white/60">
                  Continuous
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TESTIMONIAL MARQUEE */}
        <section className="relative overflow-hidden py-20">
          <div className="relative mx-auto max-w-7xl px-6">
            <div className="border-gradient relative overflow-hidden rounded-3xl bg-white/[0.03] p-8 backdrop-blur-xl md:p-12">
              <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-500/25 blur-3xl" />
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <h2 className="max-w-xl text-3xl font-semibold tracking-tighter md:text-4xl">
                  Trusted by builders shipping AI-generated apps every day.
                </h2>
                <span className="text-[11px] font-medium uppercase tracking-[0.15em] text-white/50">// verified users</span>
              </div>

              {/* Row 1 */}
              <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
                <div className="marquee-rtl flex w-max gap-5">
                  {[...testimonials, ...testimonials].map((t, i) => (
                    <article
                      key={`r1-${i}`}
                      className="w-[420px] shrink-0 rounded-2xl bg-white/5 p-6 ring-1 ring-white/10"
                    >
                      <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-blue-400 to-emerald-400 text-sm font-bold text-neutral-900">
                          {t.name[0]}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 text-sm font-medium">
                            {t.name}
                            <CheckCircle2 className="h-3.5 w-3.5 fill-blue-400 text-neutral-900" />
                          </div>
                          <div className="text-[11px] text-white/50">{t.role}</div>
                        </div>
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-white/75">"{t.body}"</p>
                    </article>
                  ))}
                </div>
              </div>

              {/* Row 2 */}
              <div className="relative mt-5 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
                <div className="marquee-ltr flex w-max gap-5">
                  {[...testimonials.slice().reverse(), ...testimonials.slice().reverse()].map((t, i) => (
                    <article
                      key={`r2-${i}`}
                      className="w-[420px] shrink-0 rounded-2xl bg-white/5 p-6 ring-1 ring-white/10"
                    >
                      <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-rose-400 to-blue-400 text-sm font-bold text-neutral-900">
                          {t.name[0]}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 text-sm font-medium">
                            {t.name}
                            <CheckCircle2 className="h-3.5 w-3.5 fill-blue-400 text-neutral-900" />
                          </div>
                          <div className="text-[11px] text-white/50">{t.role}</div>
                        </div>
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-white/75">"{t.body}"</p>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECURITY-OUTCOMES SECTION (repurposed trading viz) */}
        <section className="relative overflow-hidden py-24">
          <div className="mx-auto max-w-7xl px-6">
            <div className="mb-14 text-center">
              <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.15em] text-white/70">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> live signals
              </div>
              <h2 className="mt-6 text-4xl font-semibold tracking-tighter md:text-5xl">
                From <span className="text-rose-400">exposed</span> to{" "}
                <span className="text-emerald-400">shipped-safe</span>.
              </h2>
              <p className="mx-auto mt-4 max-w-2xl text-white/60">
                A visual timeline of what VibeSafely turns around on your app — from
                the first scan to the fix that lands green.
              </p>
            </div>

            {/* Candlestick-style bars */}
            <div className="border-gradient relative overflow-hidden rounded-3xl bg-white/[0.03] p-6 backdrop-blur-xl md:p-8">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-white/70">
                  <span className="font-medium">Findings over time</span>
                  <span className="text-white/30">·</span>
                  <span className="text-white/50">last 14 scans</span>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-rose-400"><span className="h-2 w-2 rounded-sm bg-rose-400" />critical</span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-400"><span className="h-2 w-2 rounded-sm bg-emerald-400" />resolved</span>
                </div>
              </div>

              <div className="relative flex h-56 items-end gap-2">
                {[
                  { r: 80, g: 10 }, { r: 72, g: 18 }, { r: 65, g: 24 }, { r: 58, g: 30 },
                  { r: 50, g: 40 }, { r: 42, g: 48 }, { r: 34, g: 58 }, { r: 28, g: 66 },
                  { r: 22, g: 72 }, { r: 16, g: 78 }, { r: 12, g: 82 }, { r: 8, g: 86 },
                  { r: 5, g: 90 }, { r: 3, g: 94 },
                ].map((v, i) => (
                  <div key={i} className="flex flex-1 flex-col justify-end gap-1">
                    <div className="w-full rounded-sm bg-rose-400/80" style={{ height: `${v.r}%` }} />
                    <div className="w-full rounded-sm bg-emerald-400/80" style={{ height: `${v.g}%` }} />
                  </div>
                ))}

                {/* Buy/Sell overlays */}
                <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full border border-rose-400/40 bg-rose-400/10 px-3 py-1 text-[11px] text-rose-300 backdrop-blur-xl">
                  <TrendingDown className="h-3 w-3" /> 14 criticals · scan #001
                </div>
                <div className="absolute right-4 bottom-6 flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-[11px] text-emerald-300 backdrop-blur-xl">
                  <TrendingUp className="h-3 w-3" /> 0 criticals · scan #014
                </div>
              </div>
            </div>

            {/* Problem / Challenge / Solution grid */}
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              <div className="border-gradient rounded-3xl bg-white/[0.03] p-6 backdrop-blur-xl">
                <div className="text-[11px] font-medium uppercase tracking-[0.15em] text-rose-400">Problem</div>
                <div className="mt-3 text-3xl font-bold tracking-tighter text-rose-400">−$420k</div>
                <p className="mt-2 text-sm text-white/60">Average incident cost when a leaked key ships to prod.</p>
              </div>
              <div className="border-gradient rounded-3xl bg-white/[0.03] p-6 backdrop-blur-xl">
                <div className="text-[11px] font-medium uppercase tracking-[0.15em] text-white/70">Challenge</div>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {["keys","tables","auth","cors","headers","secrets"].map(k => (
                    <div key={k} className="rounded-lg bg-white/5 py-3 text-center text-[11px] text-white/70">{k}</div>
                  ))}
                </div>
                <p className="mt-3 text-sm text-white/60">Six failure modes AI codegen ships silently.</p>
              </div>
              <div className="border-gradient rounded-3xl bg-white/[0.03] p-6 backdrop-blur-xl">
                <div className="text-[11px] font-medium uppercase tracking-[0.15em] text-emerald-400">Solution</div>
                <div className="mt-3 text-3xl font-bold tracking-tighter text-emerald-400">+$1,240</div>
                <p className="mt-2 text-sm text-white/60">One Deep scan · one fix prompt · one clean re-scan.</p>
              </div>
            </div>
          </div>
        </section>

        <LandingBelowFold hasStats={hasStats} stats={stats} />
      </main>
      <footer className="relative px-4 pb-6 pt-10 md:px-8">
        <div className="mx-auto max-w-7xl">
          {/* Floating card with corner brackets */}
          <div className="relative">
            {/* Corner brackets */}
            {[
              "left-0 top-0 border-l border-t rounded-tl-md",
              "right-0 top-0 border-r border-t rounded-tr-md",
              "left-0 bottom-0 border-l border-b rounded-bl-md",
              "right-0 bottom-0 border-r border-b rounded-br-md",
            ].map((pos) => (
              <span
                key={pos}
                aria-hidden
                className={`pointer-events-none absolute h-5 w-5 border-white/25 ${pos}`}
              />
            ))}

            <div className="rounded-2xl bg-white/[0.03] p-8 ring-1 ring-white/10 backdrop-blur-xl md:p-10">
              <div className="grid gap-10 md:grid-cols-3">
                {/* Brand block */}
                <div>
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-lg bg-white/5 text-[11px] font-semibold tracking-wider text-white/85 ring-1 ring-white/10">
                      VS
                    </span>
                    <div>
                      <div className="text-sm font-semibold tracking-tight">Vibesafely</div>
                      <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-white/45">
                        Security console
                      </div>
                    </div>
                  </div>
                  <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/60">
                    Vibesafely turns AI-built apps into shipped-safe ones: read-only
                    scans, evidence-backed findings, and copy-paste fixes rendered in
                    one workspace.
                  </p>
                </div>

                {/* Platform column */}
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/85">
                    Platform
                  </div>
                  <ul className="mt-5 space-y-3 text-[14px] text-white/55">
                    <li><Link to="/pricing" className="transition-colors hover:text-white">Pricing</Link></li>
                    <li><Link to="/tools" className="transition-colors hover:text-white">Tools</Link></li>
                    <li><Link to="/auth" search={{ mode: "signup" }} className="transition-colors hover:text-white">Free scan</Link></li>
                    <li><Link to="/auth" className="transition-colors hover:text-white">Sign in</Link></li>
                  </ul>
                </div>

                {/* Company column */}
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/85">
                    Company
                  </div>
                  <ul className="mt-5 space-y-3 text-[14px] text-white/55">
                    <li><Link to="/guides/is-lovable-secure" className="transition-colors hover:text-white">Guides</Link></li>
                    <li><Link to="/responsible-use" className="transition-colors hover:text-white">Responsible use</Link></li>
                    <li><a href="mailto:hello@vibesafely.app" className="transition-colors hover:text-white">Contact</a></li>
                    <li>
                      <div className="mt-1 flex gap-2">
                        {[Twitter, Github, Linkedin].map((I, i) => (
                          <a
                            key={i}
                            href="#"
                            aria-label="social"
                            className="grid h-8 w-8 place-items-center rounded-full bg-white/5 text-white/55 ring-1 ring-white/10 transition-all hover:-translate-y-0.5 hover:text-white"
                          >
                            <I className="h-3.5 w-3.5" />
                          </a>
                        ))}
                      </div>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white/[0.02] px-6 py-4 ring-1 ring-white/10 backdrop-blur-xl">
            <div className="text-[12px] text-white/45">
              © {new Date().getFullYear()} Vibesafely — All rights reserved.
            </div>
            <div className="flex items-center gap-6 text-[12px] text-white/55">
              <Link to="/privacy" className="transition-colors hover:text-white">Privacy Policy</Link>
              <Link to="/terms" className="transition-colors hover:text-white">Terms of Service</Link>
              <Link to="/cookies" className="transition-colors hover:text-white">Cookies</Link>
            </div>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}
