import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "superadmin"])
    .limit(1);
  if (!data || data.length === 0) throw new Error("Forbidden: admin only");
}

async function logAudit(
  supabase: any,
  adminId: string,
  action: string,
  targetUserId: string | null,
  payload: Record<string, unknown>,
) {
  await supabase.from("admin_audit").insert({
    admin_id: adminId,
    action,
    target_user_id: targetUserId,
    payload,
  });
}

// ============ User detail ============
export const getUserDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ user_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const uid = data.user_id;

    const [profileR, subR, scansR, auditR, purchasesR, ipsR, redemptR, rolesR] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("user_id", uid).maybeSingle(),
        supabase
          .from("user_subscriptions")
          .select("*")
          .eq("user_id", uid)
          .maybeSingle(),
        supabase
          .from("scans")
          .select("id, url, type, status, grade, score, created_at, finished_at")
          .eq("user_id", uid)
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("scan_audit")
          .select("action, url, type, created_at")
          .eq("user_id", uid)
          .order("created_at", { ascending: false })
          .limit(500),
        supabase
          .from("purchases")
          .select("*")
          .eq("user_id", uid)
          .order("created_at", { ascending: false }),
        supabase
          .from("ip_events")
          .select("ip, country, region, city, ua, event_type, created_at")
          .eq("user_id", uid)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("coupon_redemptions")
          .select("id, coupon_id, order_id, amount_cents, redeemed_at")
          .eq("user_id", uid)
          .order("redeemed_at", { ascending: false }),
        supabase.from("user_roles").select("role").eq("user_id", uid),
      ]);

    const audit = auditR.data ?? [];
    const created = audit.filter((r: any) => r.action === "created");
    const deleted = audit.filter((r: any) => r.action === "deleted");
    const uniqueUrls = Array.from(new Set(created.map((r: any) => r.url)));

    const purchases = purchasesR.data ?? [];
    const lifetimeRevenue = purchases
      .filter((p: any) => p.status === "paid")
      .reduce((s: number, p: any) => s + (p.amount_cents ?? 0), 0);

    const primaryCountry =
      (ipsR.data ?? []).find((r: any) => r.country)?.country ?? null;

    return {
      profile: profileR.data,
      subscription: subR.data,
      roles: (rolesR.data ?? []).map((r: any) => r.role),
      stats: {
        lifetime_scans: created.length,
        deleted_scans: deleted.length,
        current_scans: scansR.data?.length ?? 0,
        unique_urls: uniqueUrls.length,
        lifetime_revenue_cents: lifetimeRevenue,
        primary_country: primaryCountry,
      },
      scans: scansR.data ?? [],
      scan_audit: audit,
      scanned_urls: uniqueUrls,
      purchases,
      ip_events: ipsR.data ?? [],
      coupon_redemptions: redemptR.data ?? [],
    };
  });

// ============ Plan change ============
export const setUserTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        user_id: z.string().uuid(),
        tier_slug: z.string().min(1).max(50),
        period_end: z.string().datetime().optional(),
        status: z.enum(["active", "trialing", "canceled", "past_due", "paused"]).default("active"),
        reason: z.string().max(500).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const nowIso = new Date().toISOString();
    const endIso =
      data.period_end ?? new Date(Date.now() + 31 * 864e5).toISOString();
    const { error } = await supabase.from("user_subscriptions").upsert({
      user_id: data.user_id,
      tier_slug: data.tier_slug,
      status: data.status,
      current_period_start: nowIso,
      current_period_end: endIso,
      cancel_at_period_end: false,
      grace_used_this_period: false,
    });
    if (error) throw new Error(error.message);
    await logAudit(supabase, userId, "set_user_tier", data.user_id, {
      tier_slug: data.tier_slug,
      period_end: endIso,
      status: data.status,
      reason: data.reason ?? null,
    });
    return { ok: true };
  });

// ============ IP blocks ============
export const listIpBlocks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data } = await supabase
      .from("ip_blocks")
      .select("*")
      .order("created_at", { ascending: false });
    return data ?? [];
  });

export const blockIp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        ip: z.string().min(2).max(64),
        reason: z.string().max(280).optional(),
        expires_at: z.string().datetime().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { error } = await supabase
      .from("ip_blocks")
      .upsert(
        {
          ip: data.ip,
          reason: data.reason ?? null,
          expires_at: data.expires_at ?? null,
          created_by: userId,
        },
        { onConflict: "ip" },
      );
    if (error) throw new Error(error.message);
    await logAudit(supabase, userId, "block_ip", null, { ip: data.ip });
    return { ok: true };
  });

export const unblockIp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ ip: z.string() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    await supabase.from("ip_blocks").delete().eq("ip", data.ip);
    await logAudit(supabase, userId, "unblock_ip", null, { ip: data.ip });
    return { ok: true };
  });

export const listIpEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data } = await supabase
      .from("ip_events")
      .select("id, user_id, ip, country, region, city, ua, event_type, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    return data ?? [];
  });

// ============ Coupons ============
export const listBlockedAttempts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data } = await supabase
      .from("blocked_attempts")
      .select("id, user_id, host, url, reason, source, ip, user_agent, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    return data ?? [];
  });

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 10; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export const listCoupons = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data } = await supabase
      .from("coupons")
      .select("*")
      .order("created_at", { ascending: false });
    const { data: redemptions } = await supabase
      .from("coupon_redemptions")
      .select("coupon_id");
    const counts = new Map<string, number>();
    (redemptions ?? []).forEach((r: any) => {
      counts.set(r.coupon_id, (counts.get(r.coupon_id) ?? 0) + 1);
    });
    return (data ?? []).map((c: any) => ({
      ...c,
      redemption_count: counts.get(c.id) ?? 0,
    }));
  });

