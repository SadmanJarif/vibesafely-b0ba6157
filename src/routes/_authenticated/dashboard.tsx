import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RouteError } from "@/components/RouteError";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, Globe, Loader2, Lock, Plus, ShieldCheck, Terminal, Trash2, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { deleteScan, deleteScans, listMyScans } from "@/lib/scans.functions";
import { Checkbox } from "@/components/ui/checkbox";
import { ProjectCards, groupProjects } from "@/components/dashboard/ProjectCards";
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
    <main id="main-content" className="mx-auto max-w-6xl px-8 py-12">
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

      <ProjectsSection scans={scans} loading={isLoading} />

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
            {scans.map((s) => (
              <motion.li
                key={s.id}
                variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
                className="group/row relative flex items-stretch gap-3"
              >
                <div className="flex items-start pt-6">
                  {isSelectable(s.status) ? (
                    <Checkbox
                      checked={selected.has(s.id)}
                      onCheckedChange={() => toggleOne(s.id)}
                      aria-label={`Select scan of ${hostOf(s.url)}`}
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
                <div className="relative flex-1">
                <Link
                  to="/scans/$id"
                  params={{ id: s.id }}
                  aria-label={`View scan of ${hostOf(s.url)} — ${s.type}, ${s.status}`}
                  className="group relative block overflow-hidden border border-border bg-card/60 p-6 pr-14 outline-none transition-all hover:border-primary/60 hover:bg-card hover:shadow-[0_0_0_1px_var(--primary)/40,0_20px_60px_-30px_color-mix(in_oklab,var(--primary)_50%,transparent)] focus-visible:border-primary focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {/* corner ticks — panel accent */}
                  <span aria-hidden className="pointer-events-none absolute left-0 top-0 h-3 w-3 border-l border-t border-primary/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                  <span aria-hidden className="pointer-events-none absolute right-0 top-0 h-3 w-3 border-r border-t border-primary/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                  <span aria-hidden className="pointer-events-none absolute left-0 bottom-0 h-3 w-3 border-l border-b border-primary/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                  <span aria-hidden className="pointer-events-none absolute right-0 bottom-0 h-3 w-3 border-r border-b border-primary/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                  {/* left rail severity accent */}
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute left-0 top-0 h-full w-[3px] ${
                      s.status === "running" || s.status === "pending"
                        ? "bg-primary/60 animate-pulse"
                        : s.status === "error"
                        ? "bg-destructive/60"
                        : (s.severity_counts?.critical ?? 0) > 0
                        ? "bg-[var(--sev-critical)]/70"
                        : (s.severity_counts?.high ?? 0) > 0
                        ? "bg-[var(--sev-high)]/70"
                        : "bg-primary/40"
                    }`}
                  />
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
                    <span className="inline-flex items-center gap-1 font-mono text-[12px] text-primary opacity-80 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      View details <ArrowRight className="h-3.5 w-3.5" />
                    </span>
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
      className={`mt-6 flex flex-wrap items-center justify-between gap-3 border px-4 py-2.5 font-mono text-[12px] transition-colors ${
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
          className="inline-flex items-center gap-1.5 border border-destructive/50 bg-destructive/10 px-3 py-1 text-destructive transition-colors hover:bg-destructive/20 disabled:pointer-events-none disabled:opacity-40"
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

function ProjectsSection({ scans, loading }: { scans: ProjectScanRow[]; loading: boolean }) {
  const projects = useMemo(() => groupProjects(scans), [scans]);
  if (loading) {
    return (
      <section className="mt-12" aria-label="Loading projects">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 w-full rounded-none" />
          ))}
        </div>
      </section>
    );
  }
  if (projects.length === 0) return null;

  const monitored = projects.length;
  const atRisk = projects.filter((p) => p.openCritical > 0 || p.openHigh > 0).length;
  const scored = projects.filter((p) => p.latestScore !== null);
  const avgScore = scored.length
    ? Math.round(scored.reduce((n, p) => n + (p.latestScore ?? 0), 0) / scored.length)
    : null;
  const improving = projects.filter((p) => (p.delta ?? 0) > 0).length;

  const kpis = [
    { k: "projects monitored", v: String(monitored), tone: "text-foreground" },
    {
      k: "at risk",
      v: String(atRisk),
      tone: atRisk > 0 ? "text-[var(--sev-high)]" : "text-primary",
    },
    { k: "avg score", v: avgScore === null ? "—" : String(avgScore), tone: "text-foreground" },
    {
      k: "improving",
      v: String(improving),
      tone: improving > 0 ? "text-primary" : "text-muted-foreground",
    },
  ];

  return (
    <section className="mt-12" aria-labelledby="projects-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="projects-heading" className="font-display text-2xl tracking-tight">
            Projects
          </h2>
          <p className="mt-1 font-mono text-[12px] text-muted-foreground">
            Grouped by domain · score trend across every scan
          </p>
        </div>
      </div>

      <div
        role="list"
        aria-label="Project KPIs"
        className="mt-5 grid grid-cols-2 gap-px overflow-hidden border border-border bg-border md:grid-cols-4"
      >
        {kpis.map((s) => (
          <div key={s.k} role="listitem" className="min-w-0 bg-background px-4 py-5 text-center">
            <div className={`truncate font-display text-2xl tracking-tight md:text-3xl ${s.tone}`}>
              {s.v}
            </div>
            <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              {s.k}
            </div>
          </div>
        ))}
      </div>

      <ProjectCards projects={projects} />
    </section>
  );
}

function LegacyEmptyState() {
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