// Server-only scanner engine v2. Runs against an arbitrary public URL,
// extracts heuristic security findings, then asks Lovable AI Gateway to
// generate copy-paste fix prompts for each finding.
//
// v2 highlights vs v1:
//   - more secret patterns (GitHub, Slack, Twilio, Mapbox, npm, Firebase…)
//   - JWT decoder shared across secret + supabase probes
//   - entropy guard on the generic SECRET=… pattern (kills bundled CSS noise)
//   - dedupe by deterministic findingKey across pages
//   - new probes: sourcemaps, backup/config files, admin panels, server fingerprint
//     security.txt, GraphQL introspection, reflected-XSS canary, Firebase RTDB,
//     S3 listings, Supabase Storage bucket listing
//   - safeCheck() wraps every probe in error boundary + diagnostics
//   - pLimit() bounds parallel asset fetches
//   - fetchText() retries once on 5xx / network errors
//   - optional progress writer for live status updates

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";
import { collectQualityFindings } from "@/lib/audits.server";

export type Severity = "low" | "medium" | "high" | "critical";

// v2 standardized category (matches src/lib/engines/types.ts::Category).
// Kept as a plain string union here so this module has no back-import cycle.
export type FindingCategory =
  | "secrets"
  | "database"
  | "auth"
  | "headers"
  | "files"
  | "transport"
  | "cors"
  | "cookies"
  | "client"
  | "seo"
  | "aeo"
  | "accessibility"
  | "performance"
  | "privacy"
  | "other";

// Per-IDE fix-prompt variants — attached to every stored finding.
export interface FindingFixPrompts {
  lovable: string;
  cursor: string;
  bolt: string;
  plain: string;
}

export interface Finding {
  id: string;
  title: string;
  severity: Severity;
  description: string;
  evidence?: string;
  fix_prompt?: string;
  // v2 additions — always populated for new scans; older stored scans may
  // lack these until re-scanned.
  category?: FindingCategory;
  location?: string;
  fix_prompts?: FindingFixPrompts;
}

export interface DiagEntry {
  check: string;
  error: string;
}

export interface ScanContext {
  findings: Finding[];
  seen: Set<string>; // findingKey() values already added — dedupe
  diag: DiagEntry[];
  progress?: (label: string) => void | Promise<void>;
  deadlineAt?: number;
  // Emitted after every unique finding is added. Runner uses this to
  // stream results to the DB incrementally so the live UI can pop
  // findings in as engines discover them.
  onFinding?: (f: Finding) => void;
}

export interface ScanResult {
  findings: Finding[];
  diag: DiagEntry[];
}

const UA = "VibeSafelyBot/1.0 (+https://vibesafely.app)";

// ─── Secret patterns ────────────────────────────────────────────────────────

