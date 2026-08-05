import { categoryForTitle } from "@/components/scans/utils";
import type { Finding, FindingCategory } from "@/components/scans/types";

/**
 * Generates a clean, typeset PDF report with jsPDF — this is a real
 * document (vector text, selectable, searchable), not a screenshot of the
 * app. Layout: cover block, posture score, per-area summary, then every
 * finding with a plain-English explanation.
 */

type AreaKey = "security" | "seo" | "aeo" | "accessibility" | "performance" | "privacy";

const AREA_OF: Record<FindingCategory, AreaKey> = {
  secrets: "security", database: "security", auth: "security", headers: "security",
  files: "security", transport: "security", cors: "security", cookies: "security",
  client: "security", other: "security",
  seo: "seo", aeo: "aeo", accessibility: "accessibility",
  performance: "performance", privacy: "privacy",
};

const AREA_LABEL: Record<AreaKey, string> = {
  security: "Security",
  seo: "SEO",
  aeo: "AI answer engines",
  accessibility: "Accessibility",
  performance: "Performance",
  privacy: "Privacy",
};

const AREA_WHY: Record<AreaKey, string> = {
  security: "Issues an attacker could use today to read your data or take over accounts.",
  seo: "If search engines can't understand the page, it won't rank — you lose free traffic.",
  aeo: "Structured data and content signals that ChatGPT, Perplexity and AI Overviews read.",
  accessibility: "Real users get locked out, and it is a legal risk in many markets.",
  performance: "Every extra second of load time costs conversions and search ranking.",
  privacy: "Sending user data to unexpected third parties breaks trust and privacy law.",
};

const SEV_WEIGHT: Record<string, number> = { critical: 25, high: 15, medium: 7, low: 3, info: 1 };
const SEV_ORDER = ["critical", "high", "medium", "low", "info"];
const SEV_RGB: Record<string, [number, number, number]> = {
  critical: [220, 60, 60],
  high: [230, 130, 40],
  medium: [186, 138, 16],
  low: [90, 160, 220],
  info: [130, 140, 150],
};

const INK: [number, number, number] = [24, 26, 30];
const MUTED: [number, number, number] = [110, 116, 126];
const RULE: [number, number, number] = [220, 223, 228];
const ACCENT: [number, number, number] = [32, 160, 110];

function plainWhy(f: Finding): string {
  const d = (f.description ?? "").trim();
  if (d) return d;
  const sev = String(f.severity ?? "info");
  return sev === "critical" || sev === "high"
    ? "Exploitable as-is — fix this before anything else."
    : "Low risk today, but it weakens your overall posture and is cheap to fix.";
}

function hostOf(url: string): string {
  try { return new URL(url).host; } catch { return url; }
}

