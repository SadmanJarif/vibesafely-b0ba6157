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

export const listSecurityAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data, error } = await supabase
      .from("security_fix_audit")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const recordSecurityFix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        finding_key: z.string().min(1).max(200),
        scanner_name: z.string().max(120).optional(),
        title: z.string().max(300).optional(),
        severity: z.string().max(32).optional(),
        action: z.enum(["fixed", "ignored"]).default("fixed"),
        summary: z.string().max(2000).optional(),
        changes: z.record(z.string(), z.any()).optional(),
        scan_id: z.string().uuid().optional(),
        host: z.string().max(255).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    await assertAdmin(supabase, userId);
    const email = (claims as any)?.email ?? null;
    const { data: row, error } = await supabase
      .from("security_fix_audit")
      .insert({
        admin_user_id: userId,
        admin_email: email,
        finding_key: data.finding_key,
        scanner_name: data.scanner_name ?? null,
        title: data.title ?? null,
        severity: data.severity ?? null,
        action: data.action,
        summary: data.summary ?? null,
        changes: data.changes ?? {},
        scan_id: data.scan_id ?? null,
        host: data.host ?? null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });