// Cluster related findings across engines into a single issue.
// Deterministic — same input → same clusters, so historical diffs stay stable.

import type { Cluster, Finding, Severity } from "@/lib/engines/types";

const SEVERITY_ORDER: Severity[] = ["info", "low", "medium", "high", "critical"];

function maxSeverity(findings: Finding[]): Severity {
  let max: Severity = "info";
  for (const f of findings) {
    if (SEVERITY_ORDER.indexOf(f.severity) > SEVERITY_ORDER.indexOf(max)) {
      max = f.severity;
    }
  }
  return max;
}

function hashCluster(keys: string[]): string {
  const s = keys.slice().sort().join("|");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Cluster rules — deliberately conservative so we don't fabricate
 * relationships. A finding may appear in multiple clusters, or in none.
 * Findings not covered by any rule are surfaced as singleton clusters.
 */
const RULES: Array<{
  id: string;
  title: string;
  rationale: string;
  match: (f: Finding) => boolean;
}> = [
  {
    id: "transport-policy",
    title: "Weak transport & cookie policy",
    rationale:
      "Findings that together make HTTPS enforcement and session integrity weaker than they appear individually.",
    match: (f) =>
      /hsts|http-only|httponly|samesite|secure flag|mixed content|http\b|tls|http→https|http-to-https/i.test(
        f.title,
      ) ||
      f.engine === "transport" ||
      f.cluster_hint === "transport-policy",
  },
  {
    id: "csp-xss",
    title: "Content Security Policy weakened",
    rationale:
      "CSP directives that combine to allow inline execution or reduce clickjacking protection.",
    match: (f) =>
      /csp\b|content[- ]security[- ]policy|unsafe-inline|unsafe-eval|frame-ancestors|x-frame-options|clickjack/i.test(
        f.title,
      ) || f.cluster_hint === "csp-xss",
  },
  {
    id: "secret-exposure",
    title: "Exposed credentials & source",
    rationale:
      "Secrets, source maps, or backup artifacts reachable without auth — pair up to shorten the path to compromise.",
    match: (f) =>
      /exposed secret|source map|\.env|\.git|backup|jwt|api key|service.role/i.test(
        f.title,
      ) || f.engine === "secrets" || f.cluster_hint === "secret-exposure",
  },
  {
    id: "auth-surface",
    title: "Authentication surface risks",
    rationale:
      "Open redirects, weak auth cookies, or JWT accepts that combine into account-takeover paths.",
    match: (f) =>
      /open redirect|alg:none|oauth|redirect_uri|set-cookie on auth|password reset/i.test(
        f.title,
      ) || f.engine === "auth-surface" || f.cluster_hint === "auth-surface",
  },
  {
    id: "baas-exposure",
    title: "Backend-as-a-Service exposure",
    rationale:
      "Publicly readable Supabase/Firebase resources or storage buckets.",
    match: (f) =>
      /supabase|firebase|pocketbase|storage bucket|rls|realtime database/i.test(
        f.title,
      ) || f.engine === "baas" || f.cluster_hint === "baas-exposure",
  },
];

export function correlate(findings: Finding[]): Cluster[] {
  const clusters: Cluster[] = [];
  const claimed = new Set<string>();

  for (const rule of RULES) {
    const matched = findings.filter((f) => rule.match(f));
    if (matched.length < 2) continue; // singletons handled below
    const keys = matched.map((f) => f.finding_key);
    for (const k of keys) claimed.add(k);
    clusters.push({
      id: `${rule.id}-${hashCluster(keys)}`,
      title: rule.title,
      severity: maxSeverity(matched),
      finding_keys: keys,
      rationale: rule.rationale,
    });
  }

  // Singleton clusters for uncorrelated findings — the UI groups by cluster,
  // so every finding needs a home.
  for (const f of findings) {
    if (claimed.has(f.finding_key)) continue;
    clusters.push({
      id: `single-${f.finding_key}`,
      title: f.title,
      severity: f.severity,
      finding_keys: [f.finding_key],
      rationale: "Standalone finding.",
    });
  }

  // Sort clusters by severity desc, then by size desc.
  clusters.sort((a, b) => {
    const s = SEVERITY_ORDER.indexOf(b.severity) - SEVERITY_ORDER.indexOf(a.severity);
    return s !== 0 ? s : b.finding_keys.length - a.finding_keys.length;
  });

  return clusters;
}