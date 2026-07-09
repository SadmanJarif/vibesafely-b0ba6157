// Maps the legacy scanner's per-check labels (from safeCheck / progress
// events) into the v2 engine buckets. This is the bridge between the
// existing heuristic scanner and the new engine framework: every
// safeCheck() call is attributed to one engine, so the runner can transition
// engine states live without splitting scanner.server.ts into 10 files.

import type { EngineName } from "./types";

export const ENGINE_VERSIONS: Record<EngineName, string> = {
  recon: "2.0.0",
  transport: "2.0.0",
  headers: "2.0.0",
  "surface-crawl": "2.0.0",
  secrets: "2.0.0",
  baas: "2.0.0",
  "auth-surface": "2.0.0",
  api: "2.0.0",
  "client-hygiene": "2.0.0",
  "ai-ide": "2.0.0",
  "ai-reviewer": "2.0.0",
};

// Ordered rules — first match wins. Kept alongside the regex-heavy scanner so
// new checks are easy to add.
const LABEL_RULES: Array<{ engine: EngineName; test: RegExp }> = [
  { engine: "transport", test: /\b(hsts|mixed content|tls|https?|redirect chain|ocsp|cert)\b/i },
  { engine: "headers", test: /\b(csp|cors|clickjack|frame-ancestors|permissions-policy|referrer-policy|coop|coep|corp|set-cookie|cookie flag)\b/i },
  { engine: "secrets", test: /\b(secret|sourcemap|source map|\.env|\.git|backup|config file|admin probe)\b/i },
  { engine: "baas", test: /\b(supabase|firebase|s3:|storage bucket|rtdb)\b/i },
  { engine: "auth-surface", test: /\b(open[- ]redirect|oauth|redirect_uri|jwt|password reset|auth endpoint)\b/i },
  { engine: "api", test: /\b(graphql|api[- ]probe|introspection|cors reflection)\b/i },
  { engine: "surface-crawl", test: /\b(crawl|sitemap|robots|links?)\b/i },
  { engine: "client-hygiene", test: /\b(sri|vuln|vulnerable|stack trace|pii|debug|fingerprint|server software)\b/i },
  { engine: "recon", test: /\b(fetch root|dns|ct log|subdomain|tech)\b/i },
  { engine: "ai-ide", test: /\b(ai[- ]ide|lovable|bolt|cursor|vite|next\.js)\b/i },
  { engine: "ai-reviewer", test: /\b(fix guidance|final report|ai summary|reviewer)\b/i },
];

export function engineForLabel(label: string): EngineName {
  for (const rule of LABEL_RULES) {
    if (rule.test.test(label)) return rule.engine;
  }
  return "surface-crawl"; // safe default — most unlabeled probes are crawl work
}

// Engines active for each scan tier. Starter runs a subset; deep + continuous
// run the full pipeline. Kept small so the live UI has stable rows.
export function enginesForTier(
  tier: "starter" | "deep" | "continuous",
): EngineName[] {
  if (tier === "starter") {
    return ["recon", "transport", "headers", "secrets", "client-hygiene", "ai-reviewer"];
  }
  return [
    "recon",
    "transport",
    "headers",
    "surface-crawl",
    "secrets",
    "baas",
    "auth-surface",
    "api",
    "client-hygiene",
    "ai-ide",
    "ai-reviewer",
  ];
}