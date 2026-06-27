import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const urlSchema = z
  .string()
  .trim()
  .min(4)
  .max(2048)
  .refine((v) => /^https?:\/\//i.test(v), "URL must start with http:// or https://");

const scanTypeSchema = z.enum(["starter", "deep", "continuous"]);

export const createScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ url: urlSchema, type: scanTypeSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // throttle: max 5 pending+running scans per user
    const { count } = await supabase
      .from("scans")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("status", ["pending", "running"]);
    if ((count ?? 0) >= 5) {
      throw new Error("You have too many in-flight scans. Wait for current scans to finish.");
    }

    const { data: row, error } = await supabase
      .from("scans")
      .insert({ user_id: userId, url: data.url, type: data.type, status: "pending" })
      .select()
      .single();
    if (error) throw new Error(error.message);

    // Fire-and-forget background scan. Errors are caught and written into the row.
    void runScanInBackground(row.id, data.url, data.type);
    return { id: row.id };
  });

async function runScanInBackground(
  scanId: string,
  url: string,
  type: "starter" | "deep" | "continuous",
) {
  const { runScanJob } = await import("@/lib/scan-runner.server");
  await runScanJob(scanId, url, type);
}

export const listMyScans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("scans")
      .select("id, url, type, status, created_at, finished_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data;
  });

export const getScan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: row, error } = await supabase
      .from("scans")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const cancelScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("scans")
      .update({ status: "cancelled", finished_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", userId)
      .in("status", ["pending", "running"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });