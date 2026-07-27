import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowLeft, Loader2, Radar, RotateCcw, ShieldCheck, XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createScan, getScan } from "@/lib/scans.functions";
import { notifyError } from "@/lib/errors";
import { isDomainBlocked, BLOCKED_DOMAIN_MESSAGE, BLOCKED_SCAN_VIEW_MESSAGE } from "@/lib/blocklist";
import { hostFromUrl } from "./utils";
import { ScoreDial } from "./ScoreDial";
import { ConsumerFinding } from "./ConsumerFinding";
import { AiSecurityChat } from "./AiSecurityChat";
import { BUCKET_META, groupByBucket, scoreStatus, type RiskBucket } from "@/lib/consumer-translator";
import type { Finding } from "./types";

type Tier = "starter" | "deep" | "continuous";

const TIERS: Array<{ id: Tier; title: string; price: string; blurb: string }> = [
  { id: "starter", title: "Starter check", price: "$5", blurb: "The essentials in a few minutes." },
  { id: "deep", title: "Deep check", price: "$15", blurb: "Everything, including logged-in pages." },
  { id: "continuous", title: "Always on", price: "$50/mo", blurb: "Weekly re-checks and alerts." },
];

const ORDER: RiskBucket[] = ["critical", "attention", "practices", "safe"];

