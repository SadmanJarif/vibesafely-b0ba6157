import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RouteError } from "@/components/RouteError";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, Globe, Info, Loader2, Lock, Plus, ShieldCheck, Terminal, Trash2, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { deleteScan, deleteScans, listMyScans } from "@/lib/scans.functions";
import { Checkbox } from "@/components/ui/checkbox";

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
import { useMemo, useState } from "react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — VibeSafely" },
      { name: "description", content: "Your VibeSafely workspace: run scans, review findings, and track fixes across your AI-built apps." },
      { property: "og:title", content: "Dashboard — VibeSafely" },
      { property: "og:description", content: "Run scans and track security findings across your AI-built apps." },
      { name: "robots", content: "noindex" },
    ],
  }),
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
  const clean = (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[11px] text-primary">
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      no open issues
    </span>
  );
  if (!counts) return clean;
  const shown = SEV_ORDER.filter((k) => counts[k] > 0);
  if (shown.length === 0) return clean;
  return (
    <span className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
      {shown.slice(0, 3).map((k) => (
        <span
          key={k}
          className={`inline-flex items-center gap-1.5 rounded-full border border-current/25 bg-current/10 px-2.5 py-1 ${SEV_STYLE[k]}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {counts[k]} {k}
        </span>
      ))}
      {shown.length > 3 && (
        <span className="rounded-full border border-border bg-muted/30 px-2.5 py-1 text-muted-foreground">
          +{shown.slice(3).reduce((n, k) => n + counts[k], 0)} more
        </span>
      )}
    </span>
  );
}

// Each row gets a slightly different accent so the list reads as distinct
// cards: worst severity wins, otherwise we cycle a calm palette by index.
const CALM_ACCENTS = [
  "var(--primary)",
  "var(--sev-info)",
  "oklch(0.72 0.13 195)",
  "oklch(0.74 0.14 285)",
];
function accentFor(
  s: { status: string; severity_counts?: SeverityCounts | null },
  i: number,
) {
  if (s.status === "error") return "var(--destructive)";
  if (s.status === "running" || s.status === "pending") return "var(--primary)";
  const c = s.severity_counts;
  if ((c?.critical ?? 0) > 0) return "var(--sev-critical)";
  if ((c?.high ?? 0) > 0) return "var(--sev-high)";
  if ((c?.medium ?? 0) > 0) return "var(--sev-medium)";
  return CALM_ACCENTS[i % CALM_ACCENTS.length];
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString();
}

function hostOf(url: string) {
  try { return new URL(url).host; } catch { return url; }
}

const LEGEND_SEV: { key: keyof SeverityCounts; label: string; color: string }[] = [
  { key: "critical", label: "Critical", color: "var(--sev-critical)" },
  { key: "high", label: "High", color: "var(--sev-high)" },
  { key: "medium", label: "Medium", color: "var(--sev-medium)" },
  { key: "low", label: "Low", color: "var(--muted-foreground)" },
  { key: "info", label: "Info", color: "var(--sev-info)" },
];

function ScanLegend() {
  return (
    <div
      className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-border bg-card/60 px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.22)]"
      aria-label="Scan color and severity legend"
    >
      <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
        <Info className="h-3.5 w-3.5" aria-hidden />
        Key
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          Severity
        </span>
        {LEGEND_SEV.map((s) => (
          <span
            key={s.key}
            className="inline-flex items-center gap-1.5 font-mono text-[11px] capitalize text-foreground"
          >
            <span
              aria-hidden
              className="h-4 w-[3px] rounded-full"
              style={{ backgroundColor: s.color }}
            />
            {s.label}
          </span>
        ))}
      </div>

      <div className="hidden h-4 w-px bg-border md:block" aria-hidden />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          Status
        </span>
        <StatusChip status="complete" />
        <StatusChip status="running" />
        <StatusChip status="error" />
        <StatusChip status="pending" />
      </div>
    </div>
  );
}

function Dashboard() {
  const listFn = useServerFn(listMyScans);
  const deleteFn = useServerFn(deleteScan);
  const deleteManyFn = useServerFn(deleteScans);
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

  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  // A scan is only selectable once it's stopped moving. Deleting a running
  // row would race the worker's own writes and reappear as a zombie.
  const isSelectable = (status: string) => status !== "running" && status !== "pending";
  const selectableIds = useMemo(
    () => scans.filter((s) => isSelectable(s.status)).map((s) => s.id),
    [scans],
  );
  // Drop stale ids (e.g. a scan finished/deleted since we last rendered).
  const selectedIds = useMemo(
    () => Array.from(selected).filter((id) => selectableIds.includes(id)),
    [selected, selectableIds],
  );
  const allSelected = selectableIds.length > 0 && selectedIds.length === selectableIds.length;
  const someSelected = selectedIds.length > 0 && !allSelected;

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(selectableIds));
  }
  function clearSelection() {
    setSelected(new Set());
  }

  const removeMany = useMutation({
    mutationFn: (ids: string[]) => deleteManyFn({ data: { ids } }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ["my-scans"] });
      const previous = queryClient.getQueryData<typeof scans>(["my-scans"]);
      const drop = new Set(ids);
      queryClient.setQueryData<typeof scans>(["my-scans"], (curr) =>
        (curr ?? []).filter((s) => !drop.has(s.id)),
      );
      return { previous };
    },
    onError: (err, _ids, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["my-scans"], ctx.previous);
      toast.error((err as Error).message || "Couldn't delete those scans.");
    },
    onSuccess: ({ deleted }) => {
      toast.success(`${deleted} scan${deleted === 1 ? "" : "s"} deleted.`);
      clearSelection();
      setBulkOpen(false);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["my-scans"] }),
  });

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 border border-border bg-card/60 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" aria-hidden />
            workspace · live
          </div>
          <h1 className="mt-3 font-display text-4xl tracking-tight">Dashboard</h1>
          <p className="mt-2 font-mono text-sm text-muted-foreground">
            View and manage your security scans
          </p>
        </div>
      </header>

      <DashboardHero scans={scans} loading={isLoading} />

      <section className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h2 className="font-display text-2xl tracking-tight">Your scans</h2>
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              {scans.length} total
            </span>
          </div>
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

        {!isLoading && scans.length > 0 && <ScanLegend />}

        {isLoading ? (
          <div
            className="mt-6 space-y-4"
            role="status"
            aria-live="polite"
            aria-label="Loading your scans"
          >
            <span className="sr-only">Loading your scans…</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="relative border border-border bg-card/40 p-6">
                <div aria-hidden className="pointer-events-none absolute inset-0 grid-bg opacity-20" />
                <Skeleton
                  className="relative h-24 w-full animate-pulse rounded-none border border-transparent"
                  style={{ animationDelay: `${i * 120}ms` }}
                />
              </div>
            ))}
          </div>
        ) : scans.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <BulkBar
              total={selectableIds.length}
              selectedCount={selectedIds.length}
              allSelected={allSelected}
              someSelected={someSelected}
              onToggleAll={toggleAll}
              onClear={clearSelection}
              onDelete={() => setBulkOpen(true)}
              busy={removeMany.isPending}
            />
          <motion.ul
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
            className="mt-6 space-y-4"
          >
            {scans.map((s, i) => (
              <motion.li
                key={s.id}
                variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
                className="group/row relative flex min-w-0 items-center gap-3 sm:gap-4"
                style={{ ["--accent" as any]: accentFor(s, i) }}
              >
                <div className="flex items-center">
                  {isSelectable(s.status) ? (
                    <Checkbox
                      checked={selected.has(s.id)}
                      onCheckedChange={() => toggleOne(s.id)}
                      aria-label={`Select scan of ${hostOf(s.url)}`}
                      className="rounded-full"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="grid h-4 w-4 place-items-center text-muted-foreground/40"
                      title="In-flight scans can't be selected"
                    >
                      <span className="h-1 w-1 rounded-full bg-current" />
                    </span>
                  )}
                </div>
                <div className="relative min-w-0 flex-1">
                <Link
                  to="/scans/$id"
                  params={{ id: s.id }}
                  aria-label={`View scan of ${hostOf(s.url)} — ${s.type}, ${s.status}`}
                  className="group relative block overflow-hidden rounded-2xl border border-border bg-card/60 p-4 pr-14 shadow-[0_1px_2px_rgba(0,0,0,0.28)] outline-none transition-all duration-300 sm:p-5 sm:pr-16 hover:-translate-y-0.5 hover:border-[color-mix(in_oklab,var(--accent)_45%,transparent)] hover:bg-card hover:shadow-[0_18px_40px_-24px_color-mix(in_oklab,var(--accent)_65%,transparent)] focus-visible:border-[var(--accent)] focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {/* left rail accent */}
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute left-0 top-0 h-full w-[3px] bg-[var(--accent)] opacity-80 transition-all duration-300 group-hover:w-[4px] group-hover:opacity-100 ${
                      s.status === "running" || s.status === "pending" ? "animate-pulse" : ""
                    }`}
                  />
                  {/* accent wash on hover */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    style={{
                      background:
                        "linear-gradient(90deg, color-mix(in oklab, var(--accent) 10%, transparent), transparent 55%)",
                    }}
                  />
                  <div className="relative flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-background/60 text-muted-foreground transition-colors duration-300 group-hover:border-[color-mix(in_oklab,var(--accent)_45%,transparent)] group-hover:text-[var(--accent)]"
                      >
                        <Globe className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block min-w-0 break-all font-display text-base tracking-tight sm:text-lg">
                          {hostOf(s.url)}
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                          {s.type}
                        </span>
                      </span>
                    </div>
                    <StatusChip status={s.status} />
                  </div>
                  <div className="relative mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                    <SeverityChips counts={s.severity_counts} status={s.status} />
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[12px] text-muted-foreground">
                      <span>Started {fmtDate(s.created_at)}</span>
                      <span>Finished {fmtDate(s.finished_at)}</span>
                      <span className="inline-flex items-center gap-1 text-[var(--accent)] opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                        View <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
                <DeleteScanButton
                  host={hostOf(s.url)}
                  disabled={!isSelectable(s.status) || remove.isPending || removeMany.isPending}
                  onConfirm={() => remove.mutate(s.id)}
                />
                </div>
              </motion.li>
            ))}
          </motion.ul>

          <AlertDialog open={bulkOpen} onOpenChange={setBulkOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Delete {selectedIds.length} scan{selectedIds.length === 1 ? "" : "s"}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently removes the selected scans, their findings, share links,
                  and any notifications tied to them. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={removeMany.isPending}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  disabled={removeMany.isPending || selectedIds.length === 0}
                  onClick={(e) => {
                    // Keep the dialog open until the mutation settles so a
                    // slow network still shows the spinner in-place.
                    e.preventDefault();
                    removeMany.mutate(selectedIds);
                  }}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {removeMany.isPending ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Deleting…
                    </span>
                  ) : (
                    `Delete ${selectedIds.length} scan${selectedIds.length === 1 ? "" : "s"}`
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          </>
        )}
      </section>
    </main>
  );
}

function BulkBar({
  total,
  selectedCount,
  allSelected,
  someSelected,
  onToggleAll,
  onClear,
  onDelete,
  busy,
}: {
  total: number;
  selectedCount: number;
  allSelected: boolean;
  someSelected: boolean;
  onToggleAll: () => void;
  onClear: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const active = selectedCount > 0;
  return (
    <div
      className={`mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 font-mono text-[12px] shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-colors ${
        active
          ? "border-primary/60 bg-primary/5 text-foreground"
          : "border-border bg-card/40 text-muted-foreground"
      }`}
      role="toolbar"
      aria-label="Bulk actions"
    >
      <label className="inline-flex items-center gap-2">
        <Checkbox
          checked={allSelected ? true : someSelected ? "indeterminate" : false}
          onCheckedChange={onToggleAll}
          disabled={total === 0}
          aria-label={allSelected ? "Deselect all scans" : "Select all scans"}
        />
        <span>
          {active
            ? `${selectedCount} selected`
            : total === 0
            ? "Nothing to select"
            : `Select all (${total})`}
        </span>
      </label>
      <div className="flex items-center gap-2">
        {active && (
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="inline-flex items-center gap-1 px-2 py-1 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          disabled={!active || busy}
          className="inline-flex items-center gap-1.5 rounded-full border border-destructive/50 bg-destructive/10 px-3 py-1.5 text-destructive transition-colors hover:bg-destructive/20 disabled:pointer-events-none disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          Delete selected
        </button>
      </div>
    </div>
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
          className="absolute right-4 top-4 z-10 grid h-9 w-9 place-items-center rounded-xl border border-border bg-background/80 text-muted-foreground shadow-sm opacity-0 transition-all duration-300 hover:border-destructive/60 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100 disabled:pointer-events-none disabled:opacity-0"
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
    <div className="relative mt-8 overflow-hidden border border-border bg-card/30 p-14 text-center">
      <div aria-hidden className="absolute inset-0 grid-bg opacity-30 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <span aria-hidden className="pointer-events-none absolute left-0 top-0 h-4 w-4 border-l border-t border-primary/50" />
      <span aria-hidden className="pointer-events-none absolute right-0 top-0 h-4 w-4 border-r border-t border-primary/50" />
      <span aria-hidden className="pointer-events-none absolute left-0 bottom-0 h-4 w-4 border-l border-b border-primary/50" />
      <span aria-hidden className="pointer-events-none absolute right-0 bottom-0 h-4 w-4 border-r border-b border-primary/50" />
      <div className="relative">
        <span className="inline-grid h-12 w-12 place-items-center border border-primary/40 bg-primary/10 text-primary">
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
    </div>
  );
}


type ScanRow = {
  id: string;
  status: string;
  severity_counts?: SeverityCounts | null;
};

function DashboardHero({ scans, loading }: { scans: ScanRow[]; loading: boolean }) {
  const total = scans.length;
  const active = scans.filter((s) => s.status === "running" || s.status === "pending").length;
  const critical = scans.reduce(
    (n, s) => n + (s.severity_counts?.critical ?? 0),
    0,
  );

  const stats: { v: string; k: string; tone: string }[] = [
    {
      v: loading ? "—" : String(total),
      k: "total scans",
      tone: "text-foreground",
    },
    {
      v: loading ? "—" : String(active),
      k: "running now",
      tone: active > 0 ? "text-primary" : "text-muted-foreground",
    },
    {
      v: loading ? "—" : String(critical),
      k: "open critical",
      tone: critical > 0 ? "text-[var(--sev-critical)]" : "text-muted-foreground",
    },
  ];

  return (
    <section
      aria-labelledby="dashboard-hero-heading"
      className="relative mt-10 overflow-hidden border border-border bg-card/40"
    >
      <div aria-hidden className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]" />
      <div aria-hidden className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />

      <div className="relative grid gap-8 p-6 md:grid-cols-[1.15fr_1fr] md:items-center md:gap-10 md:p-10">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 border border-border bg-background/60 px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
            <Terminal className="h-3.5 w-3.5" aria-hidden /> // command · new target
          </div>
          <h2
            id="dashboard-hero-heading"
            className="mt-5 font-display text-3xl leading-[1.05] tracking-tight md:text-5xl"
          >
            Add a target.<br />
            <em className="text-primary">Get receipts in 2 minutes.</em>
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground md:text-base">
            Paste any public URL. VibeSafely runs an outside-in scan and hands you
            severity-ranked findings with paste-ready fix prompts.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/scans/new"
              className="inline-flex items-center gap-2 border border-primary bg-primary px-5 py-3 font-mono text-[13px] font-medium text-primary-foreground transition hover:opacity-90"
            >
              <Plus className="h-4 w-4" /> New scan
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/protect"
              className="inline-flex items-center gap-2 border border-border bg-background/60 px-4 py-3 font-mono text-[13px] transition-colors hover:border-primary hover:text-primary"
            >
              <Lock className="h-4 w-4" /> Continuous Protection
            </Link>
          </div>
          <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            <Zap className="mr-1 inline h-3 w-3 text-primary" aria-hidden />
            no install · no card · read-only
          </p>
        </div>

        <div
          role="list"
          aria-label="Workspace scan stats"
          className="grid grid-cols-3 gap-px overflow-hidden border border-border bg-border"
        >
          {stats.map((s) => (
            <div
              key={s.k}
              role="listitem"
              className="min-w-0 bg-background px-3 py-5 text-center md:px-4 md:py-6"
            >
              <div className={`truncate font-display text-2xl tracking-tight md:text-4xl ${s.tone}`}>
                {s.v}
              </div>
              <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground md:text-[11px]">
                {s.k}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}