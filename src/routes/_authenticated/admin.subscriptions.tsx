import { RouteError } from "@/components/RouteError";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Badge } from "@/components/ui/badge";
import { listSubscriptions } from "@/lib/admin-extras.functions";

export const Route = createFileRoute("/_authenticated/admin/subscriptions")({
  component: AdminSubs,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminSubs() {
  const fn = useServerFn(listSubscriptions);
  const { data = [] } = useQuery({
    queryKey: ["admin", "subscriptions"],
    queryFn: () => fn(),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-3xl tracking-tight">Subscriptions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {data.length} subscription record{data.length === 1 ? "" : "s"}
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Tier</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Renews</th>
              <th className="px-4 py-3">Cancel at end</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {data.map((r: any) => (
              <tr key={r.user_id}>
                <td className="px-4 py-2.5 font-mono text-xs">
                  <Link
                    to="/admin/users/$id"
                    params={{ id: r.user_id }}
                    className="hover:text-primary"
                  >
                    {r.user_id.slice(0, 8)}
                  </Link>
                </td>
                <td className="px-4 py-2.5"><Badge>{r.tier_slug}</Badge></td>
                <td className="px-4 py-2.5">
                  <Badge variant="outline">{r.status ?? "—"}</Badge>
                </td>
                <td className="px-4 py-2.5 text-xs text-muted-foreground">
                  {r.current_period_end
                    ? new Date(r.current_period_end).toLocaleDateString()
                    : "—"}
                </td>
                <td className="px-4 py-2.5">
                  {r.cancel_at_period_end ? (
                    <Badge variant="destructive">yes</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">no</span>
                  )}
                </td>
              </tr>
            ))}
            {data.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No subscriptions.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}