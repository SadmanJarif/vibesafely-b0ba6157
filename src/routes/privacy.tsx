import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — VibeSafely" },
      { name: "description", content: "How VibeSafely collects, uses, and protects your data." },
      { property: "og:title", content: "Privacy Policy — VibeSafely" },
      { property: "og:description", content: "How VibeSafely collects, uses, and protects your data." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vibesafely.lovable.app/privacy" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/privacy" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-display text-5xl tracking-tight">Privacy Policy</h1>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          last updated · july 2026
        </p>
        <div className="prose prose-invert mt-10 max-w-none space-y-6 text-muted-foreground">
          <section>
            <h2 className="text-foreground">What we collect</h2>
            <p>
              When you create an account we store your email address and an
              optional display name. When you run a scan we store the target
              URL, scan results, findings, and timestamps. We do not sell or
              rent your data to anyone.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">How scan data is handled</h2>
            <ul className="list-disc space-y-2 pl-6">
              <li>Detected secrets are <strong>truncated to the last 4 characters</strong> before storage. We never persist full API keys, tokens, or credentials.</li>
              <li>Raw evidence snippets are trimmed to the minimum needed to prove the finding.</li>
              <li>All scan records are encrypted at rest and served over TLS.</li>
              <li>You can delete any scan at any time from your dashboard; deletions are immediate and cascade to shared trust-report links.</li>
              <li>Public trust pages (if you enable one) contain only aggregate counts and a letter grade — never evidence or fix prompts.</li>
            </ul>
          </section>
          <section>
            <h2 className="text-foreground">How we use it</h2>
            <p>
              Your data is used only to operate VibeSafely: to run scans you
              request, show you the results, send you product notifications
              you have opted into, and improve the scanner over time.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Third parties</h2>
            <p>
              Authentication and storage are provided by Supabase. Email
              delivery is handled by our transactional email provider.
              Scanning traffic is issued from our infrastructure directly to
              the domain you scan.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Your rights</h2>
            <p>
              You can request export or deletion of your account data at any
              time by emailing <a href="mailto:security@vibesafely.app" className="text-primary">security@vibesafely.app</a>.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Contact</h2>
            <p>
              Questions? <Link to="/" className="text-primary">Return home</Link> or reach us at security@vibesafely.app.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}