// Server-only scanner engine. Runs against an arbitrary public URL,
// extracts heuristic security findings, then asks Lovable AI Gateway to
// generate copy-paste fix prompts for each finding.

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";

export type Severity = "low" | "medium" | "high" | "critical";

export interface Finding {
  id: string;
  title: string;
  severity: Severity;
  description: string;
  evidence?: string;
  fix_prompt?: string;
}

const SECRET_PATTERNS: Array<{ name: string; re: RegExp; severity: Severity }> = [
  { name: "Supabase service-role JWT", re: /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, severity: "critical" },
  { name: "Supabase sb_secret key", re: /sb_secret_[A-Za-z0-9_-]{20,}/g, severity: "critical" },
  { name: "OpenAI API key", re: /sk-(?:proj-)?[A-Za-z0-9-_]{20,}/g, severity: "critical" },
  { name: "Anthropic API key", re: /sk-ant-[A-Za-z0-9-_]{20,}/g, severity: "critical" },
  { name: "Stripe live secret", re: /sk_live_[A-Za-z0-9]{20,}/g, severity: "critical" },
  { name: "AWS access key", re: /AKIA[0-9A-Z]{16}/g, severity: "critical" },
  { name: "Google API key", re: /AIza[0-9A-Za-z\-_]{35}/g, severity: "high" },
  { name: "Generic .env-style secret", re: /(?:SECRET|API_KEY|PRIVATE_KEY)\s*=\s*["']?[A-Za-z0-9_\-]{16,}/gi, severity: "high" },
];

const SECURITY_HEADERS = [
  { name: "content-security-policy", severity: "medium" as Severity },
  { name: "strict-transport-security", severity: "medium" as Severity },
  { name: "x-content-type-options", severity: "low" as Severity },
  { name: "x-frame-options", severity: "low" as Severity },
  { name: "referrer-policy", severity: "low" as Severity },
];

// Deterministic short key so the same finding has the same id across re-scans.
// Powers triage (dismiss persists) and scan-to-scan diff (NEW/RESOLVED).
export function findingKey(title: string, evidence?: string): string {
  const s = `${title}|${(evidence ?? "").slice(0, 60)}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function makeFinding(partial: Omit<Finding, "id" | "fix_prompt">): Finding {
  return {
    id: findingKey(partial.title, partial.evidence),
    fix_prompt: undefined,
    ...partial,
  };
}

async function fetchText(url: string, timeoutMs = 10_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: { "User-Agent": "VibeSafelyBot/1.0 (+https://vibesafely.app)" },
    });
    const text = await r.text();
    return { ok: r.ok, status: r.status, headers: r.headers, text };
  } finally {
    clearTimeout(t);
  }
}

function extractScripts(html: string, base: URL): string[] {
  const urls = new Set<string>();
  const re = /<script[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    try {
      urls.add(new URL(m[1], base).toString());
    } catch {
      /* ignore */
    }
  }
  return Array.from(urls).slice(0, 8);
}

export async function runStarterScan(targetUrl: string): Promise<Finding[]> {
  const url = new URL(targetUrl);
  const findings: Finding[] = [];

  // 1. Fetch root.
  let root;
  try {
    root = await fetchText(url.toString());
  } catch (e) {
    findings.push(
      makeFinding({
        title: "Site unreachable",
        severity: "high",
        description: `Could not fetch ${url.toString()}: ${(e as Error).message}`,
      }),
    );
    return findings;
  }

  // 2. HTTPS
  if (url.protocol !== "https:") {
    findings.push(
      makeFinding({
        title: "Site served over plain HTTP",
        severity: "high",
        description: "Traffic to your app is unencrypted. Anyone on the network can read tokens and session data.",
      }),
    );
  }

  // 3. Security headers
  for (const h of SECURITY_HEADERS) {
    if (!root.headers.get(h.name)) {
      findings.push(
        makeFinding({
          title: `Missing ${h.name} header`,
          severity: h.severity,
          description: `The response does not include a ${h.name} header. This weakens browser-level protections.`,
        }),
      );
    }
  }

  // 4. Permissive CORS
  const cors = root.headers.get("access-control-allow-origin");
  if (cors === "*") {
    findings.push(
      makeFinding({
        title: "Wildcard CORS on root response",
        severity: "medium",
        description: "Access-Control-Allow-Origin: * allows any site to read responses from your origin in some flows.",
      }),
    );
  }

  // 5. Secret scan on HTML
  await scanForSecrets(root.text, url.toString(), findings);

  // 6. Mixed-content quick scan (https page loading http resources)
  if (url.protocol === "https:" && /src=["']http:\/\//i.test(root.text)) {
    findings.push(
      makeFinding({
        title: "Mixed content",
        severity: "medium",
        description: "The HTTPS page loads at least one resource over plain HTTP. Browsers may block it and it weakens HTTPS.",
      }),
    );
  }

  // 7. Scripts: pull up to 8 bundle URLs, scan each for secrets
  const scripts = extractScripts(root.text, url);
  for (const s of scripts) {
    try {
      const r = await fetchText(s, 8_000);
      if (r.ok) await scanForSecrets(r.text, s, findings);
    } catch {
      /* ignore individual asset failures */
    }
  }

  // 8. robots.txt sanity
  try {
    const robots = await fetchText(new URL("/robots.txt", url).toString(), 5_000);
    if (robots.ok && /Disallow:\s*\/admin/i.test(robots.text)) {
      findings.push(
        makeFinding({
          title: "Admin path leaked via robots.txt",
          severity: "low",
          description: "robots.txt names an /admin path. Attackers read robots.txt to discover hidden routes.",
        }),
      );
    }
  } catch {
    /* ignore */
  }

  // 9. /.env or /.git probe
  for (const path of [".env", ".git/config"]) {
    try {
      const r = await fetchText(new URL("/" + path, url).toString(), 5_000);
      if (r.ok && r.status === 200 && r.text.length > 5 && !/<html/i.test(r.text)) {
        findings.push(
          makeFinding({
            title: `Publicly accessible /${path}`,
            severity: "critical",
            description: `/${path} returns a 200 with non-HTML content — it's being served to the public internet.`,
            evidence: r.text.slice(0, 200),
          }),
        );
      }
    } catch {
      /* ignore */
    }
  }

  // 10. Supabase URL detection without RLS check (informational gate)
  const supabaseMatch = root.text.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/);
  if (supabaseMatch) {
    findings.push(
      makeFinding({
        title: "Supabase project detected — confirm RLS is enabled",
        severity: "low",
        description: `Detected Supabase project URL ${supabaseMatch[0]} in your bundle. Make sure every public table has Row-Level Security policies; Lovable's Deep Scan probes them.`,
      }),
    );
  }

  return findings;
}

