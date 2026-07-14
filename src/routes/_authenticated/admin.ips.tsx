import { RouteError } from "@/components/RouteError";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  listIpEvents,
  listIpBlocks,
  blockIp,
  unblockIp,
} from "@/lib/admin-extras.functions";
import { notifyError } from "@/lib/errors";

export const Route = createFileRoute("/_authenticated/admin/ips")({
  component: AdminIps,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function flagFromCode(code: string | null | undefined): string {
  if (!code || typeof code !== "string" || code.length !== 2) return "🌐";
  const cc = code.toUpperCase();
  const A = 0x1f1e6;
  const base = "A".charCodeAt(0);
  return String.fromCodePoint(A + (cc.charCodeAt(0) - base), A + (cc.charCodeAt(1) - base));
}

function AdminIps() {
  const qc = useQueryClient();
  const eFn = useServerFn(listIpEvents);
  const bFn = useServerFn(listIpBlocks);
  const blockFn = useServerFn(blockIp);
  const unblockFn = useServerFn(unblockIp);
  const [ip, setIp] = useState("");
  const [reason, setReason] = useState("");

  const { data: events = [] } = useQuery({
    queryKey: ["admin", "ip-events"],
    queryFn: () => eFn(),
  });
  const { data: blocks = [] } = useQuery({
    queryKey: ["admin", "ip-blocks"],
    queryFn: () => bFn(),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin", "ip-blocks"] });
  };

  const block = useMutation({
    mutationFn: (v: { ip: string; reason?: string }) => blockFn({ data: v }),
    onSuccess: () => {
      toast.success("Blocked");
      invalidate();
      setIp("");
      setReason("");
    },
    onError: (e) => notifyError(e),
  });
  const unblock = useMutation({
    mutationFn: (i: string) => unblockFn({ data: { ip: i } }),
    onSuccess: () => {
      toast.success("Unblocked");
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl tracking-tight">IPs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Detect activity by IP and block abusive addresses.
        </p>
      </div>

      <Tabs defaultValue="events">
        <TabsList>
          <TabsTrigger value="events">Events ({events.length})</TabsTrigger>
          <TabsTrigger value="blocked">Blocked ({blocks.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="events">
          <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
            <table className="w-full text-sm">
              <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">IP</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {events.map((r: any) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.ip}</td>
                    <td className="px-4 py-2.5 text-xs">
                      <span className="mr-1.5" aria-hidden>
                        {flagFromCode(r.meta?.country_code)}
                      </span>
                      {[r.city, r.region, r.country].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">
                      {r.user_id?.slice(0, 8) ?? "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">{r.event_type}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          block.mutate({ ip: r.ip, reason: "flagged from events" })
                        }
                      >
                        Block
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="blocked">
          <div className="mb-4 flex gap-2">
            <Input placeholder="IP address" value={ip} onChange={(e) => setIp(e.target.value)} />
            <Input placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button
              onClick={() => {
                if (!ip.trim()) return;
                block.mutate({ ip: ip.trim(), reason: reason || undefined });
              }}
            >
              Block
            </Button>
          </div>
          <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
            <table className="w-full text-sm">
              <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">IP</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {blocks.map((r: any) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono">{r.ip}</td>
                    <td className="px-4 py-2.5">{r.reason ?? "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {r.expires_at ? new Date(r.expires_at).toLocaleString() : "never"}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button size="sm" variant="destructive" onClick={() => unblock.mutate(r.ip)}>
                        Unblock
                      </Button>
                    </td>
                  </tr>
                ))}
                {blocks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      No blocked IPs.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}