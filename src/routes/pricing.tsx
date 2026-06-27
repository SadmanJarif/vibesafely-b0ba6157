import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Navbar } from "@/components/Navbar";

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

function PricingPage() {
  const { data: plans } = useSuspenseQuery(plansQuery);
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-6xl px-6 py-20">
        <div className="text-center">
          <h1 className="font-mono text-4xl font-semibold tracking-tight">Pricing</h1>
          <p className="mt-3 text-muted-foreground">Built for solo founders and small teams shipping AI-built apps.</p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {plans.map((p, i) => {
            const features = (Array.isArray(p.features) ? p.features : []) as string[];
            const highlight = i === 1;
            return (
              <div
                key={p.id}
                className={`flex flex-col rounded-2xl border p-7 ${
                  highlight ? "border-primary bg-card shadow-lg shadow-primary/10" : "border-border/60 bg-card/60"
                }`}
              >
                <h3 className="font-mono text-lg font-semibold">{p.name}</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="font-mono text-4xl font-bold">
                    {formatPrice(p.price_cents, p.interval)}
                  </span>
                  {p.interval === "once" && p.price_cents > 0 && (
                    <span className="text-sm text-muted-foreground">one-time</span>
                  )}
                </div>
                <p className="mt-3 text-sm text-muted-foreground">{p.description}</p>
                <ul className="mt-6 space-y-2 text-sm">
                  {features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-7">
                  {p.slug === "starter" ? (
                    <Button asChild className="w-full" variant={highlight ? "default" : "outline"}>
                      <a href="/auth?mode=signup">Start free</a>
                    </Button>
                  ) : (
                    <Button className="w-full" variant="outline" disabled>
                      Coming soon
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