// =============== DEEP SCAN ===============
// Adds: cookie flag audit, CSP value analysis, open-redirect probe,
// JSON endpoint probing, multi-page crawl (up to N pages) with secret +
// header re-checks per page, form CSRF heuristics, and Supabase public-table
// probe when the bundle exposes a Supabase URL.

const DEEP_MAX_PAGES = 8;

export async function runDeepScan(targetUrl: string): Promise<Finding[]> {
  const url = new URL(targetUrl);
  // Start from the starter findings so deep is a superset.
  const findings = await runStarterScan(targetUrl);
  const seenTitles = new Set(findings.map((f) => f.title));
  const add = (f: Omit<Finding, "id" | "fix_prompt">) => {
    if (seenTitles.has(f.title)) return;
    seenTitles.add(f.title);
    findings.push(makeFinding(f));
  };

  let root;
  try {
    root = await fetchText(url.toString());
  } catch {
    return findings;
  }

  // CSP value analysis
  const csp = root.headers.get("content-security-policy");
  if (csp) {
    if (/'unsafe-inline'/.test(csp)) {
      add({
        title: "CSP allows 'unsafe-inline'",
        severity: "medium",
        description: "Your Content-Security-Policy permits inline scripts/styles, which defeats most XSS protections CSP provides.",
        evidence: csp.slice(0, 160),
      });
    }
    if (/'unsafe-eval'/.test(csp)) {
      add({
        title: "CSP allows 'unsafe-eval'",
        severity: "medium",
        description: "CSP allows eval(). Any XSS becomes much more powerful.",
        evidence: csp.slice(0, 160),
      });
    }
    if (/default-src\s+\*/.test(csp)) {
      add({
        title: "CSP default-src is wildcard",
        severity: "medium",
        description: "default-src * effectively disables CSP. Tighten to specific origins.",
      });
    }
  }

  // Cookie flag audit
  const cookies = root.headers.get("set-cookie");
  if (cookies) {
    if (!/;\s*Secure/i.test(cookies)) {
      add({
        title: "Cookies set without Secure flag",
        severity: "medium",
        description: "Set-Cookie headers don't include Secure, so cookies can travel over plain HTTP.",
      });
    }
    if (!/;\s*HttpOnly/i.test(cookies)) {
      add({
        title: "Cookies set without HttpOnly",
        severity: "medium",
        description: "Cookies are readable from JavaScript. If you store session tokens in them, XSS can steal sessions.",
      });
    }
    if (!/;\s*SameSite=/i.test(cookies)) {
      add({
        title: "Cookies missing SameSite",
        severity: "low",
        description: "Without SameSite, cookies are sent on cross-site requests and may enable CSRF.",
      });
    }
  }

  // HSTS strength
  const hsts = root.headers.get("strict-transport-security");
  if (hsts && !/max-age=(?:[3-9]\d{6,}|[1-9]\d{7,})/.test(hsts)) {
    add({
      title: "Weak HSTS max-age",
      severity: "low",
      description: "HSTS max-age is below 6 months. Recommended: at least 15768000 (6 months), ideally 31536000 (1 year).",
      evidence: hsts,
    });
  }

  // Form CSRF heuristics
  const forms = root.text.match(/<form[\s\S]*?<\/form>/gi) ?? [];
  for (const f of forms) {
    const isPost = /method=["']?post/i.test(f);
    if (!isPost) continue;
    if (!/csrf|authenticity_token|x[_-]token/i.test(f)) {
      add({
        title: "POST form without obvious CSRF token",
        severity: "low",
        description: "Found a <form method=\"post\"> with no field that looks like a CSRF token. Confirm your backend rejects cross-site POSTs (SameSite cookies or token).",
      });
      break;
    }
  }

  // Open redirect probe — common params
  for (const param of ["next", "redirect", "return", "url"]) {
    try {
      const probe = new URL(url.toString());
      probe.searchParams.set(param, "https://evil.example.com/");
      const r = await fetch(probe.toString(), {
        redirect: "manual",
        signal: AbortSignal.timeout(5_000),
        headers: { "User-Agent": "VibeSafelyBot/1.0" },
      });
      const loc = r.headers.get("location") ?? "";
      if (r.status >= 300 && r.status < 400 && /evil\.example\.com/.test(loc)) {
        add({
          title: `Open redirect via ?${param}=`,
          severity: "high",
          description: `The app follows the ?${param}= parameter to an attacker-controlled domain. Phishers can craft links that look like yours but bounce to their site.`,
          evidence: `Location: ${loc}`,
        });
        break;
      }
    } catch {
      /* ignore */
    }
  }

  // Crawl same-origin links (depth 1, up to DEEP_MAX_PAGES) and re-run light checks.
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
    } catch {
      /* ignore */
    }
  }

  for (const link of links) {
    try {
      const r = await fetchText(link, 8_000);
      if (!r.ok) continue;
      // Re-scan body for secrets across pages.
      const before = findings.length;
      await scanForSecrets(r.text, link, findings);
      // Keep titles set in sync with what scanForSecrets pushed.
      for (let i = before; i < findings.length; i++) seenTitles.add(findings[i].title);
    } catch {
      /* ignore */
    }
  }

  // Supabase project probe — try common public tables anonymously.
  const supMatch = root.text.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/);
  if (supMatch) {
    const anonMatch = root.text.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g);
    const anonKey = (anonMatch ?? []).find((m) => {
      try {
        const p = JSON.parse(atob(m.split(".")[1]));
        return p.role === "anon";
      } catch {
        return false;
      }
    });
    if (anonKey) {
      for (const table of ["profiles", "users", "orders", "payments", "messages"]) {
        try {
          const r = await fetch(`${supMatch[0]}/rest/v1/${table}?select=*&limit=1`, {
            headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
            signal: AbortSignal.timeout(5_000),
          });
          if (r.ok) {
            const body = await r.text();
            if (body.startsWith("[") && body.length > 5) {
              add({
                title: `Supabase table "${table}" readable by anonymous users`,
                severity: "critical",
                description: `Anyone can SELECT from public.${table} with the anon key embedded in your bundle. Enable RLS and write policies scoped to auth.uid().`,
                evidence: body.slice(0, 160),
              });
            }
          }
        } catch {
          /* ignore */
        }
      }
    }
  }

  return findings;
}

