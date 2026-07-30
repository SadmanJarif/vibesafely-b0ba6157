import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const frequency = z.enum(["daily", "weekly", "monthly"]);
const scanType = z.enum(["starter", "deep"]);

export const listSchedules = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("scan_schedules")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        url: z.string().trim().min(4).max(2048),
        frequency,
        scan_type: scanType.default("starter"),
        authorization_ack: z.literal(true, {
          errorMap: () => ({ message: "Confirm you are authorized to scan this domain." }),
        }),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const raw = /^https?:\/\//i.test(data.url) ? data.url.trim() : `https://${data.url.trim()}`;
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new Error("Enter a valid domain or URL.");
    }
    if (!url.hostname) throw new Error("URL must include a hostname.");

    const { getBlockReasonInternal, assertScannable } = await import("@/lib/blocklist");
    const blocked = getBlockReasonInternal(url.toString());
    if (blocked) {
      const { logBlockedAttempt } = await import("@/lib/blocked-attempts.server");
      await logBlockedAttempt({
        url: url.toString(),
        userId: context.userId,
        source: "app",
        reason: blocked,
      });
      assertScannable(url.toString());
    }

    const { error } = await context.supabase.from("scan_schedules").insert({
      user_id: context.userId,
      url: url.toString(),
      host: url.host,
      frequency: data.frequency,
      scan_type: data.scan_type,
      next_run_at: new Date().toISOString(),
    });
    if (error) {
      if (error.code === "23505") throw new Error("You already monitor that domain.");
      throw new Error(error.message);
    }
    return { ok: true };
  });

export const updateSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        id: z.string().uuid(),
        enabled: z.boolean().optional(),
        frequency: frequency.optional(),
        scan_type: scanType.optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    if (Object.keys(patch).length === 0) return { ok: true };
    const { error } = await context.supabase
      .from("scan_schedules")
      .update(patch)
      .eq("id", id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("scan_schedules")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Queue a schedule to run on the next cron tick. */
export const runScheduleNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("scan_schedules")
      .update({ next_run_at: new Date().toISOString(), enabled: true })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
