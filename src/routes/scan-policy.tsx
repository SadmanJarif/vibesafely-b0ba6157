import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";

export const Route = createFileRoute("/scan-policy")({
  head: () => ({
    meta: [
      { title: "Scan Policy — What VibeSafely Will and Won't Scan" },
      {
        name: "description",
        content:
          "VibeSafely scans indie projects, startups and AI-built apps you own. Government, military, healthcare, banking, academic and critical-infrastructure domains are permanently blocked.",
      },
      { property: "og:title", content: "Scan Policy — VibeSafely" },
      {
        property: "og:description",
        content:
          "The domains VibeSafely refuses to scan, and the authorization rules for every scan you run.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/scan-policy" }],
  }),
  component: ScanPolicy,
});

const BLOCKED_CATEGORIES: Array<{ title: string; detail: string; examples: string }> = [
  {
    title: "Government & public sector",
    detail:
      "Any .gov, .gov.*, .gob.*, .go.*, .gouv.*, .govt.*, .gc.ca, .int domain, plus named agencies worldwide.",
    examples: "senate.gov · parliament.gov.uk · gobierno.gob.mx · interpol.int",
  },
  {
    title: "Military & defense",
    detail:
      "Any .mil or .mil.* domain, armed-forces sites, and defense contractors and their suppliers.",
    examples: "army.mil · bundeswehr.de · lockheed-martin.com",
  },
  {
    title: "Healthcare & medical",
    detail:
      "Hospitals, clinics, health services, patient portals and medical record systems in any country.",
    examples: "nhs.uk · anything containing hospital, clinic, patient, medical",
  },
  {
    title: "Banking & financial services",
    detail:
      "Retail and central banks, payment processors, exchanges, insurers and regulated financial platforms.",
    examples: "wellsfargo.com · stripe.com · any .bank or .insurance domain",
  },
  {
    title: "Critical infrastructure",
    detail:
      "Power, water, gas, nuclear, telecom backbone, rail, ports, airports and emergency services.",
    examples: "power-plant, water-utility, nuclear, airport-authority, grid operators",
  },
  {
    title: "Academic & research",
    detail: "Universities and schools: .edu, .edu.*, .ac.* and equivalent academic namespaces.",
    examples: "mit.edu · ox.ac.uk",
  },
];

function ScanPolicy() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-14">
        <h1 className="font-display text-4xl tracking-tight">Scan policy</h1>
        <p className="mt-4 font-mono text-[13px] leading-relaxed text-muted-foreground">
          VibeSafely is built for indie projects, startups and commercial apps shipped with AI
          coding tools. Every scan is an active probe of a live site, so we only run one when two
          things are true: you confirm you're authorized to test the target, and the target isn't
          in a protected category.
        </p>

        <section className="mt-12">
          <h2 className="font-display text-2xl tracking-tight">How a scan is authorized</h2>
          <ol className="mt-4 space-y-3 font-mono text-[13px] leading-relaxed text-muted-foreground">
            <li>
              <span className="text-foreground">1.</span> You explicitly confirm ownership or
              written permission before the scan starts. That acknowledgement is timestamped and
              stored with the scan.
            </li>
            <li>
              <span className="text-foreground">2.</span> The target is checked against the global
              blocklist below — on the client, on the server, in the public API, and again on every
              redirect hop the scanner follows.
            </li>
            <li>
              <span className="text-foreground">3.</span> An AI classifier reviews the hostname as a
              second layer, so protected organisations on ordinary .com or .org domains — a regional
              hospital, a defense supplier, a credit union — are refused even when they match no
              keyword or TLD rule.
            </li>
            <li>
              <span className="text-foreground">4.</span> Private, loopback, link-local and cloud
              metadata addresses are refused, so a scan can never be pointed at internal systems.
            </li>
            <li>
              <span className="text-foreground">5.</span> Probes are read-only, rate limited and
              time bounded. We never attempt exploitation, brute force, or data modification.
            </li>
            <li>
              <span className="text-foreground">6.</span> Refused attempts are logged for audit and
              reviewed for abuse.
            </li>
          </ol>
        </section>

        <section className="mt-12">
          <h2 className="font-display text-2xl tracking-tight">Domains we never scan</h2>
          <p className="mt-3 font-mono text-[12px] leading-relaxed text-muted-foreground">
            These categories are blocked worldwide, in every country and language, regardless of who
            requests the scan — including you, on your own account.
          </p>
          <div className="mt-6 space-y-4">
            {BLOCKED_CATEGORIES.map((c) => (
              <article key={c.title} className="border-l-2 border-destructive/60 bg-card/60 p-4">
                <h3 className="font-display text-lg tracking-tight">{c.title}</h3>
                <p className="mt-1.5 font-mono text-[12px] leading-relaxed text-muted-foreground">
                  {c.detail}
                </p>
                <p className="mt-2 font-mono text-[11px] text-muted-foreground/80">{c.examples}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="font-display text-2xl tracking-tight">Why</h2>
          <p className="mt-3 font-mono text-[13px] leading-relaxed text-muted-foreground">
            Unauthorized probing of protected systems can violate the Computer Fraud and Abuse Act
            (USA), the Computer Misuse Act (UK), and equivalent legislation elsewhere — even when
            the intent is defensive. Blocking these categories outright protects our users and us.
            Attempts to bypass the blocklist may be reported to the relevant authorities. See the{" "}
            <Link to="/terms" className="text-primary underline underline-offset-4">
              terms of service
            </Link>
            .
          </p>
        </section>
      </main>
    </div>
  );
}