import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { safeFetch, assertPublicUrl } from "@/lib/ssrf-guard";

// ── Helpers ────────────────────────────────────────────────────────────────

async function doh(name: string, type: string) {
  const res = await fetch(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    { headers: { accept: "application/dns-json" } },
  );
  if (!res.ok) throw new Error(`DoH ${type} failed`);
  return (await res.json()) as { Answer?: Array<{ name: string; type: number; TTL: number; data: string }>; Status: number; AD?: boolean };
}

function normalizeHost(input: string): string {
  const s = input.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  return s.toLowerCase();
}

// ── CORS tester ─────────────────────────────────────────────────────────────

export const corsTest = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({
      url: z.string().url(),
      origin: z.string().min(1).default("https://evil.example.com"),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const attempts: Array<{ origin: string; acao: string | null; acac: string | null; status: number; ok: boolean }> = [];
    const origins = [data.origin, "null", "https://attacker.test"];
    try {
      await assertPublicUrl(data.url);
    } catch (e: any) {
      throw new Error(e?.message ?? "Target URL is not permitted");
    }
    for (const origin of origins) {
      try {
        const res = await safeFetch(data.url, {
          method: "GET",
          headers: { origin, "user-agent": "VibeSafely-Tools/1.0" },
        });
        attempts.push({
          origin,
          acao: res.headers.get("access-control-allow-origin"),
          acac: res.headers.get("access-control-allow-credentials"),
          status: res.status,
          ok: res.ok,
        });
      } catch (e: any) {
        attempts.push({ origin, acao: null, acac: null, status: 0, ok: false });
      }
    }
    let preflight: { status: number; acao: string | null; acam: string | null; acah: string | null } | null = null;
    try {
      const res = await safeFetch(data.url, {
        method: "OPTIONS",
        headers: {
          origin: data.origin,
          "access-control-request-method": "POST",
          "access-control-request-headers": "content-type,authorization",
        },
      });
      preflight = {
        status: res.status,
        acao: res.headers.get("access-control-allow-origin"),
        acam: res.headers.get("access-control-allow-methods"),
        acah: res.headers.get("access-control-allow-headers"),
      };
    } catch {}
    return { attempts, preflight };
  });

// ── SSL checker ─────────────────────────────────────────────────────────────

export const sslCheck = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ host: z.string().min(3).max(253) }).parse(d))
  .handler(async ({ data }) => {
    const host = normalizeHost(data.host);
    const res = await fetch(`https://ssl-checker.io/api/v1/check/${host}`, {
      headers: { accept: "application/json" },
    });
    if (!res.ok) throw new Error(`SSL check service is unavailable right now (status ${res.status}). Please try again in a moment.`);
    const j = (await res.json()) as any;
    const r = j?.result ?? j;
    return {
      host,
      valid: !!r?.cert_valid,
      issuer: r?.issuer_o ?? r?.issuer ?? null,
      subject: r?.subject_cn ?? r?.host ?? host,
      validFrom: r?.cert_valid_from ?? null,
      validTo: r?.cert_valid_till ?? r?.cert_valid_to ?? null,
      daysLeft: r?.cert_exp ?? r?.days_left ?? null,
      sans: (r?.cert_sans as string | undefined)?.split(";").map((s) => s.trim()).filter(Boolean) ?? [],
      raw: r,
    };
  });

// ── Email security (SPF / DMARC / MX) ───────────────────────────────────────

export const emailDns = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ domain: z.string().min(3).max(253) }).parse(d))
  .handler(async ({ data }) => {
    const domain = normalizeHost(data.domain);
    const [txt, dmarc, mx] = await Promise.all([
      doh(domain, "TXT").catch(() => ({ Answer: [] as any[] })),
      doh(`_dmarc.${domain}`, "TXT").catch(() => ({ Answer: [] as any[] })),
      doh(domain, "MX").catch(() => ({ Answer: [] as any[] })),
    ]);
    const clean = (s: string) => s.replace(/^"|"$/g, "").replace(/"\s+"/g, "");
    const txts = (txt.Answer ?? []).map((a) => clean(a.data));
    const spf = txts.find((t) => /^v=spf1\b/i.test(t)) ?? null;
    const dmarcTxt = (dmarc.Answer ?? []).map((a) => clean(a.data)).find((t) => /^v=DMARC1\b/i.test(t)) ?? null;
    const mxRecords = (mx.Answer ?? []).map((a) => a.data);
    return { domain, spf, dmarc: dmarcTxt, mx: mxRecords, allTxt: txts };
  });

