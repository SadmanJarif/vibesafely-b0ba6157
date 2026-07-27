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
            <h2 className="text-foreground">Authorization to scan</h2>
            <p>
              Every scan you launch requires an explicit acknowledgement that
              you own the target URL or are authorized in writing by the owner
              to test it. By checking that box (in the web UI) or setting
              <code> authorization_ack: true </code> in an API request, you
              represent and warrant:
            </p>
            <ul className="list-disc space-y-2 pl-6">
              <li>You have the legal right to authorize security testing of the target URL.</li>
              <li>You will not use VibeSafely to scan systems you do not own or have permission to test.</li>
              <li>You accept our <Link to="/responsible-use" className="text-primary">Responsible Use Policy</Link>, which defines the scope of our probes.</li>
              <li>You will indemnify VibeSafely against any claims arising from scans you launched without proper authorization.</li>
            </ul>
            <p>
              Unauthorized scanning may violate the US Computer Fraud and
              Abuse Act, the UK Computer Misuse Act, and equivalent laws
              worldwide. We cooperate with law-enforcement requests where
              required.
            </p>
          </section>
          <section>
            <h2 className="text-foreground">Prohibited targets</h2>
            <p>
              Even with authorization, do not use VibeSafely against
              government systems, critical infrastructure, health-care
              systems, or any target where testing is restricted by law or
              regulation without explicit legal sign-off.
            </p>
            <p>
              VibeSafely explicitly does not scan government, military,
              healthcare, financial services, critical infrastructure,
              academic, or defense-related domains worldwide. This applies to
              any country or region and is enforced automatically. Attempting
              to use VibeSafely to probe government systems, hospitals, banks,
              utilities, or other protected infrastructure violates the
              Computer Fraud and Abuse Act (USA), the Computer Misuse Act
              (UK), and equivalent laws in other jurisdictions globally.
              Violations will be reported to the appropriate law enforcement
              authorities.
            </p>
            <p>
              The full category list is published on our{" "}
              <Link to="/scan-policy" className="text-primary underline underline-offset-4">
                scan policy
              </Link>{" "}
              page.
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