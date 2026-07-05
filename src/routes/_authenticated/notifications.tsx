import { RouteError } from "@/components/RouteError";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Check } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { SeverityPill } from "@/components/SeverityPill";
import { listNotifications, markAllRead, markOneRead } from "@/lib/notifications.functions";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({ meta: [{ title: "Notifications — VibeSafely" }] }),
  component: NotificationsPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function NotificationsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listNotifications);
  const markAll = useServerFn(markAllRead);
  const markOne = useServerFn(markOneRead);

  const { data: items = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listFn(),
  });

  const allRead = useMutation({
    mutationFn: () => markAll(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["unread-count"] });
    },
  });

  const oneRead = useMutation({
    mutationFn: (id: string) => markOne({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["unread-count"] });
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-12">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">// alerts</div>
            <h1 className="mt-3 font-display text-5xl tracking-tight">Inbox.</h1>
          </div>
          <Button variant="outline" size="sm" onClick={() => allRead.mutate()} className="font-mono">
            <Check className="h-4 w-4" /> mark all read
          </Button>
        </div>

        {items.length === 0 ? (
          <div className="mt-10 border border-dashed border-border p-10 text-center">
            <Bell className="mx-auto h-6 w-6 text-muted-foreground" />
            <p className="mt-3 font-mono text-sm text-muted-foreground">no alerts yet.</p>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              alerts fire when a continuous scan finds a new critical or high finding.
            </p>
          </div>
        ) : (
          <ul className="mt-8 divide-y divide-border border border-border bg-card">
            {items.map((n) => (
              <li key={n.id} className={`flex items-start gap-4 p-5 ${!n.read_at ? "bg-primary/5" : ""}`}>
                <div className="mt-1">
                  <SeverityPill severity={n.severity ?? "info"} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg tracking-tight">{n.title}</p>
                  {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {n.scan_id && (
                    <Link
                      to="/scans/$id"
                      params={{ id: n.scan_id }}
                      className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary hover:underline"
                      onClick={() => !n.read_at && oneRead.mutate(n.id)}
                    >
                      open scan →
                    </Link>
                  )}
                  {!n.read_at && (
                    <button
                      onClick={() => oneRead.mutate(n.id)}
                      className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground"
                    >
                      mark read
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}