// ── DNS security (DNSSEC / CAA) ─────────────────────────────────────────────

export const dnsSecurity = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ domain: z.string().min(3).max(253) }).parse(d))
  .handler(async ({ data }) => {
    const domain = normalizeHost(data.domain);
    const [dnskey, ds, caa] = await Promise.all([
      doh(domain, "DNSKEY").catch(() => ({ Answer: [] as any[], AD: false })),
      doh(domain, "DS").catch(() => ({ Answer: [] as any[], AD: false })),
      doh(domain, "CAA").catch(() => ({ Answer: [] as any[], AD: false })),
    ]);
    return {
      domain,
      dnssec: (dnskey.Answer?.length ?? 0) > 0 || (ds.Answer?.length ?? 0) > 0,
      ad: !!(dnskey as any).AD,
      dnskeyCount: dnskey.Answer?.length ?? 0,
      dsCount: ds.Answer?.length ?? 0,
      caa: (caa.Answer ?? []).map((a) => a.data.replace(/^"|"$/g, "")),
    };
  });

// ── security.txt validator ──────────────────────────────────────────────────

export const securityTxt = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ host: z.string().min(3).max(253) }).parse(d))
  .handler(async ({ data }) => {
    const host = normalizeHost(data.host);
    const urls = [
      `https://${host}/.well-known/security.txt`,
      `https://${host}/security.txt`,
    ];
    for (const url of urls) {
      try {
        const res = await safeFetch(url);
        if (res.ok) {
          const text = await res.text();
          const fields: Record<string, string[]> = {};
          for (const line of text.split(/\r?\n/)) {
            const m = line.match(/^([A-Za-z-]+):\s*(.+)$/);
            if (m) {
              const k = m[1].toLowerCase();
              (fields[k] ??= []).push(m[2].trim());
            }
          }
          const hasContact = !!fields.contact?.length;
          const hasExpires = !!fields.expires?.length;
          let expired: boolean | null = null;
          if (hasExpires) {
            const d = new Date(fields.expires[0]);
            expired = !Number.isNaN(d.getTime()) && d.getTime() < Date.now();
          }
          return { found: true, url, text, fields, hasContact, hasExpires, expired };
        }
      } catch {}
    }
    return { found: false, url: null, text: null, fields: {}, hasContact: false, hasExpires: false, expired: null };
  });

// ── Data-breach checker (xposedornot, free / no key) ────────────────────────

export const breachEmail = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().email() }).parse(d))
  .handler(async ({ data }) => {
    const res = await fetch(
      `https://api.xposedornot.com/v1/check-email/${encodeURIComponent(data.email)}`,
      { headers: { accept: "application/json" } },
    );
    if (res.status === 404) return { breached: false, sources: [] as string[] };
    if (!res.ok) throw new Error(`Breach lookup service is unavailable right now (status ${res.status}). Please try again in a moment.`);
    const j = (await res.json()) as any;
    const raw = j?.breaches;
    let list: string[] = [];
    if (Array.isArray(raw)) {
      // Common shape: [[ "src1;src2;src3" ]]
      const flat = raw.flat().filter(Boolean) as string[];
      list = flat.flatMap((s) => String(s).split(/[;,]/)).map((s) => s.trim()).filter(Boolean);
    }
    return { breached: list.length > 0, sources: list };
  });

// ── Pwned Passwords k-anonymity (used by password checker for breach lookup) ─

export const pwnedPassword = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ prefix: z.string().length(5) }).parse(d))
  .handler(async ({ data }) => {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${data.prefix}`, {
      headers: { "add-padding": "true" },
    });
    if (!res.ok) throw new Error(`Password breach service is unavailable right now (status ${res.status}). Please try again in a moment.`);
    return { body: await res.text() };
  });