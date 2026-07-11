import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

export const listApiKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("api_keys")
      .select("id, name, prefix, created_at, last_used_at, revoked_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as ApiKeyRow[];
  });

export const createApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ name: z.string().trim().min(1).max(80) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Tier-based cap on active API keys.
    const { getEffectiveTier } = await import("@/lib/tier.server");
    const tier = await getEffectiveTier(supabase, userId);
    const maxKeys = tier.max_api_keys ?? 0;
    const { count } = await supabase
      .from("api_keys")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("revoked_at", null);
    if ((count ?? 0) >= maxKeys) {
      throw new Error(
        `Your ${tier.name} plan allows ${maxKeys} API key${maxKeys === 1 ? "" : "s"}. Upgrade on /billing or revoke one to create another.`,
      );
    }

    const { mintApiToken, sha256Hex } = await import("@/lib/api-auth.server");
    const { token, prefix } = mintApiToken();
    const hash = await sha256Hex(token);

    const { data: row, error } = await supabase
      .from("api_keys")
      .insert({ user_id: userId, name: data.name, prefix, hash })
      .select("id, name, prefix, created_at, last_used_at, revoked_at")
      .single();
    if (error) throw new Error(error.message);

    // The raw token is returned exactly once and NEVER stored.
    return { key: row as ApiKeyRow, token };
  });

export const revokeApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", userId)
      .is("revoked_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });