import { describe, it, expect } from "vitest";
import { parseCspReport } from "@/lib/csp-report-parse";

describe("parseCspReport", () => {
  it("parses a legacy report-uri payload", () => {
    const legacy = {
      "csp-report": {
        "document-uri": "https://vibesafely.xyz/",
        referrer: "",
        "violated-directive": "script-src",
        "effective-directive": "script-src",
        "blocked-uri": "https://evil.example/x.js",
        "source-file": "https://vibesafely.xyz/index.html",
        "line-number": 42,
        "column-number": 7,
        disposition: "enforce",
        "status-code": 200,
      },
    };
    const row = parseCspReport(legacy, "UA/1.0", "abcd1234");
    expect(row).not.toBeNull();
    expect(row!.violated_directive).toBe("script-src");
    expect(row!.blocked_uri).toBe("https://evil.example/x.js");
    expect(row!.line_number).toBe(42);
    expect(row!.user_agent).toBe("UA/1.0");
    expect(row!.ip_hash).toBe("abcd1234");
  });

  it("parses the client shape emitted by installCspReporter", () => {
    const row = parseCspReport(
      {
        documentURI: "https://vibesafely.xyz/scan",
        violatedDirective: "img-src",
        blockedURI: "data:image/gif;base64,AAA",
        lineNumber: 1,
        columnNumber: 1,
        sample: "small snippet",
      },
      null,
      null,
    );
    expect(row).not.toBeNull();
    expect(row!.violated_directive).toBe("img-src");
    expect(row!.blocked_uri).toBe("data:image/gif;base64,AAA");
    expect(row!.script_sample).toBe("small snippet");
    expect(row!.user_agent).toBeNull();
  });

  it("rejects garbage payloads", () => {
    expect(parseCspReport("nope", null, null)).toBeNull();
    expect(parseCspReport({ foo: "bar" }, null, null)).toBeNull();
    expect(parseCspReport(null, null, null)).toBeNull();
  });

  it("enforces string length caps on the client shape", () => {
    const tooLong = "x".repeat(3000);
    const row = parseCspReport({ documentURI: tooLong }, null, null);
    // Oversized value falls through to legacy (fails) and then client (fails).
    expect(row).toBeNull();
  });
});