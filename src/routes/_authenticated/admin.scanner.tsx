import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  getScannerConfig,
  setScannerConfig,
  resetScannerConfig,
} from "@/lib/scanner-config.functions";
import type {
  ScannerConfig,
  ProbeDepth,
  Sensitivity,
} from "@/lib/scanner-config.server";
import type { EngineName } from "@/lib/engines/types";

export const Route = createFileRoute("/_authenticated/admin/scanner")({
  component: AdminScannerConfig,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

const DEPTH_OPTIONS: { value: ProbeDepth; label: string; hint: string }[] = [
  { value: "shallow", label: "Shallow", hint: "Fast — root + top-level probes only. ~60% of default time budget." },
  { value: "normal", label: "Normal", hint: "Balanced — the default depth used before this setting existed." },
  { value: "deep", label: "Deep", hint: "Thorough — 40% more time for crawls, source-maps, and bundle traversal." },
];

const SENSITIVITY_OPTIONS: { value: Sensitivity; label: string; hint: string }[] = [
  { value: "low", label: "Low", hint: "Shorter timeouts and fewer retries — best for known-fast targets." },
  { value: "medium", label: "Medium", hint: "Default retry + timeout behaviour." },
  { value: "high", label: "High", hint: "Longer timeouts + extra retries — best for flaky or slow origins." },
];

const ENGINE_META: { key: EngineName; label: string; description: string; locked?: boolean }[] = [
  { key: "recon", label: "Recon", description: "Root fetch, framework fingerprint, tech stack detection." },
  { key: "transport", label: "Transport", description: "HTTPS, HSTS, TLS redirects, mixed-content checks." },
  { key: "headers", label: "Headers", description: "CSP, cookies, clickjacking, CORS, permissions-policy." },
  { key: "surface-crawl", label: "Surface crawl", description: "Sitemap / link crawling and multi-page probes (Deep only)." },
  { key: "secrets", label: "Secrets", description: "Bundle & sourcemap scanning, .env / .git leaks." },
  { key: "baas", label: "BaaS", description: "Supabase / Firebase / S3 exposure probes." },
  { key: "auth-surface", label: "Auth surface", description: "Open-redirect, OAuth misconfig, JWT surface." },
  { key: "api", label: "API", description: "GraphQL introspection, CORS reflection on API paths." },
  { key: "client-hygiene", label: "Client hygiene", description: "SRI, vulnerable libraries, stack-trace leaks, PII." },
  { key: "ai-ide", label: "AI-IDE fingerprint", description: "Detect Lovable / Bolt / Cursor / Vite / Next.js." },
  { key: "ai-reviewer", label: "AI reviewer", description: "Final report + fix guidance. Turn off to skip AI stage." },
];

function AdminScannerConfig() {
  const qc = useQueryClient();
  const getFn = useServerFn(getScannerConfig);
  const setFn = useServerFn(setScannerConfig);
  const resetFn = useServerFn(resetScannerConfig);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "scanner-config"],
    queryFn: () => getFn(),
  });

  const [draft, setDraft] = useState<ScannerConfig | null>(null);
  useEffect(() => {
    if (data && !draft) setDraft(data);
  }, [data, draft]);

  const save = useMutation({
    mutationFn: (v: ScannerConfig) => setFn({ data: v }),
    onSuccess: () => {
      toast.success("Scanner config saved");
      qc.invalidateQueries({ queryKey: ["admin", "scanner-config"] });
    },
    onError: (e) => notifyError(e),
  });

  const reset = useMutation({
    mutationFn: () => resetFn(),
    onSuccess: (res) => {
      toast.success("Restored defaults");
      setDraft(res.config);
      qc.invalidateQueries({ queryKey: ["admin", "scanner-config"] });
    },
    onError: (e) => notifyError(e),
  });

  if (isLoading || !draft) {
    return (
      <div className="p-8 font-mono text-sm text-muted-foreground">Loading scanner config…</div>
    );
  }

  const dirty = data ? JSON.stringify(draft) !== JSON.stringify(data) : true;
  const enabledCount = Object.values(draft.enabled_engines).filter(Boolean).length;

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-border/60 bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl tracking-tight">Probe depth</h2>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">
              How much time and effort each scan spends per target. Higher depth finds more
              but takes longer.
            </p>
          </div>
          <span className="rounded-full border border-border bg-background/60 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            {draft.probe_depth}
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {DEPTH_OPTIONS.map((opt) => {
            const active = draft.probe_depth === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDraft({ ...draft, probe_depth: opt.value })}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  active
                    ? "border-primary/60 bg-primary/10 text-primary"
                    : "border-border bg-background/40 hover:border-primary/40"
                }`}
              >
                <div className="font-display text-base tracking-tight">{opt.label}</div>
                <div className="mt-1 text-xs text-muted-foreground">{opt.hint}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-border/60 bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl tracking-tight">Sensitivity</h2>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">
              Controls per-probe timeouts and how many retries the scanner grants before
              giving up on a slow endpoint.
            </p>
          </div>
          <span className="rounded-full border border-border bg-background/60 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            {draft.sensitivity}
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {SENSITIVITY_OPTIONS.map((opt) => {
            const active = draft.sensitivity === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDraft({ ...draft, sensitivity: opt.value })}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  active
                    ? "border-primary/60 bg-primary/10 text-primary"
                    : "border-border bg-background/40 hover:border-primary/40"
                }`}
              >
                <div className="font-display text-base tracking-tight">{opt.label}</div>
                <div className="mt-1 text-xs text-muted-foreground">{opt.hint}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-border/60 bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl tracking-tight">Enabled checks</h2>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">
              Toggle scanner engines. Disabled engines are skipped entirely and their
              engine row is marked done with zero findings.
            </p>
          </div>
          <span className="rounded-full border border-border bg-background/60 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            {enabledCount} / {ENGINE_META.length} on
          </span>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {ENGINE_META.map((eng) => {
            const on = draft.enabled_engines[eng.key];
            return (
              <label
                key={eng.key}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                  on ? "border-primary/40 bg-primary/5" : "border-border bg-background/40"
                }`}
              >
                <Checkbox
                  checked={on}
                  onCheckedChange={(v) =>
                    setDraft({
                      ...draft,
                      enabled_engines: {
                        ...draft.enabled_engines,
                        [eng.key]: v === true,
                      },
                    })
                  }
                  className="mt-0.5"
                  aria-label={`Toggle ${eng.label}`}
                />
                <div className="min-w-0">
                  <div className="font-mono text-[13px] tracking-tight">{eng.label}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{eng.description}</div>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          {dirty ? "Unsaved changes." : "Up to date."}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => reset.mutate()}
            disabled={reset.isPending}
          >
            Restore defaults
          </Button>
          <Button
            onClick={() => save.mutate(draft)}
            disabled={!dirty || save.isPending || enabledCount === 0}
          >
            {save.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
      {enabledCount === 0 && (
        <p className="text-xs text-destructive">
          At least one engine must be enabled before saving.
        </p>
      )}
    </div>
  );
}
