import { RouteError } from "@/components/RouteError";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminStats } from "@/lib/admin.functions";
import { revenueOverview } from "@/lib/admin-extras.functions";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminIndex,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function fmtMoney(cents: number) {
  return `$${(cents / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function AdminIndex() {
  const statsFn = useServerFn(adminStats);
  const revFn = useServerFn(revenueOverview);
  const { data: stats } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => statsFn(),
    refetchInterval: 15_000,
  });
  const { data: rev } = useQuery({
    queryKey: ["admin", "revenue-overview"],
    queryFn: () => revFn(),
    refetchInterval: 30_000,
  });

  const cards = [
    { label: "Users", value: stats?.users ?? 0 },
    { label: "Active subs", value: rev?.active_subs ?? 0 },
    { label: "MRR", value: fmtMoney(rev?.mrr_cents ?? 0) },
    { label: "ARR", value: fmtMoney(rev?.arr_cents ?? 0) },
    { label: "30d revenue", value: fmtMoney(rev?.revenue_30d_cents ?? 0) },
    { label: "YTD revenue", value: fmtMoney(rev?.revenue_ytd_cents ?? 0) },
    { label: "Scans total", value: stats?.scans ?? 0 },
    { label: "In flight", value: stats?.pending ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl tracking-tight">Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live platform metrics, revenue, and scan throughput.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-border/60 bg-card p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {c.label}
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
              {c.value}
            </p>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border/60 bg-card p-5 text-sm text-muted-foreground">
        <p className="font-mono text-foreground">Continuous scans</p>
        <p className="mt-2">
          Schedule a POST to{" "}
          <code className="font-mono text-foreground">/api/public/cron/run-due-scans</code>{" "}
          with header{" "}
          <code className="font-mono text-foreground">
            Authorization: Bearer $CRON_SECRET
          </code>
          .
        </p>
      </div>
    </div>
  );
}