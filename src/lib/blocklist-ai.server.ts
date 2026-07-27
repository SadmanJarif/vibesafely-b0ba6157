import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";
import { hostnameFrom } from "@/lib/blocklist";

/**
 * AI-assisted target classification.
 *
 * The deterministic blocklist in `blocklist.ts` only catches TLD patterns,
 * keywords and known hosts. Plenty of protected organisations sit on plain
 * .com/.org/.net domains (e.g. a regional hospital network, a defense
 * supplier, a central bank subsidiary). This layer asks a fast model to
 * classify the hostname before we probe it.
 *
 * Fail-open by design: if the model is unavailable, times out, or returns
 * anything unexpected, we allow the scan. The deterministic list stays the
 * hard guarantee; AI only widens coverage.
 */

const CLASSIFIER_MODEL = "google/gemini-3.1-flash-lite";
const TIMEOUT_MS = 6000;

export const AI_BLOCK_CATEGORIES = [
  "government",
  "military_defense",
  "healthcare",
  "banking_finance",
  "critical_infrastructure",
  "academic",
  "law_enforcement_judiciary",
] as const;

export type AiBlockCategory = (typeof AI_BLOCK_CATEGORIES)[number];

export type AiClassification = {
  blocked: boolean;
  category: AiBlockCategory | "allowed";
  confidence: number;
  reason: string | null;
};

const ALLOWED: AiClassification = {
  blocked: false,
  category: "allowed",
  confidence: 0,
  reason: null,
};

// Small in-process cache so repeat scans of the same host cost nothing.
const cache = new Map<string, { at: number; value: AiClassification }>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX = 500;

function readCache(host: string): AiClassification | null {
  const hit = cache.get(host);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(host);
    return null;
  }
  return hit.value;
}

function writeCache(host: string, value: AiClassification) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(host, { at: Date.now(), value });
}

const SYSTEM_PROMPT = `You classify a website hostname before an authorized security scanner probes it.

Block the target when the hostname most likely belongs to one of these, in ANY country or language:
- government: ministries, agencies, municipalities, parliaments, tax/immigration/election bodies, state-owned public services
- military_defense: armed forces, intelligence agencies, defense contractors and their suppliers
- healthcare: hospitals, clinics, health systems, patient portals, medical record or insurance-claims systems
- banking_finance: retail/central banks, credit unions, payment processors, brokerages, exchanges, regulated insurers
- critical_infrastructure: electricity, water, gas, nuclear, telecom backbone, rail, ports, airports, emergency services
- academic: universities, colleges, schools, research institutes
- law_enforcement_judiciary: police, courts, prisons, prosecutors

Allow everything else: startups, SaaS, indie projects, portfolios, agencies, e-commerce, blogs, media, games, dev tools, staging and preview hosts (lovable.app, vercel.app, netlify.app, pages.dev, localhost-style dev hosts).

Judge only from the hostname. If you are not reasonably sure it belongs to a blocked category, allow it.

Reply with ONLY one line of JSON, no markdown:
{"category":"<one of: government|military_defense|healthcare|banking_finance|critical_infrastructure|academic|law_enforcement_judiciary|allowed>","confidence":<0-1>,"reason":"<max 12 words>"}`;

function parse(text: string): AiClassification {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return ALLOWED;
  let raw: unknown;
  try {
    raw = JSON.parse(match[0]);
  } catch {
    return ALLOWED;
  }
  const obj = raw as Record<string, unknown>;
  const category = String(obj.category ?? "allowed");
  const confidence = Number(obj.confidence);
  if (!AI_BLOCK_CATEGORIES.includes(category as AiBlockCategory)) return ALLOWED;
  const score = Number.isFinite(confidence) ? Math.min(Math.max(confidence, 0), 1) : 0;
  // Only act on a confident classification — false positives cost real users a scan.
  if (score < 0.75) return ALLOWED;
  return {
    blocked: true,
    category: category as AiBlockCategory,
    confidence: score,
    reason: typeof obj.reason === "string" ? obj.reason.slice(0, 160) : null,
  };
}

/**
 * Classify a target URL. Returns `ALLOWED` on any failure.
 */
export async function classifyTargetWithAi(url: string): Promise<AiClassification> {
  const host = hostnameFrom(url);
  if (!host) return ALLOWED;

  const cached = readCache(host);
  if (cached) return cached;

  const key = process.env.LOVABLE_API_KEY;
  if (!key) return ALLOWED;

  try {
    const provider = createOpenAICompatible({
      name: "lovable",
      baseURL: "https://ai.gateway.lovable.dev/v1",
      headers: {
        "Lovable-API-Key": key,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
      },
    });

    const { text } = await generateText({
      model: provider(CLASSIFIER_MODEL),
      system: SYSTEM_PROMPT,
      prompt: `hostname: ${host}`,
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const result = parse(text ?? "");
    writeCache(host, result);
    return result;
  } catch (e) {
    console.warn("[blocklist-ai] classification failed, allowing target", {
      host,
      error: e instanceof Error ? e.message : String(e),
    });
    return ALLOWED;
  }
}

/** Internal audit reason string, matching the deterministic layer's format. */
export function aiBlockReason(c: AiClassification): string {
  return `ai:${c.category}:${c.confidence.toFixed(2)}${c.reason ? `:${c.reason}` : ""}`;
}