async function scanForSecrets(text: string, source: string, findings: Finding[]) {
  for (const p of SECRET_PATTERNS) {
    const matches = text.match(p.re);
    if (!matches) continue;
    // dedupe and skip obvious public/anon JWTs (role=anon)
    const filtered = matches.filter((m) => {
      if (p.name.includes("JWT")) {
        try {
          const payload = JSON.parse(atob(m.split(".")[1]));
          if (payload.role === "anon") return false; // safe
          return payload.role === "service_role";
        } catch {
          return false;
        }
      }
      return true;
    });
    if (filtered.length === 0) continue;
    findings.push(
      makeFinding({
        title: `Exposed secret: ${p.name}`,
        severity: p.severity,
        description: `Found a ${p.name} in ${source}. Anyone viewing your site can extract it.`,
        evidence: filtered[0].slice(0, 80) + "…",
      }),
    );
  }
}

// ============== AI fix prompts ==============

export async function addFixPrompts(findings: Finding[]): Promise<Finding[]> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key || findings.length === 0) return findings;

  const provider = createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
  const model = provider("google/gemini-3-flash-preview");

  await Promise.all(
    findings.map(async (f) => {
      try {
        const { text } = await generateText({
          model,
          system:
            "You write copy-paste fix prompts for non-technical founders using AI coding tools like Lovable, Bolt, or Cursor. Output ONLY the prompt the user will paste into their AI tool. No preamble. Keep it under 120 words. Address the AI tool directly: 'Please fix...'.",
          prompt: `Security finding:\nTitle: ${f.title}\nSeverity: ${f.severity}\nDescription: ${f.description}\n${f.evidence ? `Evidence: ${f.evidence}` : ""}\n\nWrite a fix prompt I can paste into Lovable / Bolt / Cursor.`,
        });
        f.fix_prompt = text.trim();
      } catch (e) {
        f.fix_prompt = `(AI fix prompt unavailable: ${(e as Error).message})`;
      }
    }),
  );

  return findings;
}