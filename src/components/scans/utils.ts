
// Client-safe category inference for legacy stored findings that predate
// the v2 `category` field. Kept in sync with
// `categoryForTitle()` in `src/lib/engines/normalize.ts`.
import type { FindingCategory } from "./types";

export function categoryForTitle(title: string | undefined): FindingCategory {
  const t = String(title ?? "").toLowerCase();
  if (/exposed secret|api key|token|jwt.*privileged/.test(t)) return "secrets";
  if (/supabase|firebase|s3 bucket|storage bucket|readable by anon|rls/.test(t)) return "database";
  if (/open redirect|oauth|password reset|reflected|auth endpoint|admin/.test(t)) return "auth";
  if (/csp|clickjack|frame-ancestors|security header|referrer-policy|permissions-policy|x-content-type/.test(t)) return "headers";
  if (/cookie/.test(t)) return "cookies";
  if (/hsts|mixed content|https|tls|cert|redirect chain/.test(t)) return "transport";
  if (/cors/.test(t)) return "cors";
  if (/source map|\.env|\.git|backup|config file|directory listing/.test(t)) return "files";
  if (/sri|jquery|bootstrap|lodash|angular|pii|stack trace|server software|fingerprint/.test(t)) return "client";
  return "other";
}
import type { Finding } from "./types";

export function hostFromUrl(u: string): string {
  try { return new URL(u).host; } catch { return ""; }
}

export function exportCsv(scan: { id: string; url: string; results: any }) {
  const findings: Finding[] = Array.isArray(scan.results?.findings) ? scan.results.findings : [];
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["id", "severity", "title", "description", "evidence", "fix_prompt"];
  const rows = findings.map((f) =>
    [f.id, f.severity, f.title, f.description, f.evidence, f.fix_prompt].map(esc).join(","),
  );
  const csv = [header.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const host = hostFromUrl(scan.url) || "scan";
  const a = document.createElement("a");
  a.href = url;
  a.download = `vibesafely-${host}-${scan.id.slice(0, 8)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}