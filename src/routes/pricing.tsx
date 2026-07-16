import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Check, Minus, ArrowRight, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import { SectionLabel } from "@/components/SectionLabel";
import { track } from "@/lib/analytics";

const plansQuery = queryOptions({
  queryKey: ["plans", "public"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("plans")
      .select("id, slug, name, description, price_cents, interval, features, sort_order")
      .eq("active", true)
      .order("sort_order");
    if (error) throw error;
    return data;
  },
});

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — VibeSafely" },
      { name: "description", content: "$5 one-time Starter Scan, $15 Deep Scan, $50/mo Continuous Protection." },
      { property: "og:title", content: "VibeSafely Pricing" },
      { property: "og:description", content: "Affordable security scans for AI-built apps." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vibesafely.lovable.app/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/pricing" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "Is Starter really one-time — no subscription?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Yes. $5 charged once — no auto-renew, no monthly bill. You get one full scan credit with copy-paste fixes, Verify Fix, and a public Trust badge. Buy another whenever you need one, or upgrade to Continuous.",
              },
            },
            {
              "@type": "Question",
              name: "Is $15 per scan or per month?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Per scan. Deep Scan is a one-time charge — no recurring subscription, no auto-renew. Continuous Protection ($50/mo) is the only recurring plan and can be canceled any time from the billing page.",
              },
            },
          ],
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Product",
          name: "VibeSafely security scans",
          description: "Security scans for AI-built apps: Starter, Deep Scan, and Continuous Protection.",
          brand: { "@type": "Brand", name: "VibeSafely" },
          offers: [
            { "@type": "Offer", name: "Starter Scan", price: "5", priceCurrency: "USD", url: "https://vibesafely.lovable.app/pricing" },
            { "@type": "Offer", name: "Deep Scan", price: "15", priceCurrency: "USD", url: "https://vibesafely.lovable.app/pricing" },
            { "@type": "Offer", name: "Continuous Protection", price: "50", priceCurrency: "USD", url: "https://vibesafely.lovable.app/pricing" },
          ],
        }),
      },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(plansQuery),
  component: PricingPage,
  errorComponent: ({ error }) => (
    <div className="p-10 text-center text-muted-foreground">Couldn't load pricing: {String(error?.message ?? error)}</div>
  ),
  notFoundComponent: () => <div className="p-10 text-center">Not found</div>,
});

function formatPrice(cents: number, interval: string) {
  if (cents === 0) return "Free";
  const dollars = (cents / 100).toFixed(0);
  if (interval === "month") return `$${dollars}/mo`;
  return `$${dollars}`;
}

function billingModelFor(slug: string): { label: string; detail: string } {
  switch (slug) {
    case "starter":
      return {
        label: "One-time payment",
        detail: "Pay once. Full report + Verify Fix included. Not a subscription.",
      };
    case "deep":
      return {
        label: "One-time payment",
        detail: "Pay once per scan. Not a subscription — no recurring charge.",
      };
    case "continuous":
      return {
        label: "Monthly subscription",
        detail: "Billed monthly. Cancel any time from the billing page.",
      };
    default:
      return { label: "", detail: "" };
  }
}

