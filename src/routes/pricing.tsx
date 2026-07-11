import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Check, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";
import { SectionLabel } from "@/components/SectionLabel";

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
      { name: "description", content: "Free Starter Scan, $15 one-time Deep Scan, $50/mo Continuous Protection." },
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

function PricingPage() {
  const { data: plans } = useSuspenseQuery(plansQuery);
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-6xl px-6 py-20">
        <SectionLabel n="00">pricing</SectionLabel>
        <h1 className="mt-6 max-w-2xl font-display text-6xl tracking-tight">
          Honest pricing for <em className="text-primary">honest scans.</em>
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">Built for solo founders and small teams shipping AI-built apps.</p>

        <div className="mt-16 grid gap-px overflow-hidden border border-border bg-border md:grid-cols-3">
          {plans.map((p, i) => {
            const features = (Array.isArray(p.features) ? p.features : []) as string[];
            const highlight = i === 1;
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
                      <a href="/auth?mode=signup">start free <ArrowRight className="h-4 w-4" /></a>
                    </Button>
                  ) : (
                    <Button className="w-full font-mono" variant="outline" disabled>
                      coming soon
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}