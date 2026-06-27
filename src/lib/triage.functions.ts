import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const hostSchema = z.string().trim().min(1).max(255);
const keySchema = z.string().trim().min(1).max(64);
const stateSchema = z.enum(["ignored", "false_positive", "resolved"]);

export const listOverridesForHost = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ host: hostSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("finding_overrides")
      .select("finding_key, state, reason, title, updated_at")
      .eq("user_id", context.userId)
      .eq("host", data.host);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const setOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      host: hostSchema,
      finding_key: keySchema,
      state: stateSchema,
      title: z.string().trim().max(200).optional(),
      reason: z.string().trim().max(500).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("finding_overrides")
      .upsert(
        {
          user_id: context.userId,
          host: data.host,
          finding_key: data.finding_key,
          state: data.state,
          title: data.title ?? null,
          reason: data.reason ?? null,
        },
        { onConflict: "user_id,host,finding_key" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const clearOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ host: hostSchema, finding_key: keySchema }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("finding_overrides")
      .delete()
      .eq("user_id", context.userId)
      .eq("host", data.host)
      .eq("finding_key", data.finding_key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });