import { createFileRoute, Link } from "@tanstack/react-router";
import {
  KeyRound, Globe, ShieldCheck, EyeOff, Lock, Mail, KeySquare,
  ShieldAlert, Network, FileText, FileCheck2, Hash, Braces,
  ArrowRight, ArrowLeft,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SectionLabel } from "@/components/SectionLabel";

export const Route = createFileRoute("/tools/")({
  head: () => ({
    meta: [
      { title: "Free Security Tools — VibeSafely" },
      {
        name: "description",
        content:
          "Free client-side security utilities for developers: JWT debugger, CORS tester, CSP evaluator, secret scanner, SSL checker, and more. No signup.",
      },
      { property: "og:title", content: "Free Security Tools — VibeSafely" },
      {
        property: "og:description",
        content:
          "Quick security checks for developers. No signup, no data stored — just paste and go.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vibesafely.lovable.app/tools" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/tools" }],
  }),
  component: ToolsHub,
});

type Tool = {
  to: string;
  slug: string;
  n: string;
  name: string;
  blurb: string;
  icon: React.ComponentType<{ className?: string }>;
};

const TOOLS: Tool[] = [
  { to: "/tools/jwt", slug: "jwt", n: "01", name: "JWT Debugger", icon: KeyRound,
    blurb: "Decode JWTs and catch security issues: alg:none, long-lived tokens, sensitive claims. 100% client-side signature verification." },
  { to: "/tools/cors", slug: "cors", n: "02", name: "CORS Tester", icon: Globe,
    blurb: "Test any URL for CORS misconfigurations. Detects Origin reflection, null origin acceptance, and preflight failures." },
  { to: "/tools/csp", slug: "csp", n: "03", name: "CSP Evaluator", icon: ShieldCheck,
    blurb: "Audit your Content Security Policy. Paste a CSP or fetch from URL. Graded A–F with specific fixes for unsafe-inline, wildcard sources, and more." },
  { to: "/tools/secrets", slug: "secrets", n: "04", name: "Secret Scanner", icon: EyeOff,
    blurb: "Scan .env files, code, or config for exposed API keys. 30+ patterns including AWS, OpenAI, Stripe, GitHub, Firebase Admin, and private keys." },
  { to: "/tools/ssl", slug: "ssl", n: "05", name: "SSL Certificate Checker", icon: Lock,
    blurb: "Check SSL certificate validity, expiry date, and TLS configuration. Get an instant security grade." },
  { to: "/tools/email", slug: "email", n: "06", name: "Email Security Checker", icon: Mail,
    blurb: "Check SPF, DMARC, and MX records for any domain. Protect against email spoofing and phishing." },
  { to: "/tools/password", slug: "password", n: "07", name: "Password Strength Checker", icon: KeySquare,
    blurb: "Test password strength with detailed analysis. 100% client-side — your password never leaves your browser." },
  { to: "/tools/breach", slug: "breach", n: "08", name: "Data Breach Checker", icon: ShieldAlert,
    blurb: "Check if your email has been exposed in a public data breach. Powered by XposedOrNot." },
  { to: "/tools/dns", slug: "dns", n: "09", name: "DNS Security Checker", icon: Network,
    blurb: "Check DNSSEC configuration and CAA records. Prevent DNS hijacking and unauthorized certificates." },
  { to: "/tools/security-txt", slug: "security-txt", n: "10", name: "security.txt Validator", icon: FileText,
    blurb: "Check if a website has a valid security.txt for responsible vulnerability disclosure." },
  { to: "/tools/sri", slug: "sri", n: "11", name: "SRI Hash Generator", icon: FileCheck2,
    blurb: "Generate Subresource Integrity hashes for scripts and stylesheets. Protect against CDN compromises." },
  { to: "/tools/hash", slug: "hash", n: "12", name: "Hash Generator", icon: Hash,
    blurb: "Generate MD5, SHA-1, SHA-256, SHA-384, and SHA-512 hashes instantly. 100% client-side." },
  { to: "/tools/base64", slug: "base64", n: "13", name: "Base64 Encoder/Decoder", icon: Braces,
    blurb: "Encode and decode Base64 strings. Useful for debugging tokens and inspecting encoded data." },
];

function ToolsHub() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content">
        {/* HERO */}
        <section className="relative overflow-hidden border-b border-border">
          <div className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
          <div className="relative mx-auto max-w-6xl px-6 py-20 md:py-28">
            <div className="inline-flex items-center gap-2 border border-border bg-card px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              free · no signup · no data stored
            </div>
            <h1 className="mt-6 font-display text-5xl leading-[0.98] tracking-tight md:text-7xl">
              Free security tools <em className="text-primary">for developers.</em>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
              Quick security checks for developers. Whether you're building with AI coding
              tools or shipping a production app, these free utilities help you verify your
              security configuration before vulnerabilities become problems.
            </p>
          </div>
        </section>

        {/* GRID */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <SectionLabel n="01/">the toolbox</SectionLabel>
            <div className="mt-8 grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
              {TOOLS.map((t) => (
                <Link
                  key={t.slug}
                  to={t.to as "/tools/jwt"}
                  className="group relative flex flex-col gap-3 bg-card p-6 transition-colors hover:bg-secondary"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
                      {t.n}
                    </span>
                    <t.icon className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                  </div>
                  <h3 className="font-display text-2xl leading-tight tracking-tight">
                    {t.name}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{t.blurb}</p>
                  <span className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.18em] text-primary opacity-0 transition-opacity group-hover:opacity-100">
                    open <ArrowRight className="h-3 w-3" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* HOW TO USE */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <SectionLabel n="02/">how to use these tools</SectionLabel>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                { n: "1", t: "Enter your domain or data", d: "Each tool requires minimal input — just a domain name, email, text, or password." },
                { n: "2", t: "Get instant results", d: "Results appear in seconds. No waiting for emails, no accounts, no complex setup." },
                { n: "3", t: "Take action", d: "Each tool provides actionable recommendations. Fix issues before they become incidents." },
              ].map((s) => (
                <div key={s.n} className="rounded-md border border-border bg-card p-6">
                  <div className="grid h-10 w-10 place-items-center rounded-sm border border-primary/60 bg-primary/10 font-mono text-sm font-bold text-primary">
                    {s.n}
                  </div>
                  <h3 className="mt-4 font-display text-2xl tracking-tight">{s.t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section>
          <div className="mx-auto max-w-4xl px-6 py-20 text-center">
            <SectionLabel n="03/">the full picture</SectionLabel>
            <h2 className="mt-6 font-display text-4xl leading-tight tracking-tight md:text-6xl">
              Need a <em className="text-primary">full security scan?</em>
            </h2>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
              These tools check individual aspects of security. VibeSafely scans your entire
              application for vulnerabilities — exposed API keys, database misconfigurations,
              authentication issues, missing security headers, and more.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-6 font-mono text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                run free scan <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/pricing"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-card px-6 font-mono text-sm text-foreground transition-colors hover:bg-secondary"
              >
                see pricing
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

// silence unused import
void ArrowLeft;