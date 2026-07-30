// Component-side finding shape. Mirrors the v2 `StandardFinding` contract
// (see src/lib/engines/types.ts) but keeps everything optional so we can
// consume older, pre-v2 stored scans without a re-scan. The report UI
// normalizes to this shape at the boundary via `toStandardFinding()`.
export type FindingCategory =
  | "secrets"
  | "database"
  | "auth"
  | "headers"
  | "files"
  | "transport"
  | "cors"
  | "cookies"
  | "client"
  | "seo"
  | "aeo"
  | "accessibility"
  | "performance"
  | "privacy"
  | "other";

export type Finding = {
  id?: string;
  scan_id?: string;
  title: string;
  severity?: "low" | "medium" | "high" | "critical" | string;
  category?: FindingCategory;
  location?: string;
  description?: string;
  evidence?: string;
  fix_prompt?: string;
  fix_prompts?: {
    lovable?: string;
    cursor?: string;
    bolt?: string;
    plain?: string;
    guessed_path?: string;
  };
  status?: "open" | "resolved" | "ignored" | "false_positive";
  first_seen?: string;
  last_seen?: string;
};

export type OverrideRow = {
  finding_key: string;
  state: "ignored" | "false_positive" | "resolved";
  reason: string | null;
  title: string | null;
  updated_at: string;
};