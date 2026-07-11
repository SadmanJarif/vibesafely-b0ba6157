import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Check, ExternalLink, Loader2 } from "lucide-react";
import { RouteError } from "@/components/RouteError";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getMyBilling, startCheckout, openBillingPortal } from "@/lib/billing.functions";

export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({
    meta: [
      { title: "Billing — VibeSafely" },
      { name: "description", content: "Manage your VibeSafely plan, scan quota, and API limits." },
    ],
  }),
  component: BillingPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function BillingPage() {
  const fetchBilling = useServerFn(getMyBilling);
  const beginCheckout = useServerFn(startCheckout);
  const openPortal = useServerFn(openBillingPortal);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["billing", "me"],
    queryFn: () => fetchBilling(),
  });

  const [pendingSlug, setPendingSlug] = useState<string | null>(null);

  const checkout = useMutation({
    mutationFn: (slug: string) => beginCheckout({ data: { tier_slug: slug, return_path: "/billing" } }),
    onMutate: (slug) => setPendingSlug(slug),
    onSuccess: (res) => {
      window.location.href = res.url;
    },
    onError: (err) => {
      toast.error((err as Error).message);
      setPendingSlug(null);
    },
  });

  const portal = useMutation({
    mutationFn: () => openPortal({ data: { return_path: "/billing" } }),
    onSuccess: (res) => {
      window.location.href = res.url;
    },
    onError: (err) => toast.error((err as Error).message),
  });

  if (isLoading) {
    return (
      <main id="main-content" className="mx-auto max-w-5xl px-8 py-12">
        <div className="flex items-center gap-2 font-mono text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading billing…
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main id="main-content" className="mx-auto max-w-5xl px-8 py-12">
        <p className="font-mono text-sm text-destructive">
          Failed to load billing: {(error as Error)?.message ?? "unknown error"}
        </p>
        <Button onClick={() => refetch()} className="mt-4">
          Retry
        </Button>
      </main>
    );
  }

  const { tier, tiers, subscription, usage } = data;
  const quota = tier.monthly_scans ?? 0;
  const used = usage?.scans_used ?? 0;
  const remaining = Math.max(quota - used, 0);
  const percent = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;

  return (
    <main id="main-content" className="mx-auto max-w-5xl px-8 py-12">
      <h1 className="font-display text-4xl tracking-tight">Billing</h1>
      <p className="mt-2 font-mono text-sm text-muted-foreground">
        Manage your plan, scan quota, and API limits.
      </p>

      {/* Current plan + usage */}
      <section className="mt-10 border border-border bg-card/60 p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
              Current plan
            </div>
            <h2 className="mt-1 font-display text-3xl tracking-tight">{tier.name}</h2>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {subscription?.status === "past_due"
                ? "⚠️ Payment past due — update your card in the billing portal."
                : subscription?.cancel_at_period_end
                  ? `Cancels on ${new Date(subscription.current_period_end ?? "").toLocaleDateString()}`
                  : subscription?.current_period_end
                    ? `Renews ${new Date(subscription.current_period_end).toLocaleDateString()}`
                    : "Free plan — upgrade to unlock more."}
            </p>
          </div>
          {subscription?.creem_customer_id ? (
            <Button
              variant="outline"
              onClick={() => portal.mutate()}
              disabled={portal.isPending}
            >
              {portal.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
              )}
              Manage in billing portal
            </Button>
          ) : null}
        </div>

        <div className="mt-8">
          <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            <span>Scans this period</span>
            <span>
              {used} / {quota}
              {subscription?.grace_used_this_period ? " · grace used" : ""}
            </span>
          </div>
          <div
            className="mt-2 h-2 w-full border border-border bg-background"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full ${percent >= 100 ? "bg-destructive" : "bg-primary"}`}
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">
            {remaining > 0
              ? `${remaining} scan${remaining === 1 ? "" : "s"} remaining`
              : subscription?.grace_used_this_period
                ? "Quota reached — further scans are blocked until the next period or an upgrade."
                : "Quota reached — one grace scan remaining."}
          </p>
        </div>
      </section>

      {/* Plan grid */}
      <section className="mt-12">
        <h2 className="font-display text-2xl tracking-tight">Change plan</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {tiers.map((t) => {
            const isCurrent = t.slug === tier.slug;
            const isDowngrade = (t.price_cents ?? 0) < (tier.price_cents ?? 0);
            return (
              <article
                key={t.slug}
                className={`flex flex-col border p-6 ${
                  isCurrent ? "border-primary bg-primary/5" : "border-border bg-card/40"
                }`}
              >
                <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                  {t.slug}
                </div>
                <h3 className="mt-1 font-display text-2xl tracking-tight">{t.name}</h3>
                <div className="mt-3 font-display text-3xl">
                  {t.price_cents === 0 ? (
                    "Free"
                  ) : (
                    <>
                      ${(t.price_cents / 100).toFixed(0)}
                      <span className="font-mono text-sm text-muted-foreground">
                        /{t.interval}
                      </span>
                    </>
                  )}
                </div>
                {t.description ? (
                  <p className="mt-2 font-mono text-xs text-muted-foreground">{t.description}</p>
                ) : null}
                <ul className="mt-4 space-y-2 font-mono text-xs">
                  {(Array.isArray(t.features) ? (t.features as unknown[]) : []).map((f, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-primary" aria-hidden />
                      <span>{String(f)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-6">
                  {isCurrent ? (
                    <Button disabled variant="outline" className="w-full">
                      Current plan
                    </Button>
                  ) : t.price_cents === 0 ? (
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled
                      title="To downgrade, cancel your paid plan in the billing portal."
                    >
                      Downgrade in portal
                    </Button>
                  ) : (
                    <Button
                      className="w-full"
                      onClick={() => checkout.mutate(t.slug)}
                      disabled={pendingSlug === t.slug || checkout.isPending}
                    >
                      {pendingSlug === t.slug ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                      ) : null}
                      {isDowngrade ? "Switch to" : "Upgrade to"} {t.name}
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        <p className="mt-6 font-mono text-[11px] text-muted-foreground">
          Payments are processed by{" "}
          <a href="https://creem.io" target="_blank" rel="noopener" className="underline">
            Creem.io
          </a>{" "}
          as merchant of record. Taxes and invoices are handled on their side.
        </p>
      </section>
    </main>
  );
}