export const createCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        code: z.string().min(3).max(40).optional(),
        description: z.string().max(280).optional(),
        discount_type: z.enum(["percent", "amount", "free_plan", "credits"]),
        discount_value: z.number().int().min(0).max(100000),
        applies_to_plan_slug: z.string().max(50).optional(),
        free_plan_days: z.number().int().min(1).max(3650).optional(),
        max_redemptions: z.number().int().min(1).max(1_000_000).optional(),
        max_per_user: z.number().int().min(1).max(1000).default(1),
        expires_at: z.string().datetime().optional(),
        assigned_user_id: z.string().uuid().optional(),
        active: z.boolean().default(true),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const code = (data.code ?? randomCode()).toUpperCase();
    const { error } = await supabase.from("coupons").insert({
      code,
      description: data.description ?? null,
      discount_type: data.discount_type,
      discount_value: data.discount_value,
      applies_to_plan_slug: data.applies_to_plan_slug ?? null,
      free_plan_days: data.free_plan_days ?? null,
      max_redemptions: data.max_redemptions ?? null,
      max_per_user: data.max_per_user,
      expires_at: data.expires_at ?? null,
      assigned_user_id: data.assigned_user_id ?? null,
      active: data.active,
      created_by: userId,
    });
    if (error) throw new Error(error.message);
    await logAudit(supabase, userId, "create_coupon", data.assigned_user_id ?? null, { code });
    return { ok: true, code };
  });

export const setCouponActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ id: z.string().uuid(), active: z.boolean() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { error } = await supabase
      .from("coupons")
      .update({ active: data.active })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    await supabase.from("coupons").delete().eq("id", data.id);
    return { ok: true };
  });

// ============ Revenue ============
export const revenueOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const [{ data: mrrRow }, { data: dailyRows }, { data: subs }, { count: paidCount }] =
      await Promise.all([
        supabase.from("admin_mrr_v").select("*").maybeSingle(),
        supabase.from("admin_revenue_daily_v").select("*").limit(90),
        supabase
          .from("user_subscriptions")
          .select("tier_slug, status, current_period_end"),
        supabase.from("purchases").select("id", { count: "exact", head: true }).eq("status", "paid"),
      ]);

    const mrr = Number(mrrRow?.mrr_cents ?? 0);
    const activeSubs = Number(mrrRow?.active_subs ?? 0);
    const arr = mrr * 12;
    const now = Date.now();
    const revenue30d = (dailyRows ?? [])
      .filter((r: any) => new Date(r.day).getTime() > now - 30 * 864e5)
      .reduce((s: number, r: any) => s + Number(r.revenue_cents), 0);
    const revenueYtd = (dailyRows ?? [])
      .filter((r: any) => new Date(r.day).getFullYear() === new Date().getFullYear())
      .reduce((s: number, r: any) => s + Number(r.revenue_cents), 0);
    const arpu = activeSubs > 0 ? Math.round(mrr / activeSubs) : 0;

    return {
      mrr_cents: mrr,
      arr_cents: arr,
      active_subs: activeSubs,
      revenue_30d_cents: revenue30d,
      revenue_ytd_cents: revenueYtd,
      arpu_cents: arpu,
      total_orders: paidCount ?? 0,
      daily: dailyRows ?? [],
      subs_by_tier: countBy(subs ?? [], (s: any) => s.tier_slug),
    };
  });

function countBy<T>(arr: T[], key: (x: T) => string) {
  const m: Record<string, number> = {};
  for (const x of arr) {
    const k = key(x);
    m[k] = (m[k] ?? 0) + 1;
  }
  return m;
}

// ============ Purchases ============
export const listPurchases = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data } = await supabase
      .from("purchases")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    return data ?? [];
  });

// ============ Subscriptions ============
export const listSubscriptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data } = await supabase
      .from("user_subscriptions")
      .select("*")
      .order("current_period_end", { ascending: false, nullsFirst: false });
    return data ?? [];
  });

// ============ Audit ============
export const listAdminAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data } = await supabase
      .from("admin_audit")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    return data ?? [];
  });

// ============ IP logger (called from client on session start) ============
async function captureIpEvent(
  supabase: any,
  userId: string,
  eventType: "login" | "signup" | "session" | "scan" | "purchase",
  extraMeta: Record<string, unknown> = {},
) {
  let ip = "";
  let ua = "";
  let geo: any = {};
  try {
    ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for")?.split(",")[0].trim() ??
      getRequestHeader("x-real-ip") ??
      "";
    ua = getRequestHeader("user-agent") ?? "";
  } catch {
    /* noop */
  }
  if (ip && !ip.startsWith("127.") && !ip.startsWith("::1")) {
    try {
      const r = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`);
      if (r.ok) geo = await r.json();
    } catch {
      /* noop */
    }
  }
  // ip_events is an admin-read audit log with no INSERT policy for app roles,
  // so writes must go through the service-role client or they fail silently.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("ip_events").insert({
    user_id: userId,
    ip: ip || "unknown",
    country: geo.country_name ?? null,
    region: geo.region ?? null,
    city: geo.city ?? null,
    ua,
    event_type: eventType,
    meta: {
      org: geo.org,
      timezone: geo.timezone,
      country_code: geo.country ?? geo.country_code ?? null,
      ...extraMeta,
    },
  });
}

export const logSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await captureIpEvent(context.supabase, context.userId, "session");
    return { ok: true };
  });

export const logAuthEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        event: z.enum(["login", "signup"]),
        provider: z.string().max(40).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await captureIpEvent(context.supabase, context.userId, data.event, {
      provider: data.provider ?? "email",
    });
    return { ok: true };
  });