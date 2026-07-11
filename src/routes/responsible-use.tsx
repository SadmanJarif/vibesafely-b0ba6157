import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";

export const Route = createFileRoute("/responsible-use")({
  head: () => ({
    meta: [
      { title: "Responsible Use Policy — VibeSafely" },
      {
        name: "description",
        content:
          "The scope of what VibeSafely probes, what it does not do, and the authorization you must have before scanning any URL.",
      },
      { property: "og:title", content: "Responsible Use Policy — VibeSafely" },
      {
        property: "og:description",
        content: "Scope and authorization for VibeSafely scans.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vibesafely.lovable.app/responsible-use" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/responsible-use" }],
  }),
  component: ResponsibleUsePage,
});

function ResponsibleUsePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-16">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
          policy · v1
        </p>
        <h1 className="mt-2 font-display text-5xl tracking-tight">Responsible Use</h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          VibeSafely is designed to be safe to run against your own live site.
          This page defines exactly what we do and do not do, and the
          authorization every scan requires.
        </p>

        <section className="mt-10 space-y-4">
          <h2 className="font-display text-2xl tracking-tight">Authorization required</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            You may only scan a URL you own, or one you have explicit written
            permission to test. Every scan launched from VibeSafely — web UI
            or public API — requires an authorization acknowledgement. Scans
            without one are refused.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Scanning a third-party site without permission may violate the
            Computer Fraud and Abuse Act (US), the Computer Misuse Act (UK),
            equivalent statutes worldwide, and our <Link to="/terms" className="text-primary underline">Terms of Service</Link>.
          </p>
        </section>

        <section className="mt-10 space-y-4">
          <h2 className="font-display text-2xl tracking-tight">What we probe</h2>
          <ul className="list-disc space-y-2 pl-6 text-sm leading-relaxed text-muted-foreground">
            <li>HTTP response headers on the target URL and same-origin sub-paths.</li>
            <li>Well-known paths that should not be public: <code>/.env</code>, <code>/.git/config</code>, <code>/.git/HEAD</code>, common backup files, exposed source maps.</li>
            <li>Public JavaScript bundles linked from the page, for accidental secrets and misconfiguration.</li>
            <li>Publicly reachable auth flows and cookie flags.</li>
            <li>CORS and Content-Security-Policy configuration.</li>
            <li>On Deep scans: same-origin BFS crawl up to a bounded page count.</li>
          </ul>
        </section>

        <section className="mt-10 space-y-4">
          <h2 className="font-display text-2xl tracking-tight">What we do NOT do</h2>
          <ul className="list-disc space-y-2 pl-6 text-sm leading-relaxed text-muted-foreground">
            <li>We do not attempt to write, update, or delete data through your API.</li>
            <li>We do not submit real-looking payloads to forms that create user records.</li>
            <li>We do not brute-force credentials, session tokens, or password-reset flows.</li>
            <li>We do not attempt SQL injection with destructive payloads. Where we test injection we use safe, non-destructive canaries.</li>
            <li>We do not exceed low request rates. Scans are polite (~1–2 req/sec typical).</li>
            <li>We do not persist raw secrets. Any secret detected is truncated to last-4 characters before storage.</li>
          </ul>
        </section>

        <section className="mt-10 space-y-4">
          <h2 className="font-display text-2xl tracking-tight">Data handling</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Scan results live in your account. Attacker-sensitive evidence
            (full secrets, complete credential material) is never stored in
            full — only redacted or truncated proof. You can delete any scan
            at any time, and account deletion removes every associated
            record.
          </p>
        </section>

        <section className="mt-10 space-y-4">
          <h2 className="font-display text-2xl tracking-tight">Report a problem</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            If VibeSafely misbehaves against your site — unexpected traffic,
            excessive rate, or scan output that reveals more than it should —
            email <a href="mailto:security@vibesafely.app" className="text-primary underline">security@vibesafely.app</a> and we will investigate immediately.
          </p>
        </section>
      </main>
    </div>
  );
}