import { memo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Copy, MoreHorizontal, EyeOff, AlertOctagon, Check, Undo2, ShieldCheck, Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { SeverityPill } from "@/components/SeverityPill";
import { setOverride, clearOverride } from "@/lib/triage.functions";
import { verifyFinding } from "@/lib/verify-fix.functions";
import { notifyError } from "@/lib/errors";
import type { Finding, OverrideRow } from "./types";
import type { Evidence } from "@/lib/engines/types";
import { CATEGORY_LABEL } from "@/lib/engines/types";
import { EvidenceTabs } from "./EvidenceTabs";
import type { PreferredIde } from "@/lib/ide-detect.functions";
import { FixSandbox } from "./FixSandbox";

const SEV_ACCENT: Record<string, string> = {
  critical: "before:bg-destructive",
  high: "before:bg-orange-500",
  medium: "before:bg-amber-500",
  low: "before:bg-primary/60",
  info: "before:bg-muted-foreground/40",
};

// The IDE toggle now includes a "Plain" variant — always available, since
// every v2 finding stores `fix_prompts.plain` as its canonical text.
type FixIde = PreferredIde | "plain";

const IDE_META: Record<FixIde, { label: string; preamble: string }> = {
  lovable: {
    label: "Lovable",
    preamble: "You are editing this project in Lovable. Apply the following fix using Lovable's file editor — keep changes minimal, respect the existing design system tokens, and don't invent new packages.\n\n",
  },
  cursor: {
    label: "Cursor",
    preamble: "You are Cursor's inline agent. Apply the fix below directly to the open workspace. Prefer targeted diffs over rewrites; run any dependency install commands the fix implies.\n\n",
  },
  bolt: {
    label: "Bolt",
    preamble: "You are Bolt.new. Apply this fix inside the WebContainer — install any needed packages, keep the dev server running, and update related config files atomically.\n\n",
  },
  plain: {
    label: "Plain",
    preamble: "",
  },
};

const IDE_ORDER: FixIde[] = ["lovable", "cursor", "bolt", "plain"];

export const FindingCard = memo(function FindingCard({
  f, host, scanId, isNew, override, evidenceV2, confidence, preferredIde,
}: {
  f: Finding;
  host: string;
  scanId: string;
  isNew: boolean;
  override?: OverrideRow;
  evidenceV2?: Evidence[];
  confidence?: "confirmed" | "likely" | "heuristic";
  preferredIde?: PreferredIde;
}) {
  const [copied, setCopied] = useState(false);
  const [activeIde, setActiveIde] = useState<FixIde>(() => {
    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem("vibesafely.ide");
      if (stored === "lovable" || stored === "cursor" || stored === "bolt" || stored === "plain") return stored;
    }
    return preferredIde ?? "lovable";
  });
  const qc = useQueryClient();
  const setOv = useServerFn(setOverride);
  const clearOv = useServerFn(clearOverride);
  const verifyFn = useServerFn(verifyFinding);
  const [verifyResult, setVerifyResult] = useState<
    { resolved: boolean; reason: string } | null
  >(null);

  const mut = useMutation({
    mutationFn: async (action: "ignored" | "false_positive" | "resolved" | "clear") => {
      if (!f.id || !host) return;
      if (action === "clear") {
        await clearOv({ data: { host, finding_key: f.id } });
      } else {
        await setOv({ data: { host, finding_key: f.id, state: action, title: f.title } });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["overrides", host] });
      toast.success("Updated");
    },
    onError: (e) => notifyError(e),
  });

  const verifyMut = useMutation({
    mutationFn: async () => {
      if (!f.id || !scanId) throw new Error("Missing scan/finding id");
      return await verifyFn({ data: { scan_id: scanId, finding_key: f.id } });
    },
    onSuccess: (r) => {
      setVerifyResult({ resolved: r.resolved, reason: r.reason });
      if (r.resolved) {
        qc.invalidateQueries({ queryKey: ["overrides", host] });
        toast.success("Fix verified — marked resolved");
      } else {
        toast.error(`Not yet fixed: ${r.reason}`);
      }
    },
    onError: (e) => notifyError(e),
  });

  // The fix prompt shown for the currently selected IDE. If ai-reviewer
  // starts emitting per-IDE variants they'll take precedence; otherwise
  // we prepend a short IDE-specific preamble to the generic prompt so
  // the user can paste it straight into their editor.
  const promptForIde = (ide: FixIde): string | undefined => {
    const perIde = f.fix_prompts?.[ide];
    if (typeof perIde === "string" && perIde.length > 0) return perIde;
    // v2 findings always carry `fix_prompts.plain`; fall back to the flat
    // `fix_prompt` for legacy stored scans.
    const plain = f.fix_prompts?.plain ?? f.fix_prompt;
    if (typeof plain === "string" && plain.length > 0) {
      return `${IDE_META[ide].preamble}${plain}`;
    }
    return undefined;
  };
  const activePrompt = promptForIde(activeIde);

  async function copy() {
    if (!activePrompt) return;
    await navigator.clipboard.writeText(activePrompt);
    setCopied(true);
    toast.success(`Fix prompt copied for ${IDE_META[activeIde].label}`);
    setTimeout(() => setCopied(false), 1500);
  }

  const selectIde = (ide: FixIde) => {
    setActiveIde(ide);
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem("vibesafely.ide", ide); } catch { /* ignore */ }
    }
  };

  const dimmed = !!override;
  const accent = SEV_ACCENT[String(f.severity ?? "info")] ?? SEV_ACCENT.info;

  return (
    <div
      className={`relative overflow-hidden border border-border bg-card transition-shadow duration-200 hover:shadow-[0_10px_30px_-15px_hsl(var(--primary)/0.35)] before:absolute before:left-0 before:top-0 before:h-full before:w-[3px] ${accent} ${dimmed ? "opacity-60" : ""}`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-border p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityPill severity={f.severity} />
            {f.category && (
              <span
                className="border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground"
                title="Finding category"
              >
                {CATEGORY_LABEL[f.category] ?? f.category}
              </span>
            )}
            {confidence && (
              <span
                className="border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground"
                title="Scanner confidence in this finding"
              >
                {confidence}
              </span>
            )}
            {isNew && (
              <span className="border border-primary/60 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.2em] text-primary">
                new
              </span>
            )}
            {override && (
              <span className="border border-border bg-background px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
                {override.state.replace("_", " ")}
              </span>
            )}
          </div>
          <h3 className="mt-3 font-display text-xl tracking-tight">{f.title}</h3>
          {f.location && (
            <p
              className="mt-1 truncate font-mono text-[11px] text-muted-foreground"
              title={f.location}
            >
              {f.location}
            </p>
          )}
          {f.description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.description}</p>}
          {evidenceV2 && evidenceV2.length > 0 ? (
            <div className="mt-4">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                evidence
              </p>
              <EvidenceTabs evidence={evidenceV2} />
            </div>
          ) : f.evidence ? (
            <pre className="mt-3 overflow-x-auto border border-border bg-background p-2 font-mono text-[11px] text-muted-foreground">{f.evidence}</pre>
          ) : null}
        </div>
        <div className="no-print">
          <div className="flex items-center gap-1">
            {f.id && scanId && !override && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em]"
                onClick={() => verifyMut.mutate()}
                disabled={verifyMut.isPending}
                aria-label="Verify fix"
                title="Re-check just this finding"
              >
                {verifyMut.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                verify fix
              </Button>
            )}
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" aria-label="Triage actions" className="h-8 w-8" disabled={mut.isPending}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="font-mono text-[12px]">
              <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">triage</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => mut.mutate("ignored")}>
                <EyeOff className="h-3.5 w-3.5" /> ignore
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => mut.mutate("false_positive")}>
                <AlertOctagon className="h-3.5 w-3.5" /> mark false positive
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => mut.mutate("resolved")}>
                <Check className="h-3.5 w-3.5" /> mark resolved
              </DropdownMenuItem>
              {override && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => mut.mutate("clear")}>
                    <Undo2 className="h-3.5 w-3.5" /> clear triage
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
      {verifyResult && !verifyResult.resolved && (
        <div className="border-b border-border bg-background/60 px-5 py-2 font-mono text-[11px] text-muted-foreground">
          <span className="text-orange-500">not verified:</span> {verifyResult.reason}
        </div>
      )}
      {activePrompt && (
        <div className="p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">fix prompt</span>
              <div
                role="tablist"
                aria-label="Target IDE"
                className="no-print inline-flex overflow-hidden border border-border"
              >
                {IDE_ORDER.map((ide) => {
                  const isActive = ide === activeIde;
                  return (
                    <button
                      key={ide}
                      role="tab"
                      aria-selected={isActive}
                      type="button"
                      onClick={() => selectIde(ide)}
                      className={
                        "px-2 py-1 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                        (isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-background text-muted-foreground hover:text-foreground")
                      }
                    >
                      {IDE_META[ide].label}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              onClick={copy}
              className="no-print inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:text-primary"
            >
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span
                    key="ok"
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="inline-flex items-center gap-1.5 text-primary"
                  >
                    <Check className="h-3 w-3" /> copied
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Copy className="h-3 w-3" /> copy
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap border border-border bg-background p-4 font-mono text-[12px] leading-relaxed">{activePrompt}</pre>
        </div>
      )}
      <FixSandbox
        evidence={f.evidence}
        prompt={f.fix_prompts?.plain ?? f.fix_prompt}
        defaultOpen={f.severity === "critical" || f.severity === "high"}
      />
    </div>
  );
});