import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ToolShell, ResultCard, KV } from "@/components/ToolShell";
import { Textarea } from "@/components/ui/textarea";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/tools/jwt")({
  head: () => ({
    meta: [
      { title: "JWT Debugger — Free Security Tools · VibeSafely" },
      { name: "description", content: "Decode JWTs and detect security issues: alg:none, long-lived tokens, sensitive claims. 100% client-side." },
    ],
  }),
  component: JwtTool,
});

function b64urlDecode(s: string): string {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  try {
    return decodeURIComponent(
      atob(s)
        .split("")
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join(""),
    );
  } catch {
    return atob(s);
  }
}

type Decoded = {
  header: any;
  payload: any;
  signature: string;
  issues: Array<{ severity: "critical" | "high" | "medium" | "low"; msg: string }>;
};

function decode(token: string): Decoded | { error: string } {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return { error: "A JWT has three parts separated by dots." };
  try {
    const header = JSON.parse(b64urlDecode(parts[0]));
    const payload = JSON.parse(b64urlDecode(parts[1]));
    const issues: Decoded["issues"] = [];
    if (String(header.alg ?? "").toLowerCase() === "none") {
      issues.push({ severity: "critical", msg: "alg: none — token is unsigned. Any client can forge one." });
    }
    if (String(header.alg ?? "").toUpperCase().startsWith("HS") && !header.kid) {
      issues.push({ severity: "low", msg: "HMAC algorithm without a kid — key rotation is harder." });
    }
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === "number") {
      const secs = payload.exp - now;
      if (secs < 0) issues.push({ severity: "medium", msg: `Token expired ${Math.abs(secs)}s ago.` });
      else if (secs > 60 * 60 * 24 * 30)
        issues.push({ severity: "high", msg: `Long-lived token: expires in ${Math.round(secs / 86400)} days. Prefer short-lived access tokens + refresh.` });
    } else {
      issues.push({ severity: "medium", msg: "No exp claim — token never expires." });
    }
    if (!payload.iss) issues.push({ severity: "low", msg: "No iss claim — issuer not asserted." });
    if (!payload.aud) issues.push({ severity: "low", msg: "No aud claim — token can be replayed at other services." });
    for (const k of Object.keys(payload)) {
      if (/(password|secret|apikey|api_key|ssn|credit)/i.test(k)) {
        issues.push({ severity: "high", msg: `Sensitive-looking claim in payload: "${k}". JWT payload is not encrypted.` });
      }
    }
    return { header, payload, signature: parts[2], issues };
  } catch {
    return { error: "Could not parse header/payload as JSON." };
  }
}

function JwtTool() {
  const [t, setT] = useState("");
  const result = useMemo(() => (t ? decode(t) : null), [t]);

  return (
    <ToolShell
      eyebrow="tool · 01"
      title="JWT Debugger"
      description="Paste a JSON Web Token to decode its header and payload and surface common security issues. Nothing leaves your browser."
    >
      <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
        paste jwt
      </label>
      <Textarea
        value={t}
        onChange={(e) => setT(e.target.value)}
        placeholder="eyJhbGciOi..."
        className="min-h-[120px] font-mono text-xs"
      />

      {result && "error" in result && (
        <ResultCard tone="bad">
          <div className="flex items-start gap-2 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-destructive" />
            <span>{result.error}</span>
          </div>
        </ResultCard>
      )}

      {result && !("error" in result) && (
        <div className="mt-6 space-y-4">
          <ResultCard tone={result.issues.some((i) => i.severity === "critical") ? "bad" : result.issues.length ? "warn" : "good"}>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Findings</div>
            {result.issues.length === 0 ? (
              <div className="mt-2 flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                No common issues detected.
              </div>
            ) : (
              <ul className="mt-2 space-y-2">
                {result.issues.map((i, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm">
                    <span
                      className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ background: `var(--sev-${i.severity})` }}
                    />
                    <span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                        {i.severity}
                      </span>{" "}
                      {i.msg}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </ResultCard>
          <ResultCard>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Header</div>
            <pre className="mt-2 overflow-x-auto rounded-sm bg-background/50 p-3 font-mono text-xs text-foreground">
              {JSON.stringify(result.header, null, 2)}
            </pre>
          </ResultCard>
          <ResultCard>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Payload</div>
            <pre className="mt-2 overflow-x-auto rounded-sm bg-background/50 p-3 font-mono text-xs text-foreground">
              {JSON.stringify(result.payload, null, 2)}
            </pre>
          </ResultCard>
          <ResultCard>
            <KV k="signature" v={<span className="font-mono text-xs">{result.signature.slice(0, 24)}…</span>} />
          </ResultCard>
        </div>
      )}
    </ToolShell>
  );
}