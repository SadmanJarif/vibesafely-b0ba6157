import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const urlInput = z.object({
  url: z.string().trim().min(4).max(2048),
});

/**
 * Public, unauthenticated roast. Free by design — it returns a grade, a
 * one-line verdict and exactly one technical fact. Detail lives behind the
 * paid deep scan.
 *
 * Abuse controls: global blocklist + AI classifier (same as /scans), and a
 * 10-minute per-host cache so repeat submissions replay the stored roast
 * instead of re-scanning the target.
 */
export const createRoast = createServerFn({ method: "POST" })
  .inputValidator((input) => urlInput.parse(input))
  .handler(async ({ data }) => {
    const raw = data.url.trim();
    const targetUrl = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
      throw new Error("URL must start with http:// or https://");
    }
    if (!targetUrl.hostname.includes(".")) throw new Error("Enter a full domain, e.g. myapp.com");
    const url = targetUrl.toString();

    const { getBlockReasonInternal, assertScannable, BlockedDomainError } = await import(
      "@/lib/blocklist"
    );
    const { logBlockedAttempt } = await import("@/lib/blocked-attempts.server");
    const blockReason = getBlockReasonInternal(url);
    if (blockReason) {
      await logBlockedAttempt({ url, userId: null, source: "roast", reason: blockReason });
      assertScannable(url);
    }
    {
      const { classifyTargetWithAi, aiBlockReason } = await import("@/lib/blocklist-ai.server");
      const verdict = await classifyTargetWithAi(url);
      if (verdict.blocked) {
        const reason = aiBlockReason(verdict);
        await logBlockedAttempt({ url, userId: null, source: "roast", reason });
        throw new BlockedDomainError(reason);
      }
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const host = targetUrl.hostname;

    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: cached } = await supabaseAdmin
      .from("roasts")
      .select("id")
      .eq("host", host)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (cached?.id) return { id: cached.id as string, cached: true };

    const { runRoast } = await import("@/lib/roast.server");
    const result = await runRoast(url);

    const { data: row, error } = await supabaseAdmin
      .from("roasts")
      .insert({
        host: result.host,
        url: result.url,
        score: result.score,
        grade: result.grade,
        verdict: result.verdict,
        technical_fact: result.technical_fact,
        findings_count: result.findings_count,
        counts: result.counts,
        categories: result.categories,
        breakdown: result.breakdown as unknown as Record<string, unknown>,
        is_public: true,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string, cached: false };
  });

export const getRoast = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { createPublicSupabase } = await import("@/lib/public-supabase.server");
    const supabase = createPublicSupabase();
    if (!supabase) return null;
    const { data: row, error } = await supabase
      .from("roasts")
      .select(
        "id, host, score, grade, verdict, technical_fact, findings_count, counts, categories, breakdown, created_at",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export interface LaunchBoardEntry {
  id: string;
  host: string;
  score: number;
  grade: string;
  verdict: string;
  findings_count: number;
  created_at: string;
}

/** Launch Board — the most recent public roasts, worst grades first. */
export const listLaunchBoard = createServerFn({ method: "GET" }).handler(
  async (): Promise<LaunchBoardEntry[]> => {
  const { createPublicSupabase } = await import("@/lib/public-supabase.server");
  const supabase = createPublicSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("roasts")
    .select("id, host, score, grade, verdict, findings_count, created_at")
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return [];
  return data ?? [];
  },
);