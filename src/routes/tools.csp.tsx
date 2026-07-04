import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ToolShell, ResultCard } from "@/components/ToolShell";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2 } from "lucide-react";

export const Route = createFileRoute("/tools/csp")({
  head: () => ({
    meta: [
      { title: "CSP Evaluator — Free Security Tools · VibeSafely" },
      { name: "description", content: "Audit your Content-Security-Policy. Grades A–F with specific fixes for unsafe-inline, wildcard sources, and more." },
    ],
  }),
  component: CspTool,
});

type Issue = { severity: "critical" | "high" | "medium" | "low"; msg: string };

function evaluate(csp: string): { directives: Record<string, string[]>; issues: Issue[]; grade: string } {
  const directives: Record<string, string[]> = {};
  for (const part of csp.split(";").map((s) => s.trim()).filter(Boolean)) {
    const [name, ...vals] = part.split(/\s+/);
    directives[name.toLowerCase()] = vals;
  }
  const issues: Issue[] = [];
  const check = (name: string, val: string[] | undefined) => {
    if (!val) return;
    if (val.includes("'unsafe-inline'")) issues.push({ severity: "high", msg: `${name} allows 'unsafe-inline' — enables XSS via inline scripts/styles.` });
    if (val.includes("'unsafe-eval'")) issues.push({ severity: "high", msg: `${name} allows 'unsafe-eval' — enables string-to-code XSS gadgets.` });
    if (val.includes("*")) issues.push({ severity: "high", msg: `${name} uses wildcard "*" — any origin can load resources.` });
    if (val.some((s) => /^https?:$/i.test(s))) issues.push({ severity: "medium", msg: `${name} allows scheme-only "http:" or "https:" — too broad.` });
    if (val.some((s) => /^data:/i.test(s)) && (name === "script-src" || name === "default-src"))
      issues.push({ severity: "high", msg: `${name} allows data: URIs — data: script sources are unsafe.` });
  };
  check("default-src", directives["default-src"]);
  check("script-src", directives["script-src"] ?? directives["default-src"]);
  check("style-src", directives["style-src"] ?? directives["default-src"]);
  if (!directives["default-src"] && !directives["script-src"])
    issues.push({ severity: "critical", msg: "No default-src or script-src — CSP does not restrict script origins." });
  if (!directives["object-src"]) issues.push({ severity: "medium", msg: "Missing object-src 'none' — plugin content is not blocked." });
  if (!directives["base-uri"]) issues.push({ severity: "medium", msg: "Missing base-uri — <base> tag hijacking is possible." });
  if (!directives["frame-ancestors"]) issues.push({ severity: "medium", msg: "Missing frame-ancestors — clickjacking is not prevented." });
  if (!directives["upgrade-insecure-requests"]) issues.push({ severity: "low", msg: "No upgrade-insecure-requests — mixed content is not auto-upgraded." });
  const score = 100 - issues.reduce((s, i) => s + ({ critical: 40, high: 20, medium: 10, low: 4 }[i.severity]), 0);
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 65 ? "C" : score >= 50 ? "D" : "F";
  return { directives, issues, grade };
}

function CspTool() {
  const [csp, setCsp] = useState("");
  const [url, setUrl] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchErr, setFetchErr] = useState<string | null>(null);
  const result = useMemo(() => (csp.trim() ? evaluate(csp) : null), [csp]);

  async function fetchFromUrl() {
    setFetching(true); setFetchErr(null);
    try {
      const res = await fetch(`/api/public/tools/headers?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      const c = j["content-security-policy"] || j["content-security-policy-report-only"];
      if (!c) setFetchErr("No CSP header on that URL.");
      else setCsp(c);
    } catch (e: any) { setFetchErr(e?.message ?? "Fetch failed"); }
    finally { setFetching(false); }
  }

  return (
    <ToolShell
      eyebrow="tool · 03"
      title="CSP Evaluator"
      description="Paste a Content-Security-Policy header or fetch it from a URL. We flag unsafe directives, missing hardening, and give you a grade."
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Input placeholder="https://example.com" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Button type="button" onClick={fetchFromUrl} disabled={!url || fetching} variant="secondary" className="font-mono">
          {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "fetch csp from url"}
        </Button>
      </div>
      {fetchErr && <p className="mt-2 text-xs text-destructive">{fetchErr}</p>}

      <label className="mb-2 mt-6 block font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">or paste csp</label>
      <Textarea value={csp} onChange={(e) => setCsp(e.target.value)} placeholder="default-src 'self'; script-src 'self' 'unsafe-inline'; ..." className="min-h-[120px] font-mono text-xs" />

      {result && (
        <div className="mt-6 space-y-4">
          <ResultCard tone={result.grade === "A" || result.grade === "B" ? "good" : result.grade === "F" ? "bad" : "warn"}>
            <div className="flex items-center gap-4">
              <div className="grid h-16 w-16 place-items-center rounded-md border border-primary/60 bg-primary/10 font-display text-4xl font-bold text-primary">
                {result.grade}
              </div>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Overall grade</div>
                <div className="text-sm">{result.issues.length} finding{result.issues.length === 1 ? "" : "s"} across {Object.keys(result.directives).length} directive{Object.keys(result.directives).length === 1 ? "" : "s"}.</div>
              </div>
            </div>
          </ResultCard>

          <ResultCard>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Findings</div>
            {result.issues.length === 0 ? (
              <div className="mt-2 flex items-center gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-primary" /> No issues detected.</div>
            ) : (
              <ul className="mt-2 space-y-2">
                {result.issues.map((i, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm">
                    <span className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: `var(--sev-${i.severity})` }} />
                    <span><span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{i.severity}</span> {i.msg}</span>
                  </li>
                ))}
              </ul>
            )}
          </ResultCard>

          <ResultCard>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Parsed directives</div>
            <pre className="mt-2 overflow-x-auto rounded-sm bg-background/50 p-3 font-mono text-xs">{JSON.stringify(result.directives, null, 2)}</pre>
          </ResultCard>
        </div>
      )}

      {!result && <p className="mt-4 text-xs text-muted-foreground">Nothing to evaluate yet — paste a CSP or fetch one above.</p>}
    </ToolShell>
  );
}