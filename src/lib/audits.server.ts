/**
 * Phase 2 — quality audits beyond security.
 *
 * Pure, dependency-free checks over the already-fetched root HTML + response
 * headers, so they cost no extra network round-trips and can be unit-tested
 * with fixtures. The scanner calls `collectQualityFindings()` once per scan
 * and feeds the results through its normal `add()` dedupe path.
 *
 * Categories introduced here: seo, aeo (answer-engine optimisation),
 * accessibility, performance, privacy.
 */

export type AuditSeverity = "low" | "medium" | "high" | "critical";
export type AuditCategory = "seo" | "aeo" | "accessibility" | "performance" | "privacy";

export interface AuditFinding {
  title: string;
  severity: AuditSeverity;
  description: string;
  evidence?: string;
  category: AuditCategory;
}

export interface AuditInput {
  url: string;
  html: string;
  /** Plain object of lower-cased response headers. */
  headers: Record<string, string>;
  /** Wall-clock ms for the root document fetch, when the caller measured it. */
  ttfbMs?: number;
  /** Byte length of the root HTML document, when known. */
  htmlBytes?: number;
}

// ── tiny HTML helpers (regex-based on purpose: no DOM in the worker) ────────

function tagMatches(html: string, tag: string): string[] {
  const re = new RegExp(`<${tag}\\b[^>]*>`, "gi");
  return html.match(re) ?? [];
}

function attr(tagHtml: string, name: string): string | null {
  const re = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = tagHtml.match(re);
  if (!m) return null;
  return (m[2] ?? m[3] ?? m[4] ?? "").trim();
}

function metaContent(html: string, key: "name" | "property", value: string): string | null {
  for (const t of tagMatches(html, "meta")) {
    const k = attr(t, key);
    if (k && k.toLowerCase() === value.toLowerCase()) return attr(t, "content");
  }
  return null;
}

