// Shared SSRF guard: resolves hostnames via DoH and rejects private, loopback,
// link-local, multicast, and cloud-metadata IP ranges. Also provides
// `safeFetch()` which validates every hop by following redirects manually.
//
// Runs in the Cloudflare Worker runtime (no `node:dns`) — we use Cloudflare
// DNS-over-HTTPS to resolve.

import { assertScannable } from "@/lib/blocklist";

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    const v = Number(p);
    if (!Number.isInteger(v) || v < 0 || v > 255) return null;
    n = (n << 8) + v;
  }
  return n >>> 0;
}

function isPrivateIPv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n === null) return false;
  // 0.0.0.0/8, 10/8, 100.64/10 (CGNAT), 127/8, 169.254/16, 172.16/12,
  // 192.0.0/24, 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24,
  // 203.0.113/24, 224/4 (multicast), 240/4 (reserved), 255.255.255.255
  const ranges: Array<[number, number]> = [
    [0x00000000, 8],
    [0x0a000000, 8],
    [0x64400000, 10],
    [0x7f000000, 8],
    [0xa9fe0000, 16],
    [0xac100000, 12],
    [0xc0000000, 24],
    [0xc0000200, 24],
    [0xc0a80000, 16],
    [0xc6120000, 15],
    [0xc6336400, 24],
    [0xcb007100, 24],
    [0xe0000000, 4],
    [0xf0000000, 4],
    [0xffffffff, 32],
  ];
  return ranges.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (base & mask);
  });
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::" || lower === "::1") return true;
  // Unspecified/loopback, link-local, unique-local, multicast, IPv4-mapped
  if (lower.startsWith("fe80:") || lower.startsWith("fe80::")) return true;
  if (/^f[cd][0-9a-f]{2}:/.test(lower)) return true; // fc00::/7
  if (lower.startsWith("ff")) return true; // multicast
  if (lower.startsWith("::ffff:")) {
    const v4 = lower.slice(7);
    if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) return isPrivateIPv4(v4);
  }
  if (lower.startsWith("64:ff9b::")) return false;
  return false;
}

function isIPLiteral(host: string): "v4" | "v6" | null {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return "v4";
  if (host.includes(":")) return "v6";
  return null;
}

async function dohResolve(name: string, type: "A" | "AAAA"): Promise<string[]> {
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
      { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(4_000) },
    );
    if (!res.ok) return [];
    const j = (await res.json()) as { Answer?: Array<{ type: number; data: string }> };
    const wanted = type === "A" ? 1 : 28;
    return (j.Answer ?? []).filter((a) => a.type === wanted).map((a) => a.data);
  } catch {
    return [];
  }
}

/**
 * Reject blocked hostnames (localhost aliases, .internal, .local) and resolve
 * A/AAAA records via DoH; if any resolved address is private/loopback/link-
 * local/multicast/metadata, refuse. Throws on rejection.
 */
export async function assertPublicUrl(rawUrl: string): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL");
  }
  if (!/^https?:$/.test(parsed.protocol)) throw new Error("Only http(s) URLs are allowed");
  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host) throw new Error("Missing host");

  // Legal/safety blocklist: government, military, academic, healthcare,
  // financial, critical-infrastructure and defense targets are never fetched.
  assertScannable(rawUrl);

  // Obvious deny-list
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal" ||
    host === "metadata.goog"
  ) {
    throw new Error("Host is not permitted");
  }

  const literal = isIPLiteral(host);
  if (literal === "v4") {
    if (isPrivateIPv4(host)) throw new Error("Target IP is not permitted");
    return;
  }
  if (literal === "v6") {
    if (isPrivateIPv6(host)) throw new Error("Target IP is not permitted");
    return;
  }

  const [a, aaaa] = await Promise.all([dohResolve(host, "A"), dohResolve(host, "AAAA")]);
  const all = [...a, ...aaaa];
  if (all.length === 0) throw new Error("Could not resolve host");
  for (const ip of all) {
    const kind = isIPLiteral(ip);
    if (kind === "v4" && isPrivateIPv4(ip)) throw new Error("Host resolves to a private IP");
    if (kind === "v6" && isPrivateIPv6(ip)) throw new Error("Host resolves to a private IP");
  }
}

/**
 * `fetch()` wrapper that re-validates the target URL on every redirect hop
 * and refuses private/internal targets. `redirect` is forced to `"manual"`.
 */
export async function safeFetch(
  input: string,
  init: RequestInit = {},
  opts: { maxRedirects?: number; timeoutMs?: number } = {},
): Promise<Response> {
  const maxRedirects = opts.maxRedirects ?? 3;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  let currentUrl = input;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertPublicUrl(currentUrl);
    const res = await fetch(currentUrl, {
      ...init,
      redirect: "manual",
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return res;
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }
    return res;
  }
  throw new Error("Too many redirects");
}