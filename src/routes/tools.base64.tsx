import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Textarea } from "@/components/ui/textarea";
import { Copy } from "lucide-react";

export const Route = createFileRoute("/tools/base64")({
  head: () => ({
    meta: [
      { title: "Base64 Encoder/Decoder — Free Security Tools · VibeSafely" },
      { name: "description", content: "Encode and decode Base64 strings. Useful for debugging tokens and inspecting encoded data." },
    ],
  }),
  component: B64Tool,
});

function encode(s: string) {
  return btoa(unescape(encodeURIComponent(s)));
}
function decode(s: string) {
  const clean = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  try { return decodeURIComponent(escape(atob(padded))); }
  catch { return "(invalid Base64)"; }
}

function B64Tool() {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [input, setInput] = useState("");
  const output = useMemo(() => (input ? (mode === "encode" ? encode(input) : decode(input)) : ""), [mode, input]);

  return (
    <ToolShell
      eyebrow="tool · 13"
      title="Base64 Encoder / Decoder"
      description="Toggle between encoding and decoding. Handy for debugging tokens, data URLs, and encoded payloads."
    >
      <div className="mb-3 inline-flex overflow-hidden rounded-md border border-border font-mono text-xs">
        {(["encode","decode"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`px-4 py-1.5 ${mode === m ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"}`}
          >
            {m}
          </button>
        ))}
      </div>
      <Textarea value={input} onChange={(e) => setInput(e.target.value)} placeholder={mode === "encode" ? "Plain text" : "Base64 string"} className="min-h-[140px] font-mono text-sm" />

      {output && (
        <ResultCard>
          <div className="mt-6 flex items-center justify-between">
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Output</div>
            <button onClick={() => navigator.clipboard.writeText(output)} className="text-muted-foreground hover:text-foreground" aria-label="copy">
              <Copy className="h-4 w-4" />
            </button>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-sm bg-background/50 p-3 font-mono text-xs">{output}</pre>
        </ResultCard>
      )}
    </ToolShell>
  );
}