function textOf(html: string, tag: string): string[] {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi");
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push(m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
  return out;
}

// ── SEO ─────────────────────────────────────────────────────────────────────

function auditSeo(i: AuditInput, out: AuditFinding[]) {
  const html = i.html;
  const title = textOf(html, "title")[0] ?? "";
  if (!title) {
    out.push({
      category: "seo", severity: "medium", title: "Missing <title>",
      description: "The page has no title tag, so search results and browser tabs fall back to the URL.",
    });
  } else if (title.length > 60) {
    out.push({
      category: "seo", severity: "low", title: "Title tag too long",
      description: "Titles longer than ~60 characters get truncated in search results. Lead with the keyword.",
      evidence: `${title.length} chars: ${title.slice(0, 80)}`,
    });
  }

  const desc = metaContent(html, "name", "description");
  if (!desc) {
    out.push({
      category: "seo", severity: "medium", title: "Missing meta description",
      description: "Without a meta description, search engines invent a snippet from page text. Add a 120–160 character summary.",
    });
  } else if (desc.length > 160) {
    out.push({
      category: "seo", severity: "low", title: "Meta description too long",
      description: "Descriptions over ~160 characters are cut off. Tighten it to one clear sentence.",
      evidence: `${desc.length} chars`,
    });
  }

  const h1s = textOf(html, "h1");
  if (h1s.length === 0) {
    out.push({
      category: "seo", severity: "medium", title: "No H1 heading",
      description: "Every page needs exactly one H1 describing its topic. Screen readers and crawlers both rely on it.",
    });
  } else if (h1s.length > 1) {
    out.push({
      category: "seo", severity: "low", title: "Multiple H1 headings",
      description: "More than one H1 blurs the page topic. Demote the extras to H2.",
      evidence: `${h1s.length} H1 tags`,
    });
  }

  const hasCanonical = tagMatches(html, "link").some(
    (t) => (attr(t, "rel") ?? "").toLowerCase() === "canonical",
  );
  if (!hasCanonical) {
    out.push({
      category: "seo", severity: "low", title: "Missing canonical link",
      description: "A canonical tag tells search engines which URL is authoritative and prevents duplicate-content splits.",
    });
  }

  if (!metaContent(html, "property", "og:title") || !metaContent(html, "property", "og:description")) {
    out.push({
      category: "seo", severity: "low", title: "Incomplete Open Graph tags",
      description: "Links shared to Slack, X or LinkedIn will render without a title/description card. Add og:title, og:description and og:image.",
    });
  }

  const robots = (metaContent(html, "name", "robots") ?? "").toLowerCase();
  const xRobots = (i.headers["x-robots-tag"] ?? "").toLowerCase();
  if (robots.includes("noindex") || xRobots.includes("noindex")) {
    out.push({
      category: "seo", severity: "high", title: "Page is set to noindex",
      description: "This page tells search engines not to index it. If that's not deliberate, remove the noindex directive — the page is invisible in search.",
      evidence: robots.includes("noindex") ? `meta robots: ${robots}` : `x-robots-tag: ${xRobots}`,
    });
  }

  if (!/<html[^>]*\blang\s*=/i.test(html)) {
    out.push({
      category: "seo", severity: "low", title: "Missing lang attribute on <html>",
      description: "Set lang (e.g. lang=\"en\") so search engines and screen readers know the document language.",
    });
  }
}

// ── AEO (answer engines / LLM crawlers) ─────────────────────────────────────

function auditAeo(i: AuditInput, out: AuditFinding[]) {
  const html = i.html;
  const ldJson = /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>/i.test(html);
  if (!ldJson) {
    out.push({
      category: "aeo", severity: "medium", title: "No JSON-LD structured data",
      description: "Answer engines (ChatGPT, Perplexity, Google AI Overviews) lean on schema.org JSON-LD to understand what your product is. Add an Organization or SoftwareApplication block.",
    });
  } else if (!/"@type"\s*:\s*"FAQPage"/i.test(html)) {
    out.push({
      category: "aeo", severity: "low", title: "No FAQPage schema",
      description: "FAQ schema is the highest-yield format for AI answer citations. Mark up your top questions as FAQPage JSON-LD.",
    });
  }

  const text = html.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length < 500) {
    out.push({
      category: "aeo", severity: "medium", title: "Little server-rendered text",
      description: "The HTML served to crawlers contains almost no readable text, so LLM crawlers (which usually do not run JavaScript) see an empty page. Server-render your key copy.",
      evidence: `${text.length} characters of text in the raw HTML`,
    });
  }

  if (!/<h2\b/i.test(html)) {
    out.push({
      category: "aeo", severity: "low", title: "No question-style subheadings",
      description: "Answer engines quote sections that read as a question plus a short answer. Add H2 subheadings phrased the way users ask.",
    });
  }
}

// ── Accessibility ───────────────────────────────────────────────────────────

