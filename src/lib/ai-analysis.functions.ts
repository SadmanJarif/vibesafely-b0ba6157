import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// AI-powered scan analysis via a custom Anthropic-compatible endpoint.
// Reads ANTHROPIC_BASE_URL / ANTHROPIC_MODEL / ANTHROPIC_API_KEY inside the
// handler (never at module scope — the values are injected per-request on
// the Worker runtime). The endpoint speaks the Anthropic Messages API.

type Finding = {
  id?: string;
  title?: string;
  severity?: string;
  confidence?: string;
  description?: string;
  evidence?: string;
  engine?: string;
  finding_key?: string;
  fix?: string;
};

type AiAnalysis = {
  executive_summary: string;
  risk_narrative: string;
  ai_score: number; // 0–100
  ai_grade: "A" | "B" | "C" | "D" | "F";
  score_rationale: string;
  finding_analyses: Array<{
    finding_key?: string;
    title: string;
    why_it_matters: string;
    exploit_scenario: string;
    recommended_fix: string;
    code_snippet?: string;
  }>;
  remediation_plan: Array<{
    step: number;
    action: string;
    effort: "low" | "medium" | "high";
    impact: "low" | "medium" | "high";
    est_score_gain: number;
  }>;
  model: string;
  generated_at: string;
};

const SYSTEM_PROMPT = `You are a senior application security engineer analyzing a website security scan.
Return ONLY a single valid JSON object matching the requested schema — no prose, no markdown, no code fences.
Be concrete, technical, and calibrated. Prefer specifics over generalities.
Grade thresholds: A>=90, B>=75, C>=60, D>=40, F<40.`;

function buildUserPrompt(input: {
  url: string;
  tier: string | null;
  deterministicScore: number | null;
  deterministicGrade: string | null;
  findings: Finding[];
}) {
  const trimmed = input.findings.slice(0, 60).map((f) => ({
    finding_key: f.finding_key,
    title: f.title,
    severity: f.severity,
    confidence: f.confidence,
    engine: f.engine,
    description: (f.description ?? "").slice(0, 400),
    evidence: (f.evidence ?? "").slice(0, 400),
    fix: (f.fix ?? "").slice(0, 300),
  }));
  return `Target: ${input.url}
Scan tier: ${input.tier ?? "unknown"}
Deterministic score: ${input.deterministicScore ?? "n/a"} (${input.deterministicGrade ?? "n/a"})
Findings (${trimmed.length}):
${JSON.stringify(trimmed, null, 2)}

Return JSON with EXACTLY this shape:
{
  "executive_summary": string (<= 4 sentences, non-technical stakeholder audience),
  "risk_narrative": string (2–3 paragraphs, technical),
  "ai_score": number 0–100,
  "ai_grade": "A"|"B"|"C"|"D"|"F",
  "score_rationale": string (why the AI score differs from the deterministic one, if it does),
  "finding_analyses": [
    {
      "finding_key": string,
      "title": string,
      "why_it_matters": string,
      "exploit_scenario": string,
      "recommended_fix": string,
      "code_snippet": string (optional, real code)
    }
  ] (cover the top ${Math.min(trimmed.length, 12)} findings by severity),
  "remediation_plan": [
    { "step": number, "action": string, "effort": "low"|"medium"|"high", "impact": "low"|"medium"|"high", "est_score_gain": number }
  ] (5–10 ordered steps)
}`;
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  // Strip fenced code blocks if the model returned one despite the instructions.
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : trimmed;
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  if (first === -1 || last === -1 || last < first) {
    throw new Error("AI response did not contain a JSON object");
  }
  return JSON.parse(candidate.slice(first, last + 1));
}

async function callAnthropic(payload: {
  baseUrl: string;
  apiKey: string;
  model: string;
  system: string;
  user: string;
}): Promise<{ text: string }> {
  const base = payload.baseUrl.replace(/\/+$/, "");
  const url = `${base}/v1/messages`;
  const body = {
    model: payload.model,
    max_tokens: 4096,
    system: payload.system,
    messages: [{ role: "user", content: payload.user }],
  };
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "anthropic-version": "2023-06-01",
      // agentrouter.org routes accept a bearer token; the Anthropic SDK header
      // is included for compatibility with direct Anthropic endpoints too.
      authorization: `Bearer ${payload.apiKey}`,
      "x-api-key": payload.apiKey,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`AI provider ${res.status}: ${errText.slice(0, 500)}`);
  }
  const rawText = await res.text();
  const contentType = res.headers.get("content-type") ?? "";
  let json: {
    content?: Array<{ type: string; text?: string }>;
    choices?: Array<{ message?: { content?: string } }>;
  };
  try {
    json = JSON.parse(rawText);
  } catch {
    const preview = rawText.trim().slice(0, 300);
    throw new Error(
      `AI provider returned non-JSON response (content-type: ${contentType || "unknown"}). ` +
        `This usually means ANTHROPIC_BASE_URL is wrong or the endpoint returned an HTML error page. ` +
        `First bytes: ${preview}`,
    );
  }
  // Anthropic shape
  const anthropicText = json.content
    ?.filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("");
  if (anthropicText) return { text: anthropicText };
  // OpenAI-compatible fallback (some routers normalize responses)
  const openaiText = json.choices?.[0]?.message?.content;
  if (openaiText) return { text: openaiText };
  throw new Error("AI provider returned an empty response");
}

