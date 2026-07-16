import { describe, it, expect, beforeEach, vi } from "vitest";
import { runStarterScan, runDeepScan, findingKey } from "@/lib/scanner.server";
import { vulnerableSite, secureSite, deepBadSite, deepBundleLeakSite, FIXTURE_SECRETS, type FixtureMap } from "./fixtures";

// ── fetch mock ──────────────────────────────────────────────────────────────
// We replace global fetch with a deterministic lookup against a fixture map.
// Unknown URLs return 404 — exercises "not found" paths the scanner relies on
// (security.txt missing, admin probes, etc.) without ever hitting the network.

function installFetchMock(map: FixtureMap) {
  const handler = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    // Open-redirect probe handling: respect ?next=, etc. for the open-redirect test.
    const u = new URL(rawUrl);
    const cleanKey = `${u.origin}${u.pathname}`;
    const fx = map[rawUrl] ?? map[cleanKey];
    if (!fx) {
      return new Response("not found", { status: 404, headers: { "content-type": "text/plain" } });
    }
    // Special case: open redirect — if this URL has any of next/redirect/return/url, emit a 302
    if (cleanKey === "https://openredir.test/" && (init?.redirect === "manual")) {
      for (const p of ["next", "redirect", "return", "url"]) {
        if (u.searchParams.has(p)) {
          return new Response(null, { status: 302, headers: { location: u.searchParams.get(p)! } });
        }
      }
    }
    return new Response(fx.body ?? "", {
      status: fx.status ?? 200,
      headers: fx.headers ?? { "content-type": "text/html" },
    });
  });
  globalThis.fetch = handler as unknown as typeof fetch;
  return handler;
}

beforeEach(() => {
  // Lovable AI is not available in tests — disable fix-prompt generation path.
  delete process.env.LOVABLE_API_KEY;
});

// ── findingKey ──────────────────────────────────────────────────────────────

describe("findingKey", () => {
  it("is deterministic for the same title+evidence", () => {
    expect(findingKey("Exposed secret", "sk_live_xxx")).toBe(findingKey("Exposed secret", "sk_live_xxx"));
  });
  it("differs when evidence differs", () => {
    expect(findingKey("Exposed secret", "a")).not.toBe(findingKey("Exposed secret", "b"));
  });
});

// ── Starter: vulnerable site ────────────────────────────────────────────────

describe("runStarterScan against a vulnerable fixture", () => {
  it("flags HTTP, missing headers, leaked secrets, and exposed /.env", async () => {
    installFetchMock(vulnerableSite);
    const { findings, diag } = await runStarterScan("http://vuln.test/");
    const titles = findings.map((f) => f.title);

    expect(titles).toContain("Site served over plain HTTP");
    expect(titles.some((t) => t.startsWith("Missing") && t.includes("security header"))).toBe(true);
    expect(titles).toContain("Server software version disclosed");
    expect(titles).toContain("Publicly accessible /.env");
    expect(titles).toContain("Admin path hinted in robots.txt");
    // Secrets — the privileged JWT must be flagged
    expect(titles).toContain("Exposed secret: Stripe live secret");
    expect(titles).toContain("Exposed secret: GitHub personal token");
    expect(titles).toContain("Exposed secret: JWT (privileged role)");
    // And evidence is the service_role JWT, not the anon one
    const jwtFinding = findings.find((f) => f.title === "Exposed secret: JWT (privileged role)")!;
    expect(jwtFinding.evidence).toContain(FIXTURE_SECRETS.SERVICE_ROLE_JWT.slice(0, 40));
    // Diagnostics array must always exist
    expect(Array.isArray(diag)).toBe(true);
  });

  it("dedupes the same finding across multiple sources", async () => {
    installFetchMock({
      ...vulnerableSite,
      // Second script with the same Stripe key — must not double-fire
      "http://vuln.test/dup.js": { status: 200, body: "sk_live_AAAAAAAAAAAAAAAAAAAAAAAA" },
    });
    const { findings } = await runStarterScan("http://vuln.test/");
    const stripeHits = findings.filter((f) => f.title === "Exposed secret: Stripe live secret");
    expect(stripeHits.length).toBe(1);
  });
});

// ── Starter: secure site (false-positive guard) ─────────────────────────────

