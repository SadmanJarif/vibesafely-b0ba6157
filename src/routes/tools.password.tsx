import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Input } from "@/components/ui/input";
import { pwnedPassword } from "@/lib/tools.functions";
import { Eye, EyeOff } from "lucide-react";

export const Route = createFileRoute("/tools/password")({
  head: () => ({
    meta: [
      { title: "Password Strength Checker — Free Security Tools · VibeSafely" },
      { name: "description", content: "Test password strength with detailed analysis. 100% client-side — your password never leaves your browser." },
    ],
  }),
  component: PasswordTool,
});

function analyze(pw: string) {
  const length = pw.length;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  const alphabet = (/[a-z]/.test(pw) ? 26 : 0) + (/[A-Z]/.test(pw) ? 26 : 0) + (/[0-9]/.test(pw) ? 10 : 0) + (/[^A-Za-z0-9]/.test(pw) ? 33 : 0);
  const entropy = alphabet > 0 ? Math.round(length * Math.log2(alphabet)) : 0;
  const dict = ["password", "qwerty", "letmein", "admin", "welcome", "iloveyou", "123456", "abc123", "monkey"];
  const inDict = dict.some((d) => pw.toLowerCase().includes(d));
  const repeats = /(.)\1{2,}/.test(pw);
  const sequence = /(0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwer|asdf)/i.test(pw);
  let score = 0;
  if (length >= 8) score++; if (length >= 12) score++; if (length >= 16) score++;
  score += Math.max(0, classes - 1);
  if (inDict) score -= 2; if (repeats) score--; if (sequence) score--;
  score = Math.max(0, Math.min(5, score));
  const label = ["Very weak", "Weak", "Fair", "Good", "Strong", "Excellent"][score];
  return { length, classes, entropy, inDict, repeats, sequence, score, label };
}

async function sha1Hex(s: string): Promise<string> {
  const buf = new TextEncoder().encode(s);
  const hash = await crypto.subtle.digest("SHA-1", buf);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function PasswordTool() {
  const rangeFn = useServerFn(pwnedPassword);
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const a = useMemo(() => (pw ? analyze(pw) : null), [pw]);
  const [breach, setBreach] = useState<{ count: number } | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!pw) { setBreach(null); return; }
    let cancelled = false;
    const id = setTimeout(async () => {
      setChecking(true);
      try {
        const hex = await sha1Hex(pw);
        const prefix = hex.slice(0, 5); const suffix = hex.slice(5);
        const r = await rangeFn({ data: { prefix } });
        if (cancelled) return;
        const line = r.body.split(/\r?\n/).find((l) => l.split(":")[0].trim().toUpperCase() === suffix);
        setBreach({ count: line ? parseInt(line.split(":")[1], 10) : 0 });
      } catch { if (!cancelled) setBreach(null); }
      finally { if (!cancelled) setChecking(false); }
    }, 400);
    return () => { cancelled = true; clearTimeout(id); };
  }, [pw, rangeFn]);

  return (
    <ToolShell
      eyebrow="tool · 07"
      title="Password Strength Checker"
      description="Strength analysis runs 100% in your browser. Breach lookup uses HIBP k-anonymity — only the first 5 characters of your password's SHA-1 hash are sent."
    >
      <div className="relative">
        <Input type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Type a password to analyze" className="pr-10 font-mono" autoComplete="off" />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="toggle visibility">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>

      {a && (
        <div className="mt-6 space-y-4">
          <ResultCard tone={a.score >= 4 ? "good" : a.score >= 2 ? "warn" : "bad"}>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Strength</div>
            <div className="mt-1 font-display text-3xl">{a.label}</div>
            <div className="mt-3 flex gap-1">
              {[0,1,2,3,4].map((i) => (
                <div key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < a.score ? "var(--primary)" : "var(--border)" }} />
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <Stat k="length" v={a.length} />
              <Stat k="character classes" v={`${a.classes} / 4`} />
              <Stat k="estimated entropy" v={`${a.entropy} bits`} />
              <Stat k="in common list" v={a.inDict ? "yes" : "no"} />
              <Stat k="repeats" v={a.repeats ? "yes" : "no"} />
              <Stat k="sequences" v={a.sequence ? "yes" : "no"} />
            </div>
          </ResultCard>
          <ResultCard tone={breach == null ? "neutral" : breach.count === 0 ? "good" : "bad"}>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Breach check (HIBP k-anonymity)</div>
            <div className="mt-1 text-sm">
              {checking ? "Checking…" : breach == null ? "—" : breach.count === 0
                ? "Not seen in any known breach corpus."
                : `Seen ${breach.count.toLocaleString()} times in known breaches — do not use this password anywhere.`}
            </div>
          </ResultCard>
        </div>
      )}
    </ToolShell>
  );
}

function Stat({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="rounded-sm border border-border/60 bg-background/50 p-2">
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{k}</div>
      <div className="mt-0.5 font-mono">{v}</div>
    </div>
  );
}