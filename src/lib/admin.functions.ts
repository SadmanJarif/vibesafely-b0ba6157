import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "superadmin"])
    .limit(1);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error("Forbidden: admin only");
}

export const listAllScans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data, error } = await supabase
      .from("scans")
      .select("id, user_id, url, type, status, created_at, finished_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data;
  });

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);

    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("user_id, email, display_name, banned, credits, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);

    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("user_id, role");

    const rolesByUser = new Map<string, string[]>();
    (rolesData ?? []).forEach((r: { user_id: string; role: string }) => {
      const cur = rolesByUser.get(r.user_id) ?? [];
      cur.push(r.role);
      rolesByUser.set(r.user_id, cur);
    });

    return profiles.map((p) => ({ ...p, roles: rolesByUser.get(p.user_id) ?? [] }));
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        role: z.enum(["user", "admin", "superadmin"]),
        action: z.enum(["grant", "revoke"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    if (data.action === "grant") {
      const { error } = await supabase
        .from("user_roles")
        .upsert({ user_id: data.user_id, role: data.role });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("role", data.role);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const setUserBanned = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        banned: z.boolean(),
        reason: z.string().max(500).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { error } = await supabase
      .from("profiles")
      .update({ banned: data.banned })
      .eq("user_id", data.user_id);
    if (error) throw new Error(error.message);
    await supabase.from("admin_audit").insert({
      admin_id: userId,
      action: data.banned ? "ban_user" : "unban_user",
      target_user_id: data.user_id,
      payload: { reason: data.reason ?? null },
    });
    return { ok: true };
  });

export const giftCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        amount: z.number().int().min(-10000).max(10000).refine((n) => n !== 0, "Amount must be non-zero"),
        note: z.string().max(280).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);

    const { data: profile, error: readErr } = await supabase
      .from("profiles")
      .select("credits")
      .eq("user_id", data.user_id)
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);
    if (!profile) throw new Error("User not found");

    const nextBalance = Math.max(0, (profile.credits ?? 0) + data.amount);

    const { error: updErr } = await supabase
      .from("profiles")
      .update({ credits: nextBalance })
      .eq("user_id", data.user_id);
    if (updErr) throw new Error(updErr.message);

    const { error: logErr } = await supabase.from("credit_grants").insert({
      user_id: data.user_id,
      granted_by: userId,
      amount: data.amount,
      note: data.note ?? null,
    });
    if (logErr) throw new Error(logErr.message);

    return { ok: true, balance: nextBalance };
  });

export const upsertPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid().optional(),
        slug: z.string().min(2).max(50),
        name: z.string().min(2).max(100),
        description: z.string().max(500).optional(),
        price_cents: z.number().int().min(0),
        interval: z.enum(["free", "once", "month"]),
        features: z.array(z.string()).max(20),
        active: z.boolean(),
        sort_order: z.number().int().min(0).max(999),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const payload = { ...data, features: data.features as unknown };
    const { error } = await supabase
      .from("plans")
      .upsert(payload as any, { onConflict: "slug" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listAppSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data, error } = await supabase
      .from("app_settings")
      .select("key, value, updated_at")
      .order("key");
    if (error) throw new Error(error.message);
    return data;
  });

export const setAppSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ key: z.string().min(1).max(80), value: z.any() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { error } = await supabase
      .from("app_settings")
      .upsert({ key: data.key, value: data.value, updated_by: userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const [{ count: users }, { count: scans }, { count: pending }] = await Promise.all([
      supabase.from("profiles").select("user_id", { count: "exact", head: true }),
      supabase.from("scans").select("id", { count: "exact", head: true }),
      supabase
        .from("scans")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "running"]),
    ]);
    return { users: users ?? 0, scans: scans ?? 0, pending: pending ?? 0 };
  });

export const retryScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data: row, error } = await supabase
      .from("scans")
      .select("id, url, type")
      .eq("id", data.id)
      .maybeSingle();
    if (error || !row) throw new Error(error?.message ?? "Scan not found");
    const now = new Date().toISOString();
    await supabase
      .from("scans")
      .update({
        status: "running",
        started_at: now,
        error: null,
        results: {
          summary: {
            progress: "relaunching scanner",
            probe_count: 0,
            ran_at: now,
          },
        },
        finished_at: null,
      })
      .eq("id", data.id);
    const { runScanJob } = await import("@/lib/scan-runner.server");
    const { waitUntilBackground } = await import("@/lib/wait-until");
    const job = runScanJob(row.id, row.url, row.type as "starter" | "deep" | "continuous");
    const scheduled = waitUntilBackground(job, `admin-rescan:${row.id}`);
    if (!scheduled) await job;
    return { ok: true };
  });

export const adminCancelScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { error } = await supabase
      .from("scans")
      .update({ status: "cancelled", finished_at: new Date().toISOString(), next_run_at: null })
      .eq("id", data.id)
      .in("status", ["pending", "running", "complete", "error"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });