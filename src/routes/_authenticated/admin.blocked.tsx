import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { RouteError } from "@/components/RouteError";
import { listBlockedAttempts } from "@/lib/admin-extras.functions";

export const Route = createFileRoute("/_authenticated/admin/blocked")({
  component: AdminBlocked,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminBlocked() {
  const fn = useServerFn(listBlockedAttempts);
  const [q, setQ] = useState("");
  const { data = [], isLoading } = useQuery({
    queryKey: ["admin", "blocked-attempts"],
    queryFn: () => fn(),
  });

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return data;
    return data.filter((r) =>
      `${r.host} ${r.reason} ${r.source} ${r.ip ?? ""}`.toLowerCase().includes(needle),
    );
  }, [data, q]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl tracking-tight">Blocked targets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Refused scan attempts against government, military, academic, healthcare,
          financial, infrastructure and defense domains.
        </p>
      </div>

      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="filter by host, reason, source or IP"
        className="max-w-md font-mono text-sm"
      />

      <div className="overflow-x-auto border border-border">
        <table className="w-full min-w-[720px] text-left font-mono text-[12px]">
          <thead className="border-b border-border bg-muted/40 uppercase tracking-[0.14em] text-muted-foreground">
            <tr>
              <th className="px-3 py-2">when</th>
              <th className="px-3 py-2">host</th>
              <th className="px-3 py-2">reason</th>
              <th className="px-3 py-2">source</th>
              <th className="px-3 py-2">ip</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-muted-foreground">loading…</td>
              </tr>
            )}
            {!isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-muted-foreground">
                  no blocked attempts recorded.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border/60 last:border-0">
                <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                  {new Date(r.created_at).toLocaleString()}
                </td>
                <td className="max-w-[260px] truncate px-3 py-2" title={r.url}>{r.host}</td>
                <td className="px-3 py-2">
                  <Badge variant="outline" className="font-mono text-[11px]">{r.reason}</Badge>
                </td>
                <td className="px-3 py-2 text-muted-foreground">{r.source}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.ip ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}