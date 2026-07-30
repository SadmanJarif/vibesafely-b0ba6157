import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import RoastSection from "@/components/landing/RoastSection";
import { useQuery, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import {
  ArrowRight, ScanSearch, Bot, AlertTriangle, Lock, Zap,
  Database, Key, ShieldCheck, Eye, FileText, Users, Rocket, Building2,
  Globe, EyeOff, Check,
  Layers, Flame, Sparkles, Crosshair,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/SectionLabel";
import { NewsletterCTA } from "@/components/NewsletterCTA";
import { FinalCTAStats } from "@/components/FinalCTAStats";

const plansLandingQuery = queryOptions({
  queryKey: ["plans", "public"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("plans")
      .select("id, slug, name, description, price_cents, interval, features, sort_order")
      .eq("active", true)
      .order("sort_order");
    if (error) throw error;
    return data;
  },
  staleTime: 5 * 60_000,
});

function formatPlanPrice(cents: number, interval: string) {
  if (cents === 0) return "Free";
  const dollars = (cents / 100).toFixed(0);
  if (interval === "month") return `$${dollars}/mo`;
  return `$${dollars}`;
}

function billingModelForSlug(slug: string): { label: string; detail: string } {
  switch (slug) {
    case "starter":
      return { label: "One-time payment", detail: "Pay once. Full report + Verify Fix included." };
    case "deep":
      return { label: "One-time payment", detail: "Pay once per scan. No recurring charge." };
    case "continuous":
      return { label: "Monthly subscription", detail: "Billed monthly. Cancel any time." };
    default:
      return { label: "", detail: "" };
  }
}

type LandingStats = {
  completed_scans: number | null;
  secrets_found: number | null;
  exposed_tables_found: number | null;
  median_scan_seconds: number | null;
} | undefined;

/**
 * All landing-page sections BELOW the fold. Structure follows the
 * editorial reference: two-up context → audience → how → numbers →
 * what we scan → trust badge → pricing → free tools → FAQ → CTA →
 * guides → newsletter.
 */
export default function LandingBelowFold({
  hasStats,
  stats,
}: {
  hasStats: boolean;
  stats: LandingStats;
}) {
  const cardBase =
    "group relative overflow-hidden rounded-2xl border border-border bg-card/50 card-sheen hover-lift-primary hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_24px_60px_-24px_var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
  return (
    <>
      {/* TWO-UP CONTEXT — who's watching / what we won't do */}
      <section>
        <div className="mx-auto grid max-w-6xl gap-4 px-6 py-16 md:grid-cols-2 md:gap-6 md:py-20">
          {[
            {
              icon: Eye,
              label: "// who's watching",
              title: "Attackers scan your URL the day you ship.",
              body: "Automated crawlers hit every new domain within hours. If .env is public or your keys are in the bundle, they'll find them before you do.",
            },
            {
              icon: ShieldCheck,
              label: "// what we won't do",
              title: "Read-only. No writes, no brute-force.",
              body: "Safe probes at low rate. Secrets stored as last-4 only. Every scan requires you to authorize the target — see /responsible-use.",
            },
          ].map((c) => (
            <div key={c.title} className={`${cardBase} p-7 md:p-9`}>
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
                <c.icon className="h-3.5 w-3.5" />
                {c.label}
              </div>
              <h3 className="mt-5 font-display text-2xl leading-tight tracking-tight md:text-3xl">{c.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* WHO IT'S FOR */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="orbs">
          <div className="orb left-[8%] top-[15%] h-56 w-56 bg-primary/25" />
          <div className="orb right-[10%] bottom-[10%] h-64 w-64 bg-[color:var(--primary-glow)]/20 [animation-delay:-8s]" />
        </div>
        <div className="relative mx-auto max-w-6xl px-6 py-20 text-center md:py-24">
          <SectionLabel n="01">who it's for</SectionLabel>
          <h2 className="mt-6 font-display text-3xl tracking-tight sm:text-4xl md:text-5xl">
            Who is <em className="grad-text not-italic">VibeSafely</em> for?
          </h2>
          <div className="mt-12 grid gap-4 md:grid-cols-3 md:gap-5">
            {[
              { n: "01 / solo", icon: Rocket, t: "Solo founders", b: "Shipping AI-built MVPs solo. You need a security net, not a $8k engagement." },
              { n: "02 / studios", icon: Users, t: "Dev studios", b: "Client work in Lovable/Bolt. Ship a trust page with every handoff." },
              { n: "03 / agencies", icon: Building2, t: "Agencies at scale", b: "Bulk scanning across a portfolio. Diff-aware alerts, weekly rollups." },
            ].map((a) => (
              <div key={a.t} className={`${cardBase} p-7 text-left md:p-8`}>
                <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">{a.n}</div>
                <div className="icon-tile mt-5 transition-transform group-hover:scale-105">
                  <a.icon className="h-4 w-4" strokeWidth={2} />
                </div>
                <h3 className="mt-5 font-display text-xl tracking-tight sm:text-2xl">{a.t}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY VIBESAFELY — differentiators */}
      <section>
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <div className="text-center">
            <SectionLabel n="02">why vibesafely</SectionLabel>
            <h2 className="mt-6 font-display text-3xl tracking-tight sm:text-4xl md:text-5xl">
              Built for the way <em className="grad-text not-italic">AI builders</em> break.
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              Generic scanners run the same checklist on everything. VibeSafely knows
              the failure modes specific to AI-builder stacks — and proves them.
            </p>
          </div>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 md:grid-cols-3 md:gap-5">
            {[
              { icon: Eye, t: "Active data-accessibility probing", b: "Most scanners check that an RLS policy exists. We confirm whether your anon key can actually read protected rows — the difference between a checkbox and an answer." },
              { icon: Layers, t: "Cross-stack in one pass", b: "Supabase, Firebase, Vercel, raw REST and GraphQL — one scan, one report. No stitching together five tools that each see half the picture." },
              { icon: Flame, t: "BaaS-aware by design", b: "VibeSafely understands Supabase, Firebase and Clerk natively — so it knows when an exposed key is expected and when it's a five-alarm fire." },
              { icon: Sparkles, t: "AI-ready fixes", b: "Every finding ships with a remediation prompt engineered for Cursor, Claude Code and Windsurf. Paste it in, ship the fix, re-scan to confirm." },
              { icon: ShieldCheck, t: "Non-destructive by design", b: "Read-only GETs and introspection only. VibeSafely never writes, never deletes, never submits credentials. Your data is exactly as you left it." },
              { icon: Crosshair, t: "Authorized targets only", b: "Scope is enforced in the tool, not left to a checkbox. VibeSafely scans the host you point it at and nothing else — ethical by construction." },
            ].map((c) => (
              <div key={c.t} className={`${cardBase} p-6 md:p-7`}>
                <div className="icon-tile transition-transform group-hover:scale-105 group-hover:rotate-[-4deg]">
                  <c.icon className="h-4 w-4" strokeWidth={2} aria-hidden />
                </div>
                <h3 className="mt-5 font-display text-lg tracking-tight">{c.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{c.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section>
        <div className="mx-auto max-w-6xl px-6 py-20 text-center md:py-24">
          <SectionLabel n="03">how it works</SectionLabel>
          <h2 className="mt-6 font-display text-3xl tracking-tight sm:text-4xl md:text-5xl">
            From URL to <em className="grad-text not-italic">fix prompt</em> in ~2 min.
          </h2>
          <div className="mt-14 grid gap-4 text-left md:grid-cols-3 md:gap-5">
            {[
              { n: "01", icon: ScanSearch, t: "Paste your URL", b: "Starter scan: 10 checks. No install, no SDK." },
              { n: "02", icon: Zap, t: "Get findings", b: "Severity-ranked, deduped, with reproduction steps." },
              { n: "03", icon: Bot, t: "Paste the fix", b: "Tailored to Lovable / Bolt / Cursor. Closes on next deploy." },
            ].map((s) => (
              <div key={s.n} className={`${cardBase} p-7 md:p-8`}>
                <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
                  <span className="h-px w-6 bg-primary" />
                  step {s.n}
                </div>
                <div className="icon-tile mt-5 transition-transform group-hover:scale-105">
                  <s.icon className="h-4 w-4" />
                </div>
                <h3 className="mt-5 font-display text-2xl tracking-tight">{s.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* NUMBERS */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="orbs">
          <div className="orb left-[45%] top-[10%] h-60 w-60 bg-primary/20" />
        </div>
        <div className="relative mx-auto max-w-6xl px-6 py-20 text-center md:py-24">
          <SectionLabel n="04">the numbers</SectionLabel>
          <h2 className="mt-6 font-display text-3xl tracking-tight sm:text-4xl md:text-5xl">
            In case you sent them to their AI.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Aggregated across anonymized scans on the VibeSafely platform.
          </p>
          <div className="mx-auto mt-12 grid max-w-4xl grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {(hasStats && stats
              ? [
                  { v: stats.completed_scans !== null ? stats.completed_scans.toLocaleString() : "—", k: "scans run" },
                  { v: stats.secrets_found !== null ? stats.secrets_found.toLocaleString() : "—", k: "secrets found" },
                  { v: stats.exposed_tables_found !== null ? stats.exposed_tables_found.toLocaleString() : "—", k: "exposed tables" },
                  { v: stats.median_scan_seconds !== null ? `${stats.median_scan_seconds}s` : "—", k: "median scan" },
                ]
              : [
                  { v: "18.5%", k: "apps with leaked keys" },
                  { v: "98%", k: "scans finding ≥1 issue" },
                  { v: "175", k: "checks in deep scan" },
                  { v: "<2m", k: "to first finding" },
                ]
            ).map((s) => (
              <div key={s.k} className={`${cardBase} px-4 py-6 sm:py-8`}>
                <div className="font-display text-3xl tracking-tight grad-text sm:text-4xl md:text-5xl">{s.v}</div>
                <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{s.k}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* THE PATTERN — research-backed stats with citations */}
      <section>
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <SectionLabel n="05">the pattern</SectionLabel>
            <h2 className="mt-6 font-display text-3xl tracking-tight sm:text-4xl md:text-5xl">
              Builders move fast.
              <br />
              <em className="grad-text not-italic">The same holes ship every time.</em>
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              AI code generators reproduce a predictable set of security defects. That&apos;s
              exactly what makes them findable.
            </p>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 md:grid-cols-4 md:gap-5">
            {[
              {
                v: "10.3%",
                l: "of sampled Lovable apps exposed real user data through missing Row-Level Security",
                src: "vibe-eval.com",
              },
              {
                v: "98%",
                l: "of apps behind a public Supabase URL had at least one exploitable issue",
                src: "CVE-2025-48757",
              },
              {
                v: "37.6%",
                l: "more critical vulnerabilities after just five AI build iterations",
                src: "symbioticsec.ai",
              },
              {
                v: "5x",
                l: "more vulnerabilities creep in per build loop — caught only when you scan deliberately",
                src: "VibeSafely research",
              },
            ].map((s) => (
              <div key={s.src} className={`${cardBase} flex h-full flex-col p-6 md:p-7`}>
                <div className="font-display text-4xl tracking-tight grad-text sm:text-5xl">
                  {s.v}
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{s.l}</p>
                <div className="mt-auto pt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-primary/80">
                  src · {s.src}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHAT WE SCAN FOR */}
      <section>
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <SectionLabel n="06">what we scan for</SectionLabel>
          <h2 className="mt-6 max-w-3xl font-display text-3xl tracking-tight sm:text-4xl md:text-5xl">
            Every failure mode <em className="grad-text not-italic">AI codegen</em> ships to prod.
          </h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 md:grid-cols-3 md:gap-5">
            {[
              { icon: Key, t: "Exposed API keys", b: "Stripe, OpenAI, Supabase service_role — anywhere they land in the bundle or /.env." },
              { icon: Database, t: "Open databases", b: "Anon-readable tables, missing RLS, public buckets full of customer files." },
              { icon: Lock, t: "Broken auth", b: "Client-side admin gates, reset flows that auto-login, JWT alg:none." },
              { icon: AlertTriangle, t: "Missing headers", b: "CSP, HSTS, X-Frame-Options — the free defense-in-depth layer nobody sets." },
              { icon: Globe, t: "CORS holes", b: "Origin reflection, null origin acceptance, credentials on wildcard responses." },
              { icon: EyeOff, t: "Secret leaks", b: "Private keys, .git exposure, source maps in production, debug endpoints." },
            ].map((f) => (
              <motion.div
                key={f.t}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.3 }}
                className={`${cardBase} p-6 md:p-7`}
              >
                <div className="icon-tile transition-transform group-hover:scale-105">
                  <f.icon className="h-4 w-4" strokeWidth={2} />
                </div>
                <h3 className="mt-5 font-display text-xl tracking-tight">{f.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.b}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <RoastSection />

      {/* PRICING TEASER */}
      <section>
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <SectionLabel n="08">pricing</SectionLabel>
          <div className="mt-6 max-w-3xl">
            <h2 className="font-display text-3xl tracking-tight sm:text-4xl md:text-5xl">
              Honest pricing for <em className="grad-text not-italic">honest scans.</em>
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
              Free to start. $15 for the deep pass. $50/mo when you want it always on. No hidden
              fees, no surprise renewals — cancel or delete any scan in one click.
            </p>
          </div>
          <PricingCards />
        </div>
      </section>

      {/* FAQ */}
      <section>
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-[1fr_2fr] md:py-24">
          <div>
            <SectionLabel n="09">faq</SectionLabel>
            <h2 className="mt-6 font-display text-3xl tracking-tight sm:text-4xl">
              Frequently asked <em className="grad-text not-italic">questions.</em>
            </h2>
          </div>
          <div className="flex flex-col gap-3">
            {[
              { q: "Do I need to install anything?", a: "No. Paste a public URL — we scan from the outside, the way an attacker would." },
              { q: "Will scanning break my app?", a: "Starter and Deep scans only send safe, read-only requests at low rate. We never write data or attempt destructive payloads." },
              { q: "What's in the free Starter Scan?", a: "10 core checks: exposed keys, missing security headers, open CORS, public /.env or /.git, mixed content, and an RLS hint when we detect Supabase." },
              { q: "Can I share the report?", a: "Yes — every completed scan has a public trust page you can link from your footer or README." },
              { q: "How does Continuous Protection differ?", a: "We re-scan the URL daily, diff against the prior run, and only notify you when something NEW lands. Dismiss findings once and they stay dismissed across scans." },
              { q: "Do you support webhooks?", a: "Yes — point us at any Slack-compatible incoming-webhook URL and we'll POST a JSON {text} payload when new critical findings appear." },
              { q: "What happens to scan data?", a: "Findings live in your account. Anything attacker-sensitive (full secrets, raw evidence) is truncated. You can delete a scan at any time." },
              { q: "Is this a replacement for a real pentest?", a: "No. We catch the high-volume, AI-codegen-shaped mistakes that ship daily. For SOC 2 / compliance, pair us with a human pentest once a year." },
              { q: "Can I legally scan any site?", a: "No — you may only scan URLs you own or have written permission to test. Every scan requires an authorization acknowledgement (checkbox in the UI, authorization_ack:true in the API). See our Responsible Use Policy at /responsible-use." },
              { q: "How accurate is it? What about false positives?", a: "Every finding ships with severity, evidence, and a confidence tier: confirmed, likely, or possible. Only confirmed + likely findings count toward your grade. Anything you dismiss or mark false-positive stays hidden on future scans." },
              { q: "How do you handle my scan data?", a: "Secrets are truncated to the last 4 characters before storage — we never persist full keys. Evidence snippets are trimmed to the minimum. Everything is encrypted at rest and you can delete any scan at any time." },
            ].map((item) => (
              <details
                key={item.q}
                className="group overflow-hidden rounded-2xl border border-border bg-card/40 card-sheen hover-lift-primary open:border-primary/40 open:shadow-[0_18px_50px_-20px_var(--primary)]"
              >
                <summary
                  aria-label={`FAQ: ${item.q}`}
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-4 list-none rounded-2xl px-5 py-4 font-mono text-[13.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-6 sm:py-5 sm:text-sm"
                >
                  <span className="min-w-0 pr-2 leading-snug">{item.q}</span>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border bg-background text-muted-foreground transition-transform group-open:rotate-45 group-open:border-primary/40 group-open:bg-primary/15 group-open:text-primary">
                    +
                  </span>
                </summary>
                <p className="max-w-2xl px-5 pb-5 text-sm leading-relaxed text-muted-foreground sm:px-6 sm:pb-6">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA + OUTCOME STATS */}
      <FinalCTAStats />

      {/* NEWSLETTER */}
      <NewsletterCTA />
    </>
  );
}

function PricingCards() {
  const { data: plans, isLoading, error } = useQuery(plansLandingQuery);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setSignedIn(!!data.session);
    });
    return () => {
      mounted = false;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="mt-12 grid gap-4 md:grid-cols-3 md:gap-5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-[560px] animate-pulse rounded-2xl border border-border bg-card/40"
          />
        ))}
      </div>
    );
  }
  if (error || !plans || plans.length === 0) {
    return (
      <div className="mt-10 rounded-2xl border border-border bg-card/40 p-6 text-sm text-muted-foreground">
        Pricing is temporarily unavailable.{" "}
        <Link to="/pricing" className="text-primary underline-offset-4 hover:underline">
          View full pricing →
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-12 grid gap-4 md:grid-cols-3 md:gap-5">
      {plans.map((p, i) => {
        const features = (Array.isArray(p.features) ? p.features : []) as string[];
        const highlight = i === 1;
        const bm = billingModelForSlug(p.slug);
        const ctaHref =
          p.slug === "starter"
            ? signedIn
              ? "/billing?first=1"
              : "/auth?mode=signup&next=%2Fbilling%3Ffirst%3D1"
            : "/billing";
        const ctaLabel =
          p.slug === "starter"
            ? "buy starter scan"
            : p.slug === "deep"
              ? "buy deep scan"
              : "start subscription";
        return (
          <div
            key={p.id}
            className={
              highlight
                ? "relative flex flex-col overflow-hidden rounded-2xl border border-primary/40 bg-primary/[0.06] p-8 shadow-[0_30px_80px_-30px_var(--primary),0_0_0_1px_color-mix(in_oklch,var(--primary)_18%,transparent)_inset] hover-lift-primary hover:-translate-y-1.5 card-sheen"
                : "group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card/50 p-8 card-sheen hover-lift-primary hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_24px_60px_-24px_var(--primary)]"
            }
          >
            {highlight && (
              <span className="absolute right-4 top-4 rounded-full border border-primary/60 bg-primary/15 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
                most useful
              </span>
            )}
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              plan · 0{i + 1}
            </div>
            <h3 className="mt-3 font-display text-2xl tracking-tight sm:text-3xl">{p.name}</h3>
            <div className="mt-6 flex items-baseline gap-2">
              <span
                className={`font-display text-4xl tracking-tight sm:text-5xl ${highlight ? "grad-text" : ""}`}
              >
                {formatPlanPrice(p.price_cents, p.interval)}
              </span>
              {p.interval === "once" && p.price_cents > 0 && (
                <span className="font-mono text-xs text-muted-foreground">/ one-time</span>
              )}
            </div>
            {bm.label && (
              <div className="mt-3 border-l-2 border-primary/40 pl-3">
                <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
                  {bm.label}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{bm.detail}</div>
              </div>
            )}
            {p.description && (
              <p className="mt-4 text-sm text-muted-foreground">{p.description}</p>
            )}
            <ul className="mt-6 space-y-3 border-t border-border pt-6 text-sm">
              {features.map((f) => (
                <li key={f} className="flex items-start gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={3} aria-hidden />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex-1" />
            <Button
              asChild
              className="w-full font-mono"
              variant={highlight ? "default" : "outline"}
            >
              <a
                href={ctaHref}
                onClick={() =>
                  track("pricing_tier_click", {
                    tier: p.slug,
                    plan_name: p.name,
                    price_cents: p.price_cents,
                    location: "landing",
                    destination: p.slug === "starter" && !signedIn ? "signup" : "billing",
                  })
                }
              >
                {ctaLabel} <ArrowRight className="h-4 w-4" />
              </a>
            </Button>
          </div>
        );
      })}
    </div>
  );
}