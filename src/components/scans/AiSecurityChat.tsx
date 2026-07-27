import { useEffect, useRef, useState } from "react";
import { Copy, Check, Send, Loader2, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { Finding } from "./types";

type Msg = { role: "user" | "assistant"; content: string };

const CHIPS: Array<{ label: string; prompt: string }> = [
  { label: "💡 Explain this simply", prompt: "Explain my scan results in simple words. What did you actually find?" },
  { label: "🛠️ One prompt to fix everything", prompt: "Give me a single copy-paste prompt I can hand to my AI coding tool to fix all of these issues." },
  { label: "🛡️ Is it safe to launch?", prompt: "Is my app safe to launch right now? Be direct." },
  { label: "🧭 What should I fix first?", prompt: "What should I fix first, and how long will it take?" },
];

/** Renders assistant text, turning ``` fences into copyable blocks. */
function Rendered({ text }: { text: string }) {
  const parts = text.split(/```(?:[a-zA-Z]*\n)?/);
  return (
    <div className="space-y-3">
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <CodeBlock key={i} code={part.replace(/\n$/, "")} />
        ) : part.trim() ? (
          <p key={i} className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
            {part.trim()}
          </p>
        ) : null,
      )}
    </div>
  );
}

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative border border-border bg-background">
      <Button
        size="sm"
        variant="ghost"
        className="absolute right-1.5 top-1.5 h-7 gap-1.5 font-mono text-[10px] uppercase"
        onClick={async () => {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          toast.success("Prompt copied");
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} copy
      </Button>
      <pre className="overflow-x-auto p-3 pr-20 font-mono text-[11.5px] leading-relaxed text-muted-foreground">
        {code}
      </pre>
    </div>
  );
}

export function AiSecurityChat({
  url,
  score,
  grade,
  counts,
  findings,
}: {
  url: string;
  score: number | null;
  grade: string | null;
  counts: Record<string, number>;
  findings: Finding[];
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (!busy) inputRef.current?.focus();
  }, [busy]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: trimmed }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next,
          context: {
            url,
            score,
            grade,
            counts,
            findings: findings.map((f) => ({
              title: f.title,
              severity: f.severity,
              description: f.description,
            })),
          },
        }),
      });
      if (!res.ok || !res.body) throw new Error(await res.text().catch(() => "Assistant unavailable"));
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { role: "assistant", content: acc };
          return copy;
        });
      }
      if (!acc.trim()) {
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = {
            role: "assistant",
            content: "I couldn't generate an answer just now — try asking again.",
          };
          return copy;
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Assistant unavailable";
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { role: "assistant", content: `Sorry — ${msg}` };
        return copy;
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="AI security assistant" className="border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-3">
        <MessageSquare className="h-4 w-4 text-primary" aria-hidden />
        <h2 className="font-display text-base tracking-tight">Ask about your results</h2>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          ai assistant
        </span>
      </div>

      <div ref={scrollRef} className="max-h-[420px] min-h-[140px] space-y-4 overflow-y-auto px-5 py-4">
        {messages.length === 0 ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            I've read this scan. Ask me anything in plain English — what a finding means,
            whether it's serious, or for a ready-made prompt you can paste into your AI builder.
          </p>
        ) : (
          messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] bg-primary px-3 py-2 text-sm text-primary-foreground">
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={i} className="max-w-full">
                {m.content ? (
                  <Rendered text={m.content} />
                ) : (
                  <div className="flex items-center gap-2 font-mono text-[12px] text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> thinking…
                  </div>
                )}
              </div>
            ),
          )
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">
        {CHIPS.map((c) => (
          <button
            key={c.label}
            type="button"
            disabled={busy}
            onClick={() => send(c.prompt)}
            className="rounded-full border border-border bg-background px-3 py-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-foreground disabled:opacity-50"
          >
            {c.label}
          </button>
        ))}
      </div>

      <form
        className="flex items-end gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="Ask anything about your app's safety…"
          className="min-h-[40px] flex-1 resize-none border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
    </section>
  );
}