function normalize(raw: unknown, model: string): AiAnalysis {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const grades = ["A", "B", "C", "D", "F"] as const;
  const grade = grades.includes(obj.ai_grade as any) ? (obj.ai_grade as AiAnalysis["ai_grade"]) : "C";
  const score = Math.max(0, Math.min(100, Math.round(Number(obj.ai_score) || 0)));
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return {
    executive_summary: String(obj.executive_summary ?? "").slice(0, 2000),
    risk_narrative: String(obj.risk_narrative ?? "").slice(0, 4000),
    ai_score: score,
    ai_grade: grade,
    score_rationale: String(obj.score_rationale ?? "").slice(0, 2000),
    finding_analyses: arr<Record<string, unknown>>(obj.finding_analyses).slice(0, 20).map((f) => ({
      finding_key: f.finding_key ? String(f.finding_key) : undefined,
      title: String(f.title ?? "Untitled").slice(0, 200),
      why_it_matters: String(f.why_it_matters ?? "").slice(0, 1500),
      exploit_scenario: String(f.exploit_scenario ?? "").slice(0, 1500),
      recommended_fix: String(f.recommended_fix ?? "").slice(0, 1500),
      code_snippet: f.code_snippet ? String(f.code_snippet).slice(0, 2000) : undefined,
    })),
    remediation_plan: arr<Record<string, unknown>>(obj.remediation_plan).slice(0, 15).map((s, i) => ({
      step: Number(s.step) || i + 1,
      action: String(s.action ?? "").slice(0, 400),
      effort: (["low", "medium", "high"].includes(s.effort as any) ? s.effort : "medium") as "low" | "medium" | "high",
      impact: (["low", "medium", "high"].includes(s.impact as any) ? s.impact : "medium") as "low" | "medium" | "high",
      est_score_gain: Math.max(0, Math.min(100, Math.round(Number(s.est_score_gain) || 0))),
    })),
    model,
    generated_at: new Date().toISOString(),
  };
}

export const analyzeScanWithAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const baseUrl = process.env.ANTHROPIC_BASE_URL?.trim();
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-4-8";
    if (!baseUrl) throw new Error("ANTHROPIC_BASE_URL is not configured.");
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured.");

    const { data: scan, error } = await supabase
      .from("scans")
      .select("id, url, type, status, grade, score, results, user_id")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!scan) throw new Error("Scan not found.");
    if (scan.status !== "complete") throw new Error("Scan is not complete yet.");

    const results = (scan.results ?? {}) as {
      findings?: Finding[];
      summary?: { tier?: string };
    };
    const findings = Array.isArray(results.findings) ? results.findings : [];
    if (findings.length === 0) {
      // Nothing to analyze — return a synthetic clean-bill result rather than
      // burning a model call.
      return normalize(
        {
          executive_summary: "No security findings were detected in this scan.",
          risk_narrative: "The scan completed without surfacing any issues that meet the reporting threshold. Continue running scheduled scans to catch regressions.",
          ai_score: typeof scan.score === "number" ? scan.score : 100,
          ai_grade: (scan.grade as AiAnalysis["ai_grade"]) ?? "A",
          score_rationale: "No findings were surfaced, so the AI score mirrors the deterministic score.",
          finding_analyses: [],
          remediation_plan: [],
        },
        model,
      );
    }

    const user = buildUserPrompt({
      url: scan.url,
      tier: results.summary?.tier ?? scan.type ?? null,
      deterministicScore: typeof scan.score === "number" ? scan.score : null,
      deterministicGrade: scan.grade ?? null,
      findings,
    });

    const { text } = await callAnthropic({
      baseUrl,
      apiKey,
      model,
      system: SYSTEM_PROMPT,
      user,
    });

    const parsed = extractJson(text);
    return normalize(parsed, model);
  });