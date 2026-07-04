import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/tools/secrets")({
  head: () => ({
    meta: [
      { title: "Secret Scanner — Free Security Tools · VibeSafely" },
      { name: "description", content: "Scan .env, code, or config for exposed API keys — 25+ patterns including AWS, OpenAI, Stripe, GitHub, and private keys." },
    ],
  }),
  component: SecretsTool,
});

type Pattern = { name: string; re: RegExp; severity: "critical" | "high" | "medium" };

const PATTERNS: Pattern[] = [
  { name: "AWS Access Key ID", re: /\bAKIA[0-9A-Z]{16}\b/g, severity: "critical" },
  { name: "GitHub Token", re: /\bghp_[A-Za-z0-9]{36,}\b/g, severity: "critical" },
  { name: "GitHub OAuth", re: /\bgho_[A-Za-z0-9]{36,}\b/g, severity: "critical" },
  { name: "GitHub App", re: /\b(ghu|ghs)_[A-Za-z0-9]{36,}\b/g, severity: "critical" },
  { name: "GitLab Token", re: /\bglpat-[A-Za-z0-9_-]{20,}\b/g, severity: "critical" },
  { name: "Stripe Secret Key", re: /\bsk_(live|test)_[A-Za-z0-9]{16,}\b/g, severity: "critical" },
  { name: "Stripe Restricted Key", re: /\brk_(live|test)_[A-Za-z0-9]{16,}\b/g, severity: "critical" },
  { name: "OpenAI API Key", re: /\bsk-(proj-)?[A-Za-z0-9_-]{20,}\b/g, severity: "critical" },
  { name: "Anthropic API Key", re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g, severity: "critical" },
  { name: "Google API Key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g, severity: "high" },
  { name: "Slack Token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, severity: "high" },
  { name: "Slack Webhook", re: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]+/g, severity: "high" },
  { name: "Discord Webhook", re: /https:\/\/discord(app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+/g, severity: "high" },
  { name: "SendGrid Key", re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g, severity: "critical" },
  { name: "Mailgun Key", re: /\bkey-[a-f0-9]{32}\b/g, severity: "critical" },
  { name: "Twilio Account SID", re: /\bAC[a-f0-9]{32}\b/g, severity: "medium" },
  { name: "Firebase Server Key", re: /\bAAAA[A-Za-z0-9_-]{7}:[A-Za-z0-9_-]{130,}\b/g, severity: "critical" },
  { name: "npm Token", re: /\bnpm_[A-Za-z0-9]{36,}\b/g, severity: "critical" },
  { name: "Supabase service_role JWT", re: /\beyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*(service_role)[A-Za-z0-9_.-]*\b/g, severity: "critical" },
  { name: "PEM Private Key", re: /-----BEGIN (RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/g, severity: "critical" },
  { name: "JWT", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_.+/=_-]{10,}\b/g, severity: "medium" },
  { name: "Generic API Key assignment", re: /(?:api[_-]?key|apikey|secret|token)\s*[:=]\s*["']([A-Za-z0-9_\-]{24,})["']/gi, severity: "medium" },
  { name: "Basic Auth in URL", re: /https?:\/\/[^\s:@/]+:[^\s@/]+@[^\s]+/g, severity: "high" },
  { name: "Postgres URL with password", re: /\bpostgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@[^\s]+/g, severity: "critical" },
];

function scan(input: string) {
  const hits: Array<{ name: string; severity: string; match: string; line: number }> = [];
  const lines = input.split(/\r?\n/);
  for (const p of PATTERNS) {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      p.re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = p.re.exec(l))) {
        const raw = m[0];
        hits.push({ name: p.name, severity: p.severity, match: raw.length > 60 ? raw.slice(0, 24) + "…" + raw.slice(-8) : raw, line: i + 1 });
        if (!p.re.global) break;
      }
    }
  }
  return hits;
}

function SecretsTool() {
  const [text, setText] = useState("");
  const hits = useMemo(() => (text ? scan(text) : []), [text]);

  return (
    <ToolShell
      eyebrow="tool · 04"
      title="Secret Scanner"
      description="Paste .env, code, or config below. We scan for 20+ common credential patterns entirely in your browser — nothing is uploaded."
    >
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste .env or code…" className="min-h-[240px] font-mono text-xs" />

      {text && (
        <div className="mt-6">
          <ResultCard tone={hits.length ? (hits.some((h) => h.severity === "critical") ? "bad" : "warn") : "good"}>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Findings</div>
            {hits.length === 0 ? (
              <div className="mt-2 flex items-center gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-primary" /> No known secret patterns found.</div>
            ) : (
              <ul className="mt-3 space-y-2">
                {hits.map((h, idx) => (
                  <li key={idx} className="flex items-start gap-3 rounded-sm border border-border/60 bg-background/50 p-3 text-sm">
                    <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: `var(--sev-${h.severity})` }} />
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">line {h.line} · {h.severity}</div>
                      <div className="mt-1 truncate font-semibold">{h.name}</div>
                      <div className="mt-1 truncate font-mono text-xs text-muted-foreground">{h.match}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ResultCard>
          <p className="mt-3 font-mono text-[11px] text-muted-foreground">
            Heuristic patterns can miss custom formats and produce false positives. Rotate any real secret that appears above.
          </p>
        </div>
      )}
    </ToolShell>
  );
}