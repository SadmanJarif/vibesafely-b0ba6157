import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  ArrowRight, ScanSearch, Bot, AlertTriangle, Lock, Zap,
  Database, Key, ShieldCheck, Eye, Bell,
  Check, X, Copy, GitBranch, Workflow, ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/SectionLabel";
import { SeverityPill } from "@/components/SeverityPill";
import { NewsletterCTA } from "@/components/NewsletterCTA";
import { FinalCTAStats } from "@/components/FinalCTAStats";

const TICKER = [
  "stripe live key in /assets/index.js",
  "supabase profiles table — readable by anon",
  "/.env returned 200 OK",
  "openai key in vite bundle",
  "admin route gated client-side only",
  "cookies missing httponly + samesite",
  "csp allows unsafe-inline",
  "service_role JWT shipped to browser",
  "open redirect via ?next=",
];

function renderCell(v: string) {
  if (v === "yes") return <Check className="mx-auto h-4 w-4 text-primary" strokeWidth={3} />;
  if (v === "no") return <X className="mx-auto h-4 w-4 text-muted-foreground/60" strokeWidth={2.5} />;
  return v;
}

function SampleFinding({
  severity, icon: Icon, title, evidence, fix,
}: {
  severity: "critical" | "high" | "medium";
  icon: typeof Key;
  title: string;
  evidence: string;
  fix: string;
}) {
  return (
    <div className="flex flex-col border border-border bg-card">
      <div className="flex items-start gap-3 border-b border-border p-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center border border-border bg-background text-foreground">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <SeverityPill severity={severity} />
          <h3 className="mt-2 font-display text-lg leading-tight tracking-tight">{title}</h3>
        </div>
      </div>
      <div className="space-y-4 p-5">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">evidence</div>
          <pre className="mt-1.5 overflow-x-auto border border-border bg-background p-2.5 font-mono text-[11px] text-muted-foreground">{evidence}</pre>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">fix prompt</div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground/70">
              <Copy className="h-3 w-3" /> copyable
            </span>
          </div>
          <p className="mt-1.5 border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-foreground/80">
            {fix}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * All landing-page sections BELOW the fold (from "what we catch" to CTA
 * and footer). Extracted into its own module so it ships as a separate
 * lazy chunk — the hero paints without waiting on this JS.
 */
export default function LandingBelowFold() {
  return (
    <>
      {/* WHAT WE CATCH */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <SectionLabel n="01">what we catch</SectionLabel>
          <h2 className="mt-6 max-w-3xl font-display text-4xl tracking-tight md:text-5xl">
            The exact failure modes AI code-gen tools shipped to production this month.
          </h2>
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.2 }}
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
            className="mt-14 grid gap-px overflow-hidden border border-border bg-border md:grid-cols-3"
          >
            {[
              { icon: AlertTriangle, title: "Exposed secrets", body: "Service-role keys leaked into the bundle. Hardcoded OpenAI keys. .env contents shipped to the browser." },
              { icon: Lock, title: "Open databases", body: "Tables anyone can read or write. Missing RLS policies. Public buckets full of customer files." },
              { icon: Bot, title: "Broken auth", body: "Routes that look protected but aren't. Admin checks done client-side. Reset flows that auto-log in." },
            ].map((f) => (
              <motion.div
                key={f.title}
                variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
                className="bg-background p-8"
              >
                <div className="flex items-center gap-3">
                  <f.icon className="h-4 w-4 text-primary" strokeWidth={2.5} />
                  <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">vector</span>
                </div>
                <h3 className="mt-6 font-display text-2xl">{f.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* SAMPLE FINDINGS */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <SectionLabel n="02">what a finding looks like</SectionLabel>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-2xl font-display text-4xl tracking-tight md:text-5xl">
              Receipts, not vibes.<br />
              <em className="text-primary">Every finding ships with evidence + a paste-ready fix.</em>
            </h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Real samples from anonymized scans. Click "copy" in your dashboard, paste into Lovable / Bolt / Cursor, ship.
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            <SampleFinding
              severity="critical"
              icon={Key}
              title="Stripe live secret in /assets/index-DkLp.js"
              evidence={`sk_live_51N9k…RXm2  (line 4,318)`}
              fix={`Please move the Stripe secret key out of the client bundle. Create a server function that returns only what the UI needs, and read STRIPE_SECRET_KEY from process.env inside it.`}
            />
            <SampleFinding
              severity="high"
              icon={Database}
              title={`Supabase table "profiles" readable by anon`}
              evidence={`[{"id":"…","email":"…","stripe_id":"…"}]`}
              fix={`Enable RLS on public.profiles and add a SELECT policy scoped to auth.uid() = user_id. Then rotate the anon key in case it has been scraped.`}
            />
            <SampleFinding
              severity="medium"
              icon={Lock}
              title="Cookies set without HttpOnly + SameSite"
              evidence={`Set-Cookie: session=…; Path=/`}
              fix={`Set HttpOnly, Secure, and SameSite=Lax on every auth cookie. If you store JWTs in localStorage, move them to an HttpOnly cookie instead so XSS can't steal them.`}
            />
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <SectionLabel n="03">how it works</SectionLabel>
          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {[
              { n: "01", icon: ScanSearch, t: "Paste your URL", b: "Free Starter Scan in 2-3 min. No install, no SDK." },
              { n: "02", icon: Zap, t: "Get findings", b: "Severity-ranked, deduped, with reproduction steps." },
              { n: "03", icon: Bot, t: "Paste the fix prompt", b: "Tailored to Lovable / Bolt / Cursor. Closes on next deploy." },
            ].map((s) => (
              <div key={s.n} className="border-l border-border pl-6">
                <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">step {s.n}</div>
                <s.icon className="mt-5 h-5 w-5 text-foreground" />
                <h3 className="mt-4 font-display text-2xl">{s.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* THREAT TICKER */}
      <section className="overflow-hidden border-b border-border bg-card/40 py-5" aria-hidden="true">
        <div className="ticker-track flex gap-12 whitespace-nowrap font-mono text-[12px] uppercase tracking-[0.2em] text-muted-foreground">
          {[...TICKER, ...TICKER].map((t, i) => (
            <span key={i} className="inline-flex items-center gap-3">
              <span className="text-primary">●</span>
              <span>{t}</span>
            </span>
          ))}
        </div>
      </section>

      {/* BUILT FOR */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <SectionLabel n="04">built for vibe-coders</SectionLabel>
          <h2 className="mt-6 max-w-3xl font-display text-4xl tracking-tight md:text-5xl">
            Speaks the dialect of your AI stack.
          </h2>
          <div className="mt-14 grid gap-px overflow-hidden border border-border bg-border md:grid-cols-3">
            {[
              { name: "Lovable", body: "Detects Supabase URLs in the bundle, probes for unprotected tables, generates fix prompts that call out the right migration syntax." },
              { name: "Bolt", body: "Knows where StackBlitz preview URLs leak secrets and where Bolt's default backends expose write access." },
              { name: "Cursor", body: "Diff-aware fix prompts — paste straight into Cursor's composer; references the exact file path from the bundle." },
            ].map((p) => (
              <div key={p.name} className="bg-background p-8">
                <div className="flex items-center justify-between">
                  <span className="font-display text-3xl tracking-tight">{p.name}</span>
                  <span className="grid h-7 w-7 place-items-center border border-primary/40 bg-primary/10 font-mono text-[11px] font-bold text-primary">
                    //
                  </span>
                </div>
                <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* COMPARISON */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <SectionLabel n="05">vs. the alternatives</SectionLabel>
          <h2 className="mt-6 max-w-3xl font-display text-4xl tracking-tight md:text-5xl">
            Built for the gap nobody covers.
          </h2>
          <div className="mt-12 overflow-x-auto border border-border">
            <table className="w-full min-w-[680px] border-collapse font-mono text-[13px]">
              <thead>
                <tr className="border-b border-border bg-card">
                  <th className="px-5 py-3.5 text-left text-[11px] uppercase tracking-[0.2em] text-muted-foreground">capability</th>
                  <th className="px-5 py-3.5 text-center text-[11px] uppercase tracking-[0.2em] text-primary">vibesafely</th>
                  <th className="px-5 py-3.5 text-center text-[11px] uppercase tracking-[0.2em] text-muted-foreground">diy checklist</th>
                  <th className="px-5 py-3.5 text-center text-[11px] uppercase tracking-[0.2em] text-muted-foreground">enterprise pentest</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["zero install — paste a URL", "yes", "no", "no"],
                  ["AI fix prompts for Lovable / Bolt / Cursor", "yes", "no", "no"],
                  ["catches Supabase RLS holes", "yes", "maybe", "yes"],
                  ["continuous re-scans + diff", "yes", "no", "quarterly"],
                  ["public trust page", "yes", "no", "no"],
                  ["cost for a solo founder", "free → $50/mo", "your time", "$8k+ engagement"],
                ].map(([cap, a, b, c]) => (
                  <tr key={cap} className="border-b border-border last:border-b-0">
                    <td className="px-5 py-3.5 text-foreground">{cap}</td>
                    <td className="px-5 py-3.5 text-center text-primary">{renderCell(a)}</td>
                    <td className="px-5 py-3.5 text-center text-muted-foreground">{renderCell(b)}</td>
                    <td className="px-5 py-3.5 text-center text-muted-foreground">{renderCell(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* CONTINUOUS / WORKFLOW */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <SectionLabel n="06">always on</SectionLabel>
          <h2 className="mt-6 max-w-3xl font-display text-4xl tracking-tight md:text-5xl">
            Re-scans the moment you redeploy.
          </h2>
          <div className="mt-14 grid gap-px overflow-hidden border border-border bg-border md:grid-cols-4">
            {[
              { icon: Workflow, t: "Continuous", b: "Daily re-scans on every URL you watch." },
              { icon: GitBranch, t: "Scan diffs", b: "See exactly what's new vs. resolved each run." },
              { icon: Bell, t: "Slack alerts", b: "Webhook to Slack the second a new critical lands." },
              { icon: Eye, t: "Triage", b: "Dismiss, mark false-positive, persist across scans." },
            ].map((c) => (
              <div key={c.t} className="bg-background p-7">
                <c.icon className="h-4 w-4 text-primary" strokeWidth={2.5} />
                <h3 className="mt-5 font-display text-2xl">{c.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{c.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ECOSYSTEM — tools we speak the dialect of */}
      <section className="border-b border-border bg-card/40">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-8 text-center font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            speaks the dialect of the tools you already use
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border md:grid-cols-5">
            {[
              { name: "Lovable", href: "https://lovable.dev" },
              { name: "Bolt", href: "https://bolt.new" },
              { name: "Cursor", href: "https://cursor.com" },
              { name: "Supabase", href: "https://supabase.com" },
              { name: "Vite", href: "https://vitejs.dev" },
            ].map((p) => (
              <a
                key={p.name}
                href={p.href}
                target="_blank"
                rel="noreferrer noopener"
                className="flex items-center justify-center gap-2 bg-background px-6 py-8 font-mono text-[13px] tracking-tight text-foreground/80 transition-colors hover:text-primary"
              >
                <span className="grid h-6 w-6 place-items-center border border-border font-mono text-[10px] font-bold text-primary">
                  //
                </span>
                {p.name}
              </a>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Not affiliated. VibeSafely detects and generates fix prompts tuned to each stack.
          </p>
        </div>
      </section>

      {/* PRICING TEASER */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <SectionLabel n="07">pricing</SectionLabel>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-2xl font-display text-4xl tracking-tight md:text-5xl">
              Free to start. Cheaper than one breach.
            </h2>
            <Button asChild variant="ghost" className="font-mono">
              <Link to="/pricing">full pricing →</Link>
            </Button>
          </div>
          <div className="mt-12 grid gap-px overflow-hidden border border-border bg-border md:grid-cols-3">
            {[
              { tier: "starter", price: "free", note: "10 checks, one URL, one scan." },
              { tier: "deep", price: "$15", note: "70+ checks, crawl, RLS probe, CSRF heuristics.", hot: true },
              { tier: "continuous", price: "$50/mo", note: "Daily re-scans, alerts, diffs." },
            ].map((p) => (
              <div key={p.tier} className={`relative bg-background p-8 ${p.hot ? "bg-card" : ""}`}>
                {p.hot && (
                  <span className="absolute right-4 top-4 border border-primary bg-primary/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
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

      {/* FAQ */}
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-[1fr_2fr]">
          <div>
            <SectionLabel n="08">faq</SectionLabel>
            <h2 className="mt-6 font-display text-4xl tracking-tight">
              Asked & answered.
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

      {/* NEWSLETTER */}
      <NewsletterCTA />

      {/* FINAL CTA + OUTCOME STATS */}
      <FinalCTAStats />
    </>
  );
}