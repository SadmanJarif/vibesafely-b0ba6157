import jsPDF from "jspdf";

/**
 * Client-side PDF export of the live score summary. Runs entirely in the
 * browser — no server round-trip, no additional data fetch. Reads only what
 * the scans.$id page already has on hand (the scan row + progress).
 */

type Sev = "critical" | "high" | "medium" | "low" | "info";

export type ExportScanInput = {
  id: string;
  url: string;
  tier: string | null;
  grade: "A" | "B" | "C" | "D" | "F" | null;
  score: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  countsBySeverity: Partial<Record<Sev, number>>;
  findingsCount: number;
  engines: Array<{
    name: string;
    status: "queued" | "running" | "done" | "failed";
    findings_count: number;
    started_at: string | null;
    ended_at: string | null;
  }>;
  enginesFailed: Array<{ engine: string; reason: string }>;
};

function fmtDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${s % 60}s`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const SEV_ORDER: Sev[] = ["critical", "high", "medium", "low", "info"];

export function exportScanSummaryPdf(input: ExportScanInput): void {
  const doc = buildScanSummaryPdf(input);
  doc.save(pdfFilename(input));
}

export function buildScanSummaryPdfBlobUrl(input: ExportScanInput): {
  url: string;
  filename: string;
  revoke: () => void;
} {
  const doc = buildScanSummaryPdf(input);
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  return { url, filename: pdfFilename(input), revoke: () => URL.revokeObjectURL(url) };
}

function pdfFilename(input: ExportScanInput): string {
  const safeHost = (() => {
    try {
      return new URL(input.url).host.replace(/[^a-z0-9.-]/gi, "_");
    } catch {
      return "scan";
    }
  })();
  return `vibesafely-${safeHost}-${input.id.slice(0, 8)}.pdf`;
}

function buildScanSummaryPdf(input: ExportScanInput): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  let y = margin;

  const hr = () => {
    doc.setDrawColor(200);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageW - margin, y);
    y += 14;
  };

  // ---- Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("VibeSafely · Scan Report", margin, y);
  y += 18;

  doc.setFont("courier", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(input.url, margin, y);
  y += 12;
  doc.text(
    `scan ${input.id.slice(0, 8)} · tier ${input.tier ?? "—"} · exported ${new Date().toLocaleString()}`,
    margin,
    y,
  );
  y += 16;
  doc.setTextColor(0);
  hr();

  // ---- Score / grade panel
  const durationMs =
    input.startedAt && input.finishedAt
      ? new Date(input.finishedAt).getTime() - new Date(input.startedAt).getTime()
      : 0;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Live score summary", margin, y);
  y += 14;

  // Big grade + score
  const grade = input.grade ?? "—";
  const score = typeof input.score === "number" ? String(input.score) : "—";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(48);
  doc.text(grade, margin, y + 32);
  doc.setFontSize(28);
  doc.text(`${score}`, margin + 60, y + 26);
  doc.setFont("courier", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text("/100", margin + 60 + doc.getTextWidth(score) + 4, y + 26);
  doc.setTextColor(0);

  // Meta rows on the right
  const metaX = margin + 220;
  doc.setFont("courier", "normal");
  doc.setFontSize(9);
  const metaRows: Array<[string, string]> = [
    ["started", fmtDate(input.startedAt)],
    ["finished", fmtDate(input.finishedAt)],
    ["duration", fmtDuration(durationMs)],
    ["findings", String(input.findingsCount)],
    ["engines", `${input.engines.length} total · ${input.enginesFailed.length} failed`],
  ];
  metaRows.forEach((row, i) => {
    const ry = y + 8 + i * 12;
    doc.setTextColor(120);
    doc.text(row[0], metaX, ry);
    doc.setTextColor(0);
    doc.text(row[1], metaX + 70, ry);
  });

  y += 60;
  hr();

  // ---- Severity breakdown
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Findings by severity", margin, y);
  y += 14;

  doc.setFont("courier", "normal");
  doc.setFontSize(10);
  const anySev = SEV_ORDER.some((s) => (input.countsBySeverity[s] ?? 0) > 0);
  if (!anySev) {
    doc.setTextColor(120);
    doc.text("no findings — clean posture", margin, y);
    doc.setTextColor(0);
    y += 14;
  } else {
    SEV_ORDER.forEach((s) => {
      const n = input.countsBySeverity[s] ?? 0;
      doc.setTextColor(120);
      doc.text(s.padEnd(10, " "), margin, y);
      doc.setTextColor(0);
      doc.text(String(n), margin + 80, y);
      // Bar
      const barX = margin + 120;
      const barW = 280;
      doc.setDrawColor(220, 220, 220);
      doc.setFillColor(240, 240, 240);
      doc.rect(barX, y - 8, barW, 8, "F");
      const max = Math.max(1, ...SEV_ORDER.map((k) => input.countsBySeverity[k] ?? 0));
      const w = (n / max) * barW;
      const [r, g, b] =
        s === "critical" ? [200, 40, 40]
        : s === "high" ? [230, 110, 40]
        : s === "medium" ? [200, 170, 40]
        : s === "low" ? [90, 130, 210]
        : [140, 140, 140];
      doc.setFillColor(r, g, b);
      doc.rect(barX, y - 8, w, 8, "F");
      y += 14;
    });
  }
  y += 6;
  hr();

  // ---- Engine contribution
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Engine contribution", margin, y);
  y += 14;

  doc.setFont("courier", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text("engine", margin, y);
  doc.text("status", margin + 200, y);
  doc.text("findings", margin + 280, y);
  doc.text("duration", margin + 360, y);
  doc.text("−pts", margin + 440, y);
  doc.setTextColor(0);
  y += 6;
  doc.setDrawColor(220);
  doc.line(margin, y, pageW - margin, y);
  y += 10;

  const rowH = 14;
  for (const e of input.engines) {
    if (y > pageH - margin - 40) {
      doc.addPage();
      y = margin;
    }
    const dur =
      e.started_at && e.ended_at
        ? new Date(e.ended_at).getTime() - new Date(e.started_at).getTime()
        : null;
    const deduction = (e.findings_count || 0) * 4 + (e.status === "failed" ? 2 : 0);
    doc.setTextColor(0);
    doc.text(e.name.slice(0, 28), margin, y);
    doc.setTextColor(e.status === "failed" ? 180 : e.status === "done" ? 60 : 120, 60, 60);
    doc.text(e.status, margin + 200, y);
    doc.setTextColor(0);
    doc.text(String(e.findings_count ?? 0), margin + 280, y);
    doc.text(dur == null ? "—" : `${Math.round(dur)}ms`, margin + 360, y);
    doc.setTextColor(deduction > 0 ? 180 : 100, deduction > 0 ? 60 : 140, 60);
    doc.text(deduction === 0 ? "0" : `-${deduction}`, margin + 440, y);
    doc.setTextColor(0);
    y += rowH;
  }

  if (input.enginesFailed.length) {
    y += 8;
    hr();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Engine failures", margin, y);
    y += 14;
    doc.setFont("courier", "normal");
    doc.setFontSize(9);
    for (const f of input.enginesFailed) {
      if (y > pageH - margin - 30) {
        doc.addPage();
        y = margin;
      }
      doc.setTextColor(180, 60, 60);
      doc.text(`! ${f.engine}`, margin, y);
      doc.setTextColor(80);
      const wrapped = doc.splitTextToSize(f.reason, pageW - margin * 2 - 80);
      doc.text(wrapped, margin + 80, y);
      y += Math.max(rowH, wrapped.length * 11);
    }
  }

  // ---- Footer
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont("courier", "normal");
    doc.setFontSize(8);
    doc.setTextColor(140);
    doc.text(
      `VibeSafely · exported summary · page ${i} of ${total}`,
      margin,
      pageH - 24,
    );
  }

  return doc;
}