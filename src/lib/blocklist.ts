/**
 * Global scan blocklist.
 *
 * VibeSafely never scans government, military, law-enforcement, academic,
 * healthcare, financial, critical-infrastructure, defense-contractor, or
 * international-organization targets — in ANY country or region.
 *
 * This module is client-safe (no imports, no env) so the browser and the
 * server enforce exactly the same rules. The browser check is UX only; the
 * real gate is `assertPublicUrl()` in `src/lib/ssrf-guard.ts` plus the
 * explicit checks in the scan-creation server function and the public API.
 */

/** Single generic user-facing message — never reveals which rule matched. */
export const BLOCKED_DOMAIN_MESSAGE =
  "This domain cannot be scanned. VibeSafely only scans indie projects, startups, and commercial applications built with AI coding tools.";

export const BLOCKED_SCAN_VIEW_MESSAGE =
  "This scan cannot be displayed. VibeSafely does not scan government, healthcare, financial, or critical infrastructure domains.";

/** Exact hostnames (and their subdomains) that are always refused. */
const exactMatches = [
  "whitehouse.gov", "state.gov", "defense.gov", "loc.gov", "senate.gov",
  "house.gov", "congress.gov", "cia.gov", "fbi.gov", "nsa.gov", "irs.gov",
  "federalreserve.gov", "parliament.uk", "nhs.uk", "bundeswehr.de",
  "bundestag.de", "kantei.go.jp", "planalto.gov.br", "elysee.fr",
  "interpol.int", "europol.europa.eu", "nato.int", "un.org", "who.int",
  "imf.org", "worldbank.org", "iaea.org", "icrc.org", "redcross.org",
  "unicef.org", "unesco.org", "unhcr.org",
  "wellsfargo.com", "chase.com", "bankofamerica.com", "citibank.com",
  "hsbc.com", "barclays.com", "lloydsbank.com", "santander.com",
  "stripe.com", "paypal.com", "adyen.com", "worldpay.com", "visa.com",
  "mastercard.com", "americanexpress.com", "coinbase.com", "kraken.com",
  "binance.com", "nasdaq.com", "nyse.com",
  "lockheedmartin.com", "raytheon.com", "rtx.com", "northropgrumman.com",
  "generaldynamics.com", "baesystems.com", "thalesgroup.com",
  "l3harris.com", "dassault-aviation.com",
];

/** Government / military / academic TLD shapes — any country, any region. */
const governmentTldPatterns: RegExp[] = [
  /\.gov$/i,
  /\.gov\.[a-z]{2,}$/i,
  /\.mil$/i,
  /\.mil\.[a-z]{2,}$/i,
  /\.gouv\.[a-z]{2,}$/i,
  /\.gob\.[a-z]{2,}$/i,
  /\.govt\.[a-z]{2,}$/i,
  /\.go\.[a-z]{2,}$/i,
  /\.gc\.ca$/i,
  /\.bund\.de$/i,
  /\.bundesland\.[a-z]{2,}$/i,
  /\.int$/i,
  /\.edu$/i,
  /\.edu\.[a-z]{2,}$/i,
  /\.ac\.[a-z]{2,}$/i,
  /\.sch\.[a-z]{2,}$/i,
  /\.nhs\.uk$/i,
  /\.bank$/i,
];

/**
 * Keywords matched as a SUBSTRING of the hostname. These are long/unambiguous
 * enough that `hospital-booking.com` and `myhospital.com` both match, which is
 * the intended behaviour — healthcare is blocked regardless of context.
 */
const substringKeywords = [
  // Government & politics
  "parliament", "senate", "congress", "legislature", "whitehouse",
  "royalpalace", "downing-street", "elysee", "chancellery", "ministry",
  "municipality", "cityhall", "city-hall", "statehouse",
  // Military & defense
  "military", "defense", "defence", "airforce", "air-force", "armed-forces",
  "marines", "pentagon", "bundeswehr", "royalnavy", "royalairforce",
  // Law enforcement, intelligence, justice
  "police", "law-enforcement", "sheriff", "constabulary", "interpol",
  "europol", "gendarmerie", "secret-service", "homeland-security",
  "intelligence-agency", "prison", "correctional", "detention", "courthouse",
  "judiciary", "court-system", "supreme-court", "magistrate",
  // Healthcare
  "hospital", "clinic", "medical-center", "medical-centre", "healthcare",
  "health-insurance", "healthplan", "health-authority", "kaiserpermanente",
  "kaiser-permanente", "bluecross", "blue-cross", "pharma", "pharmaceutical",
  "drug-authority", "nhs-",
  // Financial regulation & central banking
  "federal-reserve", "federalreserve", "bankofengland", "bank-of-england",
  "europeancentral", "central-bank", "centralbank", "treasury", "revenue-service",
  "stock-exchange", "stockexchange", "clearinghouse",
  // Named financial institutions
  "wellsfargo", "wells-fargo", "bankofamerica", "bank-of-america", "citibank",
  "barclays", "lloydsbank", "deutsche-bank", "deutschebank", "commerzbank",
  "bnp-paribas", "credit-agricole", "mitsubishi-ufj", "sumitomo-mitsui",
  "mizuho", "dbs-bank", "icici-bank", "hdfc-bank", "axis-bank",
  "american-express", "americanexpress", "diners-club", "mastercard",
  "worldpay", "coinbase", "binance", "bybit",
  // Critical infrastructure
  "nuclear", "power-plant", "powerplant", "power-station", "utility-company",
  "electric-company", "electricity-board", "water-authority", "water-utility",
  "wastewater", "gas-utility", "natural-gas", "telecom-backbone",
  "telecom-infrastructure", "railway", "railroad", "transit-authority",
  "transit-agency", "metro-system", "airport-authority", "airport-system",
  "airportoperations", "port-authority", "seaport", "harbor-authority",
  "harbour-authority", "dam-authority", "floodcontrol", "grid-operator",
  // Defense contractors & aerospace
  "lockheed", "raytheon", "boeing-defense", "general-dynamics",
  "northrop-grumman", "northropgrumman", "airbus-defense", "airbus-military",
  "airbus-space", "leonardo-defence", "bae-systems", "baesystems",
  "thales-group", "thalesgroup", "l3harris", "spacex-government",
  "spacex-military",
  // International & humanitarian
  "red-cross", "redcross", "red-crescent", "redcrescent", "unhcr", "unicef",
  "unesco", "world-health-organization", "world-bank", "worldbank",
  "amnesty-international", "human-rights-watch", "peacekeeping",
];

