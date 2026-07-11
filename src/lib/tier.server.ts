import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type Tier = Database["public"]["Tables"]["billing_tiers"]["Row"];

/**
 * Resolves the effective billing tier for a user without calling the
 * SECURITY DEFINER RPC (which is service-role-only). Uses whatever supabase
 * client the caller passes in — user-scoped or admin. Falls back to `free`.
 */
export async function getEffectiveTier(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<Tier> {
  const nowIso = new Date().toISOString();
  const { data: sub } = await supabase
    .from("user_subscriptions")
    .select("tier_slug, status, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();

  let slug = "free";
  if (
    sub &&
    (sub.status === "active" || sub.status === "trialing") &&
    (!sub.current_period_end || sub.current_period_end > nowIso)
  ) {
    slug = sub.tier_slug;
  }

  const { data: tier } = await supabase
    .from("billing_tiers")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (tier) return tier as Tier;

  const { data: freeTier } = await supabase
    .from("billing_tiers")
    .select("*")
    .eq("slug", "free")
    .single();
  return freeTier as Tier;
}

export type QuotaResult = {
  allowed: boolean;
  quota: number;
  used: number;
  remaining: number;
  grace_used: boolean;
  tier_slug: string;
  period_start: string;
  period_end: string;
};

/**
 * Atomically checks + consumes a scan against the user's monthly quota.
 * Hard block with one grace scan per period. Always uses the admin client
 * because the RPC is SECURITY DEFINER + service-role-only.
 */
export async function consumeScanQuota(userId: string): Promise<QuotaResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("consume_scan_quota", {
    _user_id: userId,
  });
  if (error) throw new Error(`Quota check failed: ${error.message}`);
  return data as unknown as QuotaResult;
}