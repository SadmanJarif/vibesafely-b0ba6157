import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Clock, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import { listMyScans } from "@/lib/scans.functions";
import { getObservabilitySnapshot } from "@/lib/observability.functions";

export const Route = createFileRoute("/_authenticated/status")({
  component: StatusPage,
  errorComponent: ({ error }) => (
    <div className="p-8 text-sm text-destructive" role="alert">
      Failed to load status: {error.message}
    </div>
  ),
});

type ClientEvent = {
  id: string;
  at: string;
  kind: "csp" | "error" | "unhandledrejection";
  message: string;
  detail?: string;
};

function fmtDuration(start?: string | null, end?: string | null) {
  if (!start) return "—";
  const s = new Date(start).getTime();
  const e = end ? new Date(end).getTime() : Date.now();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return "—";
  const ms = e - s;
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60_000).toFixed(1)}m`;
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { cls: string; icon: typeof CheckCircle2 }> = {
    complete: { cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400", icon: CheckCircle2 },
    running: { cls: "border-sky-500/40 bg-sky-500/10 text-sky-400", icon: RefreshCw },
    pending: { cls: "border-amber-500/40 bg-amber-500/10 text-amber-400", icon: Clock },
    error: { cls: "border-red-500/40 bg-red-500/10 text-red-400", icon: XCircle },
    cancelled: { cls: "border-muted-foreground/40 bg-muted/30 text-muted-foreground", icon: XCircle },
  };
  const v = map[status] ?? { cls: "border-border bg-muted/30 text-muted-foreground", icon: Activity };
  const Icon = v.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] ${v.cls}`}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {status}
    </span>
  );
}

