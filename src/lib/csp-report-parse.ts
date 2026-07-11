// Pure parser for CSP reports. Extracted from the route so it can be unit
// tested without pulling in TanStack's route file plumbing.
import { z } from "zod";

const legacy = z
  .object({
    "csp-report": z
      .object({
        "document-uri": z.string().optional(),
        referrer: z.string().optional(),
        "violated-directive": z.string().optional(),
        "effective-directive": z.string().optional(),
        "blocked-uri": z.string().optional(),
        "source-file": z.string().optional(),
        "line-number": z.number().optional(),
        "column-number": z.number().optional(),
        "script-sample": z.string().optional(),
        disposition: z.string().optional(),
        "status-code": z.number().optional(),
      })
      .partial(),
  })
  .transform((v) => v["csp-report"]);

const clientShape = z.object({
  documentURI: z.string().max(2048).optional(),
  referrer: z.string().max(2048).optional(),
  violatedDirective: z.string().max(256).optional(),
  effectiveDirective: z.string().max(256).optional(),
  blockedURI: z.string().max(2048).optional(),
  sourceFile: z.string().max(2048).optional(),
  lineNumber: z.number().int().nonnegative().optional(),
  columnNumber: z.number().int().nonnegative().optional(),
  sample: z.string().max(1024).optional(),
  disposition: z.string().max(64).optional(),
  statusCode: z.number().int().optional(),
}).refine(
  (v) =>
    v.violatedDirective != null ||
    v.effectiveDirective != null ||
    v.blockedURI != null ||
    v.documentURI != null,
  { message: "empty csp report" },
);

export type CspReportRowInput = {
  document_uri: string | null;
  referrer: string | null;
  violated_directive: string | null;
  effective_directive: string | null;
  blocked_uri: string | null;
  source_file: string | null;
  line_number: number | null;
  column_number: number | null;
  script_sample: string | null;
  disposition: string | null;
  status_code: number | null;
  user_agent: string | null;
  ip_hash: string | null;
};

export function parseCspReport(
  input: unknown,
  userAgent: string | null,
  ipHash: string | null,
): CspReportRowInput | null {
  const l = legacy.safeParse(input);
  if (l.success) {
    const r = l.data ?? {};
    return {
      document_uri: r["document-uri"] ?? null,
      referrer: r.referrer ?? null,
      violated_directive: r["violated-directive"] ?? null,
      effective_directive: r["effective-directive"] ?? null,
      blocked_uri: r["blocked-uri"] ?? null,
      source_file: r["source-file"] ?? null,
      line_number: r["line-number"] ?? null,
      column_number: r["column-number"] ?? null,
      script_sample: r["script-sample"] ?? null,
      disposition: r.disposition ?? null,
      status_code: r["status-code"] ?? null,
      user_agent: userAgent,
      ip_hash: ipHash,
    };
  }
  const c = clientShape.safeParse(input);
  if (!c.success) return null;
  const r = c.data;
  return {
    document_uri: r.documentURI ?? null,
    referrer: r.referrer ?? null,
    violated_directive: r.violatedDirective ?? null,
    effective_directive: r.effectiveDirective ?? null,
    blocked_uri: r.blockedURI ?? null,
    source_file: r.sourceFile ?? null,
    line_number: r.lineNumber ?? null,
    column_number: r.columnNumber ?? null,
    script_sample: r.sample ?? null,
    disposition: r.disposition ?? null,
    status_code: r.statusCode ?? null,
    user_agent: userAgent,
    ip_hash: ipHash,
  };
}

export async function hashIpForCsp(ip: string | null): Promise<string | null> {
  if (!ip) return null;
  try {
    const salt = process.env.CSP_IP_SALT ?? "vibesafely-csp";
    const buf = new TextEncoder().encode(`${salt}:${ip}`);
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}