const SECRET_PATTERNS: Array<{ name: string; re: RegExp; severity: Severity; entropy?: boolean }> = [
  // JWTs are handled specially via decodeJwt() below.
  { name: "JWT (privileged role)", re: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, severity: "critical" },
  { name: "Supabase sb_secret key", re: /sb_secret_[A-Za-z0-9_-]{20,}/g, severity: "critical" },
  { name: "OpenAI API key", re: /sk-(?:proj-)?[A-Za-z0-9_-]{32,}/g, severity: "critical" },
  { name: "Anthropic API key", re: /sk-ant-[A-Za-z0-9_-]{20,}/g, severity: "critical" },
  { name: "Stripe live secret", re: /sk_live_[A-Za-z0-9]{20,}/g, severity: "critical" },
  { name: "Stripe restricted key", re: /rk_live_[A-Za-z0-9]{20,}/g, severity: "critical" },
  { name: "AWS access key", re: /AKIA[0-9A-Z]{16}/g, severity: "critical" },
  { name: "GitHub personal token", re: /gh[pousr]_[A-Za-z0-9]{30,}/g, severity: "critical" },
  { name: "GitLab personal token", re: /glpat-[A-Za-z0-9_-]{20,}/g, severity: "critical" },
  { name: "Slack bot/user token", re: /xox[baprs]-[A-Za-z0-9-]{10,}/g, severity: "critical" },
  { name: "Slack incoming webhook", re: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]+/g, severity: "high" },
  { name: "Discord webhook", re: /https:\/\/discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+/g, severity: "high" },
  { name: "SendGrid API key", re: /SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g, severity: "critical" },
  { name: "Mailgun API key", re: /key-[a-z0-9]{32}/g, severity: "high" },
  { name: "Twilio account SID", re: /AC[a-f0-9]{32}/g, severity: "high" },
  { name: "Mapbox secret token", re: /sk\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, severity: "high" },
  { name: "npm publish token", re: /npm_[A-Za-z0-9]{36}/g, severity: "critical" },
  { name: "Google API key", re: /AIza[0-9A-Za-z\-_]{35}/g, severity: "high" },
  { name: "Cloudflare API token", re: /[A-Za-z0-9_-]{40}(?=[^A-Za-z0-9_-]|$)(?<=cloudflare[^"'\n]{0,40}[^A-Za-z0-9_-])/gi, severity: "high" },
  { name: "Generic .env-style secret", re: /(?:SECRET|API[_-]?KEY|PRIVATE[_-]?KEY|TOKEN)\s*[=:]\s*["']([A-Za-z0-9_/+\-]{20,})["']/gi, severity: "high", entropy: true },
];

const SECURITY_HEADERS = [
  { name: "content-security-policy", weight: "medium" as Severity },
  { name: "strict-transport-security", weight: "medium" as Severity },
  { name: "x-content-type-options", weight: "low" as Severity },
  { name: "x-frame-options", weight: "low" as Severity },
  { name: "referrer-policy", weight: "low" as Severity },
  { name: "permissions-policy", weight: "low" as Severity },
];

// ─── Utilities ──────────────────────────────────────────────────────────────

// Deterministic short key so the same finding has the same id across re-scans.
// Powers triage (dismiss persists) and scan-to-scan diff (NEW/RESOLVED).
export function findingKey(title: string, evidence?: string): string {
  const s = `${title}|${(evidence ?? "").slice(0, 60)}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function add(ctx: ScanContext, partial: Omit<Finding, "id" | "fix_prompt">): void {
  const id = findingKey(partial.title, partial.evidence);
  if (ctx.seen.has(id)) return;
  ctx.seen.add(id);
  const category = partial.category ?? inferCategory(partial.title);
  const finding: Finding = {
    id,
    fix_prompt: undefined,
    ...partial,
    category,
  };
  ctx.findings.push(finding);
  try { ctx.onFinding?.(finding); } catch { /* streaming hook must never break a probe */ }
}

// Infer v2 category from a legacy title. Kept in sync with
// `engineForTitle()` in `src/lib/engines/normalize.ts` — categories are the
// user-facing view, engines are the execution bucket.
function inferCategory(title: string): FindingCategory {
  const t = title.toLowerCase();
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

function isBudgetExpired(c: ScanContext): boolean {
  return typeof c.deadlineAt === "number" && Date.now() >= c.deadlineAt;
}

// Phase 2 — SEO / AEO / accessibility / performance / privacy audits. These
// reuse the root document we already fetched, so they add zero requests.
function runQualityAudits(
  c: ScanContext,
  root: { headers: Headers; text: string },
  url: URL,
  ttfbMs?: number,
) {
  const headers: Record<string, string> = {};
  root.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  for (const f of collectQualityFindings({
    url: url.toString(),
    html: root.text,
    headers,
    ttfbMs,
    htmlBytes: root.text.length,
  })) {
    add(c, {
      title: f.title,
      severity: f.severity,
      description: f.description,
      evidence: f.evidence,
      category: f.category,
    });
  }
}

function boundedTimeout(c: ScanContext, fallbackMs: number): number {
  if (typeof c.deadlineAt !== "number") return fallbackMs;
  return Math.max(350, Math.min(fallbackMs, c.deadlineAt - Date.now()));
}

async function safeCheck<T>(ctx: ScanContext, name: string, fn: () => Promise<T>): Promise<T | undefined> {
  if (isBudgetExpired(ctx)) return undefined;
  try {
    if (ctx.progress) await ctx.progress(name);
    if (isBudgetExpired(ctx)) return undefined;
    return await fn();
  } catch (e) {
    ctx.diag.push({ check: name, error: (e as Error).message ?? String(e) });
    return undefined;
  }
}

function pLimit(concurrency: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  const next = () => {
    active--;
    const r = queue.shift();
    if (r) r();
  };
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= concurrency) await new Promise<void>((res) => queue.push(res));
    active++;
    try { return await fn(); } finally { next(); }
  };
}

async function fetchOnce(url: string, init: RequestInit, timeoutMs: number) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      ...init,
      signal: ctrl.signal,
      headers: { "User-Agent": UA, ...(init.headers ?? {}) },
    });
    return r;
  } finally {
    clearTimeout(t);
  }
}

async function fetchText(url: string, timeoutMs = 6_000, attempts = 1) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const r = await fetchOnce(url, { redirect: "follow" }, timeoutMs);
      // Retry once on transient 5xx
      if (r.status >= 500 && r.status < 600 && attempt + 1 < attempts) {
        await new Promise((res) => setTimeout(res, 300 + Math.random() * 400));
        continue;
      }
      const text = await r.text();
      return { ok: r.ok, status: r.status, headers: r.headers, text };
    } catch (e) {
      lastErr = e;
      if (attempt + 1 < attempts) {
        await new Promise((res) => setTimeout(res, 300 + Math.random() * 400));
        continue;
      }
    }
  }
  throw lastErr;
}

function extractScripts(html: string, base: URL): string[] {
  const urls = new Set<string>();
  const re = /<script[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    try { urls.add(new URL(m[1], base).toString()); } catch { /* ignore */ }
  }
  return Array.from(urls).slice(0, 8);
}

function decodeJwt(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    // base64url → base64
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (part.length % 4)) % 4);
    return JSON.parse(atob(b64));
  } catch { return null; }
}

function shannonEntropy(s: string): number {
  const freq: Record<string, number> = {};
  for (const c of s) freq[c] = (freq[c] ?? 0) + 1;
  let h = 0;
  const len = s.length;
  for (const k in freq) {
    const p = freq[k] / len;
    h -= p * Math.log2(p);
  }
  return h;
}

function ctx(
  progress?: ScanContext["progress"],
  deadlineAt?: number,
  onFinding?: ScanContext["onFinding"],
): ScanContext {
  return { findings: [], seen: new Set(), diag: [], progress, deadlineAt, onFinding };
}

// ─── Secret scan ────────────────────────────────────────────────────────────

async function scanForSecrets(text: string, source: string, c: ScanContext) {
  for (const p of SECRET_PATTERNS) {
    const matches = text.match(p.re);
    if (!matches) continue;

    const accepted: string[] = [];
    for (const m of matches) {
      if (p.name === "JWT (privileged role)") {
        const payload = decodeJwt(m);
        if (!payload) continue;
        const role = String(payload.role ?? "");
        // Only treat service_role / admin-ish roles as critical.
        // anon + authenticated + missing-role are public/safe.
        if (role === "service_role" || role === "admin" || role === "supabase_admin") {
          accepted.push(m);
        }
        continue;
      }
      if (p.entropy) {
        // pattern has a capture group with the secret value
        const re = new RegExp(p.re.source, p.re.flags.replace("g", ""));
        const sub = re.exec(m);
        const value = sub?.[1] ?? m;
        if (!/\d/.test(value)) continue;            // require digit
        if (shannonEntropy(value) < 3.5) continue;  // kill repeating/lookup table values
        accepted.push(m);
        continue;
      }
      accepted.push(m);
    }

    if (accepted.length === 0) continue;
    add(c, {
      title: `Exposed secret: ${p.name}`,
      severity: p.severity,
      description: `Found a ${p.name} reachable from ${source}. Anyone viewing your site can extract it. Rotate the credential immediately and move it server-side.`,
      evidence: accepted[0].slice(0, 90) + (accepted[0].length > 90 ? "…" : ""),
    });
  }

  // JWT alg:none — accepted-signature JWTs are a critical auth bypass.
  const jwtRe = /eyJ[A-Za-z0-9_-]{6,}\.eyJ[A-Za-z0-9_-]{6,}\.?[A-Za-z0-9_-]*/g;
  const jwts = text.match(jwtRe) ?? [];
  for (const t of jwts.slice(0, 6)) {
    try {
      const headerPart = t.split(".")[0];
      const b64 = headerPart.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (headerPart.length % 4)) % 4);
      const header = JSON.parse(atob(b64)) as { alg?: string };
      if (header.alg && header.alg.toLowerCase() === "none") {
        add(c, {
          title: "JWT with alg:none accepted",
          severity: "critical",
          description: `A JWT in ${source} uses alg:"none", meaning the server accepts unsigned tokens. Anyone can forge admin sessions. Require HS256/RS256.`,
          evidence: t.slice(0, 80),
        });
        break;
      }
    } catch { /* ignore */ }
  }
}

// ─── Extra heuristics: PII / stack traces / vulnerable libs / SRI ──────────

const VULN_LIB_PATTERNS: Array<{ name: string; re: RegExp; below: string; severity: Severity }> = [
  { name: "jQuery", re: /jquery[-.](\d+)\.(\d+)(?:\.(\d+))?/i, below: "3.5.0", severity: "medium" },
  { name: "Bootstrap", re: /bootstrap[-.](\d+)\.(\d+)(?:\.(\d+))?/i, below: "4.3.1", severity: "low" },
  { name: "Lodash", re: /lodash[-.](\d+)\.(\d+)(?:\.(\d+))?/i, below: "4.17.21", severity: "medium" },
  { name: "AngularJS", re: /angular[-.](1)\.(\d+)(?:\.(\d+))?/i, below: "9.9.9", severity: "high" }, // any AngularJS is EOL
];

function versionBelow(a: [number, number, number], b: [number, number, number]): boolean {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

function parseVer(v: string): [number, number, number] {
  const [x = "0", y = "0", z = "0"] = v.split(".");
  return [parseInt(x, 10) || 0, parseInt(y, 10) || 0, parseInt(z, 10) || 0];
}

function scanVulnerableLibs(scripts: string[], html: string, c: ScanContext) {
  const haystack = scripts.join("\n") + "\n" + html.slice(0, 20_000);
  for (const p of VULN_LIB_PATTERNS) {
    const m = haystack.match(p.re);
    if (!m) continue;
    const found: [number, number, number] = [parseInt(m[1], 10) || 0, parseInt(m[2], 10) || 0, parseInt(m[3] ?? "0", 10) || 0];
    if (versionBelow(found, parseVer(p.below))) {
      add(c, {
        title: `Outdated ${p.name} ${found.join(".")}`,
        severity: p.severity,
        description: `${p.name} ${found.join(".")} has published CVEs. Upgrade to ${p.below} or newer.`,
        evidence: m[0],
      });
    }
  }
}

function scanMissingSRI(html: string, c: ScanContext) {
  const re = /<script\b[^>]*\bsrc=["']https?:\/\/([^"'/]+)[^"']*["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  const offenders: string[] = [];
  while ((m = re.exec(html))) {
    const tag = m[0];
    const host = m[1].toLowerCase();
    if (/integrity=/i.test(tag)) continue;
    // Only flag cross-origin CDNs, not first-party bundles
    if (/(cdn|unpkg|jsdelivr|cloudflare|googleapis|gstatic|maxcdn)/i.test(host)) {
      offenders.push(host);
    }
  }
  if (offenders.length > 0) {
    add(c, {
      title: `Third-party script${offenders.length === 1 ? "" : "s"} without SRI`,
      severity: "low",
      description: "Cross-origin <script> tags lack integrity= hashes. If the CDN is compromised, attackers can swap in malicious code and browsers will run it.",
      evidence: Array.from(new Set(offenders)).slice(0, 5).join(", "),
    });
  }
}

function scanPII(html: string, c: ScanContext) {
  // Strip <script> and <style> blocks so we're looking at rendered content.
  const visible = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const findings: string[] = [];
  const ssn = visible.match(/\b\d{3}-\d{2}-\d{4}\b/);
  if (ssn) findings.push(`SSN-shaped: ${ssn[0]}`);
  const emails = visible.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) ?? [];
  const nonBrand = emails.filter((e) => !/(?:example|test|noreply|no-reply|support|hello|info|contact|sales)@/i.test(e));
  if (nonBrand.length >= 3) findings.push(`${nonBrand.length} personal emails`);
  if (findings.length > 0) {
    add(c, {
      title: "Possible PII exposed in page HTML",
      severity: "low",
      description: "The rendered page contains data that looks like personal information. Confirm it should be public and consider server-side redaction.",
      evidence: findings.join(" · "),
    });
  }
}

function scanStackTraces(html: string, c: ScanContext) {
  // Only match if there are 2+ signals — avoids false positives on blog posts.
  const signals = [
    /at\s+[A-Za-z_$][\w$.]*\s*\([^)]*\.(?:js|ts|py|java|rb|php):\d+/,
    /Traceback \(most recent call last\)/,
    /Fatal error:/i,
    /Warning:\s+\w+\(\)/,
    /Uncaught\s+(?:TypeError|ReferenceError|SyntaxError)/,
    /^\s+at\s.+:\d+:\d+$/m,
  ];
  const hits = signals.filter((r) => r.test(html));
  if (hits.length >= 2) {
    const sample = html.match(signals[0]) ?? html.match(/Uncaught[^<\n]{0,120}/) ?? [""];
    add(c, {
      title: "Verbose error / stack trace leaked in response",
      severity: "medium",
      description: "The page includes a raw stack trace or framework error. Attackers use these to map internal file paths and pick vulnerable versions. Return generic error pages in production.",
      evidence: (sample[0] ?? "").slice(0, 160),
    });
  }
}

// ─── Starter scan ───────────────────────────────────────────────────────────

export async function runStarterScan(
  targetUrl: string,
  progress?: ScanContext["progress"],
  deadlineAt?: number,
  onFinding?: ScanContext["onFinding"],
): Promise<ScanResult> {
  const url = new URL(targetUrl);
  const c = ctx(progress, deadlineAt, onFinding);

  // Root fetch
  let root: { ok: boolean; status: number; headers: Headers; text: string } | undefined;
  let rootMs: number | undefined;
  await safeCheck(c, "fetch root", async () => {
    const t0 = Date.now();
    root = await fetchText(url.toString(), boundedTimeout(c, 5_000));
    rootMs = Date.now() - t0;
  });

  if (!root) {
    add(c, {
      title: "Site unreachable",
      severity: "high",
      description: `Could not load ${url.toString()} after retries. Confirm the host is publicly reachable. Asset-level probes will continue best-effort.`,
    });
  }

  // HTTPS
  if (url.protocol !== "https:") {
    add(c, {
      title: "Site served over plain HTTP",
      severity: "high",
      description: "Traffic to your app is unencrypted. Anyone on the network can read tokens and session data.",
    });
  }

  // Collapsed missing-headers finding
  if (root) {
    const missing: { name: string; weight: Severity }[] = [];
    for (const h of SECURITY_HEADERS) {
      if (!root.headers.get(h.name)) missing.push({ name: h.name, weight: h.weight });
    }
    if (missing.length > 0) {
      const order: Severity[] = ["low", "medium", "high", "critical"];
      const sev = missing.map((m) => m.weight).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
      add(c, {
        title: `Missing ${missing.length} security header${missing.length === 1 ? "" : "s"}`,
        severity: sev,
        description: "Browser-level protections are missing. Add the listed response headers in your edge/server config.",
        evidence: missing.map((m) => m.name).join(", "),
      });
    }

    // Server / framework fingerprint disclosure
    const fp: string[] = [];
    for (const h of ["server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version"]) {
      const v = root.headers.get(h);
      // ignore the boring "cloudflare" / "nginx" with no version
      if (v && /\d/.test(v)) fp.push(`${h}: ${v}`);
    }
    if (fp.length > 0) {
      add(c, {
        title: "Server software version disclosed",
        severity: "low",
        description: "Response headers leak the exact server / framework version. Attackers can match it against known CVEs. Strip these at your CDN or reverse proxy.",
        evidence: fp.join(" · "),
      });
    }

    // Permissive CORS
    const cors = root.headers.get("access-control-allow-origin");
    if (cors === "*") {
      add(c, {
        title: "Wildcard CORS on root response",
        severity: "medium",
        description: "Access-Control-Allow-Origin: * allows any site to read responses from your origin in some flows.",
      });
    }

    // Mixed content — ignore SVG xmlns and analytics no-op
    const mixed = root.text.match(/src=["']http:\/\/[^"']+/gi) ?? [];
    const realMixed = mixed.filter((m) => !/w3\.org\/2000\/svg/.test(m));
    if (url.protocol === "https:" && realMixed.length > 0) {
      add(c, {
        title: "Mixed content",
        severity: "medium",
        description: "The HTTPS page loads at least one resource over plain HTTP. Browsers may block it and it weakens HTTPS.",
        evidence: realMixed[0].slice(0, 120),
      });
    }

    // Secret scan on root HTML
    await safeCheck(c, "secret scan: root html", () => scanForSecrets(root!.text, url.toString(), c));

    // New heuristics on root HTML
    await safeCheck(c, "pii scan: root html", async () => scanPII(root!.text, c));
    await safeCheck(c, "stack trace scan: root html", async () => scanStackTraces(root!.text, c));
    await safeCheck(c, "SRI check: root html", async () => scanMissingSRI(root!.text, c));

    // Quality audits (SEO / AEO / a11y / performance / privacy)
    await safeCheck(c, "quality audits: root html", async () =>
      runQualityAudits(c, root!, url, rootMs),
    );

    // Supabase URL detection (informational)
    const supabaseMatch = root.text.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/);
    if (supabaseMatch) {
      add(c, {
        title: "Supabase project detected — confirm RLS is enabled",
        severity: "low",
        description: `Detected Supabase project URL ${supabaseMatch[0]} in your bundle. Make sure every public table has Row-Level Security policies; Deep Scan probes them.`,
      });
    }

    // Bundle scripts: parallel + secret scan + sourcemap probe
    const scripts = extractScripts(root.text, url);
    await safeCheck(c, "vuln libs: scripts", async () => scanVulnerableLibs(scripts, root!.text, c));
    const limit = pLimit(4);
    await Promise.all(
      scripts.map((s) =>
        limit(async () => {
          await safeCheck(c, `bundle: ${s.slice(0, 60)}`, async () => {
            const r = await fetchText(s, boundedTimeout(c, 3_000));
            if (r.ok) await scanForSecrets(r.text, s, c);
          });
          // Sourcemap probe — same path + ".map"
          await safeCheck(c, `sourcemap: ${s.slice(0, 60)}`, async () => {
            const mapUrl = s.endsWith(".map") ? s : `${s}.map`;
            const r = await fetchText(mapUrl, boundedTimeout(c, 2_000));
            if (r.ok && /"version"\s*:\s*3/.test(r.text) && /"sources"\s*:/.test(r.text)) {
              add(c, {
                title: "Source map publicly exposed",
                severity: "high",
                description: `${mapUrl} is reachable. Source maps reveal your original source code and comments. Strip them in production or restrict to authenticated users.`,
                evidence: r.text.slice(0, 140),
              });
            }
          });
        }),
      ),
    );
  }

  // robots.txt sanity
  await safeCheck(c, "robots.txt", async () => {
    const robots = await fetchText(new URL("/robots.txt", url).toString(), boundedTimeout(c, 2_000));
    if (robots.ok && /Disallow:\s*\/admin/i.test(robots.text)) {
      add(c, {
        title: "Admin path hinted in robots.txt",
        severity: "low",
        description: "robots.txt names an /admin path. Search engines won't index it, but attackers read robots.txt first to find hidden routes.",
      });
    }
  });

  // Backup / config / secret files
  const sensitivePaths = [
    ".env", ".env.local", ".env.production", ".env.development",
    ".git/config", ".git/HEAD",
    "config.json", "wp-config.php.bak", "backup.sql", "dump.sql", "database.sqlite",
    // Editor / IDE leaks
    ".DS_Store", ".idea/workspace.xml", ".vscode/settings.json", ".vscode/sftp.json",
    // Dependency manifests (often reveal internal package names / versions)
    "composer.json", "composer.lock", "package.json", "yarn.lock", "pnpm-lock.yaml",
    "Gemfile", "Gemfile.lock", "requirements.txt", "Pipfile", "Pipfile.lock",
    // Server / infra config
    ".htaccess", "web.config", "Dockerfile", "docker-compose.yml", "docker-compose.yaml",
    // CI / secret files
    ".npmrc", ".pypirc", ".travis.yml", ".circleci/config.yml", ".gitlab-ci.yml",
    "id_rsa", "id_rsa.pub", ".aws/credentials", ".aws/config",
    // Common PHP info leaks
    "phpinfo.php", "info.php", "test.php",
    // Archive backups people forget on the webroot
    "backup.zip", "backup.tar.gz", "site.zip", "www.zip", "public.zip",
    "db.sqlite", "db.sqlite3", "error_log",
  ];
  await Promise.all(
    sensitivePaths.map((p) =>
      safeCheck(c, `file probe: /${p}`, async () => {
        const r = await fetchText(new URL("/" + p, url).toString(), boundedTimeout(c, 1_800));
        if (r.ok && r.status === 200 && r.text.length > 5 && !/<html/i.test(r.text)) {
          add(c, {
            title: `Publicly accessible /${p}`,
            severity: "critical",
            description: `/${p} returns a 200 with non-HTML content — it's being served to the public internet.`,
            evidence: r.text.slice(0, 200),
          });
        }
      }),
    ),
  );

  // Admin panel discovery (login form on a 200)
  const adminPaths = ["/admin", "/administrator", "/wp-admin", "/phpmyadmin", "/server-status"];
  await Promise.all(
    adminPaths.map((p) =>
      safeCheck(c, `admin probe: ${p}`, async () => {
        const r = await fetchText(new URL(p, url).toString(), boundedTimeout(c, 1_800));
        if (!r.ok || r.status !== 200) return;
        if (/<input[^>]+type=["']password/i.test(r.text) || /server-status/i.test(p)) {
          add(c, {
            title: `Admin/management surface exposed at ${p}`,
            severity: "medium",
            description: `${p} returns a 200 with a login or status page. Restrict it to your IP / VPN, or gate it behind auth.`,
          });
        }
      }),
    ),
  );

  // /.well-known/security.txt
  await safeCheck(c, "security.txt", async () => {
    const r = await fetchText(new URL("/.well-known/security.txt", url).toString(), boundedTimeout(c, 2_000));
    if (!r.ok) {
      add(c, {
        title: "No /.well-known/securitytxt",
        severity: "low",
        description: "Add a /.well-known/security.txt with a contact address so researchers can responsibly disclose issues.",
      });
    }
  });

  // Insecure form actions — a form on an HTTPS page posting to http:// leaks
  // credentials in plain text. Cheap regex over the root HTML.
  if (root && url.protocol === "https:") {
    await safeCheck(c, "insecure form action", async () => {
      const forms = root!.text.match(/<form[^>]+action=["']http:\/\/[^"']+["'][^>]*>/gi) ?? [];
      if (forms.length > 0) {
        add(c, {
          title: "Form posts credentials over plain HTTP",
          severity: "high",
          description:
            "An HTTPS page contains a <form> whose action is http://. Anything the user submits (passwords, tokens, PII) is sent unencrypted. Change every form action to https:// or a relative path.",
          evidence: (forms[0] ?? "").slice(0, 200),
        });
      }
    });
  }

  // HTTP TRACE method — legacy, enables Cross-Site Tracing (XST). Should be
  // disabled at the server or edge. Some misconfigured Apache/Nginx installs
  // still reflect request headers back.
  await safeCheck(c, "http trace method", async () => {
    try {
      const controller = new AbortController();
      const to = setTimeout(() => controller.abort(), boundedTimeout(c, 2_000));
      const r = await fetch(url.toString(), {
        method: "TRACE",
        signal: controller.signal,
        redirect: "manual",
      });
      clearTimeout(to);
      if (r.status === 200) {
        add(c, {
          title: "HTTP TRACE method enabled",
          severity: "medium",
          description:
            "The server responds 200 to TRACE requests. TRACE echoes the request back and enables Cross-Site Tracing (XST). Disable TRACE at your web server or CDN (e.g. `TraceEnable Off` in Apache).",
        });
      }
    } catch {
      /* ignored — most edges just refuse */
    }
  });

  return { findings: c.findings, diag: c.diag };
}

