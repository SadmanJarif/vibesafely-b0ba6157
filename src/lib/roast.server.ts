// Roast Engine — the free, deliberately shallow artifact.
//
// A roast is: a grade stamp, a one-line verdict, and exactly ONE real
// technical fact pulled from the scan. It never exposes finding detail,
// evidence, or fix prompts — that is what the paid deep scan is for.
//
// Everything here is pure except runRoastScan(), so the verdict/fact
// selection is unit-testable without network or AI.
import type { Finding, Severity } from "@/lib/scanner.server";
import { normalizeLegacyFindings } from "@/lib/engines/normalize";
import { scoreBreakdown, bandGrade } from "@/lib/scan/scorer";
import { CATEGORY_LABEL, type Category } from "@/lib/engines/types";

export const ROAST_MODEL = "google/gemini-3.6-flash";

export type RoastGrade = "A" | "B" | "C" | "D" | "F";

/** One line of "here is what cost you points". */
export interface RoastDeduction {
  /** Human label, e.g. "Headers" or "SEO". */
  label: string;
  /** Points removed from 100 by this group (rounded). */
  points: number;
  /** How many signals fed this group. */
  count: number;
  /** True when the scoring cap stopped this group from costing more. */
  capped: boolean;
}

/** A named signal from the scan — title + severity only, no evidence. */
export interface RoastSignal {
  title: string;
  severity: Severity;
  category: string;
}

export interface RoastBreakdown {
  grade: RoastGrade;
  score: number;
  /** Plain-English reason for the letter, e.g. "60–74 → B". */
  band: string;
  /** Why this grade, in one sentence built from the scan shape. */
  reason: string;
  /** Total points removed from 100. */
  total_deduction: number;
  /** Biggest point-losers first. */
  deductions: RoastDeduction[];
  /** The worst handful of signals, most severe first. */
  signals: RoastSignal[];
  /** How many more signals are hidden behind the paid report. */
  hidden_signals: number;
}

export interface RoastResult {
  host: string;
  url: string;
  score: number;
  grade: RoastGrade;
  verdict: string;
  technical_fact: string;
  findings_count: number;
  counts: Record<Severity, number>;
  categories: string[];
  breakdown: RoastBreakdown;
}

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/** Deterministic fallback verdicts — used when the AI layer is unavailable. */
const FALLBACK_VERDICT: Record<RoastGrade, string> = {
  A: "Annoyingly solid. Nothing here to make fun of, which is its own kind of boring.",
  B: "Mostly grown-up. A couple of loose ends someone shipped on a Friday.",
  C: "It works, and that is currently the strongest thing anyone can say about it.",
  D: "This was vibe-coded at 2am and it shows from the outside.",
  F: "Your app is not deployed so much as left unattended in public.",
};

export function countBySeverity(findings: Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity] += 1;
  return counts;
}

/**
 * Picks the single most alarming finding and states it as a plain fact.
 * Ties break on title so the same scan always yields the same fact.
 */
export function pickTechnicalFact(findings: Finding[]): string {
  if (findings.length === 0) {
    return "No externally observable issues came back from the probes we ran on the public surface.";
  }
  const top = [...findings].sort((a, b) => {
    const d = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    return d !== 0 ? d : a.title.localeCompare(b.title);
  })[0];
  const rest = findings.length - 1;
  const tail =
    rest > 0 ? ` Plus ${rest} more issue${rest === 1 ? "" : "s"} behind the paywall.` : "";
  return `${top.severity.toUpperCase()}: ${top.title}.${tail}`;
}

export function categoriesOf(findings: Finding[]): string[] {
  const set = new Set<string>();
  for (const f of findings) set.add(f.category ?? "other");
  return [...set].sort();
}

export function fallbackVerdict(grade: RoastGrade): string {
  return FALLBACK_VERDICT[grade];
}

const BAND_LABEL: Record<RoastGrade, string> = {
  A: "90–100 → A",
  B: "75–89 → B",
  C: "60–74 → C",
  D: "40–59 → D",
  F: "0–39 → F",
};

const MAX_PUBLIC_SIGNALS = 5;

function labelForCategory(c: string | undefined): string {
  if (!c) return CATEGORY_LABEL.other;
  return CATEGORY_LABEL[c as Category] ?? c.replace(/[-_]/g, " ");
}

function gradeReason(
  grade: RoastGrade,
  counts: Record<Severity, number>,
  top: RoastDeduction | undefined,
  total: number,
): string {
  if (total === 0) {
    return "Nothing we could observe from the outside cost you points, so the score stayed at 100.";
  }
  const parts: string[] = [];
  if (counts.critical > 0) {
    parts.push(
      `${counts.critical} critical signal${counts.critical === 1 ? "" : "s"} — a single one of these is enough to cap the grade`,
    );
  }
  if (counts.high > 0) parts.push(`${counts.high} high-severity signal${counts.high === 1 ? "" : "s"}`);
  if (counts.medium > 0) parts.push(`${counts.medium} medium`);
  if (counts.low > 0) parts.push(`${counts.low} low`);
  const driver = top ? ` Most of the damage came from ${top.label.toLowerCase()} (−${top.points}).` : "";
  return `Grade ${grade}: we removed ${Math.round(total)} points from 100 for ${parts.join(", ")}.${driver}`;
}

