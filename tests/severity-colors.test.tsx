// @vitest-environment jsdom
// Guards the single source of truth for severity/status colors
// (src/lib/severity-colors.ts). If the dashboard, scans list, or the scan
// details surfaces ever start rendering their own palette again, this fires.
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { render, cleanup } from "@testing-library/react";
import { SeverityPill } from "@/components/SeverityPill";
import { StatusDot } from "@/components/StatusDot";
import { ScoreDial } from "@/components/scans/ScoreDial";
import {
  GRADE_SEVERITY,
  SEVERITY_ORDER,
  SEVERITY_PILL,
  SEVERITY_TEXT,
  SEVERITY_VAR,
  STATUS_CHIP,
  STATUS_DOT,
  STATUS_LABEL,
  STATUS_VAR,
  accentForScan,
  toSeverityKey,
  toStatusKey,
} from "@/lib/severity-colors";

afterEach(() => cleanup());

const STATUSES = ["pending", "running", "complete", "error", "cancelled"] as const;

describe("severity/status token maps", () => {
  it("defines every severity in every map, using the matching --sev token", () => {
    for (const sev of SEVERITY_ORDER) {
      const token = `var(--sev-${sev})`;
      expect(SEVERITY_VAR[sev]).toBe(token);
      expect(SEVERITY_TEXT[sev]).toContain(`--sev-${sev}`);
      expect(SEVERITY_PILL[sev]).toContain(`--sev-${sev}`);
    }
  });

  it("defines every status in every map", () => {
    for (const st of STATUSES) {
      expect(STATUS_VAR[st]).toBeTruthy();
      expect(STATUS_CHIP[st]).toBeTruthy();
      expect(STATUS_DOT[st]).toBeTruthy();
      expect(STATUS_LABEL[st]).toBeTruthy();
    }
  });

  it("normalizes unknown / cased input deterministically", () => {
    expect(toSeverityKey("CRITICAL")).toBe("critical");
    expect(toSeverityKey("bogus")).toBe("info");
    expect(toSeverityKey(undefined)).toBe("info");
    expect(toStatusKey("ERROR")).toBe("error");
    expect(toStatusKey("bogus")).toBe("pending");
  });
});

describe("accentForScan (dashboard + scans list rail color)", () => {
  it("prefers status over severity for error and in-flight scans", () => {
    expect(accentForScan({ status: "error", severity_counts: { critical: 9 } })).toBe(STATUS_VAR.error);
    expect(accentForScan({ status: "running", severity_counts: { high: 3 } })).toBe(STATUS_VAR.running);
    expect(accentForScan({ status: "pending" })).toBe(STATUS_VAR.running);
  });

  it("uses the worst open severity's token for completed scans", () => {
    expect(accentForScan({ status: "complete", severity_counts: { critical: 1, high: 4 } })).toBe(SEVERITY_VAR.critical);
    expect(accentForScan({ status: "complete", severity_counts: { high: 1, medium: 2 } })).toBe(SEVERITY_VAR.high);
    expect(accentForScan({ status: "complete", severity_counts: { medium: 1, low: 2 } })).toBe(SEVERITY_VAR.medium);
    expect(accentForScan({ status: "complete", severity_counts: { low: 2 } })).toBe(SEVERITY_VAR.low);
    expect(accentForScan({ status: "complete", severity_counts: { info: 2 } })).toBe(SEVERITY_VAR.info);
  });

  it("is deterministic and index-independent for clean scans", () => {
    const scan = { status: "complete", severity_counts: { critical: 0 } };
    expect(accentForScan(scan)).toBe(STATUS_VAR.complete);
    expect(accentForScan(scan)).toBe(accentForScan({ ...scan }));
  });
});

describe("rendered surfaces match the shared maps", () => {
  it("SeverityPill renders the shared pill classes for every severity", () => {
    for (const sev of SEVERITY_ORDER) {
      cleanup();
      const { container } = render(<SeverityPill severity={sev} />);
      const cls = container.firstElementChild!.className;
      for (const token of SEVERITY_PILL[sev].split(" ")) {
        expect(cls, `${sev} pill missing ${token}`).toContain(token);
      }
    }
  });

  it("StatusDot renders the shared dot/label classes for every status", () => {
    for (const st of STATUSES) {
      cleanup();
      const { container } = render(<StatusDot status={st} />);
      const html = container.innerHTML;
      expect(html).toContain(STATUS_DOT[st].label);
      expect(html).toContain(STATUS_DOT[st].dot.split(" ")[0]);
    }
  });

  it("ScoreDial rings use the severity token mapped from the grade", () => {
    for (const grade of ["A", "B", "C", "D", "F"] as const) {
      cleanup();
      const { container } = render(<ScoreDial grade={grade} score={50} />);
      const expected = SEVERITY_VAR[GRADE_SEVERITY[grade]];
      expect(container.innerHTML, `grade ${grade}`).toContain(expected);
    }
  });
});

describe("no competing palettes in scan surfaces", () => {
  const FILES = [
    "src/routes/_authenticated/dashboard.tsx",
    "src/components/SeverityPill.tsx",
    "src/components/StatusDot.tsx",
    "src/components/scans/ScoreDial.tsx",
  ];

  it("defines severity/status colors only via the shared module", () => {
    for (const file of FILES) {
      const src = readFileSync(file, "utf8");
      expect(src, `${file} should import the shared color map`).toContain("@/lib/severity-colors");
      // No raw oklch()/hex palettes hand-rolled per surface.
      expect(src, `${file} hardcodes a raw color`).not.toMatch(/oklch\(|#[0-9a-fA-F]{6}\b/);
    }
  });
});