function auditAccessibility(i: AuditInput, out: AuditFinding[]) {
  const html = i.html;
  const imgs = tagMatches(html, "img");
  const noAlt = imgs.filter((t) => attr(t, "alt") === null);
  if (noAlt.length > 0) {
    out.push({
      category: "accessibility", severity: noAlt.length > 4 ? "medium" : "low",
      title: `${noAlt.length} image${noAlt.length === 1 ? "" : "s"} without alt text`,
      description: "Screen readers announce the file name instead of the content. Add alt=\"…\", or alt=\"\" for decorative images.",
      evidence: noAlt[0].slice(0, 120),
    });
  }

  const inputs = tagMatches(html, "input").filter((t) => {
    const type = (attr(t, "type") ?? "text").toLowerCase();
    return !["hidden", "submit", "button", "image", "reset"].includes(type);
  });
  const unlabeled = inputs.filter(
    (t) => !attr(t, "aria-label") && !attr(t, "aria-labelledby") && !attr(t, "id") && !attr(t, "title"),
  );
  if (unlabeled.length > 0) {
    out.push({
      category: "accessibility", severity: "medium",
      title: `${unlabeled.length} form input${unlabeled.length === 1 ? "" : "s"} without a label`,
      description: "Inputs with no label, aria-label or associated id can't be understood by assistive tech.",
      evidence: unlabeled[0].slice(0, 120),
    });
  }

  const buttons = textOf(html, "button");
  const emptyButtons = buttons.filter((b) => b.length === 0).length;
  if (emptyButtons > 0) {
    out.push({
      category: "accessibility", severity: "low",
      title: `${emptyButtons} button${emptyButtons === 1 ? "" : "s"} with no accessible name`,
      description: "Icon-only buttons need aria-label text so screen-reader users know what they do.",
    });
  }

  const viewport = metaContent(html, "name", "viewport") ?? "";
  if (!viewport) {
    out.push({
      category: "accessibility", severity: "medium", title: "Missing viewport meta tag",
      description: "Without a viewport meta tag the page renders zoomed-out and unusable on phones.",
    });
  } else if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/i.test(viewport)) {
    out.push({
      category: "accessibility", severity: "medium", title: "Zoom disabled on mobile",
      description: "user-scalable=no / maximum-scale=1 blocks pinch-zoom, which fails WCAG 1.4.4 for low-vision users.",
      evidence: viewport,
    });
  }

  if (!/<main\b/i.test(html) && !/role\s*=\s*["']main["']/i.test(html)) {
    out.push({
      category: "accessibility", severity: "low", title: "No <main> landmark",
      description: "A <main> element lets keyboard and screen-reader users skip straight to content.",
    });
  }
}

// ── Performance ─────────────────────────────────────────────────────────────

