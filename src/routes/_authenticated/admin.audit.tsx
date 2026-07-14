import { RouteError } from "@/components/RouteError";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAdminAudit } from "@/lib/admin-extras.functions";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  component: AdminAudit,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminAudit() {
  const fn = useServerFn(listAdminAudit);
  const { data = [] } = useQuery({
    queryKey: ["admin", "audit"],
    queryFn: () => fn(),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-3xl tracking-tight">Audit log</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {data.length} admin action{data.length === 1 ? "" : "s"}
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Admin</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Payload</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {data.map((r: any) => (
              <tr key={r.id}>
                <td className="px-4 py-2.5 text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleString()}
                </td>
                <td className="px-4 py-2.5 font-mono text-xs">{r.admin_id?.slice(0, 8)}</td>
                <td className="px-4 py-2.5 font-mono text-xs">{r.action}</td>
                <td className="px-4 py-2.5 font-mono text-xs">
                  {r.target_user_id?.slice(0, 8) ?? "—"}
                </td>
                <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground max-w-md truncate">
                  {JSON.stringify(r.payload)}
                </td>
              </tr>
            ))}
            {data.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No admin actions yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}