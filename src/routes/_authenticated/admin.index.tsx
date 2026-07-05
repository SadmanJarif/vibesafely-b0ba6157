import { RouteError } from "@/components/RouteError";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminStats } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminIndex,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminIndex() {
  const fn = useServerFn(adminStats);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => fn(),
    refetchInterval: 10_000,
  });

  const cards = [
    { label: "Users", value: data?.users },
    { label: "Scans run", value: data?.scans },
    { label: "In flight", value: data?.pending },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-border/60 bg-card p-5">
            <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
              {c.label}
            </p>
            <p className="mt-2 font-mono text-3xl font-semibold">
              {isLoading ? "—" : (c.value ?? 0)}
            </p>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border/60 bg-card p-5 text-sm text-muted-foreground">
        <p className="font-mono text-foreground">Continuous scans</p>
        <p className="mt-2">
          Schedule a POST to <code className="font-mono text-foreground">/api/public/cron/run-due-scans</code>{" "}
          with header <code className="font-mono text-foreground">Authorization: Bearer $CRON_SECRET</code>{" "}
          (e.g. via pg_cron or an external scheduler) to re-run continuous scans whose
          <code className="font-mono text-foreground"> next_run_at</code> has passed.
        </p>
      </div>
    </div>
  );
}