import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, Globe, Lock, Sparkles, Zap, ShieldCheck,
  Radar, CheckCircle2, XCircle, ArrowRight, RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { createScan, getScan } from "@/lib/scans.functions";
import { listMyScannerPresets } from "@/lib/scanner-presets.functions";
import { SeverityPill } from "@/components/SeverityPill";
import { hostFromUrl } from "@/components/scans/utils";
import { isDomainBlocked, BLOCKED_DOMAIN_MESSAGE } from "@/lib/blocklist";
import type { Finding as ScanFinding } from "@/components/scans/types";

type ScanRow = {
  id: string;
  url: string;
  status: "pending" | "running" | "complete" | "error" | string;
  type: string;
  results?: unknown;
  error?: string | null;
  score?: number | null;
  grade?: "A" | "B" | "C" | "D" | "F" | null;
};

type ScanResults = {
  findings?: ScanFinding[];
  summary?: { progress?: string; last_error?: string | null };
};

export const Route = createFileRoute("/_authenticated/scans/new")({
  // Landing hero / dashboard hand the URL over in the query string so the
  // launcher opens pre-filled instead of asking for it twice.
  validateSearch: (
    search: Record<string, unknown>,
  ): { url?: string; depth?: "security" | "full" | "roast" } => {
    const depth = search.depth;
    return {
      url: typeof search.url === "string" ? search.url : undefined,
      depth:
        depth === "security" || depth === "full" || depth === "roast" ? depth : undefined,
    };
  },
  head: () => ({ meta: [{ title: "New Scan — VibeSafely" }] }),
  component: NewScanPage,
  errorComponent: ({ error, reset }) => (
    <RouteError error={error} reset={reset} title="We couldn't open the scan launcher" />
  ),
});

type Tier = "starter" | "deep" | "continuous";

const TIERS: Array<{
  id: Tier;
  title: string;
  price: string;
  priceSuffix?: string;
  icon: typeof Zap;
  tagline: string;
  bullets: string[];
  recommended?: boolean;
}> = [
  {
    id: "starter",
    title: "Starter Scan",
    price: "Free",
    icon: Zap,
    tagline: "10 checks in 2–3 minutes. Full report with copy-paste fixes.",
    bullets: [
      "Security score + every finding",
      "Checks keys, database rules & headers",
      "Every finding with a copy-paste fix",
    ],
  },
  {
    id: "deep",
    title: "Deep Scan",
    price: "$15",
    icon: Sparkles,
    tagline: "20+ checks over 20–30 minutes. Full coverage before you launch.",
    bullets: [
      "20+ checks across up to 150 pages",
      "Logs in & tests forms (SQLi, auth bypass, IDOR)",
      "Finds everything a Starter Scan can't reach",
    ],
    recommended: true,
  },
  {
    id: "continuous",
    title: "Continuous Protection",
    price: "$50",
    priceSuffix: "/mo",
    icon: Lock,
    tagline: "Weekly monitoring, plus 2 Deep Scan credits a month.",
    bullets: [
      "Weekly automated full scans",
      "Persistent alerts + breach monitoring",
      "Email security checks (SPF/DMARC)",
    ],
  },
];

