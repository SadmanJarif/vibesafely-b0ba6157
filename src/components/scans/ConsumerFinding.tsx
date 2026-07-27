import { useState } from "react";
import { ChevronDown, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { toPlain } from "@/lib/consumer-translator";
import type { Finding } from "./types";

type Ide = "lovable" | "cursor" | "bolt" | "plain";
const IDE_LABEL: Record<Ide, string> = {
  lovable: "Lovable",
  cursor: "Cursor",
  bolt: "Bolt",
  plain: "ChatGPT / plain",
};
const PREAMBLE: Record<Ide, string> = {
  lovable:
    "You are editing this project in Lovable. Apply the following fix with minimal, targeted changes.\n\n",
  cursor:
    "You are Cursor's agent. Apply this fix to the open workspace with targeted diffs.\n\n",
  bolt: "You are Bolt.new. Apply this fix inside the WebContainer and keep the dev server running.\n\n",
  plain: "",
};

export function ConsumerFinding({ f, index }: { f: Finding; index: number }) {
  const [open, setOpen] = useState(index === 0);
  const [ide, setIde] = useState<Ide>("lovable");
  const [copied, setCopied] = useState(false);
  const plain = toPlain(f);

  const base = f.fix_prompts?.[ide] ?? f.fix_prompts?.plain ?? f.fix_prompt ?? "";
  const prompt = f.fix_prompts?.[ide] ? f.fix_prompts[ide]! : base ? `${PREAMBLE[ide]}${base}` : "";

  return (
    <div className="border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 px-4 py-4 text-left sm:px-5"
      >
        <span className="mt-0.5 text-base leading-none" aria-hidden>
          {plain.bucket === "critical" ? "🔴" : plain.bucket === "attention" ? "🟡" : plain.bucket === "safe" ? "🟢" : "🔵"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base leading-snug tracking-tight sm:text-lg">
            {plain.title}
          </span>
          {f.location && (
            <span className="mt-0.5 block truncate font-mono text-[11px] text-muted-foreground">
              {f.location}
            </span>
          )}
        </span>
        <ChevronDown
          className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open && (
        <div className="space-y-4 border-t border-border px-4 py-4 sm:px-5">
          <Block label="What we found" text={plain.what} />
          <Block label="Why it matters" text={plain.why} />
          <Block label="How to fix it" text={plain.how} />

          {prompt && (
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  1-click fix prompt
                </span>
                {(Object.keys(IDE_LABEL) as Ide[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setIde(k)}
                    aria-pressed={ide === k}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                      ide === k
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {IDE_LABEL[k]}
                  </button>
                ))}
              </div>
              <div className="relative border border-border bg-background">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(prompt);
                    setCopied(true);
                    toast.success(`Copied for ${IDE_LABEL[ide]}`);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="absolute right-2 top-2 inline-flex items-center gap-1.5 border border-border bg-card px-2 py-1 font-mono text-[10px] uppercase tracking-[0.16em] hover:border-primary"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} copy
                </button>
                <pre className="max-h-64 overflow-auto p-3 pr-20 font-mono text-[11.5px] leading-relaxed text-muted-foreground">
                  {prompt}
                </pre>
              </div>
            </div>
          )}

          {f.evidence && (
            <details className="border border-border bg-background/60 p-3">
              <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                technical detail
              </summary>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-muted-foreground">
                {f.evidence}
              </pre>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function Block({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm leading-relaxed text-foreground/90">{text}</p>
    </div>
  );
}
