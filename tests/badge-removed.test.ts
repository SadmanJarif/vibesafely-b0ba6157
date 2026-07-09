import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The public trust-badge system (embed badge + BadgeBuilder + the
 * /api/public/badge/$scanId.svg route) was removed. This test locks that
 * decision in so nobody accidentally reintroduces the endpoint or a client
 * that points at it.
 *
 * We assert three things:
 *   1. No route file exists that would register /api/public/badge/*.
 *   2. The generated route tree has no entry for that path.
 *   3. No product source still references the badge URL or BadgeBuilder.
 *
 * At runtime, an unregistered TanStack server route responds 404 — this
 * static check is the equivalent guarantee without booting the server.
 */

const root = resolve(__dirname, "..");

function read(rel: string): string {
  return readFileSync(resolve(root, rel), "utf8");
}

describe("public badge endpoint is unavailable", () => {
  it("has no route file registering /api/public/badge/*", () => {
    const candidates = [
      "src/routes/api/public/badge.$scanId.ts",
      "src/routes/api/public/badge.$scanId.tsx",
      "src/routes/api/public/badge.ts",
      "src/routes/api/public/badge/$scanId.ts",
      "src/routes/api/public/badge/index.ts",
    ];
    for (const p of candidates) {
      expect(existsSync(resolve(root, p)), `unexpected route file: ${p}`).toBe(false);
    }
  });

  it("is absent from the generated route tree (unmatched → 404)", () => {
    const tree = read("src/routeTree.gen.ts");
    expect(tree).not.toMatch(/badge\.\$scanId/);
    expect(tree).not.toMatch(/\/api\/public\/badge/);
  });

  it("keeps BadgeBuilder deleted from the components tree", () => {
    expect(existsSync(resolve(root, "src/components/scans/BadgeBuilder.tsx"))).toBe(false);
  });

  it("has no product source pointing at /api/public/badge/* or BadgeBuilder", () => {
    // Walk src/ ourselves so we don't depend on ripgrep at test time.
    const { readdirSync, statSync } = require("node:fs") as typeof import("node:fs");
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = resolve(dir, entry);
        const st = statSync(full);
        if (st.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(ts|tsx|js|jsx)$/.test(entry)) continue;
        // The generated route tree is checked separately above.
        if (full.endsWith("routeTree.gen.ts")) continue;
        const body = readFileSync(full, "utf8");
        if (body.includes("/api/public/badge") || body.includes("BadgeBuilder")) {
          offenders.push(full.slice(root.length + 1));
        }
      }
    };
    walk(resolve(root, "src"));
    expect(offenders, `badge references still present: ${offenders.join(", ")}`).toEqual([]);
  });
});