function auditPerformance(i: AuditInput, out: AuditFinding[]) {
  const html = i.html;
  const bytes = i.htmlBytes ?? html.length;
  if (bytes > 500_000) {
    out.push({
      category: "performance", severity: "medium", title: "Very large HTML document",
      description: "The root document is over 500 KB before any assets load, which delays first paint badly on mobile networks.",
      evidence: `${Math.round(bytes / 1024)} KB`,
    });
  }

  if (typeof i.ttfbMs === "number" && i.ttfbMs > 1_500) {
    out.push({
      category: "performance", severity: i.ttfbMs > 3_000 ? "medium" : "low",
      title: "Slow time to first byte",
      description: "The server took over 1.5s to start responding. Cache at the edge or move heavy work out of the request path.",
      evidence: `${Math.round(i.ttfbMs)} ms`,
    });
  }

  // `async` / `defer` are boolean attributes — match the bare attribute name
  // rather than relying on a parsed value (which is empty for `<script defer>`).
  const blocking = tagMatches(html, "script").filter(
    (t) =>
      attr(t, "src") &&
      !/\s(?:async|defer)(?=[\s/>=])/i.test(t) &&
      !/type\s*=\s*["']module["']/i.test(t),
  );
  if (blocking.length > 0) {
    out.push({
      category: "performance", severity: "low",
      title: `${blocking.length} render-blocking script${blocking.length === 1 ? "" : "s"}`,
      description: "External scripts without defer/async block HTML parsing. Add defer, or load them as modules.",
      evidence: blocking[0].slice(0, 120),
    });
  }

  const cache = i.headers["cache-control"] ?? "";
  if (!cache) {
    out.push({
      category: "performance", severity: "low", title: "No Cache-Control header",
      description: "Without a caching policy, browsers and CDNs guess. Send an explicit Cache-Control for HTML and long max-age for hashed assets.",
    });
  }

  if (!i.headers["content-encoding"]) {
    out.push({
      category: "performance", severity: "low", title: "Response not compressed",
      description: "The HTML came back without gzip or brotli encoding, so users download several times more bytes than needed.",
    });
  }

  const imgs = tagMatches(html, "img");
  const eager = imgs.filter((t) => !attr(t, "loading"));
  if (imgs.length > 6 && eager.length > 4) {
    out.push({
      category: "performance", severity: "low",
      title: "Images not lazy-loaded",
      description: "Below-the-fold images without loading=\"lazy\" compete with the hero for bandwidth.",
      evidence: `${eager.length} of ${imgs.length} images`,
    });
  }
}

// ── Privacy ─────────────────────────────────────────────────────────────────

const TRACKERS: Array<{ name: string; re: RegExp }> = [
  { name: "Google Analytics", re: /googletagmanager\.com\/gtag\/js|google-analytics\.com\/analytics\.js/i },
  { name: "Google Tag Manager", re: /googletagmanager\.com\/gtm\.js/i },
  { name: "Meta Pixel", re: /connect\.facebook\.net\/[^"']*fbevents\.js/i },
  { name: "TikTok Pixel", re: /analytics\.tiktok\.com/i },
  { name: "Hotjar", re: /static\.hotjar\.com/i },
  { name: "Segment", re: /cdn\.segment\.(com|io)/i },
  { name: "LinkedIn Insight", re: /snap\.licdn\.com/i },
  { name: "Intercom", re: /widget\.intercom\.io/i },
];

function auditPrivacy(i: AuditInput, out: AuditFinding[]) {
  const html = i.html;
  const found = TRACKERS.filter((t) => t.re.test(html)).map((t) => t.name);
  const hasConsent = /cookiebot|onetrust|cookieconsent|klaro|termly|osano|usercentrics|cookie-consent/i.test(html);

  if (found.length > 0 && !hasConsent) {
    out.push({
      category: "privacy", severity: "medium",
      title: `${found.length} third-party tracker${found.length === 1 ? "" : "s"} with no consent banner`,
      description: "Analytics and advertising trackers load before the user consents. In the EU/UK this needs prior opt-in under GDPR/ePrivacy.",
      evidence: found.join(", "),
    });
  } else if (found.length > 0) {
    out.push({
      category: "privacy", severity: "low",
      title: `${found.length} third-party tracker${found.length === 1 ? "" : "s"} detected`,
      description: "These scripts send visitor data to third parties. Confirm each one is disclosed in your privacy policy and gated behind consent.",
      evidence: found.join(", "),
    });
  }

  const hasPolicyLink = /href\s*=\s*["'][^"']*(privacy|datenschutz|confidentialite)[^"']*["']/i.test(html);
  if (!hasPolicyLink) {
    out.push({
      category: "privacy", severity: "low", title: "No privacy policy link found",
      description: "Most jurisdictions expect a linked privacy policy on any site that collects data — including analytics or a contact form.",
    });
  }

  const referrer = (metaContent(html, "name", "referrer") ?? i.headers["referrer-policy"] ?? "").toLowerCase();
  if (referrer === "unsafe-url" || referrer === "no-referrer-when-downgrade") {
    out.push({
      category: "privacy", severity: "low", title: "Leaky referrer policy",
      description: "Full URLs (including any tokens in the path) are sent to third-party sites. Use strict-origin-when-cross-origin.",
      evidence: referrer,
    });
  }

  const forms = tagMatches(html, "form");
  const insecureAction = forms.find((f) => (attr(f, "action") ?? "").startsWith("http://"));
  if (insecureAction) {
    out.push({
      category: "privacy", severity: "high", title: "Form posts over plain HTTP",
      description: "A form submits to an http:// endpoint, so anything a visitor types travels unencrypted.",
      evidence: (attr(insecureAction, "action") ?? "").slice(0, 120),
    });
  }
}

/** Run every non-security audit over one already-fetched document. */
export function collectQualityFindings(input: AuditInput): AuditFinding[] {
  const out: AuditFinding[] = [];
  const normalized: AuditInput = {
    ...input,
    headers: Object.fromEntries(
      Object.entries(input.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]),
    ),
  };
  for (const fn of [auditSeo, auditAeo, auditAccessibility, auditPerformance, auditPrivacy]) {
    try {
      fn(normalized, out);
    } catch {
      // A malformed document must never fail the whole scan.
    }
  }
  return out;
}