export async function exportScanPdf(scan: {
  id: string;
  url: string;
  type?: string;
  created_at?: string;
  results: any;
  score?: number | null;
  grade?: string | null;
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const M = 48;
  const W = PW - M * 2;
  let y = M;

  const raw: Finding[] = Array.isArray(scan.results?.findings_v2) && scan.results.findings_v2.length
    ? scan.results.findings_v2
    : Array.isArray(scan.results?.findings)
      ? scan.results.findings
      : [];

  const findings = raw.map((f) => ({
    ...f,
    category: (f.category ?? categoryForTitle(f.title)) as FindingCategory,
  }));

  const byArea = new Map<AreaKey, Finding[]>();
  for (const f of findings) {
    const a = AREA_OF[(f.category ?? "other") as FindingCategory] ?? "security";
    byArea.set(a, [...(byArea.get(a) ?? []), f]);
  }
  const areas = (Object.keys(AREA_LABEL) as AreaKey[]).map((key) => {
    const list = (byArea.get(key) ?? []).slice().sort(
      (a, b) => SEV_ORDER.indexOf(String(a.severity ?? "info")) - SEV_ORDER.indexOf(String(b.severity ?? "info")),
    );
    const lost = list.reduce((n, f) => n + (SEV_WEIGHT[String(f.severity ?? "info")] ?? 1), 0);
    return { key, list, score: Math.max(0, 100 - lost) };
  });

  function ensure(space: number) {
    if (y + space <= PH - M) return;
    doc.addPage();
    y = M;
  }
  function setColor(c: [number, number, number]) { doc.setTextColor(c[0], c[1], c[2]); }
  function rule() {
    doc.setDrawColor(RULE[0], RULE[1], RULE[2]);
    doc.setLineWidth(0.7);
    doc.line(M, y, M + W, y);
    y += 16;
  }
  function text(str: string, opts: { size?: number; style?: "normal" | "bold"; color?: [number, number, number]; x?: number; width?: number; lead?: number }) {
    const size = opts.size ?? 10;
    doc.setFont("helvetica", opts.style ?? "normal");
    doc.setFontSize(size);
    setColor(opts.color ?? INK);
    const lines = doc.splitTextToSize(str, opts.width ?? W) as string[];
    const lead = opts.lead ?? size * 1.35;
    for (const line of lines) {
      ensure(lead);
      doc.text(line, opts.x ?? M, y + size * 0.85);
      y += lead;
    }
  }

  // ---- Header -------------------------------------------------------
  doc.setFillColor(16, 18, 22);
  doc.rect(0, 0, PW, 92, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.text("// VIBESAFELY", M, 36);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19);
  doc.setTextColor(255, 255, 255);
  doc.text(doc.splitTextToSize(hostOf(scan.url), W - 120)[0], M, 62);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(165, 172, 182);
  doc.text(
    `${(scan.type ?? "scan").toUpperCase()} SCAN · ${new Date(scan.created_at ?? Date.now()).toLocaleString()} · REF ${String(scan.id).slice(0, 8)}`,
    M, 79,
  );

  if (typeof scan.score === "number") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(30);
    doc.setTextColor(255, 255, 255);
    const label = scan.grade ? `${scan.grade}` : `${scan.score}`;
    doc.text(label, PW - M, 58, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(165, 172, 182);
    doc.text(`${scan.score}/100`, PW - M, 74, { align: "right" });
  }

  y = 92 + 28;

  // ---- Summary ------------------------------------------------------
  text("Summary", { size: 13, style: "bold" });
  y += 2;
  const worst = areas.filter((a) => a.list.length > 0).sort((a, b) => a.score - b.score)[0];
  const summary = findings.length === 0
    ? "Every check passed. No security, SEO, accessibility, performance or privacy problems were detected on this scan."
    : `We found ${findings.length} issue${findings.length === 1 ? "" : "s"}${typeof scan.score === "number" ? ` and scored the site ${scan.score}/100${scan.grade ? ` (${scan.grade})` : ""}` : ""}.` +
      (worst ? ` The weakest area is ${AREA_LABEL[worst.key]} — ${AREA_WHY[worst.key].toLowerCase()}` : "");
  text(summary, { size: 10, color: MUTED, lead: 14 });
  y += 10;
  rule();

  // ---- Area scoreboard ----------------------------------------------
  text("Area breakdown", { size: 13, style: "bold" });
  y += 6;
  for (const a of areas) {
    ensure(34);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    setColor(INK);
    doc.text(AREA_LABEL[a.key], M, y + 8);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    setColor(MUTED);
    doc.text(
      a.list.length === 0 ? "clear" : `${a.list.length} issue${a.list.length === 1 ? "" : "s"} · ${a.score}/100`,
      M + W, y + 8, { align: "right" },
    );
    const barY = y + 14;
    doc.setFillColor(232, 235, 239);
    doc.rect(M, barY, W, 4, "F");
    const c: [number, number, number] = a.list.length === 0
      ? ACCENT
      : a.score >= 70 ? [186, 138, 16] : a.score >= 40 ? [230, 130, 40] : [220, 60, 60];
    doc.setFillColor(c[0], c[1], c[2]);
    doc.rect(M, barY, Math.max(2, (W * a.score) / 100), 4, "F");
    y = barY + 16;
  }
  y += 6;
  rule();

  // ---- Findings by area ----------------------------------------------
  for (const a of areas) {
    if (a.list.length === 0) continue;
    ensure(70);
    text(AREA_LABEL[a.key], { size: 12, style: "bold" });
    text(AREA_WHY[a.key], { size: 9, color: MUTED, lead: 12 });
    y += 8;

    a.list.forEach((f, i) => {
      ensure(56);
      const sev = String(f.severity ?? "info");
      const rgb = SEV_RGB[sev] ?? SEV_RGB.info;
      const top = y;

      // severity chip
      doc.setFillColor(rgb[0], rgb[1], rgb[2]);
      doc.roundedRect(M, y, 46, 12, 2, 2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.8);
      doc.setTextColor(255, 255, 255);
      doc.text(sev.toUpperCase(), M + 23, y + 8.2, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      setColor(INK);
      const titleLines = doc.splitTextToSize(`${i + 1}. ${f.title ?? "Untitled finding"}`, W - 58) as string[];
      let ty = y;
      for (const line of titleLines) {
        doc.text(line, M + 56, ty + 9);
        ty += 13;
      }
      y = Math.max(ty, y + 14) + 2;

      text(plainWhy(f), { size: 9.2, color: MUTED, x: M + 56, width: W - 56, lead: 12.5 });
      if (f.location) {
        text(String(f.location).slice(0, 220), { size: 8, color: [140, 146, 156], x: M + 56, width: W - 56, lead: 10.5 });
      }
      const fix = f.fix_prompts?.plain ?? f.fix_prompt;
      if (fix) {
        text(`Fix: ${String(fix).slice(0, 400)}`, { size: 8.6, color: [60, 120, 95], x: M + 56, width: W - 56, lead: 11.5 });
      }

      // left rail
      doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
      doc.setLineWidth(1.6);
      doc.line(M + 48, top, M + 48, Math.min(y, PH - M));
      y += 12;
    });
    y += 4;
    ensure(24);
    rule();
  }

  // ---- Footer on every page ------------------------------------------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(150, 156, 166);
    doc.text(`VibeSafely report · ${hostOf(scan.url)}`, M, PH - 24);
    doc.text(`${p} / ${pages}`, PW - M, PH - 24, { align: "right" });
  }

  if((globalThis as any).__PDFQA){ const fs2=await import("node:fs"); fs2.writeFileSync("/tmp/pdfqa/out.pdf", Buffer.from(doc.output("arraybuffer") as ArrayBuffer)); return; }
  doc.save(`vibesafely-${hostOf(scan.url) || "scan"}-${String(scan.id).slice(0, 8)}.pdf`);
}
