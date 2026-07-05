import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowRight, Terminal } from "lucide-react";
import { lazy, Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import { LazyOnVisible } from "@/components/LazyOnVisible";

// Everything below the fold ships as its own JS chunk. It only mounts once
// the user scrolls near it, so the hero paints and hydrates without waiting
// on ~30KB+ of icons, framer-motion sections, table markup, and FAQ copy.
const LandingBelowFold = lazy(() => import("@/components/LandingBelowFold"));

export const Route = createFileRoute("/")({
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
    ],
  }),
  component: Landing,
});

function Landing() {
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
            </div>
            <ScanTerminal />
          </div>
        </section>

        {/* STATS STRIP */}
        <section className="border-b border-border bg-card/40">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px overflow-hidden bg-border md:grid-cols-4">
            {[
              { k: "scans run", v: "12,840+" },
              { k: "secrets recovered", v: "1,732" },
              { k: "open tables found", v: "488" },
              { k: "median scan time", v: "94s" },
            ].map((s) => (
              <div key={s.k} className="bg-background px-6 py-7">
                <div className="font-display text-4xl tracking-tight text-foreground">{s.v}</div>
                <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{s.k}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Everything else — lazy-loaded on scroll for faster hero paint. */}
        <LazyOnVisible
          rootMargin="600px 0px"
          minHeight={800}
          fallback={
            <div
              aria-hidden="true"
              className="h-[800px] border-b border-border bg-background"
            />
          }
        >
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="h-[800px] border-b border-border bg-background"
              />
            }
          >
            <LandingBelowFold />
          </Suspense>
        </LazyOnVisible>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 md:grid-cols-4">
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
        </div>
      </footer>
    </div>
  );
}

function ScanTerminal() {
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
        <section className="overflow-hidden border-b border-border bg-card/40 py-5">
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
                    ["public trust page + badge", "yes", "no", "no"],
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

        {/* TRUST BADGE */}
        <section className="border-b border-border">
          <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-[1fr_1fr] md:items-center">
            <div>
              <SectionLabel n="06">prove it publicly</SectionLabel>
              <h2 className="mt-6 font-display text-4xl tracking-tight md:text-5xl">
                A trust badge<br /><em className="text-primary">your users can verify.</em>
              </h2>
              <p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground">
                Every completed scan gets a public report page and an embeddable SVG badge. Drop it in your footer, README, or status page — it links straight to the report so visitors can confirm what passed and when.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild variant="outline" className="font-mono">
                  <Link to="/auth" search={{ mode: "signup" }}>get your badge →</Link>
                </Button>
              </div>
            </div>
            <div className="border border-border bg-card p-8">
              <div className="flex items-center gap-3 border-b border-border pb-4">
                <span className="grid h-9 w-9 place-items-center border border-primary/40 bg-primary/10 text-primary">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">live preview</div>
                  <div className="font-display text-lg">my-app.lovable.app</div>
                </div>
              </div>
              <div className="mt-5 inline-flex items-center gap-2 border border-primary/60 bg-primary/10 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
                <ShieldCheck className="h-3.5 w-3.5" />
                scanned by vibesafely · 0 critical
              </div>
              <pre className="mt-5 overflow-x-auto border border-border bg-background p-4 font-mono text-[11px] leading-relaxed text-muted-foreground">{`<a href="https://vibesafely.app/trust/…">
  <img src="https://vibesafely.app/api/public/badge/….svg" />
</a>`}</pre>
            </div>
          </div>
        </section>

        {/* CONTINUOUS / WORKFLOW */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <SectionLabel n="07">always on</SectionLabel>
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

        {/* TESTIMONIAL */}
        <section className="border-b border-border bg-card/40">
          <div className="mx-auto max-w-4xl px-6 py-24 text-center">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" /> word from the trenches
            </div>
            <blockquote className="mt-8 font-display text-4xl leading-[1.1] tracking-tight md:text-5xl">
              "Found 3 leaked keys and an open <em className="text-primary">profiles</em> table in ninety seconds. The fix prompts dropped straight into Lovable and patched it."
            </blockquote>
            <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              — solo founder · lovable build · 2026
            </p>
          </div>
        </section>

        {/* PRICING TEASER */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <SectionLabel n="08">pricing</SectionLabel>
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
                { tier: "continuous", price: "$50/mo", note: "Daily re-scans, alerts, diffs, trust badge." },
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
              <SectionLabel n="09">faq</SectionLabel>
              <h2 className="mt-6 font-display text-4xl tracking-tight">
                Asked & answered.
              </h2>
            </div>
            <div className="divide-y divide-border border-y border-border">
              {[
                { q: "Do I need to install anything?", a: "No. Paste a public URL — we scan from the outside, the way an attacker would." },
                { q: "Will scanning break my app?", a: "Starter and Deep scans only send safe, read-only requests at low rate. We never write data or attempt destructive payloads." },
                { q: "What's in the free Starter Scan?", a: "10 core checks: exposed keys, missing security headers, open CORS, public /.env or /.git, mixed content, and an RLS hint when we detect Supabase." },
                { q: "Can I share the report?", a: "Yes — every completed scan has a public trust page and an embeddable badge for your footer or README." },
                { q: "How does Continuous Protection differ?", a: "We re-scan the URL daily, diff against the prior run, and only notify you when something NEW lands. Dismiss findings once and they stay dismissed across scans." },
                { q: "Do you support webhooks?", a: "Yes — point us at any Slack-compatible incoming-webhook URL and we'll POST a JSON {text} payload when new critical findings appear." },
                { q: "What happens to scan data?", a: "Findings live in your account. Anything attacker-sensitive (full secrets, raw evidence) is truncated. You can delete a scan at any time." },
                { q: "Is this a replacement for a real pentest?", a: "No. We catch the high-volume, AI-codegen-shaped mistakes that ship daily. For SOC 2 / compliance, pair us with a human pentest once a year." },
              ].map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 list-none font-mono text-sm">
                    <span>{item.q}</span>
                    <span className="text-primary transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 grid-bg opacity-30" />
          <div className="relative mx-auto max-w-4xl px-6 py-28 text-center">
            <h2 className="font-display text-5xl tracking-tight md:text-6xl">
              Find the breach<br /><em className="text-primary">before they do.</em>
            </h2>
            <p className="mx-auto mt-6 max-w-lg text-muted-foreground">
              Two minutes. No install. No card. Just paste your URL.
            </p>
            <Button asChild size="lg" className="mt-10 font-mono">
              <Link to="/auth" search={{ mode: "signup" }}>
                run free scan <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              10 checks · ~2 min · free forever
            </p>
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 md:grid-cols-4">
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
        </div>
      </footer>
    </div>
  );
}

function renderCell(v: string) {
  if (v === "yes") return <Check className="mx-auto h-4 w-4 text-primary" strokeWidth={3} />;
  if (v === "no") return <X className="mx-auto h-4 w-4 text-muted-foreground/60" strokeWidth={2.5} />;
  return v;
}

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
