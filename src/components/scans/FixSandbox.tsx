import { memo, useState } from "react";
import { Copy, Check, SplitSquareHorizontal } from "lucide-react";
import { toast } from "sonner";

/**
 * Dual-pane "Fix Sandbox".
 *
 * Left: the raw evidence snippet from the finding (what's insecure today).
 * Right: the FIRST fenced code block extracted from the fix prompt (the
 * patched version the AI reviewer already emitted). Both panes have their
 * own copy button so the user can paste either side directly into their
 * editor.
 *
 * If we can't find a patched block in the prompt, the component returns
 * null — the existing single-pane fix-prompt UI in FindingCard already
 * covers that case.
 */

const FENCED_RE = /```(?:[a-z0-9_+-]*)\r?\n([\s\S]*?)```/i;

export function extractPatchedCode(prompt: string | undefined): string | null {
  if (!prompt) return null;
  const m = FENCED_RE.exec(prompt);
  if (m && m[1]) {
    const body = m[1].trim();
    if (body.length > 0 && body.length < 8000) return body;
  }
  // Fallback: an indented code block (>=4 spaces on every non-empty line).
  const lines = prompt.split(/\r?\n/);
  let start = -1;
  let end = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const isIndent = /^ {4,}\S/.test(l);
    if (isIndent && start === -1) start = i;
    if (start !== -1 && !isIndent && l.trim() !== "") {
      end = i;
      break;
    }
  }
  if (start !== -1) {
    const block = lines.slice(start, end === -1 ? undefined : end)
      .map((l) => l.replace(/^ {4}/, ""))
      .join("\n")
      .trim();
    if (block.length > 12) return block;
  }
  return null;
}

export const FixSandbox = memo(function FixSandbox({
  evidence,
  prompt,
  defaultOpen,
}: {
  evidence: string | undefined;
  prompt: string | undefined;
  defaultOpen: boolean;
}) {
  const patched = extractPatchedCode(prompt);
  const hasEvidence = typeof evidence === "string" && evidence.trim().length > 0;
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState<"evidence" | "patched" | null>(null);

  // Nothing to show without at least the patched side.
  if (!patched) return null;

  async function doCopy(text: string, side: "evidence" | "patched") {
    await navigator.clipboard.writeText(text);
    setCopied(side);
    toast.success(side === "evidence" ? "Insecure snippet copied" : "Patched code copied");
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <div className="no-print border-t border-border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground transition-colors hover:text-foreground"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-2">
          <SplitSquareHorizontal className="h-3.5 w-3.5" aria-hidden />
          fix sandbox · side-by-side diff
        </span>
        <span>{open ? "hide" : "show"}</span>
      </button>
      {open && (
        <div className="grid gap-px bg-border sm:grid-cols-2">
          <Pane
            title="insecure — today"
            tone="danger"
            code={hasEvidence ? evidence!.trim() : "// (no captured evidence snippet)"}
            canCopy={hasEvidence}
            copied={copied === "evidence"}
            onCopy={() => hasEvidence && doCopy(evidence!.trim(), "evidence")}
          />
          <Pane
            title="patched — apply this"
            tone="ok"
            code={patched}
            canCopy
            copied={copied === "patched"}
            onCopy={() => doCopy(patched, "patched")}
          />
        </div>
      )}
    </div>
  );
});

function Pane({
  title,
  tone,
  code,
  canCopy,
  copied,
  onCopy,
}: {
  title: string;
  tone: "danger" | "ok";
  code: string;
  canCopy: boolean;
  copied: boolean;
  onCopy: () => void;
}) {
  const accent =
    tone === "danger"
      ? "before:bg-destructive text-muted-foreground"
      : "before:bg-primary text-muted-foreground";
  return (
    <div className={`relative bg-card before:absolute before:left-0 before:top-0 before:h-full before:w-[3px] ${accent}`}>
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em]">
          {title}
        </span>
        {canCopy && (
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-primary"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? "copied" : "copy"}
          </button>
        )}
      </div>
      <pre className="max-h-[320px] overflow-auto whitespace-pre-wrap p-4 font-mono text-[12px] leading-relaxed text-foreground">
        {code}
      </pre>
    </div>
  );
}