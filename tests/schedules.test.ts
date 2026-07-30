import { describe, it, expect } from "vitest";
import {
  riskLevelFrom,
  riskRank,
  nextRunAt,
  countsFromResults,
  changeSummary,
} from "@/lib/schedules.server";

describe("risk status", () => {
  it("escalates to the highest present severity", () => {
    expect(riskLevelFrom({ critical: 1, high: 4 }, 10)).toBe("critical");
    expect(riskLevelFrom({ high: 2 }, 50)).toBe("high");
    expect(riskLevelFrom({ medium: 1 }, 80)).toBe("medium");
    expect(riskLevelFrom({ low: 3 }, 90)).toBe("low");
    expect(riskLevelFrom({}, 95)).toBe("clear");
  });

  it("treats a very low score as medium risk even with no findings", () => {
    expect(riskLevelFrom({}, 40)).toBe("medium");
  });

  it("orders levels", () => {
    expect(riskRank("critical")).toBeGreaterThan(riskRank("medium"));
  });
});

describe("counts + cadence", () => {
  it("prefers summary_v2 counts, falls back to findings", () => {
    expect(countsFromResults({ summary_v2: { counts_by_severity: { high: 2 } } })).toEqual({ high: 2 });
    expect(countsFromResults({ findings: [{ severity: "HIGH" }, { severity: "high" }] })).toEqual({ high: 2 });
  });

  it("advances next_run_at by the cadence", () => {
    const from = new Date("2026-01-01T00:00:00.000Z");
    expect(nextRunAt("daily", from)).toBe("2026-01-02T00:00:00.000Z");
    expect(nextRunAt("weekly", from)).toBe("2026-01-08T00:00:00.000Z");
  });

  it("labels direction of change", () => {
    expect(changeSummary("a.com", "low", "critical", {}).direction).toBe("worsened");
    expect(changeSummary("a.com", "high", "clear", {}).direction).toBe("improved");
    expect(changeSummary("a.com", null, "clear", {}).direction).toBe("baseline");
  });
});