describe("runStarterScan against a hardened fixture", () => {
  it("does NOT flag the anon JWT, HTTPS, or low-entropy SECRET= literals", async () => {
    installFetchMock(secureSite);
    const { findings } = await runStarterScan("https://secure.test/");
    const titles = findings.map((f) => f.title);

    expect(titles).not.toContain("Site served over plain HTTP");
    expect(titles).not.toContain("Exposed secret: JWT (privileged role)");
    expect(titles).not.toContain("Exposed secret: Generic .env-style secret");
    expect(titles).not.toContain("Mixed content"); // svg xmlns must be ignored
    // Should not panic on missing robots.txt
    expect(titles).not.toContain("Admin path hinted in robots.txt");
  });
});

// ── Deep scan ───────────────────────────────────────────────────────────────

describe("runDeepScan against a deep-bad fixture", () => {
  it("flags CSP issues, weak HSTS, cookie flags, sourcemap, GraphQL introspection, and XSS canary", async () => {
    // Reflective XSS — echo back the q= param so the canary lands in the body
    const map: FixtureMap = { ...deepBadSite };
    map["https://deep.test/"] = {
      ...deepBadSite["https://deep.test/"],
      // dynamic responder isn't supported; we'll handle the canary at the mock layer below
    };

    // Customised mock that reflects ?q= into the body for the XSS canary check.
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const u = new URL(raw);
      const key = `${u.origin}${u.pathname}`;
      // Open-redirect probe on root: 302 to whatever ?next points at
      if (key === "https://deep.test/" && init?.redirect === "manual") {
        for (const p of ["next", "redirect", "return", "url"]) {
          if (u.searchParams.has(p)) {
            return new Response(null, { status: 302, headers: { location: u.searchParams.get(p)! } });
          }
        }
      }
      const fx = map[raw] ?? map[key];
      if (!fx) return new Response("nf", { status: 404 });
      let body = fx.body ?? "";
      // Reflect the canary into the root response so the XSS check fires.
      if (key === "https://deep.test/" && u.searchParams.has("q")) {
        body = body + `\n<div>${u.searchParams.get("q")}</div>`;
      }
      return new Response(body, { status: fx.status ?? 200, headers: fx.headers ?? { "content-type": "text/html" } });
    }) as unknown as typeof fetch;

    const { findings } = await runDeepScan("https://deep.test/");
    const titles = findings.map((f) => f.title);

    expect(titles).toContain("CSP allows 'unsafe-inline'");
    expect(titles).toContain("CSP allows 'unsafe-eval'");
    expect(titles).toContain("CSP default-src is wildcard");
    expect(titles).toContain("Weak HSTS max-age");
    expect(titles).toContain("Cookies set without Secure flag");
    expect(titles).toContain("Cookies set without HttpOnly");
    expect(titles).toContain("Cookies missing SameSite");
    expect(titles).toContain("POST form without obvious CSRF token");
    expect(titles).toContain("Source map publicly exposed");
    expect(titles).toContain("GraphQL introspection enabled at /graphql");
    expect(titles).toContain("Reflected query parameter without HTML escaping");
    expect(titles).toContain("Open redirect via ?next=");
  });
});

// ── Reliability ─────────────────────────────────────────────────────────────

describe("scanner reliability", () => {
  it("returns a result even when the root is unreachable", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    const { findings, diag } = await runStarterScan("https://offline.test/");
    const titles = findings.map((f) => f.title);
    expect(titles).toContain("Site unreachable");
    expect(diag.length).toBeGreaterThan(0); // every probe also logged a diag
  });
});

// ── Deep bundle-leak scanner ────────────────────────────────────────────────

describe("runDeepScan bundle-leak engine", () => {
  it("cracks source maps and flags a service_role key hidden in sourcesContent", async () => {
    const map: FixtureMap = { ...deepBundleLeakSite };
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const u = new URL(raw);
      const key = `${u.origin}${u.pathname}`;
      const fx = map[raw] ?? map[key];
      if (!fx) return new Response("nf", { status: 404 });
      return new Response(fx.body ?? "", {
        status: fx.status ?? 200,
        headers: fx.headers ?? { "content-type": "text/html" },
      });
    }) as unknown as typeof fetch;

    const { findings, diag } = await runDeepScan("https://leak.test/");
    const titles = findings.map((f) => f.title);

    expect(titles).toContain("Exposed secret: JWT (privileged role)");
    const jwt = findings.find((f) => f.title === "Exposed secret: JWT (privileged role)")!;
    expect(jwt.severity).toBe("critical");
    expect(jwt.evidence).toContain(FIXTURE_SECRETS.SERVICE_ROLE_JWT.slice(0, 40));

    // Framework fingerprint recorded in diagnostics — never leaked as a finding
    expect(diag.some((d) => d.check === "detected_stack: nextjs")).toBe(true);
  });
});
