import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — VibeSafely" },
      { name: "description", content: "The terms that govern your use of VibeSafely." },
      { property: "og:title", content: "Terms of Service — VibeSafely" },
      { property: "og:description", content: "The terms that govern your use of VibeSafely." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vibesafely.lovable.app/terms" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/terms" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-display text-5xl tracking-tight">Terms of Service</h1>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          last updated · july 2026
        </p>
        <div className="prose prose-invert mt-10 max-w-none space-y-6 text-muted-foreground">
          <section>
            <h2 className="text-foreground">Using VibeSafely</h2>
            <p>
              You may only scan domains you own or have written permission to
              test. Scanning third-party sites without authorization may
              violate computer-misuse laws in your jurisdiction and is a
              violation of these terms.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Accounts</h2>
            <p>
              You are responsible for keeping your account credentials
              secure. Do not share your account. We may suspend accounts we
              believe are being used to harm others.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Plans and billing</h2>
            <p>
              Paid plans are billed per the pricing page. You can cancel at
              any time; access continues until the end of the current
              billing period. Refunds are handled case by case.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">No warranty</h2>
            <p>
              VibeSafely surfaces common misconfigurations from an external
              attacker's point of view. It is not a substitute for a
              professional penetration test. The service is provided
              "as is" without warranty of any kind.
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