export function UnifiedScanView({ scanId }: { scanId?: string }) {
  const qc = useQueryClient();
  const createFn = useServerFn(createScan);
  const getFn = useServerFn(getScan);

  const [activeId, setActiveId] = useState<string | null>(scanId ?? null);
  const [url, setUrl] = useState("");
  const [ack, setAck] = useState(false);
  const [tier, setTier] = useState<Tier>("starter");

  useEffect(() => {
    if (scanId) setActiveId(scanId);
  }, [scanId]);

  const create = useMutation({
    mutationFn: (input: { url: string; type: Tier; authorization_ack: true; preset_id: string | null }) =>
      createFn({ data: input }),
    onSuccess: (row: { id?: string } | undefined) => {
      qc.invalidateQueries({ queryKey: ["my-scans"] });
      if (row?.id) setActiveId(row.id);
    },
    onError: (e) => notifyError(e, "Couldn't start the check."),
  });

  const { data: scan, isLoading } = useQuery({
    queryKey: ["scan", activeId],
    enabled: !!activeId,
    queryFn: () => getFn({ data: { id: activeId! } }) as unknown as Promise<any>,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "pending" || s === "running" ? 1500 : false;
    },
  });

  const results = (scan?.results ?? {}) as any;
  const findings: Finding[] = Array.isArray(results.findings) ? results.findings : [];
  const counts = useMemo(() => {
    const c: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of findings) {
      const k = String(f.severity ?? "info");
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [findings]);
  const grouped = useMemo(() => groupByBucket(findings), [findings]);

  const blockedInput = url.trim().length > 3 && isDomainBlocked(url.trim());

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ack) return toast.error("Please confirm this app is yours.");
    let normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;
    try {
      new URL(normalized);
    } catch {
      return toast.error("Enter a valid address like https://myapp.com");
    }
    if (isDomainBlocked(normalized)) return toast.error(BLOCKED_DOMAIN_MESSAGE);
    create.mutate({ url: normalized, type: tier, authorization_ack: true, preset_id: null });
  }

  // ── State 1: launcher ─────────────────────────────────────────────────
  if (!activeId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="font-display text-3xl tracking-tight sm:text-4xl">
          Check if your app is safe
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Paste your app's address. We'll look for exposed keys, open databases and missing
          protections — then explain everything in plain English on this page.
        </p>

        <form onSubmit={submit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="scan-url" className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              your app address
            </label>
            <Input
              id="scan-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://myapp.lovable.app"
              autoComplete="url"
              className="mt-2 h-12 font-mono text-sm"
            />
            {blockedInput && (
              <p className="mt-2 font-mono text-[11px] text-destructive">{BLOCKED_DOMAIN_MESSAGE}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {TIERS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tier === t.id}
                onClick={() => setTier(t.id)}
                className={`rounded-md border p-4 text-left transition-colors ${
                  tier === t.id ? "border-primary bg-primary/[0.06]" : "border-border bg-card/60 hover:border-border/80"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base">{t.title}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{t.price}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.blurb}</p>
              </button>
            ))}
          </div>

          <label className="flex items-start gap-3 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--primary)]"
            />
            <span>I own this app, or I have permission to test it.</span>
          </label>

          <Button type="submit" size="lg" className="h-12 w-full font-mono" disabled={create.isPending || blockedInput}>
            {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Start the check
          </Button>
        </form>
      </div>
    );
  }

  const status: string = scan?.status ?? "pending";
  const isRunning = status === "pending" || status === "running";
  const host = scan ? hostFromUrl(scan.url) : "";
  const score: number | null = typeof scan?.score === "number" ? scan.score : null;
  const grade: string | null = scan?.grade ?? null;

  if (scan && isDomainBlocked(String(scan.url ?? ""))) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <h1 className="font-display text-2xl tracking-tight">This check can't be shown</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{BLOCKED_SCAN_VIEW_MESSAGE}</p>
      </div>
    );
  }

  const stat = score !== null ? scoreStatus(score) : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 font-mono text-[12px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> back to my checks
        </Link>
        {!scanId && (
          <Button
            variant="ghost"
            size="sm"
            className="font-mono text-[11px]"
            onClick={() => {
              setActiveId(null);
              setUrl("");
              setAck(false);
              create.reset();
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> check another app
          </Button>
        )}
      </div>

      <h1 className="mt-4 font-display text-2xl tracking-tight sm:text-3xl">
        {isRunning ? "Checking your app…" : status === "error" ? "The check didn't finish" : "Your safety report"}
      </h1>
      <p className="mt-1 font-mono text-[12px] text-muted-foreground">{host || scan?.url || ""}</p>

      {isLoading && !scan && (
        <p className="mt-8 font-mono text-sm text-muted-foreground">loading…</p>
      )}

      {/* State 2: live */}
      {isRunning && (
        <section aria-live="polite" className="mt-8 border border-border bg-card p-6">
          <div className="flex items-center gap-3">
            <Radar className="h-5 w-5 animate-pulse text-primary" aria-hidden />
            <div>
              <p className="font-display text-lg tracking-tight">
                {results?.summary?.progress ?? "Looking around your app"}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                {findings.length} thing{findings.length === 1 ? "" : "s"} spotted so far · this
                usually takes a couple of minutes
              </p>
            </div>
          </div>
          <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full w-1/3 animate-[shimmer_1.8s_ease-in-out_infinite] bg-primary/70" />
          </div>
          {findings.length > 0 && (
            <ul className="mt-5 space-y-2">
              {findings.slice(0, 6).map((f, i) => (
                <li key={f.id ?? i} className="truncate font-mono text-[12px] text-muted-foreground">
                  · {f.title}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {status === "error" && (
        <div className="mt-8 border border-destructive/50 bg-destructive/10 p-5">
          <div className="flex items-center gap-2 font-display text-lg">
            <XCircle className="h-4 w-4 text-destructive" aria-hidden /> Something went wrong
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {scan?.error ?? results?.summary?.last_error ?? "We couldn't reach your app. Check the address and try again."}
          </p>
        </div>
      )}

      {/* State 3: results, all inline */}
      {status === "complete" && (
        <div className="mt-8 space-y-8">
          <section className="border border-border bg-card p-6">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              {score !== null && (
                <ScoreDial grade={(grade as "A") ?? "C"} score={score} />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                  safety score
                </p>
                <p className="mt-1 font-display text-2xl tracking-tight">
                  {stat?.label ?? "Report ready"}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {stat?.line ?? "Here's everything we found, in plain English."}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {ORDER.map((b) =>
                    grouped[b].length ? (
                      <span
                        key={b}
                        className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[11px] ${BUCKET_META[b].accent}`}
                      >
                        {BUCKET_META[b].dot} {grouped[b].length} {BUCKET_META[b].label.toLowerCase()}
                      </span>
                    ) : null,
                  )}
                  {findings.length === 0 && (
                    <span className="font-mono text-[11px] text-muted-foreground">
                      nothing to fix — nice work
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          <AiSecurityChat
            url={String(scan?.url ?? "")}
            score={score}
            grade={grade}
            counts={counts}
            findings={findings}
          />

          {ORDER.map((b) =>
            grouped[b].length ? (
              <section key={b}>
                <h2 className="font-display text-xl tracking-tight">
                  {BUCKET_META[b].dot} {BUCKET_META[b].label}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{BUCKET_META[b].blurb}</p>
                <div className="mt-4 space-y-3">
                  {grouped[b].map((f, i) => (
                    <ConsumerFinding key={f.id ?? `${b}-${i}`} f={f} index={b === "critical" ? i : 1} />
                  ))}
                </div>
              </section>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