function StatusPage() {
  const list = useServerFn(listMyScans);
  const snapshot = useServerFn(getObservabilitySnapshot);
  const { data, isLoading, refetch, isFetching, error } = useQuery({
    queryKey: ["status", "scans"],
    queryFn: () => list(),
    refetchInterval: 15_000,
  });
  const { data: obs } = useQuery({
    queryKey: ["status", "observability"],
    queryFn: () => snapshot(),
    refetchInterval: 30_000,
  });

  const [events, setEvents] = useState<ClientEvent[]>([]);

  useEffect(() => {
    const push = (ev: ClientEvent) => {
      setEvents((prev) => [ev, ...prev].slice(0, 30));
    };
    const onCsp = (e: SecurityPolicyViolationEvent) => {
      push({
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        kind: "csp",
        message: `CSP blocked ${e.violatedDirective}`,
        detail: `${e.blockedURI || "inline"} on ${e.documentURI}`,
      });
    };
    const onError = (e: ErrorEvent) => {
      push({
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        kind: "error",
        message: e.message || "Unhandled error",
        detail: e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : undefined,
      });
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const reason = e.reason;
      push({
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        kind: "unhandledrejection",
        message:
          reason instanceof Error
            ? reason.message
            : typeof reason === "string"
              ? reason
              : "Unhandled promise rejection",
      });
    };
    window.addEventListener("securitypolicyviolation", onCsp);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("securitypolicyviolation", onCsp);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  const scans = data ?? [];
  const counts = scans.reduce(
    (acc, s) => {
      acc.total += 1;
      acc[s.status as keyof typeof acc] = (acc[s.status as keyof typeof acc] ?? 0) + 1;
      return acc;
    },
    { total: 0, complete: 0, running: 0, pending: 0, error: 0, cancelled: 0 } as Record<string, number>,
  );
  const errored = scans.filter((s) => s.status === "error");

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-primary">Diagnostics</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">Scan status</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Recent scan runs and client-side errors captured in this session.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-sm border border-border bg-card/40 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} aria-hidden />
          Refresh
        </button>
      </header>

      <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            ["total", "Total"],
            ["complete", "Complete"],
            ["running", "Running"],
            ["pending", "Pending"],
            ["error", "Errored"],
            ["cancelled", "Cancelled"],
          ] as const
        ).map(([k, label]) => (
          <div key={k} className="rounded-sm border border-border bg-card/40 p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</div>
            <div className="mt-1 text-2xl font-semibold text-foreground">{counts[k] ?? 0}</div>
          </div>
        ))}
      </section>

      {obs ? (
        <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-sm border border-border bg-card/40 p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Success rate</div>
            <div className="mt-1 text-2xl font-semibold text-foreground">
              {obs.scanStats.successRate == null
                ? "—"
                : `${Math.round(obs.scanStats.successRate * 100)}%`}
            </div>
            <div className="mt-1 font-mono text-[10px] text-muted-foreground">
              last {obs.scanStats.total} scans
            </div>
          </div>
          <div className="rounded-sm border border-border bg-card/40 p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Avg duration</div>
            <div className="mt-1 text-2xl font-semibold text-foreground">
              {obs.scanStats.avgDurationMs == null
                ? "—"
                : obs.scanStats.avgDurationMs < 1000
                  ? `${obs.scanStats.avgDurationMs}ms`
                  : obs.scanStats.avgDurationMs < 60_000
                    ? `${(obs.scanStats.avgDurationMs / 1000).toFixed(1)}s`
                    : `${(obs.scanStats.avgDurationMs / 60_000).toFixed(1)}m`}
            </div>
            <div className="mt-1 font-mono text-[10px] text-muted-foreground">complete → finished</div>
          </div>
          <div className="rounded-sm border border-border bg-card/40 p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">CSP reports 24h</div>
            <div className="mt-1 text-2xl font-semibold text-foreground">
              {obs.isAdmin ? obs.cspCount24h : "—"}
            </div>
            <div className="mt-1 font-mono text-[10px] text-muted-foreground">
              {obs.isAdmin ? "admin view" : "admin only"}
            </div>
          </div>
          <div className="rounded-sm border border-border bg-card/40 p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Role</div>
            <div className="mt-1 text-2xl font-semibold text-foreground">
              {obs.isAdmin ? "Admin" : "User"}
            </div>
            <div className="mt-1 font-mono text-[10px] text-muted-foreground">observability scope</div>
          </div>
        </section>
      ) : null}

      {obs?.isAdmin && obs.cspReports.length > 0 ? (
        <section className="mb-10">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
            <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden />
            CSP violations (last 50)
          </h2>
          <div className="overflow-hidden rounded-sm border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/20 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Directive</th>
                  <th className="px-3 py-2">Blocked URI</th>
                  <th className="px-3 py-2">Document</th>
                  <th className="px-3 py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {obs.cspReports.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/10">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-amber-300">
                      {r.effective_directive || r.violated_directive || "—"}
                    </td>
                    <td className="max-w-[240px] truncate px-3 py-2 font-mono text-[11px] text-foreground" title={r.blocked_uri ?? ""}>
                      {r.blocked_uri || "inline"}
                    </td>
                    <td className="max-w-[240px] truncate px-3 py-2 font-mono text-[11px] text-muted-foreground" title={r.document_uri ?? ""}>
                      {r.document_uri || "—"}
                    </td>
                    <td className="max-w-[200px] truncate px-3 py-2 font-mono text-[11px] text-muted-foreground" title={r.source_file ?? ""}>
                      {r.source_file
                        ? `${r.source_file}${r.line_number ? `:${r.line_number}` : ""}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="mb-10">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
          <AlertTriangle className="h-4 w-4 text-red-400" aria-hidden />
          Errored scans
        </h2>
        {errored.length === 0 ? (
          <p className="rounded-sm border border-border bg-card/30 p-4 text-sm text-muted-foreground">
            No errored scans in the last 50.
          </p>
        ) : (
          <ul className="space-y-2">
            {errored.map((s) => (
              <li key={s.id} className="rounded-sm border border-red-500/30 bg-red-500/5 p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <StatusPill status={s.status} />
                  <span className="font-mono text-muted-foreground">{s.type}</span>
                  <span className="truncate text-foreground">{s.url}</span>
                  <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                    {new Date(s.created_at).toLocaleString()}
                  </span>
                </div>
                {("error" in s ? (s as { error?: string | null }).error : null) ? (
                  <p className="mt-2 font-mono text-[11px] text-red-300">
                    {(s as { error?: string | null }).error}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-10">
        <h2 className="mb-3 text-sm font-semibold text-foreground">Recent scan runs</h2>
        <div className="overflow-hidden rounded-sm border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/20 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Target</th>
                <th className="px-3 py-2">Started</th>
                <th className="px-3 py-2">Duration</th>
                <th className="px-3 py-2">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-destructive">
                    {(error as Error).message}
                  </td>
                </tr>
              ) : scans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                    No scans yet.
                  </td>
                </tr>
              ) : (
                scans.map((s) => (
                  <tr key={s.id} className="hover:bg-muted/10">
                    <td className="px-3 py-2"><StatusPill status={s.status} /></td>
                    <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{s.type}</td>
                    <td className="max-w-[280px] truncate px-3 py-2 text-foreground" title={s.url}>{s.url}</td>
                    <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                      {new Date(s.created_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                      {fmtDuration(s.created_at, s.finished_at)}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-foreground">
                      {s.grade ? `${s.grade} · ${s.score ?? "—"}` : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Client errors &amp; CSP violations</h2>
          {events.length > 0 ? (
            <button
              type="button"
              onClick={() => setEvents([])}
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          ) : null}
        </div>
        {events.length === 0 ? (
          <p className="rounded-sm border border-border bg-card/30 p-4 text-sm text-muted-foreground">
            No client-side errors or CSP violations captured in this session. This panel listens
            live — reproduce the issue in another tab, then come back here.
          </p>
        ) : (
          <ul className="space-y-2">
            {events.map((ev) => (
              <li
                key={ev.id}
                className="rounded-sm border border-amber-500/30 bg-amber-500/5 p-3 font-mono text-[11px] text-amber-200"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 uppercase tracking-[0.14em]">
                    {ev.kind}
                  </span>
                  <span className="text-muted-foreground">{new Date(ev.at).toLocaleTimeString()}</span>
                </div>
                <p className="mt-1 text-amber-100">{ev.message}</p>
                {ev.detail ? <p className="mt-1 break-all text-amber-300/80">{ev.detail}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}