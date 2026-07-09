import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RouteError } from "@/components/RouteError";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, Globe, Loader2, Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteScan, listMyScans } from "@/lib/scans.functions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useState } from "react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — VibeSafely" }] }),
  component: Dashboard,
  errorComponent: ({ error, reset }) => (
    <RouteError error={error} reset={reset} title="We couldn't load your workspace" />
  ),
  notFoundComponent: () => <div className="p-10 text-center">Not found</div>,
});

type SeverityCounts = { critical: number; high: number; medium: number; low: number; info: number };

const SEV_ORDER: Array<keyof SeverityCounts> = ["critical", "high", "medium", "low", "info"];
const SEV_STYLE: Record<keyof SeverityCounts, string> = {
  critical: "text-[var(--sev-critical)]",
  high: "text-[var(--sev-high)]",
  medium: "text-[var(--sev-medium)]",
  low: "text-muted-foreground",
  info: "text-[var(--sev-info)]",
};

function StatusChip({ status }: { status: string }) {
  const map: Record<string, string> = {
    complete: "border-primary/50 bg-primary/10 text-primary",
    running: "border-primary/50 bg-primary/10 text-primary animate-pulse",
    pending: "border-border bg-muted/40 text-muted-foreground",
    error: "border-destructive/50 bg-destructive/10 text-destructive",
    cancelled: "border-border bg-muted/40 text-muted-foreground",
  };
  const label = status === "complete"
    ? "Completed"
    : status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <span className={`rounded-full border px-3 py-0.5 font-mono text-[11px] ${map[status] ?? map.pending}`}>
      {label}
    </span>
  );
}

function SeverityChips({ counts, status }: { counts?: SeverityCounts; status: string }) {
  if (status === "running" || status === "pending") {
    return <span className="font-mono text-[11px] text-primary">Scanning…</span>;
  }
  if (status === "error") {
    return <span className="font-mono text-[11px] text-destructive">• Scan failed</span>;
  }
  if (!counts) return <span className="font-mono text-[11px] text-primary">• No open issues</span>;
  const shown = SEV_ORDER.filter((k) => counts[k] > 0);
  if (shown.length === 0) {
    return <span className="font-mono text-[11px] text-primary">• No open issues</span>;
  }
  const [first, ...rest] = shown;
  const restTotal = rest.reduce((n, k) => n + counts[k], 0);
  return (
    <span className="flex items-center gap-3 font-mono text-[11px]">
      <span className={`inline-flex items-center gap-1.5 ${SEV_STYLE[first]}`}>
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        {counts[first]} {first[0].toUpperCase() + first.slice(1)}
      </span>
      {restTotal > 0 && (
        <span className="text-muted-foreground">
          +{restTotal} {rest.length === 1 ? rest[0] : "more"}
        </span>
      )}
    </span>
  );
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString();
}

function hostOf(url: string) {
  try { return new URL(url).host; } catch { return url; }
}

