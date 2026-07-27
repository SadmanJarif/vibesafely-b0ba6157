// Plain-English translation layer for scanner findings.
// Pure functions — no I/O — so they're easy to unit-test and safe on the client.

import type { Finding } from "@/components/scans/types";
import { categoryForTitle } from "@/components/scans/utils";

export type RiskBucket = "critical" | "attention" | "practices" | "safe";

export const BUCKET_META: Record<
  RiskBucket,
  { dot: string; label: string; blurb: string; accent: string }
> = {
  critical: {
    dot: "🔴",
    label: "Critical risk",
    blurb: "Private data or secret keys are reachable from the open internet.",
    accent: "border-destructive/50 bg-destructive/5",
  },
  attention: {
    dot: "🟡",
    label: "Needs attention",
    blurb: "Missing safety rules or gaps in who's allowed to do what.",
    accent: "border-amber-500/40 bg-amber-500/5",
  },
  practices: {
    dot: "🔵",
    label: "Good-practice improvements",
    blurb: "Small settings that make your app harder to attack.",
    accent: "border-primary/40 bg-primary/5",
  },
  safe: {
    dot: "🟢",
    label: "Looks good",
    blurb: "Checks that passed — nothing to do here.",
    accent: "border-primary/30 bg-primary/5",
  },
};

export function bucketFor(f: Finding): RiskBucket {
  const sev = String(f.severity ?? "info").toLowerCase();
  const cat = f.category ?? categoryForTitle(f.title);
  if (sev === "critical") return "critical";
  if (sev === "high") return cat === "secrets" || cat === "database" ? "critical" : "attention";
  if (sev === "medium") return "attention";
  if (sev === "info") return "safe";
  return "practices";
}

type Plain = { title: string; what: string; why: string; how: string };

// Category-level fallbacks, written for someone who has never heard of CORS.
const BY_CATEGORY: Record<string, Plain> = {
  secrets: {
    title: "A private key is visible in your app",
    what: "We found a password-like key inside the code your visitors download.",
    why: "Anyone who opens your site can copy that key and use it as if they were you — reading your data, sending emails, or spending your credits.",
    how: "Move the key to a server-side secret, then create a brand-new key and delete the old one.",
  },
  database: {
    title: "Your database is open to strangers",
    what: "Your database answered our request even though we never signed in.",
    why: "If we can read it without an account, so can anyone else — including your users' personal data.",
    how: "Turn on row-level security and add rules so people can only see their own rows.",
  },
  auth: {
    title: "Sign-in isn't fully locked down",
    what: "A page or action that should require an account worked without one.",
    why: "Someone could reach admin-only screens or other people's data just by knowing the link.",
    how: "Require a signed-in session on that route and check the user owns the data before returning it.",
  },
  headers: {
    title: "Some browser safety switches are off",
    what: "Your site doesn't tell browsers to switch on their built-in protections.",
    why: "Without them, an attacker can more easily inject scripts or hide your site inside theirs to trick users.",
    how: "Add the recommended response headers — it's a config change, not a rewrite.",
  },
  files: {
    title: "Internal files are downloadable",
    what: "A file meant for your machine is being served to the public web.",
    why: "Those files often contain keys, database URLs, or your source code.",
    how: "Stop deploying that file and rotate anything sensitive it contained.",
  },
  transport: {
    title: "The connection isn't fully secure",
    what: "Part of your site loads over an unencrypted or misconfigured connection.",
    why: "On shared Wi-Fi, someone nearby could read or change what your users see.",
    how: "Force HTTPS everywhere and enable HSTS.",
  },
  cors: {
    title: "Other websites can call your API",
    what: "Your API tells browsers that any website is allowed to talk to it.",
    why: "A malicious page could make requests using your logged-in users' sessions.",
    how: "Allow only your own domain instead of the wildcard.",
  },
  cookies: {
    title: "Login cookies aren't protected",
    what: "Cookies that keep users signed in are missing their safety flags.",
    why: "Scripts or network snoopers could steal a session and log in as that user.",
    how: "Set Secure, HttpOnly and SameSite on session cookies.",
  },
  client: {
    title: "Something leaks details about your stack",
    what: "Your app reveals versions, internal errors, or outdated libraries.",
    why: "Attackers use these hints to pick an exploit that's known to work.",
    how: "Hide detailed errors in production and update the flagged libraries.",
  },
  other: {
    title: "A security check needs a look",
    what: "We spotted a setting that doesn't match safe defaults.",
    why: "On its own it's minor, but it makes other attacks easier.",
    how: "Follow the fix prompt below and re-run the scan.",
  },
};

/** Translate one raw finding into consumer-friendly copy. */
export function toPlain(f: Finding): Plain & { bucket: RiskBucket } {
  const cat = f.category ?? categoryForTitle(f.title);
  const base = BY_CATEGORY[cat] ?? BY_CATEGORY.other;
  return {
    bucket: bucketFor(f),
    // Keep the scanner's own title — it's specific — but fall back to plain copy.
    title: humanTitle(f.title) || base.title,
    what: f.description?.trim() || base.what,
    why: base.why,
    how: base.how,
  };
}

const JARGON: Array<[RegExp, string]> = [
  [/\bRLS\b/gi, "database access rules"],
  [/\bCORS\b/gi, "cross-site request rules"],
  [/\bCSP\b/gi, "script safety policy"],
  [/\bSSRF\b/gi, "server request forgery"],
  [/\bHSTS\b/gi, "forced HTTPS"],
  [/\bSRI\b/gi, "script integrity check"],
  [/\bIDOR\b/gi, "other people's data access"],
  [/\bXSS\b/gi, "script injection"],
  [/\bJWT\b/gi, "login token"],
  [/\bPII\b/gi, "personal data"],
  [/\bSQLi\b/gi, "database injection"],
  [/\bTLS\b/gi, "encryption"],
];

export function humanTitle(title?: string): string {
  let t = String(title ?? "").trim();
  if (!t) return "";
  for (const [re, replacement] of JARGON) t = t.replace(re, replacement);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function scoreStatus(score: number): {
  label: string;
  line: string;
  tone: "safe" | "attention" | "action";
} {
  if (score >= 85)
    return {
      label: "Safe to launch",
      line: "No serious problems found. Keep an eye on the smaller items below.",
      tone: "safe",
    };
  if (score >= 60)
    return {
      label: "Needs attention",
      line: "Nothing catastrophic, but fix the highlighted items before you promote your app.",
      tone: "attention",
    };
  return {
    label: "Action required",
    line: "We found something that can expose your data today. Start at the top of the list.",
    tone: "action",
  };
}

export function groupByBucket(findings: Finding[]): Record<RiskBucket, Finding[]> {
  const out: Record<RiskBucket, Finding[]> = {
    critical: [],
    attention: [],
    practices: [],
    safe: [],
  };
  for (const f of findings) out[bucketFor(f)].push(f);
  return out;
}
