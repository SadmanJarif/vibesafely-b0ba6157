import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";

export const Route = createFileRoute("/cookies")({
  head: () => ({
    meta: [
      { title: "Cookie Policy — VibeSafely" },
      { name: "description", content: "How VibeSafely uses cookies and local storage." },
      { property: "og:title", content: "Cookie Policy — VibeSafely" },
      { property: "og:description", content: "How VibeSafely uses cookies and local storage." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vibesafely.lovable.app/cookies" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/cookies" }],
  }),
  component: CookiesPage,
});

function CookiesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-display text-5xl tracking-tight">Cookie Policy</h1>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          last updated · july 2026
        </p>
        <div className="prose prose-invert mt-10 max-w-none space-y-6 text-muted-foreground">
          <section>
            <h2 className="text-foreground">What we store</h2>
            <p>
              VibeSafely uses browser <code>localStorage</code> to keep you
              signed in between visits. This is a first-party token issued
              by our authentication provider; it is not a tracking cookie.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Analytics</h2>
            <p>
              We do not use third-party advertising cookies. Aggregate
              product analytics may be collected to understand which
              features are used.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Managing storage</h2>
            <p>
              You can clear site data at any time from your browser
              settings. Signing out will also remove the session token.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Contact</h2>
            <p>
              Questions? <Link to="/" className="text-primary">Return home</Link> or email security@vibesafely.app.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}