// ─── Deep scan ──────────────────────────────────────────────────────────────

const DEEP_MAX_PAGES = 8;

export async function runDeepScan(
  targetUrl: string,
  progress?: ScanContext["progress"],
  deadlineAt?: number,
  onFinding?: ScanContext["onFinding"],
): Promise<ScanResult> {
  const url = new URL(targetUrl);

  // Start from starter — share its context so dedupe carries across.
  const starter = await runStarterScan(targetUrl, progress, deadlineAt, onFinding);
  const c: ScanContext = {
    findings: [...starter.findings],
    seen: new Set(starter.findings.map((f) => f.id)),
    diag: [...starter.diag],
    progress,
    deadlineAt,
    onFinding,
  };
  if (isBudgetExpired(c)) return { findings: c.findings, diag: c.diag };

  let root: { ok: boolean; status: number; headers: Headers; text: string } | undefined;
  await safeCheck(c, "deep: fetch root", async () => { root = await fetchText(url.toString(), boundedTimeout(c, 4_000)); });
  if (!root) return { findings: c.findings, diag: c.diag };

  // CSP value analysis
  const csp = root.headers.get("content-security-policy");
  if (csp) {
    if (/'unsafe-inline'/.test(csp)) {
      add(c, {
        title: "CSP allows 'unsafe-inline'",
        severity: "medium",
        description: "Your Content-Security-Policy permits inline scripts/styles, which defeats most XSS protections CSP provides.",
        evidence: csp.slice(0, 160),
      });
    }
    if (/'unsafe-eval'/.test(csp)) {
      add(c, {
        title: "CSP allows 'unsafe-eval'",
        severity: "medium",
        description: "CSP allows eval(). Any XSS becomes much more powerful.",
        evidence: csp.slice(0, 160),
      });
    }
    if (/default-src\s+[^;]*\*/.test(csp)) {
      add(c, {
        title: "CSP default-src is wildcard",
        severity: "medium",
        description: "default-src * effectively disables CSP. Tighten to specific origins.",
      });
    }
    // Missing frame-ancestors AND no X-Frame-Options → clickjackable
    if (!/frame-ancestors/i.test(csp) && !root.headers.get("x-frame-options")) {
      add(c, {
        title: "No clickjacking protection",
        severity: "medium",
        description: "CSP has no frame-ancestors directive and X-Frame-Options is unset. Attackers can iframe your app on a hostile page and trick users into clicks. Add `frame-ancestors 'self'` to CSP.",
      });
    }
  }

  // ── Deep-Bundle Leak Scanner ──────────────────────────────────────────────
  // Cracks open every JS bundle referenced from the root HTML, follows its
  // sourceMappingURL comment (or probes ${url}.map), and rescans the map's
  // `sourcesContent[]` for secrets. This is where framework users leak
  // service-role keys — the pre-bundled source string is still in the map.
  // Also fingerprints the stack so downstream advice can be framework-aware.
  await safeCheck(c, "deep: bundle-leak", async () => {
    // Framework fingerprint (stored as diagnostics — never a finding)
    const rootText = root!.text;
    const stack: string[] = [];
    if (/__NEXT_DATA__|\/_next\/static\//i.test(rootText)) stack.push("nextjs");
    if (/\/@vite\/|\/assets\/index-[A-Za-z0-9]+\.js/i.test(rootText)) stack.push("vite");
    if (/https?:\/\/[a-z0-9-]+\.supabase\.co/i.test(rootText)) stack.push("supabase");
    if (/firebaseConfig|firebaseapp\.com/i.test(rootText)) stack.push("firebase");
    if (/clerk\.accounts\.dev|clerk-frontend-api/i.test(rootText)) stack.push("clerk");
    for (const s of stack) c.diag.push({ check: `detected_stack: ${s}`, error: "" });

    const scripts = extractScripts(rootText, url).slice(0, 20);
    const limit = pLimit(3);
    await Promise.all(
      scripts.map((src) =>
        limit(async () => {
          const js = await fetchText(src, boundedTimeout(c, 3_500));
          if (!js.ok || js.text.length > 2_000_000) return;
          // Resolve sourceMappingURL — inline comment wins over sibling .map
          const mapRef = js.text.match(/\/[/*]#\s*sourceMappingURL=([^\s*'"]+)/i);
          const mapUrl = mapRef ? new URL(mapRef[1], src).toString() : `${src}.map`;
          const map = await fetchText(mapUrl, boundedTimeout(c, 3_000));
          if (!map.ok || map.text.length > 5_000_000) return;
          let parsed: { sourcesContent?: unknown[]; sources?: unknown[] } | null = null;
          try { parsed = JSON.parse(map.text); } catch { return; }
          if (!parsed || !Array.isArray(parsed.sourcesContent)) return;
          const combined = parsed.sourcesContent
            .filter((s): s is string => typeof s === "string")
            .join("\n/* --- next source --- */\n");
          if (combined.length === 0) return;
          await scanForSecrets(combined, `${mapUrl} (sourcesContent)`, c);
        }),
      ),
    );
  });

  // CORS reflection: does the origin echo an arbitrary Origin + credentials?
  await safeCheck(c, "cors reflection", async () => {
    const r = await fetchOnce(url.toString(), {
      headers: { Origin: "https://evil.example" },
      redirect: "manual",
    }, boundedTimeout(c, 3_000));
    const acao = r.headers.get("access-control-allow-origin") ?? "";
    const acac = r.headers.get("access-control-allow-credentials") ?? "";
    if (acao.includes("evil.example")) {
      const critical = /true/i.test(acac);
      add(c, {
        title: critical
          ? "CORS reflects arbitrary Origin with credentials"
          : "CORS reflects arbitrary Origin",
        severity: critical ? "critical" : "high",
        description: critical
          ? "The server echoes back any Origin and sets Allow-Credentials: true. Any attacker site can read authenticated responses on behalf of a signed-in victim."
          : "The server echoes back any Origin. Combined with credentialed cookies elsewhere, this can leak authenticated data.",
        evidence: `ACAO: ${acao} · ACAC: ${acac}`,
      });
    }
  });

  // Directory listing on common asset paths
  const dirLimit = pLimit(3);
  await Promise.all(
    ["/uploads/", "/assets/", "/files/", "/images/", "/backup/", "/static/"].map((p) =>
      dirLimit(() =>
        safeCheck(c, `dir listing: ${p}`, async () => {
          const r = await fetchText(new URL(p, url).toString(), boundedTimeout(c, 2_000));
          if (r.ok && /<title>Index of\s/i.test(r.text)) {
            add(c, {
              title: `Directory listing enabled at ${p}`,
              severity: "medium",
              description: `${p} returns a browsable index of files. Disable Autoindex / directory listing at your web server.`,
              evidence: r.text.match(/<title>[^<]+<\/title>/i)?.[0]?.slice(0, 120),
            });
          }
        }),
      ),
    ),
  );

  // Cookie flag audit
  const cookies = root.headers.get("set-cookie");
  if (cookies) {
    if (!/;\s*Secure/i.test(cookies)) {
      add(c, { title: "Cookies set without Secure flag", severity: "medium",
        description: "Set-Cookie headers don't include Secure, so cookies can travel over plain HTTP." });
    }
    if (!/;\s*HttpOnly/i.test(cookies)) {
      add(c, { title: "Cookies set without HttpOnly", severity: "medium",
        description: "Cookies are readable from JavaScript. If you store session tokens in them, XSS can steal sessions." });
    }
    if (!/;\s*SameSite=/i.test(cookies)) {
      add(c, { title: "Cookies missing SameSite", severity: "low",
        description: "Without SameSite, cookies are sent on cross-site requests and may enable CSRF." });
    }
    if (/Domain=\.[a-z]/i.test(cookies)) {
      add(c, { title: "Cookie scoped to a wildcard parent domain", severity: "low",
        description: "A Set-Cookie uses Domain=.example.com, so the cookie is sent to every subdomain. Scope it to the exact host unless you need sharing." });
    }
  }

  // HSTS strength
  const hsts = root.headers.get("strict-transport-security");
  if (hsts && !/max-age=(?:[3-9]\d{6,}|[1-9]\d{7,})/.test(hsts)) {
    add(c, {
      title: "Weak HSTS max-age",
      severity: "low",
      description: "HSTS max-age is below 6 months. Recommended: at least 15768000 (6 months), ideally 31536000 (1 year).",
      evidence: hsts,
    });
  }

  // Form CSRF heuristics
  const forms = root.text.match(/<form[\s\S]*?<\/form>/gi) ?? [];
  for (const f of forms) {
    if (!/method=["']?post/i.test(f)) continue;
    if (!/csrf|authenticity_token|x[_-]token/i.test(f)) {
      add(c, {
        title: "POST form without obvious CSRF token",
        severity: "low",
        description: "Found a <form method=\"post\"> with no field that looks like a CSRF token. Confirm your backend rejects cross-site POSTs (SameSite cookies or token).",
      });
      break;
    }
  }

  // Open redirect probe — common params, bounded parallelism
  const limit2 = pLimit(2);
  await Promise.all(
    ["next", "redirect", "return", "url"].map((param) =>
      limit2(() =>
        safeCheck(c, `open-redirect: ?${param}=`, async () => {
          const probe = new URL(url.toString());
          probe.searchParams.set(param, "https://evil.example.com/");
          const r = await fetchOnce(probe.toString(), { redirect: "manual" }, boundedTimeout(c, 2_500));
          const loc = r.headers.get("location") ?? "";
          if (r.status >= 300 && r.status < 400 && /evil\.example\.com/.test(loc)) {
            add(c, {
              title: `Open redirect via ?${param}=`,
              severity: "high",
              description: `The app follows the ?${param}= parameter to an attacker-controlled domain. Phishers can craft links that look like yours but bounce to their site.`,
              evidence: `Location: ${loc}`,
            });
          }
        }),
      ),
    ),
  );

  // Reflected XSS canary
  await safeCheck(c, "xss canary", async () => {
    const canary = `vibesafely_${Math.random().toString(36).slice(2, 8)}_<svg/onload=alert(1)>`;
    const probe = new URL(url.toString());
    probe.searchParams.set("q", canary);
    const r = await fetchText(probe.toString(), boundedTimeout(c, 2_500));
    // The reflected canary must contain the unescaped `<svg` to count
    if (r.ok && r.text.includes(canary)) {
      add(c, {
        title: "Reflected query parameter without HTML escaping",
        severity: "medium",
        description: "The ?q= value lands unescaped in the response body. If the canary contained <script>, it would execute. Escape user input before rendering.",
        evidence: canary,
      });
    }
  });

  // GraphQL introspection
  await Promise.all(
    ["/graphql", "/api/graphql", "/v1/graphql"].map((path) =>
      limit2(() =>
        safeCheck(c, `graphql introspection: ${path}`, async () => {
          const r = await fetchOnce(new URL(path, url).toString(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query: "{__schema{types{name}}}" }),
          }, boundedTimeout(c, 3_000));
          if (!r.ok) return;
          const body = await r.text();
          if (/__schema/.test(body) && /"types"/.test(body)) {
            add(c, {
              title: `GraphQL introspection enabled at ${path}`,
              severity: "high",
              description: "The GraphQL endpoint returns its full schema to anyone. Disable introspection in production or gate it behind auth.",
              evidence: body.slice(0, 200),
            });
          }
        }),
      ),
    ),
  );

  // Firebase RTDB open rules
  const fbMatch = root.text.match(/https:\/\/[a-z0-9-]+\.firebaseio\.com/i);
  if (fbMatch) {
    await safeCheck(c, "firebase rtdb", async () => {
      const r = await fetchText(`${fbMatch[0]}/.json`, boundedTimeout(c, 3_000));
      if (r.ok && r.status === 200 && r.text !== "null" && !/"error"/.test(r.text)) {
        add(c, {
          title: "Firebase Realtime Database readable by anyone",
          severity: "critical",
          description: `${fbMatch[0]}/.json returns data without auth. Tighten your security rules — read should require auth at minimum.`,
          evidence: r.text.slice(0, 200),
        });
      }
    });
  }

  // S3 bucket listing
  const s3Matches = root.text.match(/https:\/\/[a-z0-9-]+\.s3(?:\.[a-z0-9-]+)?\.amazonaws\.com/gi) ?? [];
  for (const bucketUrl of Array.from(new Set(s3Matches)).slice(0, 3)) {
    await safeCheck(c, `s3: ${bucketUrl}`, async () => {
      const r = await fetchText(`${bucketUrl}/`, boundedTimeout(c, 3_000));
      if (r.ok && /<ListBucketResult/i.test(r.text)) {
        add(c, {
          title: "Open S3 bucket listing",
          severity: "high",
          description: `${bucketUrl} returns an XML listing of its contents to anonymous users. Disable bucket listing and audit ACLs.`,
          evidence: r.text.slice(0, 200),
        });
      }
    });
  }

  // Crawl same-origin links and re-run secret scan
  const links = new Set<string>();
  const linkRe = /<a[^>]+href=["']([^"'#]+)["']/gi;
  let lm;
  while ((lm = linkRe.exec(root.text))) {
    try {
      const u = new URL(lm[1], url);
      if (u.origin === url.origin && u.pathname !== url.pathname) {
        links.add(u.toString());
        if (links.size >= DEEP_MAX_PAGES) break;
      }
    } catch { /* ignore */ }
  }
  const limit4 = pLimit(4);
  await Promise.all(
    Array.from(links).map((link) =>
      limit4(() =>
        safeCheck(c, `crawl: ${link.slice(0, 60)}`, async () => {
          const r = await fetchText(link, boundedTimeout(c, 3_000));
          if (r.ok) await scanForSecrets(r.text, link, c);
        }),
      ),
    ),
  );

  // Supabase: table + storage probes
  const supMatch = root.text.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/);
  if (supMatch) {
    const supUrl = supMatch[0];
    // Find anon key in bundle
    let anonKey: string | undefined;
    const jwts = root.text.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? [];
    for (const t of jwts) {
      const p = decodeJwt(t);
      if (p && (p as { role?: string }).role === "anon") { anonKey = t; break; }
    }
    if (anonKey) {
      // Public tables probe
      await Promise.all(
        ["profiles", "users", "orders", "payments", "messages", "accounts", "subscriptions"].map((table) =>
          limit4(() =>
            safeCheck(c, `supabase table: ${table}`, async () => {
              const r = await fetchOnce(`${supUrl}/rest/v1/${table}?select=*&limit=1`, {
                headers: { apikey: anonKey!, Authorization: `Bearer ${anonKey!}` },
              }, boundedTimeout(c, 2_500));
              if (!r.ok) return;
              const body = await r.text();
              if (body.startsWith("[") && body.length > 5 && body !== "[]") {
                add(c, {
                  title: `Supabase table "${table}" readable by anonymous users`,
                  severity: "critical",
                  description: `Anyone can SELECT from public.${table} with the anon key embedded in your bundle. Enable RLS and write policies scoped to auth.uid().`,
                  evidence: body.slice(0, 160),
                });
              }
            }),
          ),
        ),
      );
      // Storage bucket listing
      await safeCheck(c, "supabase storage buckets", async () => {
        const r = await fetchOnce(`${supUrl}/storage/v1/bucket`, {
          headers: { apikey: anonKey!, Authorization: `Bearer ${anonKey!}` },
        }, boundedTimeout(c, 2_500));
        if (!r.ok) return;
        const body = await r.text();
        if (body.startsWith("[") && body.length > 5 && body !== "[]") {
          add(c, {
            title: "Supabase Storage buckets listable by anonymous users",
            severity: "high",
            description: "Anonymous callers can enumerate your storage buckets. Restrict bucket-list permission and confirm each bucket's RLS policy.",
            evidence: body.slice(0, 160),
          });
        }
      });
    }
  }

  return { findings: c.findings, diag: c.diag };
}

// ─── AI fix prompts ─────────────────────────────────────────────────────────

// Model selection for the AI layer. Latest-generation Gemini models via the
// Lovable AI Gateway: a fast one for the per-finding fix prompts (8 in
// parallel) and a stronger reasoning model for the single executive summary.
const SCAN_FIX_MODEL = "google/gemini-3.6-flash";
const SCAN_SUMMARY_MODEL = "google/gemini-3.1-pro-preview";

export async function addFixPrompts(findings: Finding[]): Promise<Finding[]> {
  const key = process.env.LOVABLE_API_KEY;
  if (findings.length === 0) return findings;

  for (const f of findings) {
    const plain = fallbackFixPrompt(f);
    f.fix_prompt = plain;
    f.fix_prompts = buildIdeVariants(f, plain);
  }
  if (!key) return findings;

  const provider = createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
  const model = provider(SCAN_FIX_MODEL);

  const rank = { critical: 0, high: 1, medium: 2, low: 3 } as Record<string, number>;
  await Promise.all(
    findings
      .slice()
      .sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9))
      .slice(0, 8)
      .map(async (f) => {
      try {
        const { text } = await withAiTimeout(
          generateText({
            model,
            system:
              "You write copy-paste fix prompts for non-technical founders using AI coding tools like Lovable, Bolt, or Cursor. Output ONLY the prompt the user will paste into their AI tool. No preamble. Keep it under 120 words. Address the AI tool directly: 'Please fix...'.",
            prompt: `Security finding:\nTitle: ${f.title}\nSeverity: ${f.severity}\nDescription: ${f.description}\n${f.evidence ? `Evidence: ${f.evidence}` : ""}\n\nWrite a fix prompt I can paste into Lovable / Bolt / Cursor.`,
          }),
          20_000,
        );
        const plain = text.trim();
        f.fix_prompt = plain;
        f.fix_prompts = buildIdeVariants(f, plain);
      } catch (e) {
        const plain = fallbackFixPrompt(f);
        f.fix_prompt = plain;
        f.fix_prompts = buildIdeVariants(f, plain);
      }
    }),
  );

  return findings;
}

