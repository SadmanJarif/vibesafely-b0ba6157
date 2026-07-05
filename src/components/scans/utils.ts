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