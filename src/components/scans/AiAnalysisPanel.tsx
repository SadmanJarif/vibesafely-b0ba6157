import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Brain, Loader2, RefreshCcw, AlertCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { analyzeScanWithAi } from "@/lib/ai-analysis.functions";
import { notifyError } from "@/lib/errors";

type Analysis = Awaited<ReturnType<typeof analyzeScanWithAi>>;

function gradeTone(grade: string) {
  if (grade === "A" || grade === "B")
    return "border-[var(--sev-info)]/50 bg-[var(--sev-info)]/10 text-[var(--sev-info)]";
  if (grade === "C") return "border-[var(--sev-medium)]/50 bg-[var(--sev-medium)]/10 text-[var(--sev-medium)]";
  return "border-[var(--sev-critical)]/50 bg-[var(--sev-critical)]/10 text-[var(--sev-critical)]";
}

export function AiAnalysisPanel({
  scanId,
  deterministicScore,
  deterministicGrade,
}: {
  scanId: string;
  deterministicScore?: number | null;
  deterministicGrade?: string | null;
}) {
  const fn = useServerFn(analyzeScanWithAi);
  const m = useMutation<Analysis, Error>({
    mutationFn: () => fn({ data: { id: scanId } }),
    onError: (e) => notifyError(e),
  });
  const analysis = m.data;

  return (
    <section className="no-print mt-8 border border-border bg-card">
      <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-5">
        <div className="flex items-center gap-3">
          <Brain className="h-5 w-5 text-primary" />
          <div>
            <h2 className="font-display text-2xl tracking-tight">AI Analysis</h2>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              Claude · deep reasoning over findings
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => m.mutate()}
          disabled={m.isPending}
          className="inline-flex items-center gap-2 border border-border bg-background px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {m.isPending ? (
            <><Loader2 className="h-3.5 w-3.5 animate-spin" /> analyzing…</>
          ) : analysis ? (
            <><RefreshCcw className="h-3.5 w-3.5" /> re-analyze</>
          ) : (
            <><Brain className="h-3.5 w-3.5" /> run analysis</>
          )}
        </button>
      </header>

      <AnimatePresence initial={false}>
        {m.isError && !m.isPending && (
          <motion.div
            key="err"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-3 border-b border-destructive/40 bg-destructive/5 px-6 py-4 font-mono text-[12px] text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Analysis failed</p>
              <p className="mt-1 break-words text-destructive/80">{m.error?.message}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!analysis && !m.isPending && !m.isError && (
        <div className="p-6 font-mono text-[12px] text-muted-foreground">
          Click <span className="text-foreground">run analysis</span> to have Claude review every finding, explain the risk, and produce a prioritized fix plan.
        </div>
      )}

      {m.isPending && (
        <div className="flex items-center gap-3 p-6 font-mono text-[12px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Reasoning over findings — this can take 20–40s for large scans.
        </div>
      )}

      {analysis && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-8 p-6"
        >
          {/* Score comparison */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="border border-border bg-background p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Deterministic</p>
              <p className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-3xl">{deterministicGrade ?? "—"}</span>
                <span className="font-mono text-lg tabular-nums">{deterministicScore ?? "—"}<span className="text-muted-foreground">/100</span></span>
              </p>
            </div>
            <div className={`border p-4 ${gradeTone(analysis.ai_grade)}`}>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] opacity-80">AI-adjusted</p>
              <p className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-3xl">{analysis.ai_grade}</span>
                <span className="font-mono text-lg tabular-nums">{analysis.ai_score}<span className="opacity-70">/100</span></span>
              </p>
            </div>
          </div>

          {analysis.score_rationale && (
            <p className="font-mono text-[12px] leading-relaxed text-muted-foreground">
              {analysis.score_rationale}
            </p>
          )}

          {/* Executive summary */}
          <div>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Executive summary</h3>
            <p className="mt-3 text-[14px] leading-relaxed text-foreground">{analysis.executive_summary}</p>
          </div>

          {/* Risk narrative */}
          {analysis.risk_narrative && (
            <div>
              <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Risk narrative</h3>
              <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-foreground/90">
                {analysis.risk_narrative.split(/\n\n+/).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </div>
          )}

          {/* Remediation plan */}
          {analysis.remediation_plan.length > 0 && (
            <div>
              <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                Prioritized remediation plan
              </h3>
              <ol className="mt-3 space-y-2">
                {analysis.remediation_plan.map((s) => (
                  <li key={s.step} className="flex items-start gap-3 border border-border bg-background p-3">
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center border border-border font-mono text-[11px]">
                      {s.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] text-foreground">{s.action}</p>
                      <div className="mt-1.5 flex flex-wrap gap-2 font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                        <span className="border border-border px-1.5 py-0.5">effort · {s.effort}</span>
                        <span className="border border-border px-1.5 py-0.5">impact · {s.impact}</span>
                        {s.est_score_gain > 0 && (
                          <span className="border border-primary/40 bg-primary/5 px-1.5 py-0.5 text-primary">+{s.est_score_gain} score</span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Per-finding deep dive */}
          {analysis.finding_analyses.length > 0 && (
            <div>
              <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                Per-finding deep dive ({analysis.finding_analyses.length})
              </h3>
              <div className="mt-3 space-y-3">
                {analysis.finding_analyses.map((f, i) => (
                  <details key={i} className="group border border-border bg-background">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-accent/40">
                      <span className="truncate text-[13px] text-foreground">{f.title}</span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground group-open:hidden">expand</span>
                      <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground group-open:inline">collapse</span>
                    </summary>
                    <div className="space-y-3 border-t border-border p-4 text-[13px] leading-relaxed">
                      {f.why_it_matters && (
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Why it matters</p>
                          <p className="mt-1">{f.why_it_matters}</p>
                        </div>
                      )}
                      {f.exploit_scenario && (
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Exploit scenario</p>
                          <p className="mt-1">{f.exploit_scenario}</p>
                        </div>
                      )}
                      {f.recommended_fix && (
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Recommended fix</p>
                          <p className="mt-1">{f.recommended_fix}</p>
                        </div>
                      )}
                      {f.code_snippet && (
                        <pre className="overflow-x-auto border border-border bg-secondary/40 p-3 font-mono text-[11px] leading-relaxed">
                          <code>{f.code_snippet}</code>
                        </pre>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )}

          <p className="pt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Generated {new Date(analysis.generated_at).toLocaleString()} · model {analysis.model}
          </p>
        </motion.div>
      )}
    </section>
  );
}