// Derive per-IDE variants from a single AI-generated (or fallback) prompt.
// We wrap rather than run 4 separate AI calls: same content, IDE-specific
// framing so the paste target feels native. Report UI toggles between them.
function buildIdeVariants(f: Finding, plain: string): FindingFixPrompts {
  const evidence = f.evidence ? ` (evidence: ${f.evidence.slice(0, 180)})` : "";
  const location = f.location ? ` in ${f.location}` : "";
  return {
    plain,
    lovable:
      `Please fix this ${f.severity} security finding${location}: ${f.title}.\n\n${plain}\n\n` +
      `Apply the change in the relevant Lovable component, edge function, or Supabase migration. ` +
      `Do not change unrelated behavior.${evidence}`,
    cursor:
      `# Fix: ${f.title} (${f.severity})\n\n` +
      `${plain}\n\n` +
      `Open the affected files${location ? ` (${f.location})` : ""} in Cursor's composer and apply the fix. ` +
      `Keep tests green and confirm the issue no longer appears on a re-scan.${evidence}`,
    bolt:
      `In this Bolt project, fix the ${f.severity} security issue "${f.title}"${location}.\n\n` +
      `${plain}\n\n` +
      `Update the affected files in the StackBlitz workspace and redeploy the preview.${evidence}`,
  };
}