function NewScanPage() {
  const { url: initialUrl, depth: initialDepth } = Route.useSearch();
  const router = useRouter();
  const qc = useQueryClient();
  const createFn = useServerFn(createScan);
  const getFn = useServerFn(getScan);
  const listPresetsFn = useServerFn(listMyScannerPresets);
  const [tier, setTier] = useState<Tier>(initialDepth === "roast" ? "starter" : "deep");
  const [url, setUrl] = useState(initialUrl ?? "");
  const [ack, setAck] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<string | null>(null);

  const { data: presets = [] } = useQuery({
    queryKey: ["scanner-presets"],
    queryFn: () => listPresetsFn(),
  });

  // Auto-pick the user's default preset the first time the list loads.
  useEffect(() => {
    if (presetId !== null || presets.length === 0) return;
    const def = presets.find((p) => p.is_default);
    if (def) setPresetId(def.id);
  }, [presets, presetId]);

  const create = useMutation({
    mutationFn: (input: { url: string; type: Tier; authorization_ack: true; preset_id: string | null }) =>
      createFn({ data: input }),
    onSuccess: (row) => {
      toast.success("Scan started");
      qc.invalidateQueries({ queryKey: ["my-scans"] });
      if (row?.id) setRunningId(row.id);
      else router.navigate({ to: "/dashboard" });
    },
    onError: (err) => notifyError(err, "Couldn't start scan."),
  });

  // Inline poll while a scan is running so the same page shows progress →
  // results without a route hop. Deep-report / triage / PDF still live on
  // /scans/$id — this page is the "single-flow" launcher.
  const { data: scan } = useQuery<ScanRow>({
    queryKey: ["scan", runningId],
    enabled: !!runningId,
    queryFn: () => getFn({ data: { id: runningId! } }) as unknown as Promise<ScanRow>,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "pending" || s === "running" ? 1500 : false;
    },
  });

  const results = (scan?.results ?? {}) as ScanResults;
  const findings: ScanFinding[] = Array.isArray(results.findings) ? results.findings : [];
  const counts = useMemo(() => {
    const c = { critical: 0, high: 0, medium: 0, low: 0, info: 0 } as Record<string, number>;
    for (const f of findings) c[String(f.severity ?? "info")] = (c[String(f.severity ?? "info")] ?? 0) + 1;
    return c;
  }, [findings]);

  const active = TIERS.find((t) => t.id === tier)!;
  const blocked = useMemo(() => {
    const v = url.trim();
    return v.length > 3 && isDomainBlocked(v);
  }, [url]);
  const ctaLabel =
    tier === "continuous"
      ? "Subscribe to Continuous Protection"
      : `Get ${active.title} — ${active.price}${active.priceSuffix ?? ""}`;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ack) {
      toast.error("Please confirm you're authorized to scan this URL.");
      return;
    }
    let normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;
    try {
      new URL(normalized);
    } catch {
      toast.error("Enter a valid URL like https://example.com");
      return;
    }
    if (isDomainBlocked(normalized)) {
      toast.error(BLOCKED_DOMAIN_MESSAGE);
      return;
    }
    create.mutate({ url: normalized, type: tier, authorization_ack: true, preset_id: presetId });
  }

  function resetForNext() {
    setRunningId(null);
    setUrl("");
    setAck(false);
    create.reset();
  }

  // ─── Runner view: same route, progress + results inline ──────────────────
  if (runningId) {
    const host = scan ? hostFromUrl(scan.url) : "";
    const status = scan?.status ?? "pending";
    const isRunning = status === "pending" || status === "running";
    const isComplete = status === "complete";
    const isError = status === "error";
    const phase = results.summary?.progress ?? (status === "pending" ? "Queued" : "Probing target");

    return (
      <main id="main-content" className="mx-auto max-w-3xl px-8 py-12">
        <div className="flex items-center justify-between">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            scan · {scan?.type ?? tier}
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 font-mono text-[12px] text-muted-foreground transition-colors hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
        </div>
        <h1 className="mt-3 font-display text-4xl tracking-tight">
          {isComplete ? "Scan complete" : isError ? "Scan failed" : "Scanning…"}
        </h1>
        <p className="mt-2 font-mono text-[12px] text-muted-foreground">
          {host || scan?.url}
        </p>

        {/* Status card */}
        <section
          className="mt-8 border border-border bg-card/50 p-6"
          aria-live="polite"
        >
          <div className="flex items-center gap-3">
            {isRunning && (
              <Radar className="h-5 w-5 animate-pulse text-primary" aria-hidden />
            )}
            {isComplete && <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden />}
            {isError && <XCircle className="h-5 w-5 text-destructive" aria-hidden />}
            <div className="min-w-0">
              <div className="font-display text-lg tracking-tight">
                {isRunning ? phase : isComplete ? "All checks finished" : "Something went wrong"}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                {isError
                  ? (scan?.error ?? results.summary?.last_error ?? "Unknown scanner error")
                  : `${findings.length} finding${findings.length === 1 ? "" : "s"} so far`}
              </div>
            </div>
          </div>

          {isRunning && (
            <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full w-1/3 animate-[shimmer_1.8s_ease-in-out_infinite] bg-primary/70" />
            </div>
          )}

          {/* Severity counts */}
          {findings.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {(["critical", "high", "medium", "low"] as const).map((s) =>
                counts[s] ? (
                  <div
                    key={s}
                    className="inline-flex items-center gap-2 border border-border bg-background/60 px-2.5 py-1"
                  >
                    <SeverityPill severity={s} />
                    <span className="font-mono text-[12px]">{counts[s]}</span>
                  </div>
                ) : null,
              )}
            </div>
          )}
        </section>

        {/* Findings feed */}
        {findings.length > 0 && (
          <section className="mt-6 border border-border bg-card/40">
            <div className="border-b border-border px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              live findings
            </div>
            <ul className="divide-y divide-border">
              {findings.slice(0, 8).map((f, i) => (
                <li key={f.id ?? `${i}`} className="flex items-start gap-3 px-5 py-3">
                  <SeverityPill severity={(f.severity as "critical") ?? "info"} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-[13px] text-foreground">{f.title}</div>
                    {f.description && (
                      <div className="mt-0.5 line-clamp-1 font-mono text-[11px] text-muted-foreground">
                        {f.description}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {findings.length > 8 && (
              <div className="border-t border-border px-5 py-2 font-mono text-[11px] text-muted-foreground">
                +{findings.length - 8} more — see full report
              </div>
            )}
          </section>
        )}

        {/* Actions */}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          {isComplete || isError ? (
            <>
              <Button asChild size="lg" className="font-mono">
                <Link to="/scans/$id" params={{ id: runningId }}>
                  Open full report <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                type="button"
                size="lg"
                variant="outline"
                className="font-mono"
                onClick={resetForNext}
              >
                <RotateCcw className="h-4 w-4" /> Start another scan
              </Button>
            </>
          ) : (
            <Button asChild size="lg" variant="outline" className="font-mono">
              <Link to="/scans/$id" params={{ id: runningId }}>
                Open in report view <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          )}
        </div>
      </main>
    );
  }

  // ─── Config view ─────────────────────────────────────────────────────────
  return (
    <main id="main-content" className="mx-auto max-w-5xl px-8 py-12">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 font-mono text-[12px] text-muted-foreground transition-colors hover:text-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
      </Link>
      <h1 className="mt-4 font-display text-4xl tracking-tight">Security Check</h1>
      <p className="mt-2 max-w-2xl font-mono text-[12px] text-muted-foreground">
        Configure the scan, hit start, and watch progress inline. You'll get
        a full report the moment it finishes — no page hops in between.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TIERS.map((t) => {
          const Icon = t.icon;
          const selected = tier === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setTier(t.id)}
              className={
                "relative flex flex-col rounded-md border p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                (selected
                  ? "border-primary bg-primary/[0.06] shadow-[0_0_0_1px_var(--primary)_inset]"
                  : "border-border bg-card/60 hover:border-border/80 hover:bg-card")
              }
            >
              {t.recommended && (
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full border border-primary bg-primary px-3 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-primary-foreground">
                  Recommended
                </span>
              )}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 font-display text-lg">
                  <Icon className="h-4 w-4 text-primary" aria-hidden />
                  {t.title}
                </div>
                <span className="rounded-full border border-border bg-background/60 px-2 py-0.5 font-mono text-[11px] text-foreground/80">
                  {t.price}{t.priceSuffix ?? ""}
                </span>
              </div>
              <p className="mt-2 font-mono text-[12px] leading-relaxed text-muted-foreground">
                {t.tagline}
              </p>
              <ul className="mt-4 space-y-2 font-mono text-[12px]">
                {t.bullets.map((b) => (
                  <li key={b} className="flex gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} className="mt-8 space-y-6">
        <section className="border border-border bg-card/50 p-6">
          <h2 className="font-display text-2xl tracking-tight">Target URL</h2>
          <p className="mt-1 font-mono text-[12px] text-muted-foreground">
            Your live app URL — not your backend project URL. We extract any backend config from the
            frontend automatically.
          </p>
          <div className="relative mt-5">
            <Globe
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Label htmlFor="target-url" className="sr-only">
              Target URL
            </Label>
            <Input
              id="target-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="example.com or https://example.com"
              className="pl-10 font-mono"
              required
              maxLength={2048}
              autoFocus
            />
          </div>
          {blocked && (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 border-l-2 border-destructive bg-destructive/10 p-3 font-mono text-[12px] leading-relaxed text-destructive"
            >
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>{BLOCKED_DOMAIN_MESSAGE}</span>
            </p>
          )}
        </section>

        <section className="border border-border bg-card/50 p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="font-display text-lg tracking-tight">
              Authorization to scan
            </h2>
          </div>
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-md border border-border bg-background/40 p-4 hover:bg-background/60">
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
              className="mt-1 h-4 w-4 accent-primary"
              aria-describedby="ack-detail"
            />
            <span className="text-[13px] leading-relaxed text-foreground/90">
              I own this URL, or I am authorized in writing by the owner, and
              I accept the{" "}
              <Link to="/responsible-use" className="text-primary underline">
                Responsible Use Policy
              </Link>
              .
            </span>
          </label>
          <p id="ack-detail" className="mt-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
            We only send safe, read-only requests at low rate. We never write
            data, brute-force credentials, or submit destructive payloads.
          </p>
        </section>

        <section className="border border-border bg-card/50 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg tracking-tight">Scanner preset</h2>
            <Link
              to="/settings/scanner-presets"
              className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground hover:text-primary"
            >
              manage presets →
            </Link>
          </div>
          <p className="mt-1 font-mono text-[12px] text-muted-foreground">
            Optional. Pick a saved preset to control probe depth, sensitivity, and
            which engines run. Leaving this on <em>default</em> uses your global
            scanner config.
          </p>
          {presets.length === 0 ? (
            <p className="mt-4 font-mono text-[12px] text-muted-foreground">
              No presets yet.{" "}
              <Link to="/settings/scanner-presets" className="text-primary underline">
                Create one
              </Link>{" "}
              to reuse a scanner config across scans.
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPresetId(null)}
                className={`border px-3 py-1.5 font-mono text-[12px] uppercase tracking-[0.16em] transition-colors ${
                  presetId === null
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                default config
              </button>
              {presets.map((p) => {
                const on = presetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPresetId(p.id)}
                    className={`border px-3 py-1.5 font-mono text-[12px] transition-colors ${
                      on
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                    title={p.description ?? undefined}
                  >
                    {p.name}
                    {p.shared && (
                      <span className="ml-1 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                        · shared
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <Button
          type="submit"
          disabled={create.isPending || !ack || blocked}
          className="w-full font-mono text-[14px]"
          size="lg"
        >
          {blocked ? "Cannot scan this domain" : create.isPending ? "Starting scan…" : ctaLabel}
        </Button>
        <p className="text-center font-mono text-[11px] text-muted-foreground">
          {tier === "continuous"
            ? "Recurring subscription. Cancel anytime."
            : "One-time payment. No subscription required."}{" "}
          By proceeding you agree to our{" "}
          <Link to="/terms" className="underline hover:text-primary">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link to="/responsible-use" className="underline hover:text-primary">
            Responsible Use Policy
          </Link>.
        </p>
      </form>
    </main>
  );
}