function Dashboard() {
  const listFn = useServerFn(listMyScans);
  const deleteFn = useServerFn(deleteScan);
  const queryClient = useQueryClient();

  const { data: scans = [], isLoading } = useQuery({
    queryKey: ["my-scans"],
    queryFn: () => listFn(),
    refetchInterval: (q) => {
      const s = q.state.data ?? [];
      const alive = s.some((r) => r.status === "pending" || r.status === "running");
      return alive ? 3000 : false;
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    // Optimistic — the row disappears immediately so a slow network never
    // makes the button feel dead. On error we roll back and surface it.
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["my-scans"] });
      const previous = queryClient.getQueryData<typeof scans>(["my-scans"]);
      queryClient.setQueryData<typeof scans>(["my-scans"], (curr) =>
        (curr ?? []).filter((s) => s.id !== id),
      );
      return { previous };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["my-scans"], ctx.previous);
      toast.error((err as Error).message || "Couldn't delete that scan.");
    },
    onSuccess: () => toast.success("Scan deleted."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["my-scans"] }),
  });

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-8 py-12">
      <header>
        <h1 className="font-display text-4xl tracking-tight">Dashboard</h1>
        <p className="mt-2 font-mono text-sm text-muted-foreground">
          View and manage your security scans
        </p>
      </header>

      <section className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl tracking-tight">Your scans</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/protect"
              className="inline-flex items-center gap-2 border border-border bg-card px-4 py-2 font-mono text-[13px] transition-colors hover:border-primary hover:text-primary"
            >
              <Lock className="h-4 w-4" />
              Continuous Protection
            </Link>
            <Link
              to="/scans/new"
              className="inline-flex items-center gap-2 border border-primary/60 bg-primary/10 px-4 py-2 font-mono text-[13px] text-primary transition-colors hover:bg-primary/20"
            >
              <Plus className="h-4 w-4" />
              New Scan
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="mt-6 space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton
                key={i}
                className="h-32 w-full animate-pulse rounded-none border border-border"
                style={{ animationDelay: `${i * 120}ms` }}
              />
            ))}
          </div>
        ) : scans.length === 0 ? (
          <EmptyState />
        ) : (
          <motion.ul
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
            className="mt-6 space-y-4"
          >
            {scans.map((s) => (
              <motion.li
                key={s.id}
                variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
                className="group/row relative"
              >
                <Link
                  to="/scans/$id"
                  params={{ id: s.id }}
                  className="group block border border-border bg-card/60 p-6 pr-14 transition-colors hover:border-primary/60 hover:bg-card"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-2 font-mono text-base">
                      <Globe className="h-4 w-4 text-muted-foreground" aria-hidden />
                      <span>{hostOf(s.url)}</span>
                      <span className="rounded-full border border-border bg-background/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                        {s.type}
                      </span>
                    </div>
                    <StatusChip status={s.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-mono text-[12px] text-muted-foreground">
                    <span>Created: <span className="text-foreground/80">{fmtDate(s.created_at)}</span></span>
                    <span>Completed: <span className="text-foreground/80">{fmtDate(s.finished_at)}</span></span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <SeverityChips counts={s.severity_counts} status={s.status} />
                    <span className="inline-flex items-center gap-1 font-mono text-[12px] text-primary opacity-80 transition-opacity group-hover:opacity-100">
                      View details <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
                <DeleteScanButton
                  host={hostOf(s.url)}
                  disabled={s.status === "running" || s.status === "pending" || remove.isPending}
                  onConfirm={() => remove.mutate(s.id)}
                />
              </motion.li>
            ))}
          </motion.ul>
        )}
      </section>
    </main>
  );
}

function DeleteScanButton({
  host,
  disabled,
  onConfirm,
}: {
  host: string;
  disabled: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          aria-label={`Delete scan of ${host}`}
          disabled={disabled}
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center border border-border bg-background/70 text-muted-foreground opacity-0 transition-opacity hover:border-destructive/60 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100 disabled:pointer-events-none disabled:opacity-30"
        >
          {disabled ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this scan?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes the scan of <span className="font-mono">{host}</span>,
            its findings, share links, and any notifications tied to it. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Delete scan
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function EmptyState() {
  return (
    <div className="mt-8 border border-dashed border-border bg-card/30 p-14 text-center">
      <span className="inline-grid h-10 w-10 place-items-center border border-primary/40 bg-primary/10 text-primary">
        <ShieldCheck className="h-5 w-5" />
      </span>
      <h3 className="mt-6 font-display text-3xl tracking-tight">No scans yet.</h3>
      <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
        Launch a Starter Scan in under two minutes, or a Deep Scan for full coverage
        before you ship.
      </p>
      <Link
        to="/scans/new"
        className="mt-6 inline-flex items-center gap-2 border border-primary/60 bg-primary/10 px-4 py-2 font-mono text-[13px] text-primary transition-colors hover:bg-primary/20"
      >
        <Plus className="h-4 w-4" /> New Scan
      </Link>
    </div>
  );
}