// ─── AI executive summary ───────────────────────────────────────────────────
// Plain-english TL;DR of the scan for non-technical founders. Best-effort:
// returns null if the gateway is unreachable or the key is missing.
export async function generateScanSummary(
  url: string,
  findings: Finding[],
): Promise<string | null> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) return null;

  const provider = createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
  const model = provider(SCAN_SUMMARY_MODEL);

  const counts = { critical: 0, high: 0, medium: 0, low: 0 } as Record<string, number>;
  for (const f of findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;

  const top = findings
    .slice()
    .sort((a, b) => {
      const rank = { critical: 0, high: 1, medium: 2, low: 3 } as Record<string, number>;
      return (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9);
    })
    .slice(0, 8)
    .map((f) => `- [${f.severity}] ${f.title}`)
    .join("\n");

  try {
    const { text } = await withAiTimeout(
      generateText({
        model,
        system:
          "You brief non-technical founders on the security posture of their web app. Be direct, calm, and specific. 3-5 short sentences. No bullet points, no markdown headings. Lead with the bottom line (safe / needs attention / urgent). Do not invent findings that aren't listed.",
        prompt: `URL: ${url}\nTotals: critical=${counts.critical ?? 0}, high=${counts.high ?? 0}, medium=${counts.medium ?? 0}, low=${counts.low ?? 0}\nTop findings:\n${top || "(none)"}\n\nWrite the founder-facing summary.`,
      }),
      25_000,
    );
    return text.trim();
  } catch {
    return null;
  }
}

function fallbackFixPrompt(f: Finding): string {
  const evidence = f.evidence ? ` Evidence: ${f.evidence.slice(0, 220)}` : "";
  return `Please fix this ${f.severity} security issue: ${f.title}. ${f.description ?? "Review the affected configuration and apply the safest production default."}${evidence} Add the fix in the correct server/CDN/app configuration, keep behavior unchanged, and verify the issue no longer appears after a fresh scan.`;
}

function withAiTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timer = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new Error("Timed out")), ms);
  });
  return Promise.race([promise, timer]).finally(() => {
    if (timeout) clearTimeout(timeout);
  }) as Promise<T>;
}