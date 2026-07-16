import { describe, it, expect } from "vitest";
import { extractPatchedCode } from "@/components/scans/FixSandbox";

describe("extractPatchedCode", () => {
  it("returns null for empty / undefined input", () => {
    expect(extractPatchedCode(undefined)).toBeNull();
    expect(extractPatchedCode("")).toBeNull();
  });

  it("returns null when there is no code block", () => {
    expect(extractPatchedCode("Just prose, no code here.")).toBeNull();
  });

  it("extracts a fenced ``` block", () => {
    const prompt = [
      "Add HSTS in your response headers:",
      "```ts",
      'res.headers.set("Strict-Transport-Security", "max-age=31536000");',
      "```",
      "Then redeploy.",
    ].join("\n");
    expect(extractPatchedCode(prompt)).toBe(
      'res.headers.set("Strict-Transport-Security", "max-age=31536000");',
    );
  });

  it("extracts a fenced block with no language tag", () => {
    const prompt = "Fix:\n```\nconst x = 1;\n```\n";
    expect(extractPatchedCode(prompt)).toBe("const x = 1;");
  });

  it("extracts an indented code block as fallback", () => {
    const prompt = [
      "Update the middleware:",
      "",
      "    export function middleware(req) {",
      '      return NextResponse.next();',
      "    }",
      "",
      "Ship it.",
    ].join("\n");
    const out = extractPatchedCode(prompt);
    expect(out).toContain("export function middleware");
    expect(out).toContain("return NextResponse.next();");
  });

  it("rejects trivially short blocks", () => {
    expect(extractPatchedCode("    x\n")).toBeNull();
  });
});