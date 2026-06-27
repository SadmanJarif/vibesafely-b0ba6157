import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, ScanSearch, Bot, AlertTriangle, Lock, Zap, KeyRound, Database, FileWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";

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
        <section className="relative overflow-hidden border-b border-border/60">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,_oklch(0.82_0.16_200/0.15),_transparent_60%)]" />
          <div className="mx-auto max-w-5xl px-6 py-24 text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/50 px-3 py-1 font-mono text-xs uppercase tracking-widest text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />
              Built for vibe coders
            </span>
            <h1 className="mt-6 text-balance font-mono text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
              Ship the app.
              <br />
              <span className="text-primary">Skip the breach.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground">
              VibeSafely scans your AI-built site for exposed API keys, open
              databases, and auth holes — then gives you copy-paste prompts to
              fix every issue in Lovable, Bolt, or Cursor.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Run a free Starter Scan
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/pricing">See pricing</Link>
              </Button>
            </div>
            <p className="mt-4 font-mono text-xs text-muted-foreground">
              10 checks · ~2 minutes · no credit card
            </p>
          </div>
        </section>

        <section className="border-b border-border/60">
          <div className="mx-auto max-w-5xl px-6 py-20">
            <h2 className="font-mono text-3xl font-semibold tracking-tight">
              What we catch
            </h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              The exact failure modes AI code-gen tools shipped to production
              this month.
            </p>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                {
                  icon: AlertTriangle,
                  title: "Exposed secrets",
                  body: "Service-role keys leaked into your bundle, hardcoded OpenAI keys, .env contents shipped to the browser.",
                },
                {
                  icon: Lock,
                  title: "Open databases",
                  body: "Tables anyone can read or write. Missing RLS policies. Public buckets full of customer files.",
                },
                {
                  icon: Bot,
                  title: "Broken auth",
                  body: "Routes that look protected but aren't. Admin checks done in the browser. Reset flows that auto-log in.",
                },
              ].map((f) => (
                <div
                  key={f.title}
                  className="rounded-xl border border-border/60 bg-card/60 p-6"
                >
                  <f.icon className="h-5 w-5 text-accent" />
                  <h3 className="mt-4 font-mono text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-border/60">
          <div className="mx-auto grid max-w-5xl gap-12 px-6 py-20 md:grid-cols-3">
            {[
              { n: "01", icon: ScanSearch, title: "Paste your URL", body: "Free Starter Scan in 2-3 minutes. No install, no SDK." },
              { n: "02", icon: Zap, title: "Get findings", body: "Severity-ranked, deduped, with reproduction steps." },
              { n: "03", icon: Bot, title: "Paste the fix prompt", body: "Tailored to Lovable / Bolt / Cursor. Issues close on the next deploy." },
            ].map((s) => (
              <div key={s.n}>
                <span className="font-mono text-xs text-muted-foreground">{s.n}</span>
                <s.icon className="mt-3 h-5 w-5 text-primary" />
                <h3 className="mt-3 font-mono text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="mx-auto max-w-4xl px-6 py-20 text-center">
            <h2 className="font-mono text-3xl font-semibold tracking-tight">
              Run your first scan in under 3 minutes
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
              Sign up free, paste your live URL, hit scan. We email you when
              there's something serious.
            </p>
            <Button asChild size="lg" className="mt-8">
              <Link to="/auth" search={{ mode: "signup" }}>
                Get started — it's free
              </Link>
            </Button>
          </div>
        </section>

        <section className="border-t border-border/60">
          <div className="mx-auto max-w-5xl px-6 py-20">
            <h2 className="font-mono text-3xl font-semibold tracking-tight text-center">
              Frequently asked
            </h2>
            <div className="mx-auto mt-10 max-w-3xl divide-y divide-border/60 rounded-2xl border border-border/60 bg-card/60">
              {[
                { q: "Do I need to install anything?", a: "No. Paste a public URL — we scan from the outside, the way an attacker would." },
                { q: "Will scanning break my app?", a: "Starter and Deep scans only send safe, read-only requests at low rate. We never write data or attempt destructive payloads." },
                { q: "What do I get with the free Starter Scan?", a: "10 core checks: exposed keys, missing security headers, open CORS, public /.env or /.git, mixed content, and an RLS hint when we detect Supabase." },
                { q: "Is the scan report shareable?", a: "Yes — every completed scan has a public trust page and an embeddable badge you can drop into your footer or README." },
              ].map((item) => (
                <details key={item.q} className="group p-5">
                  <summary className="cursor-pointer list-none font-mono text-sm font-semibold text-foreground">
                    {item.q}
                  </summary>
                  <p className="mt-2 text-sm text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-border/60 py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 font-mono text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} VibeSafely</span>
          <div className="flex gap-6">
            <Link to="/pricing" className="hover:text-foreground">Pricing</Link>
            <Link to="/auth" className="hover:text-foreground">Sign in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
