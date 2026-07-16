import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
} from "@/components/ui/alert-dialog";
import {
  listMyScannerPresets,
  saveScannerPreset,
  deleteScannerPreset,
  type ScannerPresetRow,
} from "@/lib/scanner-presets.functions";
import {
  DEFAULT_SCANNER_CONFIG,
  type ScannerConfig,
  type ProbeDepth,
  type Sensitivity,
} from "@/lib/scanner-config.server";
import type { EngineName } from "@/lib/engines/types";

export const Route = createFileRoute("/_authenticated/settings/scanner-presets")({
  head: () => ({ meta: [{ title: "Scanner Presets — VibeSafely" }] }),
  component: ScannerPresetsPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

const DEPTH_OPTIONS: ProbeDepth[] = ["shallow", "normal", "deep"];
const SENS_OPTIONS: Sensitivity[] = ["low", "medium", "high"];

const ENGINE_META: { key: EngineName; label: string }[] = [
  { key: "recon", label: "Recon" },
  { key: "transport", label: "Transport" },
  { key: "headers", label: "Headers" },
  { key: "surface-crawl", label: "Surface crawl" },
  { key: "secrets", label: "Secrets" },
  { key: "baas", label: "BaaS" },
  { key: "auth-surface", label: "Auth surface" },
  { key: "api", label: "API" },
  { key: "client-hygiene", label: "Client hygiene" },
  { key: "ai-ide", label: "AI-IDE fingerprint" },
  { key: "ai-reviewer", label: "AI reviewer" },
];

type Draft = {
  id: string | null;
  name: string;
  description: string;
  config: ScannerConfig;
  is_default: boolean;
};

function emptyDraft(): Draft {
  return {
    id: null,
    name: "",
    description: "",
    config: {
      ...DEFAULT_SCANNER_CONFIG,
      enabled_engines: { ...DEFAULT_SCANNER_CONFIG.enabled_engines },
    },
    is_default: false,
  };
}

function fromRow(row: ScannerPresetRow): Draft {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    config: {
      ...DEFAULT_SCANNER_CONFIG,
      ...row.config,
      enabled_engines: {
        ...DEFAULT_SCANNER_CONFIG.enabled_engines,
        ...row.config.enabled_engines,
      },
    },
    is_default: row.is_default,
  };
}

function ScannerPresetsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listMyScannerPresets);
  const saveFn = useServerFn(saveScannerPreset);
  const delFn = useServerFn(deleteScannerPreset);

  const { data: presets = [], isLoading } = useQuery({
    queryKey: ["scanner-presets"],
    queryFn: () => listFn(),
  });

  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ScannerPresetRow | null>(null);
  const enabledCount = useMemo(
    () => (draft ? Object.values(draft.config.enabled_engines).filter(Boolean).length : 0),
    [draft],
  );

  const save = useMutation({
    mutationFn: (v: Draft) =>
      saveFn({
        data: {
          id: v.id,
          name: v.name.trim(),
          description: v.description.trim() || null,
          config: v.config,
          is_default: v.is_default,
        },
      }),
    onSuccess: () => {
      toast.success("Preset saved");
      setDraft(null);
      qc.invalidateQueries({ queryKey: ["scanner-presets"] });
    },
    onError: (e) => notifyError(e),
  });

  const remove = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Preset deleted");
      setConfirmDelete(null);
      qc.invalidateQueries({ queryKey: ["scanner-presets"] });
    },
    onError: (e) => notifyError(e),
  });

  return (
    <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
      <Link
        to="/settings"
        className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> settings
      </Link>
      <h1 className="mt-3 font-display text-4xl tracking-tight">Scanner presets</h1>
      <p className="mt-2 max-w-prose font-mono text-sm text-muted-foreground">
        Save reusable scanner configurations — probe depth, sensitivity, and which
        engines run — and pick which one to apply when you launch a scan.
      </p>

      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl tracking-tight">Your presets</h2>
        <Button size="sm" onClick={() => setDraft(emptyDraft())}>
          <Plus className="mr-1 h-4 w-4" /> New preset
        </Button>
      </div>

      {isLoading ? (
        <div className="mt-6 font-mono text-sm text-muted-foreground">Loading…</div>
      ) : presets.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border p-8 text-center">
          <p className="font-mono text-sm text-muted-foreground">
            No presets yet. Create one to reuse a scanner config across scans.
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {presets.map((p) => {
            const enabled = Object.values(p.config.enabled_engines).filter(Boolean).length;
            return (
              <li
                key={p.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-border bg-card/60 p-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[15px] tracking-tight">{p.name}</span>
                    {p.is_default && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
                        <Star className="h-3 w-3" /> default
                      </span>
                    )}
                    {p.shared && (
                      <span className="rounded-full border border-border bg-background/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                        shared
                      </span>
                    )}
                  </div>
                  {p.description && (
                    <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-muted-foreground">
                    <span>depth: <span className="text-foreground/80">{p.config.probe_depth}</span></span>
                    <span>sensitivity: <span className="text-foreground/80">{p.config.sensitivity}</span></span>
                    <span>engines: <span className="text-foreground/80">{enabled} / {ENGINE_META.length}</span></span>
                  </div>
                </div>
                {!p.shared && (
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => setDraft(fromRow(p))}>
                      <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmDelete(p)}
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {draft && (
        <PresetEditor
          draft={draft}
          onChange={setDraft}
          onCancel={() => setDraft(null)}
          onSave={() => save.mutate(draft)}
          saving={save.isPending}
          enabledCount={enabledCount}
        />
      )}

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete preset “{confirmDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Scans already run with this preset are unaffected — they keep their
              recorded config. New scans will fall back to your default preset
              or the global scanner config.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (confirmDelete) remove.mutate(confirmDelete.id);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function PresetEditor({
  draft,
  onChange,
  onCancel,
  onSave,
  saving,
  enabledCount,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
  enabledCount: number;
}) {
  return (
    <section className="mt-10 rounded-xl border border-primary/30 bg-card/70 p-6">
      <h3 className="font-display text-xl tracking-tight">
        {draft.id ? "Edit preset" : "New preset"}
      </h3>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="preset-name">Name</Label>
          <Input
            id="preset-name"
            value={draft.name}
            onChange={(e) => onChange({ ...draft, name: e.target.value })}
            placeholder="e.g. Weekly baseline"
            className="mt-1.5 font-mono"
            maxLength={80}
          />
        </div>
        <div>
          <Label htmlFor="preset-desc">Description</Label>
          <Input
            id="preset-desc"
            value={draft.description}
            onChange={(e) => onChange({ ...draft, description: e.target.value })}
            placeholder="What is this preset tuned for?"
            className="mt-1.5"
            maxLength={400}
          />
        </div>
      </div>

      <div className="mt-6">
        <Label className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          probe depth
        </Label>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEPTH_OPTIONS.map((d) => {
            const on = draft.config.probe_depth === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onChange({ ...draft, config: { ...draft.config, probe_depth: d } })}
                className={`border px-3 py-1.5 font-mono text-[12px] uppercase tracking-[0.16em] transition-colors ${
                  on
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {d}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5">
        <Label className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          sensitivity
        </Label>
        <div className="mt-2 flex flex-wrap gap-2">
          {SENS_OPTIONS.map((s) => {
            const on = draft.config.sensitivity === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => onChange({ ...draft, config: { ...draft.config, sensitivity: s } })}
                className={`border px-3 py-1.5 font-mono text-[12px] uppercase tracking-[0.16em] transition-colors ${
                  on
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between">
          <Label className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            enabled engines
          </Label>
          <span className="font-mono text-[11px] text-muted-foreground">
            {enabledCount} / {ENGINE_META.length}
          </span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {ENGINE_META.map((eng) => {
            const on = draft.config.enabled_engines[eng.key];
            return (
              <label
                key={eng.key}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
                  on ? "border-primary/40 bg-primary/5" : "border-border bg-background/40"
                }`}
              >
                <Checkbox
                  checked={on}
                  onCheckedChange={(v) =>
                    onChange({
                      ...draft,
                      config: {
                        ...draft.config,
                        enabled_engines: {
                          ...draft.config.enabled_engines,
                          [eng.key]: v === true,
                        },
                      },
                    })
                  }
                  aria-label={`Toggle ${eng.label}`}
                />
                <span className="font-mono text-[12px]">{eng.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      <label className="mt-6 flex items-center gap-2 text-sm">
        <Checkbox
          checked={draft.is_default}
          onCheckedChange={(v) => onChange({ ...draft, is_default: v === true })}
        />
        Use as my default preset (pre-selected on new scans)
      </label>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button
          onClick={onSave}
          disabled={saving || !draft.name.trim() || enabledCount === 0}
        >
          {saving ? "Saving…" : draft.id ? "Save changes" : "Create preset"}
        </Button>
      </div>
      {enabledCount === 0 && (
        <p className="mt-2 text-xs text-destructive">
          A preset must enable at least one engine.
        </p>
      )}
    </section>
  );
}
