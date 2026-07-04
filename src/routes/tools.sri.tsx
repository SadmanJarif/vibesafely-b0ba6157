import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Copy, Loader2 } from "lucide-react";

export const Route = createFileRoute("/tools/sri")({
  head: () => ({
    meta: [
      { title: "SRI Hash Generator — Free Security Tools · VibeSafely" },
      { name: "description", content: "Generate Subresource Integrity hashes for scripts and stylesheets. Protect against compromised CDNs." },
    ],
  }),
  component: SriTool,
});

async function digest(algo: "SHA-256" | "SHA-384" | "SHA-512", buf: ArrayBuffer) {
  const h = await crypto.subtle.digest(algo, buf);
  const b64 = btoa(String.fromCharCode(...new Uint8Array(h)));
  return `${algo.toLowerCase().replace("-", "")}-${b64}`;
}

function SriTool() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [out, setOut] = useState<{ sha256: string; sha384: string; sha512: string; tag: string } | null>(null);
  const [tagType, setTagType] = useState<"script" | "link">("script");

  async function run() {
    setLoading(true); setErr(null); setOut(null);
    try {
      const res = await fetch(`/api/public/tools/fetch?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error(await res.text());
      const buf = await res.arrayBuffer();
      const [sha256, sha384, sha512] = await Promise.all([
        digest("SHA-256", buf), digest("SHA-384", buf), digest("SHA-512", buf),
      ]);
      const tag = tagType === "script"
        ? `<script src="${url}" integrity="${sha384}" crossorigin="anonymous"></script>`
        : `<link rel="stylesheet" href="${url}" integrity="${sha384}" crossorigin="anonymous">`;
      setOut({ sha256, sha384, sha512, tag });
    } catch (e: any) { setErr(e?.message ?? "fetch failed"); }
    finally { setLoading(false); }
  }

  return (
    <ToolShell
      eyebrow="tool · 11"
      title="SRI Hash Generator"
      description="Enter a script or stylesheet URL. We fetch it, compute SHA-256/384/512 integrity hashes, and hand you the tag."
    >
      <form onSubmit={(e) => { e.preventDefault(); run(); }} className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://cdn.example.com/lib.js" required />
        <select
          value={tagType}
          onChange={(e) => setTagType(e.target.value as "script" | "link")}
          className="rounded-md border border-input bg-background px-3 font-mono text-sm"
        >
          <option value="script">&lt;script&gt;</option>
          <option value="link">&lt;link&gt;</option>
        </select>
        <Button type="submit" disabled={loading || !url} className="font-mono">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "generate"}
        </Button>
      </form>
      {err && <p className="mt-2 text-xs text-destructive">{err}</p>}

      {out && (
        <div className="mt-6 space-y-4">
          <ResultCard>
            <div className="flex items-center justify-between">
              <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Tag (SHA-384 · recommended)</div>
              <button onClick={() => navigator.clipboard.writeText(out.tag)} className="text-muted-foreground hover:text-foreground" aria-label="copy">
                <Copy className="h-4 w-4" />
              </button>
            </div>
            <Textarea readOnly value={out.tag} className="mt-2 min-h-[80px] font-mono text-xs" />
          </ResultCard>
          <ResultCard>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">All digests</div>
            <pre className="mt-2 overflow-x-auto rounded-sm bg-background/50 p-3 font-mono text-xs">{`${out.sha256}\n${out.sha384}\n${out.sha512}`}</pre>
          </ResultCard>
        </div>
      )}
    </ToolShell>
  );
}