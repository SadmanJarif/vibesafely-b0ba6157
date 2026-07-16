import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  ArrowRight, ScanSearch, Bot, AlertTriangle, Lock, Zap,
  Database, Key, ShieldCheck, Eye, FileText, Users, Rocket, Building2,
  KeyRound, Globe, EyeOff, Hash, BookOpen, Award,
  Layers, Flame, Sparkles, Crosshair,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/SectionLabel";
import { NewsletterCTA } from "@/components/NewsletterCTA";
import { FinalCTAStats } from "@/components/FinalCTAStats";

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
  return (
    <>
      {/* TWO-UP CONTEXT — who's watching / what we won't do */}
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-6xl gap-5 px-6 py-14 md:grid-cols-2">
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
            <div
              key={c.title}
              className="group relative overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-8 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/70 hover:shadow-[0_20px_60px_-30px_var(--primary)]"
            >
              <div className="pointer-events-none absolute inset-x-0 -top-px h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
                <c.icon className="h-3.5 w-3.5 text-primary" />
                {c.label}
              </div>
              <h3 className="mt-5 font-display text-2xl leading-tight tracking-tight md:text-3xl">{c.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* WHO IT'S FOR */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 text-center md:py-24">
          <SectionLabel n="01">who it's for</SectionLabel>
          <h2 className="mt-6 font-display text-4xl tracking-tight md:text-5xl">
            Who is <em className="text-primary">VibeSafely</em> for?
          </h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              { icon: Rocket, t: "Solo founders", b: "Shipping AI-built MVPs solo. You need a security net, not a $8k engagement." },
              { icon: Users, t: "Dev studios", b: "Client work in Lovable/Bolt. Ship a trust page with every handoff." },
              { icon: Building2, t: "Agencies at scale", b: "Bulk scanning across a portfolio. Diff-aware alerts, weekly rollups." },
            ].map((a) => (
              <div
                key={a.t}
                className="group relative overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-8 text-left backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/70 hover:shadow-[0_20px_60px_-30px_var(--primary)]"
              >
                <div className="inline-grid h-10 w-10 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
                  <a.icon className="h-5 w-5" strokeWidth={2} />
                </div>
                <h3 className="mt-5 font-display text-2xl tracking-tight">{a.t}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY VIBESAFELY — differentiators */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <div className="text-center">
            <SectionLabel n="02">why vibesafely</SectionLabel>
            <h2 className="mt-6 font-display text-4xl tracking-tight md:text-5xl">
              Built for the way <em className="text-primary">AI builders</em> break.
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">
              Generic scanners run the same checklist on everything. VibeSafely knows
              the failure modes specific to AI-builder stacks — and proves them.
            </p>
          </div>
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Eye,
                t: "Active data-accessibility probing",
                b: "Most scanners check that an RLS policy exists. We confirm whether your anon key can actually read protected rows — the difference between a checkbox and an answer.",
              },
              {
                icon: Layers,
                t: "Cross-stack in one pass",
                b: "Supabase, Firebase, Vercel, raw REST and GraphQL — one scan, one report. No stitching together five tools that each see half the picture.",
              },
              {
                icon: Flame,
                t: "BaaS-aware by design",
                b: "VibeSafely understands Supabase, Firebase and Clerk natively — so it knows when an exposed key is expected and when it's a five-alarm fire.",
              },
              {
                icon: Sparkles,
                t: "AI-ready fixes",
                b: "Every finding ships with a remediation prompt engineered for Cursor, Claude Code and Windsurf. Paste it in, ship the fix, re-scan to confirm.",
              },
              {
                icon: ShieldCheck,
                t: "Non-destructive by design",
                b: "Read-only GETs and introspection only. VibeSafely never writes, never deletes, never submits credentials. Your data is exactly as you left it.",
              },
              {
                icon: Crosshair,
                t: "Authorized targets only",
                b: "Scope is enforced in the tool, not left to a checkbox. VibeSafely scans the host you point it at and nothing else — ethical by construction.",
              },
            ].map((c) => (
              <div
                key={c.t}
                className="group relative overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-7 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/70 hover:shadow-[0_20px_60px_-30px_var(--primary)]"
              >
                <div className="inline-grid h-10 w-10 place-items-center rounded-lg border border-primary/40 bg-primary/10">
                  <c.icon className="h-4 w-4 text-primary" strokeWidth={2} aria-hidden />
                </div>
                <h3 className="mt-5 font-display text-lg tracking-tight">{c.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{c.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 text-center md:py-24">
          <SectionLabel n="02">how it works</SectionLabel>
          <h2 className="mt-6 font-display text-4xl tracking-tight md:text-5xl">
            From URL to <em className="text-primary">fix prompt</em> in ~2 min.
          </h2>
          <div className="mt-14 grid gap-5 text-left md:grid-cols-3">
            {[
              { n: "01", icon: ScanSearch, t: "Paste your URL", b: "Starter scan: 10 checks. No install, no SDK." },
              { n: "02", icon: Zap, t: "Get findings", b: "Severity-ranked, deduped, with reproduction steps." },
              { n: "03", icon: Bot, t: "Paste the fix", b: "Tailored to Lovable / Bolt / Cursor. Closes on next deploy." },
            ].map((s) => (
              <div
                key={s.n}
                className="group relative overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-7 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/70 hover:shadow-[0_20px_60px_-30px_var(--primary)]"
              >
                <div className="grid h-10 w-10 place-items-center rounded-lg border border-primary/60 bg-primary/10 font-mono text-sm font-bold text-primary">
                  {s.n}
                </div>
                <s.icon className="mt-5 h-5 w-5 text-foreground" />
                <h3 className="mt-4 font-display text-2xl">{s.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* NUMBERS */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 text-center md:py-24">
          <SectionLabel n="03">the numbers</SectionLabel>
          <h2 className="mt-6 font-display text-4xl tracking-tight md:text-5xl">
            In case you sent them to their AI.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Aggregated across anonymized scans on the VibeSafely platform.
          </p>
          <div className="mx-auto mt-12 grid max-w-4xl grid-cols-2 gap-4 md:grid-cols-4">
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
              <div
                key={s.k}
                className="rounded-2xl border border-border/60 bg-card/50 px-5 py-8 backdrop-blur-sm transition-all hover:border-primary/40 hover:bg-card/70"
              >
                <div className="font-display text-4xl tracking-tight text-primary md:text-5xl">{s.v}</div>
                <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{s.k}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHAT WE SCAN FOR */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <SectionLabel n="04">what we scan for</SectionLabel>
          <h2 className="mt-6 max-w-3xl font-display text-4xl tracking-tight md:text-5xl">
            Every failure mode <em className="text-primary">AI codegen</em> ships to prod.
          </h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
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
                className="group relative overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-7 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/70 hover:shadow-[0_20px_60px_-30px_var(--primary)]"
              >
                <div className="inline-grid h-10 w-10 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
                  <f.icon className="h-5 w-5" strokeWidth={2} />
                </div>
                <h3 className="mt-5 font-display text-xl tracking-tight">{f.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.b}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* TRUST BADGE CALLOUT */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
          <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card/50 p-8 backdrop-blur-sm md:p-12">
            <div aria-hidden className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
            <div aria-hidden className="absolute -left-24 -bottom-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
            <div className="relative grid gap-8 md:grid-cols-[auto_1fr_auto] md:items-center">
              <div className="grid h-20 w-20 place-items-center rounded-2xl border border-primary/50 bg-primary/10 text-primary shadow-[0_0_40px_-10px_var(--primary)]">
                <Award className="h-8 w-8" strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">// earn a trust badge</div>
                <h3 className="mt-3 font-display text-2xl leading-tight tracking-tight md:text-3xl">
                  Pass a scan. Get a public trust page.
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  Every scan gets a shareable report at <span className="font-mono text-foreground">/trust/&lt;you&gt;</span>. Drop the badge in your footer or README.
                </p>
              </div>
              <Button asChild variant="outline" className="font-mono">
                <Link to="/auth" search={{ mode: "signup" }}>see an example →</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* PRICING TEASER */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <SectionLabel n="05">pricing</SectionLabel>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-2xl font-display text-4xl tracking-tight md:text-5xl">
              Free to start. <em className="text-primary">Cheaper than one breach.</em>
            </h2>
            <Button asChild variant="ghost" className="font-mono">
              <Link to="/pricing">full pricing →</Link>
            </Button>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              { tier: "starter", price: "free", note: "10 checks, one URL, one scan." },
              { tier: "deep", price: "$15", note: "70+ checks, crawl, RLS probe, CSRF heuristics.", hot: true },
              { tier: "continuous", price: "$50/mo", note: "Daily re-scans, alerts, diffs." },
            ].map((p) => (
              <div
                key={p.tier}
                className={`group relative overflow-hidden rounded-2xl border p-8 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_60px_-30px_var(--primary)] ${
                  p.hot
                    ? "border-primary/50 bg-card/80 shadow-[0_20px_60px_-30px_var(--primary)]"
                    : "border-border/60 bg-card/50 hover:border-primary/40 hover:bg-card/70"
                }`}
              >
                {p.hot && (
                  <span className="absolute right-4 top-4 rounded-full border border-primary bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
                    most useful
                  </span>
                )}
                <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">{p.tier}</div>
                <div className="mt-4 font-display text-5xl tracking-tight">{p.price}</div>
                <p className="mt-3 text-sm text-muted-foreground">{p.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FREE SECURITY TOOLS */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <SectionLabel n="06">free tools</SectionLabel>
              <h2 className="mt-6 max-w-2xl font-display text-4xl tracking-tight md:text-5xl">
                Free security tools <em className="text-primary">for developers.</em>
              </h2>
            </div>
            <Button asChild variant="ghost" className="font-mono">
              <Link to="/tools">all 13 tools →</Link>
            </Button>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 md:grid-cols-4">
            {[
              { to: "/tools/jwt", n: "01", name: "JWT Debugger", icon: KeyRound, b: "Decode & verify tokens client-side." },
              { to: "/tools/csp", n: "02", name: "CSP Evaluator", icon: ShieldCheck, b: "Grade your CSP A–F with fixes." },
              { to: "/tools/secrets", n: "03", name: "Secret Scanner", icon: EyeOff, b: "30+ patterns for keys in .env / code." },
              { to: "/tools/hash", n: "04", name: "Hash Generator", icon: Hash, b: "MD5 → SHA-512, all client-side." },
            ].map((t) => (
              <Link
                key={t.to}
                to={t.to as "/tools/jwt"}
                className="group flex flex-col gap-3 rounded-2xl border border-border/60 bg-card/50 p-6 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/70 hover:shadow-[0_20px_60px_-30px_var(--primary)]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">{t.n}</span>
                  <t.icon className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                </div>
                <h3 className="font-display text-lg tracking-tight">{t.name}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">{t.b}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-[1fr_2fr] md:py-24">
          <div>
            <SectionLabel n="07">faq</SectionLabel>
            <h2 className="mt-6 font-display text-4xl tracking-tight">
              Frequently asked <em className="text-primary">questions.</em>
            </h2>
          </div>
          <div className="divide-y divide-border border-y border-border">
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
              <details key={item.q} className="group py-5">
                <summary
                  aria-label={`FAQ: ${item.q}`}
                  className="flex cursor-pointer items-center justify-between gap-4 list-none font-mono text-sm"
                >
                  <span>{item.q}</span>
                  <span className="text-primary transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA + OUTCOME STATS */}
      <FinalCTAStats />

      {/* SECURITY GUIDES */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <SectionLabel n="08">guides</SectionLabel>
          <h2 className="mt-6 max-w-2xl font-display text-4xl tracking-tight md:text-5xl">
            Security guides & <em className="text-primary">resources.</em>
          </h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              { to: "/guides/is-lovable-secure", icon: BookOpen, t: "Is Lovable secure?", b: "The honest answer plus the 5 checks every Lovable app needs before launch." },
              { to: "/responsible-use", icon: ShieldCheck, t: "Responsible use policy", b: "Who you can scan, how to prove authorization, and what we log." },
              { to: "/privacy", icon: FileText, t: "Privacy & data handling", b: "What we store, how long, and how to delete everything in one click." },
            ].map((g) => (
              <Link
                key={g.to}
                to={g.to as "/privacy"}
                className="group flex flex-col gap-4 rounded-2xl border border-border/60 bg-card/50 p-7 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/70 hover:shadow-[0_20px_60px_-30px_var(--primary)]"
              >
                <div className="inline-grid h-10 w-10 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
                  <g.icon className="h-5 w-5" strokeWidth={2} />
                </div>
                <h3 className="font-display text-xl tracking-tight">{g.t}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{g.b}</p>
                <span className="mt-auto inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.18em] text-primary opacity-0 transition-opacity group-hover:opacity-100">
                  read <ArrowRight className="h-3 w-3" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* NEWSLETTER */}
      <NewsletterCTA />
    </>
  );
}