/**
 * Explains a grade: which groups cost points, how many, and the worst
 * signals by name. Deliberately excludes evidence, URLs and fix prompts —
 * the paid report owns those. Pure, so it is unit-testable.
 */
export function buildRoastBreakdown(url: string, findings: Finding[]): RoastBreakdown {
  const host = new URL(url).hostname;
  const v2 = normalizeLegacyFindings(findings, { host, nowIso: new Date().toISOString() });
  const b = scoreBreakdown(v2);

  const deductions: RoastDeduction[] = b.engine_scores
    .filter((e) => e.applied > 0.5)
    .map((e) => ({
      label: labelForCategory(e.engine),
      points: Math.round(e.applied),
      count: e.finding_count,
      capped: e.raw > e.cap + 0.01,
    }));

  // Quality categories are scored as one pooled bucket by the scorer, so
  // surface them as a single "Quality (SEO, a11y, performance)" line.
  const engineTotal = deductions.reduce((s, d) => s + d.points, 0);
  const qualityCount = v2.filter((f) =>
    ["seo", "aeo", "accessibility", "performance", "privacy"].includes(f.category ?? ""),
  ).length;
  const qualityPoints = Math.max(0, Math.round(b.total_deduction) - engineTotal);
  if (qualityCount > 0 && qualityPoints > 0) {
    deductions.push({
      label: "Quality (SEO, a11y, performance)",
      points: qualityPoints,
      count: qualityCount,
      capped: qualityPoints >= 12,
    });
  }
  deductions.sort((a, c) => c.points - a.points || a.label.localeCompare(c.label));

  const ranked = [...findings].sort((a, c) => {
    const d = SEVERITY_RANK[c.severity] - SEVERITY_RANK[a.severity];
    return d !== 0 ? d : a.title.localeCompare(c.title);
  });
  const signals: RoastSignal[] = ranked.slice(0, MAX_PUBLIC_SIGNALS).map((f) => ({
    title: f.title,
    severity: f.severity,
    category: labelForCategory(f.category),
  }));

  const counts = countBySeverity(findings);
  return {
    grade: bandGrade(b.score),
    score: b.score,
    band: BAND_LABEL[bandGrade(b.score)],
    reason: gradeReason(bandGrade(b.score), counts, deductions[0], b.total_deduction),
    total_deduction: Math.round(b.total_deduction),
    deductions,
    signals,
    hidden_signals: Math.max(0, ranked.length - signals.length),
  };
}

/** Score + grade a roast from raw scanner findings, without AI. */
export function summarizeRoast(
  url: string,
  findings: Finding[],
): Omit<RoastResult, "verdict"> {
  const host = new URL(url).hostname;
  const v2 = normalizeLegacyFindings(findings, { host, nowIso: new Date().toISOString() });
  const { score, grade } = scoreBreakdown(v2);
  return {
    host,
    url,
    score,
    grade,
    technical_fact: pickTechnicalFact(findings),
    findings_count: findings.length,
    counts: countBySeverity(findings),
    categories: categoriesOf(findings),
    breakdown: buildRoastBreakdown(url, findings),
  };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("roast ai timeout")), ms)),
  ]);
}

/**
 * One-line roast. Falls back to a deterministic line if the gateway is
 * missing, slow, or returns something unusable — the roast page must never
 * fail because the AI did.
 */
export async function generateVerdict(input: {
  host: string;
  grade: RoastGrade;
  score: number;
  technical_fact: string;
  findings_count: number;
}): Promise<string> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) return fallbackVerdict(input.grade);
  try {
    const { createOpenAICompatible } = await import("@ai-sdk/openai-compatible");
    const { generateText } = await import("ai");
    const provider = createOpenAICompatible({
      name: "lovable",
      baseURL: "https://ai.gateway.lovable.dev/v1",
      headers: { "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    });
    const { text } = await withTimeout(
      generateText({
        model: provider(ROAST_MODEL),
        system:
          "You roast web apps built with AI coding tools. ONE sentence, max 22 words. Dry, funny, never cruel about people — only about the code. No emojis, no hashtags, no quotes around the line. Never invent a vulnerability that is not in the fact provided.",
        prompt: `Site: ${input.host}\nGrade: ${input.grade} (${input.score}/100)\nIssues found: ${input.findings_count}\nWorst fact: ${input.technical_fact}\n\nWrite the roast line.`,
      }),
      15_000,
    );
    const line = text.trim().replace(/^["']|["']$/g, "").split("\n")[0];
    if (line.length < 8 || line.length > 220) return fallbackVerdict(input.grade);
    return line;
  } catch {
    return fallbackVerdict(input.grade);
  }
}

/** Full roast: run the starter scan, then summarize + roast it. */
export async function runRoast(url: string): Promise<RoastResult> {
  const { runStarterScan } = await import("@/lib/scanner.server");
  const { findings } = await runStarterScan(url, undefined, Date.now() + 25_000);
  const base = summarizeRoast(url, findings);
  const verdict = await generateVerdict({
    host: base.host,
    grade: base.grade,
    score: base.score,
    technical_fact: base.technical_fact,
    findings_count: base.findings_count,
  });
  return { ...base, verdict };
}