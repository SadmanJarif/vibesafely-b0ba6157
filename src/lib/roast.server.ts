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
import { scoreBreakdown } from "@/lib/scan/scorer";

export const ROAST_MODEL = "google/gemini-3.6-flash";

export type RoastGrade = "A" | "B" | "C" | "D" | "F";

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