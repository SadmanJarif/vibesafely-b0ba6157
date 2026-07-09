import { memo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Copy, MoreHorizontal, EyeOff, AlertOctagon, Check, Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { SeverityPill } from "@/components/SeverityPill";
import { setOverride, clearOverride } from "@/lib/triage.functions";
import { notifyError } from "@/lib/errors";
import type { Finding, OverrideRow } from "./types";
import type { Evidence } from "@/lib/engines/types";
import { EvidenceTabs } from "./EvidenceTabs";

const SEV_ACCENT: Record<string, string> = {
  critical: "before:bg-destructive",
  high: "before:bg-orange-500",
  medium: "before:bg-amber-500",
  low: "before:bg-primary/60",
  info: "before:bg-muted-foreground/40",
};

export const FindingCard = memo(function FindingCard({
  f, host, isNew, override, evidenceV2, confidence,
}: {
  f: Finding;
  host: string;
  scanId: string;
  isNew: boolean;
  override?: OverrideRow;
  evidenceV2?: Evidence[];
  confidence?: "confirmed" | "likely" | "heuristic";
}) {
  const [copied, setCopied] = useState(false);
  const qc = useQueryClient();
  const setOv = useServerFn(setOverride);
  const clearOv = useServerFn(clearOverride);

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

  async function copy() {
    if (!f.fix_prompt) return;
    await navigator.clipboard.writeText(f.fix_prompt);
    setCopied(true);
    toast.success("Fix prompt copied");
    setTimeout(() => setCopied(false), 1500);
  }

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
      {f.fix_prompt && (
        <div className="p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">fix prompt</span>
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
          <pre className="overflow-x-auto whitespace-pre-wrap border border-border bg-background p-4 font-mono text-[12px] leading-relaxed">{f.fix_prompt}</pre>
        </div>
      )}
    </div>
  );
});