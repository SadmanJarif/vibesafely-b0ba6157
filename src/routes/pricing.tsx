import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Check, ArrowRight, ExternalLink } from "lucide-react";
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
      </main>
    </div>
  );
}