function PricingPage() {
  const { data: plans } = useSuspenseQuery(plansQuery);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setSignedIn(!!data.session);
    });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-6xl px-6 py-20">
        <SectionLabel n="00">pricing</SectionLabel>
        <h1 className="mt-6 max-w-2xl font-display text-6xl tracking-tight">
          Honest pricing for <em className="text-primary">honest scans.</em>
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">
          Built for solo founders and small teams shipping AI-built apps. $5 for your first full
          report, $15 when you want the deeper pass, $50/mo when you want it always on.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          <a
            href="/trust/heydots"
            className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
          >
            see a real sample report <ExternalLink className="h-3 w-3" />
          </a>
          {signedIn && (
            <>
              <span aria-hidden>·</span>
              <a
                href="/billing"
                className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
              >
                your plan &amp; remaining scans → billing
              </a>
            </>
          )}
        </div>

        <div className="mt-16 grid gap-px overflow-hidden border border-border bg-border md:grid-cols-3">
          {plans.map((p, i) => {
            const features = (Array.isArray(p.features) ? p.features : []) as string[];
            const highlight = i === 1;
            const bm = billingModelFor(p.slug);
            return (
              <div
                key={p.id}
                className={`relative flex flex-col bg-background p-8 ${highlight ? "bg-card" : ""}`}
              >
                {highlight && (
                  <span className="absolute right-4 top-4 border border-primary bg-primary/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
                    most useful
                  </span>
                )}
                <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
                  plan · 0{i + 1}
                </div>
                <h2 className="mt-3 font-display text-3xl">{p.name}</h2>
                <div className="mt-6 flex items-baseline gap-2">
                  <span className="font-display text-5xl">
                    {formatPrice(p.price_cents, p.interval)}
                  </span>
                  {p.interval === "once" && p.price_cents > 0 && (
                    <span className="font-mono text-xs text-muted-foreground">/ one-time</span>
                  )}
                </div>
                {bm.label && (
                  <div className="mt-3 border-l-2 border-primary/40 pl-3">
                    <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
                      {bm.label}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{bm.detail}</div>
                  </div>
                )}
                <p className="mt-4 text-sm text-muted-foreground">{p.description}</p>
                <ul className="mt-8 space-y-3 border-t border-border pt-6 text-sm">
                  {features.map((f) => (
                    <li key={f} className="flex items-start gap-3">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={3} />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-8 flex-1" />
                <div>
                  {p.slug === "starter" ? (
                    <Button asChild className="w-full font-mono" variant={highlight ? "default" : "outline"}>
                      <a
                        href={signedIn ? "/billing?first=1" : "/auth?mode=signup&next=%2Fbilling%3Ffirst%3D1"}
                        onClick={() =>
                          track("pricing_tier_click", {
                            tier: p.slug,
                            plan_name: p.name,
                            price_cents: p.price_cents,
                            destination: signedIn ? "billing" : "signup",
                          })
                        }
                      >
                        buy starter scan <ArrowRight className="h-4 w-4" />
                      </a>
                    </Button>
                  ) : (
                    <Button asChild className="w-full font-mono" variant={highlight ? "default" : "outline"}>
                      <a
                        href="/billing"
                        onClick={() =>
                          track("pricing_tier_click", {
                            tier: p.slug,
                            plan_name: p.name,
                            price_cents: p.price_cents,
                            destination: "billing",
                          })
                        }
                      >
                        {p.slug === "deep" ? "buy deep scan" : "start subscription"}{" "}
                        <ArrowRight className="h-4 w-4" />
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Clarifier: what if one free scan isn't enough */}
        <div className="mt-10 grid gap-px overflow-hidden border border-border bg-border md:grid-cols-2">
          <div className="bg-background p-6">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              faq · 01
            </div>
            <h3 className="mt-2 font-display text-xl tracking-tight">
              Is Starter really one-time — no subscription?
            </h3>
            <p className="mt-3 text-sm text-muted-foreground">
              Yes. <strong className="text-foreground">$5 charged once</strong> — no auto-renew, no
              monthly bill. You get one full scan credit with copy-paste fixes, Verify Fix, and a
              public Trust badge. Buy another whenever you need one, or upgrade to Continuous.
            </p>
          </div>
          <div className="bg-background p-6">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              faq · 02
            </div>
            <h3 className="mt-2 font-display text-xl tracking-tight">
              Is $15 per scan or per month?
            </h3>
            <p className="mt-3 text-sm text-muted-foreground">
              Per scan.{" "}
              <strong className="text-foreground">Deep Scan is a one-time charge</strong> — no
              recurring subscription, no auto-renew. Continuous Protection ($50/mo) is the only
              recurring plan and can be canceled any time from the billing page.
            </p>
          </div>
        </div>

        {/* Detailed plan comparison */}
        <PlanComparison />
      </main>
    </div>
  );
}

type Cell = boolean | string;
type CompareRow = { label: string; hint?: string; values: [Cell, Cell, Cell] };
type CompareGroup = { title: string; rows: CompareRow[] };

const COMPARE_GROUPS: CompareGroup[] = [
  {
    title: "Scan coverage",
    rows: [
      { label: "Security checks", values: ["10 core", "20+ deep", "20+ deep"] },
      { label: "Pages crawled", values: ["1 URL", "Up to 150", "Up to 150 daily"] },
      { label: "Authenticated testing", hint: "Log in as a real user during scan", values: [false, true, true] },
      { label: "Form & input fuzzing", values: [false, true, true] },
      { label: "SQL injection probes", values: [false, true, true] },
      { label: "Re-scan cadence", values: ["Manual", "Manual", "Daily, automated"] },
    ],
  },
  {
    title: "Findings & fixes",
    rows: [
      { label: "Full site security report", values: [true, true, true] },
      { label: "Severity + evidence per finding", values: [true, true, true] },
      { label: "Copy-paste fix prompts", hint: "Tuned for Lovable, Cursor, Bolt", values: [true, true, true] },
      { label: "Verify Fix (one-tap re-check)", values: [true, true, true] },
      { label: "Dual-pane fix sandbox", values: [true, true, true] },
      { label: "Detailed PDF report", values: [false, true, true] },
    ],
  },
  {
    title: "Sharing & trust",
    rows: [
      { label: "Public trust page", values: [true, true, true] },
      { label: "Embeddable trust badge", values: [true, true, true] },
      { label: "Always-current status badge", hint: "Auto-updates on every re-scan", values: [false, false, true] },
    ],
  },
  {
    title: "Monitoring & alerts",
    rows: [
      { label: "Diff-aware new-issue detection", values: [false, false, true] },
      { label: "Instant Slack alerts", values: [false, false, true] },
      { label: "Email alerts", values: [false, false, true] },
      { label: "Email / DMARC monitoring", values: [false, false, true] },
      { label: "Trend dashboard", values: [false, false, true] },
    ],
  },
  {
    title: "Billing & support",
    rows: [
      { label: "Billing", values: ["One-time · $5", "One-time · $15", "Monthly · $50"] },
      { label: "Support", values: ["Community", "Community", "Priority"] },
      { label: "Cancel any time", values: ["N/A", "N/A", true] },
    ],
  },
];

function CompareCell({ value }: { value: Cell }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center justify-center">
        <Check className="h-4 w-4 text-primary" strokeWidth={3} aria-label="Included" />
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center justify-center">
        <Minus className="h-4 w-4 text-muted-foreground/50" aria-label="Not included" />
      </span>
    );
  }
  return <span className="text-sm text-foreground">{value}</span>;
}

function PlanComparison() {
  const columns = [
    { name: "Starter", price: "$5 · one-time" },
    { name: "Deep Scan", price: "$15 · one-time", highlight: true },
    { name: "Continuous", price: "$50/mo" },
  ];

  return (
    <section className="mt-20" aria-labelledby="plan-comparison-heading">
      <SectionLabel n="01">compare plans</SectionLabel>
      <h2
        id="plan-comparison-heading"
        className="mt-6 max-w-2xl font-display text-3xl tracking-tight sm:text-4xl md:text-5xl"
      >
        Everything, side by <em className="grad-text not-italic">side.</em>
      </h2>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
        The full feature matrix — no fine print, no hidden gates. Same scanner across every tier;
        the difference is depth, cadence, and monitoring.
      </p>

      <div className="mt-10 overflow-x-auto rounded-2xl border border-border bg-card/40">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="w-[38%] px-6 py-5 font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
                feature
              </th>
              {columns.map((c) => (
                <th
                  key={c.name}
                  scope="col"
                  className={`px-4 py-5 text-center align-bottom ${c.highlight ? "bg-primary/[0.06]" : ""}`}
                >
                  <div className="font-display text-lg tracking-tight">{c.name}</div>
                  <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    {c.price}
                  </div>
                  {c.highlight && (
                    <div className="mt-2 inline-block rounded-full border border-primary/60 bg-primary/15 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.2em] text-primary">
                      most useful
                    </div>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARE_GROUPS.map((group) => (
              <>
                <tr key={`${group.title}-header`} className="border-b border-border/70 bg-background/40">
                  <th
                    colSpan={4}
                    scope="colgroup"
                    className="px-6 py-3 text-left font-mono text-[11px] uppercase tracking-[0.22em] text-primary"
                  >
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr
                    key={`${group.title}-${row.label}`}
                    className="border-b border-border/50 last:border-b-0"
                  >
                    <th scope="row" className="px-6 py-4 align-top font-normal">
                      <div className="text-sm text-foreground">{row.label}</div>
                      {row.hint && (
                        <div className="mt-1 text-xs text-muted-foreground">{row.hint}</div>
                      )}
                    </th>
                    {row.values.map((v, i) => (
                      <td
                        key={i}
                        className={`px-4 py-4 text-center align-middle ${columns[i]?.highlight ? "bg-primary/[0.04]" : ""}`}
                      >
                        <CompareCell value={v} />
                      </td>
                    ))}
                  </tr>
                ))}
              </>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}