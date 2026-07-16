// CRUD for named per-user scanner presets (plus shared/admin ones).
// Each preset stores the same shape the runner already consumes via
// coerceScannerConfig(), so a preset can be dropped in wherever a
// ScannerConfig is expected.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ScannerConfig } from "@/lib/scanner-config.server";

const engineFlag = z.boolean();
const configSchema = z.object({
  probe_depth: z.enum(["shallow", "normal", "deep"]),
  sensitivity: z.enum(["low", "medium", "high"]),
  enabled_engines: z.object({
    recon: engineFlag,
    transport: engineFlag,
    headers: engineFlag,
    "surface-crawl": engineFlag,
    secrets: engineFlag,
    baas: engineFlag,
    "auth-surface": engineFlag,
    api: engineFlag,
    "client-hygiene": engineFlag,
    "ai-ide": engineFlag,
    "ai-reviewer": engineFlag,
  }),
});

const upsertSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).nullable().optional(),
  config: configSchema,
  is_default: z.boolean().optional(),
});

export interface ScannerPresetRow {
  id: string;
  user_id: string | null;
  name: string;
  description: string | null;
  config: ScannerConfig;
  is_default: boolean;
  created_at: string;
  updated_at: string;
  shared: boolean;
}

// Listed: own presets + shared/global presets. RLS enforces this too, but
// we filter explicitly so the response shape is stable.
export const listMyScannerPresets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ScannerPresetRow[]> => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("scanner_presets")
      .select("id, user_id, name, description, config, is_default, created_at, updated_at")
      .or(`user_id.eq.${userId},user_id.is.null`)
      .order("is_default", { ascending: false })
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      description: row.description,
      config: row.config as unknown as ScannerConfig,
      is_default: row.is_default,
      created_at: row.created_at,
      updated_at: row.updated_at,
      shared: row.user_id === null,
    }));
  });

export const saveScannerPreset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => upsertSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const configJson = JSON.parse(JSON.stringify(data.config));

    // If this is being flagged default, clear the previous default for this
    // user so the unique index doesn't reject the write.
    if (data.is_default) {
      const { error: clearErr } = await supabase
        .from("scanner_presets")
        .update({ is_default: false })
        .eq("user_id", userId)
        .eq("is_default", true);
      if (clearErr) throw new Error(clearErr.message);
    }

    if (data.id) {
      const { data: row, error } = await supabase
        .from("scanner_presets")
        .update({
          name: data.name,
          description: data.description ?? null,
          config: configJson,
          is_default: data.is_default ?? false,
        })
        .eq("id", data.id)
        .eq("user_id", userId)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return { id: row.id };
    }

    const { data: row, error } = await supabase
      .from("scanner_presets")
      .insert({
        user_id: userId,
        name: data.name,
        description: data.description ?? null,
        config: configJson,
        is_default: data.is_default ?? false,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deleteScannerPreset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("scanner_presets")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
