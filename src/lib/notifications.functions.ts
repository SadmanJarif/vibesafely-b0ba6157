import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertPublicUrl } from "@/lib/ssrf-guard";

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("notifications")
      .select("id, scan_id, title, body, severity, read_at, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const unreadCount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count, error } = await context.supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .is("read_at", null);
    if (error) throw new Error(error.message);
    return { count: count ?? 0 };
  });

export const markAllRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", context.userId)
      .is("read_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const markOneRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Notification settings
const settingsInput = z.object({
  in_app_enabled: z.boolean(),
  webhook_enabled: z.boolean(),
  webhook_url: z.string().trim().max(500).optional().nullable(),
  alert_severities: z.array(z.enum(["critical", "high", "medium", "low"])).min(1).max(4),
});

export const getNotificationSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("notification_settings")
      .select("*")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (
      data ?? {
        user_id: context.userId,
        in_app_enabled: true,
        webhook_enabled: false,
        webhook_url: null,
        alert_severities: ["critical", "high"],
      }
    );
  });

export const saveNotificationSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => settingsInput.parse(i))
  .handler(async ({ data, context }) => {
    let webhook = data.webhook_url?.trim() || null;
    if (data.webhook_enabled) {
      if (!webhook) throw new Error("Webhook URL is required when webhook alerts are enabled.");
      if (!/^https:\/\//i.test(webhook)) throw new Error("Webhook URL must start with https://.");
      try {
        await assertPublicUrl(webhook);
      } catch (e: any) {
        throw new Error(
          `Webhook URL must point to a public host. ${e?.message ?? "Private, loopback, and metadata addresses are not allowed."}`,
        );
      }
    }
    const { error } = await context.supabase
      .from("notification_settings")
      .upsert(
        {
          user_id: context.userId,
          in_app_enabled: data.in_app_enabled,
          webhook_enabled: data.webhook_enabled,
          webhook_url: webhook,
          alert_severities: data.alert_severities,
        },
        { onConflict: "user_id" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });