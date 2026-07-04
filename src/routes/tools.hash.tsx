import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Textarea } from "@/components/ui/textarea";
import { Copy } from "lucide-react";

export const Route = createFileRoute("/tools/hash")({
  head: () => ({
    meta: [
      { title: "Hash Generator — Free Security Tools · VibeSafely" },
      { name: "description", content: "Generate MD5, SHA-1, SHA-256, SHA-384, and SHA-512 hashes instantly. 100% client-side." },
    ],
  }),
  component: HashTool,
});

function toHex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compact MD5 (RFC 1321). MD5 is broken for cryptography but still requested for compat.
function md5(input: string): string {
  const bytes = Array.from(new TextEncoder().encode(input));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 0; i < 8; i++) bytes.push((bitLen >>> (8 * i)) & 0xff);
  const K = [0xd76aa478,0xe8c7b756,0x242070db,0xc1bdceee,0xf57c0faf,0x4787c62a,0xa8304613,0xfd469501,0x698098d8,0x8b44f7af,0xffff5bb1,0x895cd7be,0x6b901122,0xfd987193,0xa679438e,0x49b40821,0xf61e2562,0xc040b340,0x265e5a51,0xe9b6c7aa,0xd62f105d,0x02441453,0xd8a1e681,0xe7d3fbc8,0x21e1cde6,0xc33707d6,0xf4d50d87,0x455a14ed,0xa9e3e905,0xfcefa3f8,0x676f02d9,0x8d2a4c8a,0xfffa3942,0x8771f681,0x6d9d6122,0xfde5380c,0xa4beea44,0x4bdecfa9,0xf6bb4b60,0xbebfbc70,0x289b7ec6,0xeaa127fa,0xd4ef3085,0x04881d05,0xd9d4d039,0xe6db99e5,0x1fa27cf8,0xc4ac5665,0xf4292244,0x432aff97,0xab9423a7,0xfc93a039,0x655b59c3,0x8f0ccc92,0xffeff47d,0x85845dd1,0x6fa87e4f,0xfe2ce6e0,0xa3014314,0x4e0811a1,0xf7537e82,0xbd3af235,0x2ad7d2bb,0xeb86d391];
  const S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  let a0=0x67452301, b0=0xefcdab89, c0=0x98badcfe, d0=0x10325476;
  const rol = (x: number, n: number) => ((x << n) | (x >>> (32 - n))) >>> 0;
  for (let off = 0; off < bytes.length; off += 64) {
    const M = new Array<number>(16);
    for (let j = 0; j < 16; j++) {
      M[j] = (bytes[off + j*4] | (bytes[off + j*4 + 1] << 8) | (bytes[off + j*4 + 2] << 16) | (bytes[off + j*4 + 3] << 24)) >>> 0;
    }
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5*i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3*i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7*i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B; B = (B + rol(F, S[i])) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const toLe = (n: number) => n.toString(16).padStart(8, "0").match(/../g)!.reverse().join("");
  return toLe(a0) + toLe(b0) + toLe(c0) + toLe(d0);
}

function HashTool() {
  const [input, setInput] = useState("");
  const [hashes, setHashes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!input) { setHashes({}); return; }
    const enc = new TextEncoder().encode(input);
    Promise.all([
      crypto.subtle.digest("SHA-1", enc),
      crypto.subtle.digest("SHA-256", enc),
      crypto.subtle.digest("SHA-384", enc),
      crypto.subtle.digest("SHA-512", enc),
    ]).then(([s1, s256, s384, s512]) => {
      setHashes({
        MD5: md5(input),
        "SHA-1": toHex(s1),
        "SHA-256": toHex(s256),
        "SHA-384": toHex(s384),
        "SHA-512": toHex(s512),
      });
    });
  }, [input]);

  return (
    <ToolShell
      eyebrow="tool · 12"
      title="Hash Generator"
      description="Compute MD5, SHA-1, SHA-256, SHA-384, and SHA-512 digests. Everything runs in your browser."
    >
      <Textarea value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type or paste any text…" className="min-h-[140px] font-mono text-sm" />

      {input && (
        <div className="mt-6 space-y-3">
          {(["MD5","SHA-1","SHA-256","SHA-384","SHA-512"] as const).map((algo) => (
            <ResultCard key={algo}>
              <div className="flex items-center justify-between">
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{algo}</div>
                <button onClick={() => navigator.clipboard.writeText(hashes[algo] ?? "")} className="text-muted-foreground hover:text-foreground" aria-label={`copy ${algo}`}>
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 break-all font-mono text-xs">{hashes[algo] ?? "…"}</div>
            </ResultCard>
          ))}
        </div>
      )}
    </ToolShell>
  );
}