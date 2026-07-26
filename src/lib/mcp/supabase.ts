import { createClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Build a Supabase client that acts as the OAuth-authorized user.
 * The bearer token comes from the verified MCP request context, so
 * RLS runs as that user — never the service role.
 */
export function supabaseForUser(ctx: ToolContext) {
  // Fall back to the build-inlined public values so self-hosted deploys
  // (e.g. Vercel) work even when only the VITE_* vars are configured.
  const url = process.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function notAuthenticated() {
  return {
    content: [{ type: "text" as const, text: "Not authenticated" }],
    isError: true as const,
  };
}