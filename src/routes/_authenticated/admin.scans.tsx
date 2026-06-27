import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Badge } from "@/components/ui/badge";
import { listAllScans } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/scans")({
  component: AdminScans,
});

function AdminScans() {
  const fn = useServerFn(listAllScans);
  const { data = [], isLoading } = useQuery({ queryKey: ["admin", "scans"], queryFn: () => fn() });
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
      <table className="w-full text-sm">
        <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3">URL</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Created</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {data.map((s: any) => (
            <tr key={s.id}>
              <td className="px-4 py-3">
                <Link to="/scans/$id" params={{ id: s.id }} className="font-mono text-xs hover:text-primary">
                  {s.url}
                </Link>
              </td>
              <td className="px-4 py-3"><Badge variant="outline">{s.type}</Badge></td>
              <td className="px-4 py-3"><Badge>{s.status}</Badge></td>
              <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}