// Adapts the legacy scanner's Finding shape into the v2 Finding contract.
// This preserves backward-compat while every check gets a stable
// finding_key, confidence, evidence union entry, and engine attribution.

import type { Finding as LegacyFinding } from "@/lib/scanner.server";
import type {
  Evidence,
  Finding,
  Confidence,
  Severity,
  EngineName,
  StandardFinding,
  Category,
  FixPrompts,
} from "@/lib/engines/types";
import { ENGINE_VERSIONS } from "./registry.server";

function severityForV2(s: LegacyFinding["severity"]): Severity {
  // Legacy scanner emits low|medium|high|critical — same wire values.
  return s;
}

// Rough confidence heuristic: hard-evidence titles ("Exposed secret", "alg:none")
// are `confirmed`; header/CSP presence checks are `likely`; anything else is
// `heuristic`. Engines that gain real proof upstream will overwrite this.
function confidenceFor(title: string): Confidence {
  if (/exposed secret|alg:none|open s3 bucket|firebase realtime database readable|source map publicly exposed|graphql introspection enabled|publicly accessible|open redirect via/i.test(title)) {
    return "confirmed";
  }
  if (/missing \d+ security header|weak hsts|cookies? (set without|missing)|csp allows|mixed content|no clickjacking/i.test(title)) {
    return "likely";
  }
  return "heuristic";
}

// Guess an engine for a legacy finding by title patterns.
function engineForTitle(title: string): EngineName {
  const t = title.toLowerCase();
  if (/exposed secret|source map|\.env|\.git|backup|admin.*surface/.test(t)) return "secrets";
  if (/hsts|mixed content|http\b|tls|cert/.test(t)) return "transport";
  if (/csp|cors|clickjack|cookie|frame-ancestors|security header|referrer-policy/.test(t)) return "headers";
  if (/supabase|firebase|s3 bucket|storage/.test(t)) return "baas";
  if (/open redirect|jwt|oauth|password reset|reflected/.test(t)) return "auth-surface";
  if (/graphql/.test(t)) return "api";
  if (/sri|jquery|bootstrap|lodash|angular|pii|stack trace|server software/.test(t)) return "client-hygiene";
  if (/directory listing|crawl|robots/.test(t)) return "surface-crawl";
  return "recon";
}

function evidenceFor(f: LegacyFinding): Evidence[] {
  const raw = f.evidence?.trim();
  const title = f.title.toLowerCase();
  if (!raw) {
    return [{ kind: "http_response", url: "(target)", status: 0, snippet: f.description.slice(0, 200) }];
  }
  if (/bundle|source map|\.js\b/.test(title)) {
    return [{ kind: "bundle_match", file_url: "(bundle)", pattern: f.title, match: raw }];
  }
  if (/header|hsts|cors|csp|cookie/.test(title)) {
    return [{ kind: "header", name: title.split(" ").slice(0, 3).join(" "), value: raw }];
  }
  if (/dns|subdomain|ct log/.test(title)) {
    return [{ kind: "dns", record: "A/AAAA/TXT", value: raw }];
  }
  if (/tls|cert|cipher/.test(title)) {
    return [{ kind: "tls", field: title, value: raw }];
  }
  if (/supabase|firebase|s3|storage/.test(title)) {
    return [{ kind: "baas_probe", provider: "detected", endpoint: raw, readable: true }];
  }
  if (/open redirect|graphql|reflected/.test(title)) {
    return [{ kind: "reproduce_curl", command: `curl -i '${raw}'`, expected: f.description.slice(0, 200) }];
  }
  return [{ kind: "http_response", url: "(target)", status: 200, snippet: raw.slice(0, 200) }];
}

export function normalizeLegacyFindings(
  legacy: LegacyFinding[],
  opts: { host: string; nowIso: string },
): Finding[] {
  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const l of legacy) {
    const engine = engineForTitle(l.title);
    const finding_key = `${opts.host}:${engine}:${l.id}`;
    if (seen.has(finding_key)) continue;
    seen.add(finding_key);
    out.push({
      finding_key,
      engine,
      engine_version: ENGINE_VERSIONS[engine],
      title: l.title,
      severity: severityForV2(l.severity),
      confidence: confidenceFor(l.title),
      category: (l.category as Category | undefined) ?? categoryForTitle(l.title),
      evidence: evidenceFor(l),
      remediation: l.description,
      references: [],
      first_seen_at: opts.nowIso,
      last_seen_at: opts.nowIso,
      fix_prompts: l.fix_prompts
        ? {
            plain: l.fix_prompts.plain,
            lovable: l.fix_prompts.lovable,
            cursor: l.fix_prompts.cursor,
            bolt: l.fix_prompts.bolt,
          }
        : l.fix_prompt
          ? { plain: l.fix_prompt }
          : undefined,
    });
  }
  return out;
}

// Project a legacy scanner Finding into the v2 StandardFinding shape used
// by the report UI. Category comes from the scanner's inferred category
// (falling back to a title heuristic for older stored findings); fix_prompts
// are guaranteed to have all four IDE variants (falls back to `plain`).
export function toStandardFinding(
  l: LegacyFinding,
  opts: { scanId?: string; nowIso: string },
): StandardFinding {
  const category = (l.category as Category | undefined) ?? categoryForTitle(l.title);
  const plain = l.fix_prompts?.plain ?? l.fix_prompt ?? "";
  const fix_prompts: FixPrompts = {
    plain,
    lovable: l.fix_prompts?.lovable ?? plain,
    cursor: l.fix_prompts?.cursor ?? plain,
    bolt: l.fix_prompts?.bolt ?? plain,
  };
  return {
    id: l.id,
    scan_id: opts.scanId,
    severity: l.severity,
    category,
    title: l.title,
    location: l.location ?? "",
    evidence: l.evidence ?? l.description,
    fix_prompt: plain,
    fix_prompts,
    status: "open",
    first_seen: opts.nowIso,
    last_seen: opts.nowIso,
  };
}

function categoryForTitle(title: string): Category {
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