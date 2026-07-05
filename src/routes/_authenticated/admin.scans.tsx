import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listAllScans, retryScan, adminCancelScan } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/scans")({
  component: AdminScans,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminScans() {
  const qc = useQueryClient();
  const fn = useServerFn(listAllScans);
  const retryFn = useServerFn(retryScan);
  const cancelFn = useServerFn(adminCancelScan);
  const { data = [], isLoading } = useQuery({
    queryKey: ["admin", "scans"],
    queryFn: () => fn(),
    refetchInterval: 5_000,
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "scans"] });
  const retry = useMutation({
    mutationFn: (id: string) => retryFn({ data: { id } }),
    onSuccess: () => { toast.success("Retry queued"); invalidate(); },
    onError: (e) => notifyError(e),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => cancelFn({ data: { id } }),
    onSuccess: () => { toast.success("Cancelled"); invalidate(); },
    onError: (e) => notifyError(e),
  });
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
            <th className="px-4 py-3 text-right">Actions</th>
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
              <td className="px-4 py-3">
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => retry.mutate(s.id)}
                    disabled={retry.isPending || s.status === "pending" || s.status === "running"}
                  >
                    Retry
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => cancel.mutate(s.id)}
                    disabled={cancel.isPending || s.status === "cancelled"}
                  >
                    Cancel
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}