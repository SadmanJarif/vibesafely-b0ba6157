import { RouteError } from "@/components/RouteError";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { revenueOverview, listPurchases } from "@/lib/admin-extras.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/revenue")({
  component: AdminRevenue,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function fmt(cents: number) {
  return `$${(cents / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function AdminRevenue() {
  const rFn = useServerFn(revenueOverview);
  const pFn = useServerFn(listPurchases);
  const { data: rev } = useQuery({ queryKey: ["admin", "revenue"], queryFn: () => rFn() });
  const { data: purchases = [] } = useQuery({
    queryKey: ["admin", "purchases"],
    queryFn: () => pFn(),
  });

  const exportCsv = () => {
    const rows = [
      ["created_at", "user_id", "plan_slug", "amount_cents", "currency", "status", "creem_order_id"].join(","),
      ...purchases.map((p: any) =>
        [p.created_at, p.user_id, p.plan_slug, p.amount_cents, p.currency, p.status, p.creem_order_id]
          .map((v) => `"${(v ?? "").toString().replace(/"/g, '""')}"`)
          .join(","),
      ),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `purchases-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = [
    { label: "MRR", value: fmt(rev?.mrr_cents ?? 0) },
    { label: "ARR", value: fmt(rev?.arr_cents ?? 0) },
    { label: "Active subs", value: rev?.active_subs ?? 0 },
    { label: "ARPU", value: fmt(rev?.arpu_cents ?? 0) },
    { label: "30d revenue", value: fmt(rev?.revenue_30d_cents ?? 0) },
    { label: "YTD revenue", value: fmt(rev?.revenue_ytd_cents ?? 0) },
    { label: "Total orders", value: rev?.total_orders ?? 0 },
  ];

  const daily = (rev?.daily ?? []) as any[];
  const max = Math.max(1, ...daily.map((d) => Number(d.revenue_cents)));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl tracking-tight">Revenue</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            MRR, ARR, and paid orders in real time.
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv}>Export purchases CSV</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-border/60 bg-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {k.label}
            </p>
            <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums">
              {k.value}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border/60 bg-card p-5">
        <p className="font-mono text-xs uppercase text-muted-foreground">Daily revenue (90d)</p>
        <div className="mt-4 flex items-end gap-1 h-32">
          {daily.slice().reverse().map((d) => {
            const h = (Number(d.revenue_cents) / max) * 100;
            return (
              <div
                key={d.day}
                title={`${d.day}: ${fmt(Number(d.revenue_cents))}`}
                className="flex-1 min-w-[3px] bg-primary/60 hover:bg-primary transition-colors"
                style={{ height: `${Math.max(2, h)}%` }}
              />
            );
          })}
          {daily.length === 0 ? (
            <p className="text-sm text-muted-foreground">No paid orders yet.</p>
          ) : null}
        </div>
      </div>

      <div>
        <h2 className="font-display text-xl tracking-tight">Subs by tier</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(rev?.subs_by_tier ?? {}).map(([slug, n]) => (
            <div key={slug} className="rounded-md border border-border/60 bg-card px-3 py-2 font-mono text-xs">
              {slug}: {n as number}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}