/**
 * Short/ambiguous tokens. Matched only as a WHOLE DNS label or a whole
 * hyphen-separated token, so `booking.com`, `whoop.com`, `understood.org`,
 * and `feddit.io` are not caught.
 */
const labelKeywords = [
  // Government & military
  "gov", "mil", "army", "navy", "raf", "mod", "dod", "government",
  // Agencies & intelligence
  "fbi", "cia", "nsa", "gchq", "mi5", "mi6", "fsb", "atf", "dea", "ice",
  "cbi", "cbp", "tsa", "dhs", "fema",
  // Health
  "nhs", "fda", "ema", "mhra", "cdc", "hhs", "medicare", "medicaid",
  // Finance
  "fed", "ecb", "irs", "cra", "sec", "cftc", "fdic", "occ", "nasdaq",
  "nyse", "lse", "eurex", "jse", "asx", "hsbc", "santander", "stripe",
  "paypal", "visa", "kraken", "bank", "banque", "banco",
  // International
  "un", "who", "imf", "ifc", "iaea", "nato", "oecd", "osce", "ilo", "fao",
  "opcw", "icrc", "interpol",
];

export const BLOCKED_DOMAINS = {
  exactMatches,
  governmentTldPatterns,
  blockedKeywords: substringKeywords,
  blockedLabelKeywords: labelKeywords,
};

/** Extract a comparable hostname from a URL or bare host string. */
export function hostnameFrom(input: string): string | null {
  const raw = String(input ?? "").trim();
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let host: string;
  try {
    host = new URL(withScheme).hostname;
  } catch {
    return null;
  }
  host = host.replace(/^\[|\]$/g, "").replace(/\.+$/, "").toLowerCase();
  return host || null;
}

function labels(host: string): string[] {
  // Every DNS label plus every hyphen-separated token inside those labels.
  const out: string[] = [];
  for (const label of host.split(".")) {
    out.push(label);
    if (label.includes("-")) out.push(...label.split("-"));
  }
  return out;
}

/** Internal: the precise rule that matched. For logs only — never shown. */
export function getBlockReasonInternal(input: string): string | null {
  const host = hostnameFrom(input);
  if (!host) return null;

  for (const d of exactMatches) {
    if (host === d || host.endsWith(`.${d}`)) return `exact-match:${d}`;
  }
  for (const pattern of governmentTldPatterns) {
    if (pattern.test(host)) return `tld:${pattern.source}`;
  }
  for (const kw of substringKeywords) {
    if (host.includes(kw)) return `keyword:${kw}`;
  }
  const parts = labels(host);
  for (const kw of labelKeywords) {
    if (parts.includes(kw)) return `label:${kw}`;
  }
  return null;
}

/** True when the target must never be scanned. */
export function isDomainBlocked(input: string): boolean {
  return getBlockReasonInternal(input) !== null;
}

/** Generic message for any blocked domain. */
export function getBlockedDomainReason(_input?: string): string {
  return BLOCKED_DOMAIN_MESSAGE;
}

/** Error thrown by server-side enforcement. */
export class BlockedDomainError extends Error {
  readonly status = 403;
  readonly internalReason: string;
  constructor(internalReason: string) {
    super(BLOCKED_DOMAIN_MESSAGE);
    this.name = "BlockedDomainError";
    this.internalReason = internalReason;
  }
}

/** Server-side gate. Throws `BlockedDomainError` when the target is blocked. */
export function assertScannable(input: string): void {
  const reason = getBlockReasonInternal(input);
  if (reason) {
    // Internal-only signal for observability; the message stays generic.
    console.warn("[blocklist] refused target", { host: hostnameFrom(input), reason });
    throw new BlockedDomainError(reason);
  }
}
