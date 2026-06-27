import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowRight, ScanSearch, Bot, AlertTriangle, Lock, Zap, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import { SectionLabel } from "@/components/SectionLabel";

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
      <main>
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

        {/* HOW IT WORKS */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <SectionLabel n="02">how it works</SectionLabel>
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

        {/* FAQ */}
        <section className="border-b border-border">
          <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-[1fr_2fr]">
            <div>
              <SectionLabel n="03">faq</SectionLabel>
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
            <Button asChild size="lg" className="mt-10 font-mono">
              <Link to="/auth" search={{ mode: "signup" }}>
                run free scan <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          <span>© {new Date().getFullYear()} vibesafely</span>
          <div className="flex gap-6">
            <Link to="/pricing" className="hover:text-foreground">pricing</Link>
            <Link to="/auth" className="hover:text-foreground">sign in</Link>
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
