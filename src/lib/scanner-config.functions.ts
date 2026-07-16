// createServerFn wrappers for reading/writing the global scanner config
// stored in the `app_settings` key/value table under key `scanner_config`.
// Read is admin-only (same as the rest of app_settings).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  coerceScannerConfig,
  DEFAULT_SCANNER_CONFIG,
  type ScannerConfig,
} from "@/lib/scanner-config.server";

const SETTING_KEY = "scanner_config";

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

export const getScannerConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ScannerConfig> => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", SETTING_KEY)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return coerceScannerConfig(data?.value ?? null);
  });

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

export const setScannerConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => configSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { error } = await supabase
      .from("app_settings")
      .upsert({
        key: SETTING_KEY,
        value: JSON.parse(JSON.stringify(data)),
        updated_by: userId,
      });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const resetScannerConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    const { error } = await supabase
      .from("app_settings")
      .upsert({
        key: SETTING_KEY,
        value: JSON.parse(JSON.stringify(DEFAULT_SCANNER_CONFIG)),
        updated_by: userId,
      });
    if (error) throw new Error(error.message);
    return { ok: true, config: DEFAULT_SCANNER_CONFIG };
  });
