import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { AlertTriangle, Check, CheckCircle2, ExternalLink, Loader2, RefreshCw, XCircle } from "lucide-react";
import { RouteError } from "@/components/RouteError";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getMyBilling, startCheckout, openBillingPortal } from "@/lib/billing.functions";
import { redeemCoupon } from "@/lib/coupons.functions";
import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({
    meta: [
      { title: "Billing — VibeSafely" },
      { name: "description", content: "Manage your VibeSafely plan, scan quota, and API limits." },
    ],
  }),
  validateSearch: (s) =>
    z
      .object({
        checkout: z.enum(["success", "cancel"]).optional(),
        first: z.union([z.literal("1"), z.literal(1)]).optional(),
      })
      .parse(s),
  component: BillingPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

type SubStatus = "active" | "trialing" | "past_due" | "canceled" | "paused";

function StatusBadge({ status }: { status: SubStatus }) {
  const styles: Record<SubStatus, string> = {
    active: "border-primary/50 bg-primary/10 text-primary",
    trialing: "border-blue-500/50 bg-blue-500/10 text-blue-600 dark:text-blue-400",
    past_due: "border-destructive/60 bg-destructive/10 text-destructive",
    paused: "border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    canceled: "border-muted-foreground/40 bg-muted/40 text-muted-foreground",
  };
  const label: Record<SubStatus, string> = {
    active: "Active",
    trialing: "Trial",
    past_due: "Past due",
    paused: "Paused",
    canceled: "Canceled",
  };
  return (
    <span
      className={`inline-flex items-center border px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest ${styles[status]}`}
    >
      {label[status]}
    </span>
  );
}

function daysBetween(a: Date, b: Date): number {
  return Math.max(0, Math.ceil((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)));
}

function BillingPage() {
  const fetchBilling = useServerFn(getMyBilling);
  const beginCheckout = useServerFn(startCheckout);
  const openPortal = useServerFn(openBillingPortal);
  const search = useSearch({ from: "/_authenticated/billing" });

  // After returning from Creem checkout, poll for a few cycles so the tier
  // reflects the webhook that follows shortly.
  const pollingRef = useRef<{ startedAt: number; startingSlug: string | null } | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["billing", "me"],
    queryFn: () => fetchBilling(),
    refetchInterval: isPolling ? 3000 : false,
  });

  useEffect(() => {
    if (search.checkout === "success" && !pollingRef.current) {
      pollingRef.current = {
        startedAt: Date.now(),
        startingSlug: data?.tier?.slug ?? null,
      };
      setIsPolling(true);
      toast.success("Checkout complete — waiting for confirmation from Creem…");
      track("checkout_success_return", { starting_slug: data?.tier?.slug ?? null });
    }
    if (search.checkout === "cancel") {
      toast.info("Checkout canceled — you can pick a plan any time.");
      track("checkout_canceled_return", {});
    }
  }, [search.checkout, data?.tier?.slug]);

  useEffect(() => {
    if (!isPolling || !pollingRef.current) return;
    const { startedAt, startingSlug } = pollingRef.current;
    const currentSlug = data?.tier?.slug ?? null;
    const changed = startingSlug !== null && currentSlug !== null && currentSlug !== startingSlug;
    const timedOut = Date.now() - startedAt > 90_000;
    if (changed) {
      setIsPolling(false);
      pollingRef.current = null;
      toast.success(`You're on the ${data?.tier?.name} plan.`);
    } else if (timedOut) {
      setIsPolling(false);
      pollingRef.current = null;
      toast.info(
        "Payment confirmed but the tier hasn't synced yet. It should arrive shortly — try refreshing.",
      );
    }
  }, [data, isPolling]);

  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);

  const checkout = useMutation({
    mutationFn: (slug: string) =>
      beginCheckout({
        data: {
          tier_slug: slug,
          return_path: "/billing",
          ...(appliedCoupon ? { coupon_code: appliedCoupon } : {}),
        },
      }),
    onMutate: (slug) => {
      setPendingSlug(slug);
      track("checkout_initiated", {
        tier_slug: slug,
        coupon_applied: Boolean(appliedCoupon),
        location: "billing",
      });
    },
    onSuccess: (res, slug) => {
      track("checkout_redirected", { tier_slug: slug });
      window.location.href = res.url;
    },
    onError: (err, slug) => {
      const msg = (err as Error).message;
      toast.error(msg);
      track("checkout_failed", { tier_slug: slug, message: msg });
      setPendingSlug(null);
    },
  });

  const portal = useMutation({
    mutationFn: () => openPortal({ data: { return_path: "/billing" } }),
    onSuccess: (res) => {
      track("billing_portal_opened", {});
      window.location.href = res.url;
    },
    onError: (err) => {
      const msg = (err as Error).message;
      toast.error(msg);
      track("billing_portal_failed", { message: msg });
    },
  });

  const redeem = useServerFn(redeemCoupon);
  const [couponCode, setCouponCode] = useState("");
  const couponMut = useMutation({
    mutationFn: (code: string) => redeem({ data: { code } }),
    onSuccess: (res) => {
      toast.success(res.message);
      if (res.applied) {
        setCouponCode("");
        setAppliedCoupon(null);
      } else if (res.preview?.code) {
        setAppliedCoupon(res.preview.code);
      }
      refetch();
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
  const status: SubStatus =
    (subscription?.status as SubStatus | undefined) ??
    (tier.slug === "free" ? "active" : "canceled");
  const periodEnd = subscription?.current_period_end
    ? new Date(subscription.current_period_end)
    : null;
  const trialDaysLeft =
    status === "trialing" && periodEnd ? daysBetween(new Date(), periodEnd) : null;
  const graceUsed = Boolean(subscription?.grace_used_this_period);
  const atLimit = quota > 0 && used >= quota;
  const legacyFree = Boolean((subscription as { legacy_free?: boolean } | null)?.legacy_free);
  const firstRun = search.first === 1 || (search as { first?: string }).first === "1";
  const alreadyPurchased =
    firstRun && (tier.slug !== "free" || Boolean(subscription?.creem_customer_id));
  const checkoutCanceled = search.checkout === "cancel";
  const checkoutFailed = checkout.isError;
  const checkoutFailedMsg = checkoutFailed ? (checkout.error as Error).message : null;

  type FailKind =
    | "canceled"
    | "not_configured"
    | "coupon"
    | "no_email"
    | "unknown_tier"
    | "network"
    | "generic";
  const failKind: FailKind | null = (() => {
    if (checkoutCanceled && !checkoutFailed) return "canceled";
    if (!checkoutFailed || !checkoutFailedMsg) return null;
    const m = checkoutFailedMsg.toLowerCase();
    if (m.includes("not connected to a creem product")) return "not_configured";
    if (m.includes("coupon") || m.includes("code")) return "coupon";
    if (m.includes("no email on session")) return "no_email";
    if (m.includes("unknown tier")) return "unknown_tier";
    if (
      m.includes("network") ||
      m.includes("failed to fetch") ||
      m.includes("timeout") ||
      m.includes("fetch")
    )
      return "network";
    return "generic";
  })();

  // Emit a single view event per failure/banner surface (deduped on kind).
  const bannerViewRef = useRef<string | null>(null);
  useEffect(() => {
    let key: string | null = null;
    if (failKind) key = `fail:${failKind}`;
    else if (firstRun && !legacyFree && alreadyPurchased) key = "banner:already_purchased";
    else if (firstRun && !legacyFree) key = "banner:first_run_welcome";
    if (key && bannerViewRef.current !== key) {
      bannerViewRef.current = key;
      track("billing_banner_view", {
        surface: key,
        message: failKind ? checkoutFailedMsg : null,
      });
    }
    if (!key) bannerViewRef.current = null;
  }, [failKind, firstRun, legacyFree, alreadyPurchased, checkoutFailedMsg]);
  const failCopy: Record<FailKind, {
    title: string;
    body: string;
    primary: "retry" | "coupon" | "portal" | "pricing" | "none";
  }> = {
    canceled: {
      title: "Checkout canceled",
      body: "You closed the Creem payment page before finishing. No charge was made — pick the Starter card again whenever you're ready.",
      primary: "retry",
    },
    not_configured: {
      title: "This plan isn't ready to sell yet",
      body: "The Starter product isn't wired up on our side. This is on us, not you — please try a different plan or check back in a few minutes.",
      primary: "pricing",
    },
    coupon: {
      title: "Your coupon didn't apply",
      body: `${checkoutFailedMsg ?? "The coupon was rejected"}. Remove the coupon below or enter a different code, then try again.`,
      primary: "coupon",
    },
    no_email: {
      title: "We need an email on your account",
      body: "Creem requires an email to build a receipt, and your session doesn't have one. Sign out and back in with an email-based provider, then retry.",
      primary: "none",
    },
    unknown_tier: {
      title: "That plan no longer exists",
      body: "The plan you tried to buy has been retired. Pick one of the current plans below and try again.",
      primary: "pricing",
    },
    network: {
      title: "We couldn't reach Creem",
      body: "Your card was not charged. This is usually a temporary network hiccup — retry in a few seconds.",
      primary: "retry",
    },
    generic: {
      title: "Checkout couldn't start",
      body: `${checkoutFailedMsg ?? "Something went wrong"}. Your card was not charged. Retry, or contact support if it keeps happening.`,
      primary: "retry",
    },
  };

  return (
    <main id="main-content" className="mx-auto max-w-5xl px-8 py-12">
      <h1 className="font-display text-4xl tracking-tight">Billing</h1>
      <p className="mt-2 font-mono text-sm text-muted-foreground">
        Manage your plan, scan quota, and API limits.
      </p>

      {isPolling ? (
        <div className="mt-6 flex items-center gap-2 border border-primary/40 bg-primary/5 p-3 font-mono text-xs">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
          Waiting for Creem to confirm your subscription…
        </div>
      ) : null}

      {legacyFree && tier.slug === "free" ? (
        <div className="mt-6 border border-primary/40 bg-primary/5 p-4 font-mono text-xs">
          <div className="font-semibold uppercase tracking-widest text-primary">
            You're on legacy free
          </div>
          <p className="mt-1 text-muted-foreground">
            Starter is now a one-time $5 scan for new users, but your grandfathered
            free-tier quota still resets every month. Nothing to do.
          </p>
        </div>
      ) : null}

      {firstRun && !legacyFree ? (
        alreadyPurchased ? (
          <div className="mt-6 flex items-start gap-3 border border-primary/50 bg-primary/5 p-4">
            <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" aria-hidden />
            <div className="font-mono text-xs">
              <div className="font-semibold uppercase tracking-widest text-primary">
                You're already set up
              </div>
              <p className="mt-1 text-muted-foreground">
                Our records show you've already purchased on VibeSafely. No need to buy
                the Starter scan again — head over and run a scan.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link
                    to="/scans/new"
                    onClick={() =>
                      track("already_purchased_cta", { action: "start_scan" })
                    }
                  >
                    Start a scan
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link
                    to="/dashboard"
                    onClick={() =>
                      track("already_purchased_cta", { action: "dashboard" })
                    }
                  >
                    Back to dashboard
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        ) : (
        <div className="mt-6 border border-primary/60 bg-primary/10 p-4 font-mono text-xs">
          <div className="font-semibold uppercase tracking-widest text-primary">
            Welcome — start with the $5 Starter Scan
          </div>
          <p className="mt-1 text-muted-foreground">
            One-time $5, full report, Verify Fix per finding, and the Trust badge.
            Pick the Starter card below to check out.
          </p>
        </div>
        )
      ) : null}

      {failKind ? (
        <div className="mt-6 flex items-start gap-3 border border-destructive/60 bg-destructive/5 p-4">
          <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-destructive" aria-hidden />
          <div className="flex-1 font-mono text-xs">
            <div className="font-semibold uppercase tracking-widest text-destructive">
              {failCopy[failKind].title}
            </div>
            <p className="mt-1 text-destructive/90">{failCopy[failKind].body}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {failCopy[failKind].primary === "retry" ? (
                <Button
                  size="sm"
                  onClick={() => {
                    track("checkout_retry_clicked", { fail_kind: failKind });
                    checkout.reset();
                    checkout.mutate("starter");
                  }}
                  disabled={checkout.isPending}
                >
                  {checkout.isPending ? (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <RefreshCw className="mr-2 h-3.5 w-3.5" aria-hidden />
                  )}
                  Retry Starter checkout
                </Button>
              ) : null}
              {failCopy[failKind].primary === "coupon" && appliedCoupon ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    track("checkout_remove_coupon_clicked", {
                      fail_kind: failKind,
                      coupon: appliedCoupon,
                    });
                    setAppliedCoupon(null);
                    checkout.reset();
                  }}
                >
                  Remove coupon & retry
                </Button>
              ) : null}
              {failCopy[failKind].primary === "pricing" ? (
                <Button asChild size="sm">
                  <Link
                    to="/pricing"
                    onClick={() =>
                      track("checkout_see_plans_clicked", { fail_kind: failKind })
                    }
                  >
                    See current plans
                  </Link>
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  track("checkout_banner_dismissed", { fail_kind: failKind });
                  checkout.reset();
                }}
                disabled={!checkoutFailed}
              >
                Dismiss
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {status === "past_due" ? (
        <div className="mt-6 flex items-start gap-3 border border-destructive/60 bg-destructive/5 p-4 text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden />
          <div className="font-mono text-xs">
            <div className="font-semibold uppercase tracking-widest">Payment past due</div>
            <p className="mt-1 text-destructive/90">
              Your last charge failed. Update your payment method in the billing portal
              to keep {tier.name} features active. Scans still run on your current quota
              until the grace period ends.
            </p>
          </div>
        </div>
      ) : null}

      {/* Current plan + usage */}
      <section className="mt-10 border border-border bg-card/60 p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
              Current plan
            </div>
            <div className="mt-1 flex items-center gap-3">
              <h2 className="font-display text-3xl tracking-tight">{tier.name}</h2>
              <StatusBadge status={status} />
            </div>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {status === "trialing" && trialDaysLeft !== null
                ? `Trial — ${trialDaysLeft} day${trialDaysLeft === 1 ? "" : "s"} left${
                    periodEnd ? ` (ends ${periodEnd.toLocaleDateString()})` : ""
                  }`
                : status === "past_due"
                  ? "Update your payment method to restore billing."
                  : status === "paused"
                    ? "Subscription paused — resume in the billing portal."
                    : status === "canceled" && tier.slug !== "free"
                      ? "Subscription canceled — reactivate to keep your plan."
                      : subscription?.cancel_at_period_end && periodEnd
                        ? `Cancels on ${periodEnd.toLocaleDateString()}`
                        : periodEnd
                          ? `Renews ${periodEnd.toLocaleDateString()}`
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
              {graceUsed ? " · grace used" : ""}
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
              className={`h-full transition-all ${
                percent >= 100 ? "bg-destructive" : percent >= 80 ? "bg-amber-500" : "bg-primary"
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
          <p
            className={`mt-2 font-mono text-[11px] ${
              atLimit ? "text-destructive" : "text-muted-foreground"
            }`}
          >
            {remaining > 0
              ? `${remaining} scan${remaining === 1 ? "" : "s"} remaining${
                  periodEnd ? ` — resets ${periodEnd.toLocaleDateString()}` : ""
                }`
              : graceUsed
                ? "Quota reached — further scans are blocked until the next period or an upgrade."
                : "Quota reached — one grace scan remaining, then scans are blocked."}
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
      {appliedCoupon ? (
        <div className="mt-6 flex items-center justify-between border border-primary/50 bg-primary/5 p-3 font-mono text-xs">
          <span>
            Coupon <span className="font-semibold">{appliedCoupon}</span> will be applied at checkout.
          </span>
          <button
            type="button"
            onClick={() => setAppliedCoupon(null)}
            className="text-primary underline"
          >
            Remove
          </button>
        </div>
      ) : null}

      <section className="mt-12 border border-border bg-card/60 p-8">
        <h2 className="font-display text-2xl tracking-tight">Redeem a coupon</h2>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          Have a code? Free-plan and credit coupons apply instantly. Discount codes
          are validated here and applied at checkout.
        </p>
        <form
          className="mt-4 flex flex-wrap items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const c = couponCode.trim();
            if (c.length >= 3) couponMut.mutate(c);
          }}
        >
          <Input
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            placeholder="ENTER CODE"
            maxLength={40}
            className="max-w-xs font-mono uppercase tracking-widest"
          />
          <Button type="submit" disabled={couponMut.isPending || couponCode.trim().length < 3}>
            {couponMut.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
            ) : null}
            Redeem
          </Button>
        </form>
      </section>
    </main>
  );
}