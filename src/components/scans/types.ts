export type Finding = {
  id?: string;
  title: string;
  severity?: "low" | "medium" | "high" | "critical" | string;
  description?: string;
  evidence?: string;
  fix_prompt?: string;
};

export type OverrideRow = {
  finding_key: string;
  state: "ignored" | "false_positive" | "resolved";
  reason: string | null;
  title: string | null;
  updated_at: string;
};