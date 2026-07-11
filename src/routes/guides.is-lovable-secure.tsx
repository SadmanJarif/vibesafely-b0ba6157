import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/SectionLabel";

const TITLE = "Is Lovable secure? A hardening guide for AI-built apps";
const DESC =
  "Lovable ships apps fast — but AI-generated code often leaks keys, skips RLS, and opens CORS. Here's how to audit and harden a Lovable app in an afternoon.";
const URL = "https://vibesafely.lovable.app/guides/is-lovable-secure";

export const Route = createFileRoute("/guides/is-lovable-secure")({
  head: () => ({
    meta: [
      { title: `${TITLE} — VibeSafely` },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "article" },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: TITLE,
          description: DESC,
          author: { "@type": "Organization", name: "VibeSafely" },
          mainEntityOfPage: URL,
        }),
      },
    ],
  }),
  component: GuidePage,
});

function GuidePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-20">
        <SectionLabel n="00">guide</SectionLabel>
        <h1 className="mt-6 font-display text-5xl tracking-tight md:text-6xl">
          Is Lovable <em className="text-primary">secure</em>?
        </h1>
        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          the short answer · yes, if you audit it
        </p>

        <div className="prose prose-invert mt-10 max-w-none text-[15px] leading-relaxed text-muted-foreground">
          <p>
            Lovable is a solid platform. The security gaps in a shipped Lovable app almost
            never come from the platform itself — they come from AI-generated code that
            skips the boring parts: Row Level Security policies, CORS scopes, and secret
            handling. This guide walks through the checks we see fail most often in
            AI-built apps and how to fix them.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">1. Keys in the client bundle</h2>
          <p>
            AI often inlines API keys directly in components. Anything the browser can
            read is public. Move secrets to server functions or edge functions, and only
            expose the publishable/anon key on the client.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">2. Missing RLS policies</h2>
          <p>
            Every table under the <code>public</code> schema needs Row Level Security
            enabled <em>and</em> policies that scope reads and writes to the calling
            user. A table with RLS enabled but no policies denies everything; a table
            without RLS is world-readable through the Data API.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">3. Open CORS + missing headers</h2>
          <p>
            <code>Access-Control-Allow-Origin: *</code> combined with credentialed
            fetches is a common AI-generated footgun. Lock CORS to your own origins, and
            ship a baseline of security headers: CSP, X-Content-Type-Options, Referrer
            Policy, and Strict-Transport-Security.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">4. Auth holes on server functions</h2>
          <p>
            Server functions that read user data must verify the caller. On TanStack
            Start apps, that's the auth middleware — without it, any anonymous caller
            can hit the endpoint.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">5. Exposed <code>.env</code>, <code>.git</code>, source maps</h2>
          <p>
            Static hosts sometimes serve <code>/.env</code> or <code>/.git/config</code> by
            accident, and source maps ship API URLs and secrets straight to the browser.
            Confirm these return 404 in production and strip source maps from the
            published build.
          </p>
        </div>

        <div className="mt-16 border border-border bg-card p-8">
          <div className="flex items-start gap-4">
            <ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-primary" />
            <div>
              <h3 className="font-display text-2xl tracking-tight">Run the audit automatically</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                VibeSafely runs all of these checks against your live URL and hands you
                copy-paste fix prompts for Lovable, Bolt and Cursor. Free Starter Scan,
                no card.
              </p>
              <Button asChild className="mt-6 font-mono">
                <Link to="/auth" search={{ mode: "signup" }}>
                  run free scan <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}