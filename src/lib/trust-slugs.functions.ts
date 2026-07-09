import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SlugSchema = z
  .string()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])?$/, "Slug must be lowercase letters, numbers, or dashes (3–64 chars).");

function hostFromUrl(u: string): string {
  try { return new URL(u).host; } catch { return u; }
}

/** List slugs owned by the caller. */
export const listMySlugs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("trust_slugs")
      .select("id, slug, host, created_at, updated_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** Claim or update a slug for (caller, host). RLS enforces Pro/admin. */
export const upsertSlug = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ scanId: z.string().uuid(), slug: SlugSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // Resolve the host from a scan the caller owns.
    const { data: scan, error: scanErr } = await context.supabase
      .from("scans")
      .select("id, url, user_id")
      .eq("id", data.scanId)
      .maybeSingle();
    if (scanErr) throw new Error(scanErr.message);
    if (!scan || scan.user_id !== context.userId) {
      throw new Error("Scan not found");
    }
    const host = hostFromUrl(scan.url);

    // Upsert on (user_id, host). RLS still requires Pro/admin for the
    // INSERT branch; UPDATE branch is gated to owner.
    const { data: existing } = await context.supabase
      .from("trust_slugs")
      .select("id")
      .eq("user_id", context.userId)
      .eq("host", host)
      .maybeSingle();

    if (existing) {
      const { error } = await context.supabase
        .from("trust_slugs")
        .update({ slug: data.slug })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
      return { id: existing.id, slug: data.slug, host };
    }
    const { data: inserted, error } = await context.supabase
      .from("trust_slugs")
      .insert({ user_id: context.userId, host, slug: data.slug })
      .select("id, slug, host")
      .single();
    if (error) {
      // Surface a friendly message for uniqueness + Pro-gate failures.
      if (/duplicate|unique/i.test(error.message)) {
        throw new Error("That slug is already taken.");
      }
      throw new Error(error.message);
    }
    return inserted;
  });

/** Delete one of the caller's slugs. */
export const deleteSlug = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("trust_slugs")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });