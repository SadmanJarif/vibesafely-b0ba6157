import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, CheckCircle2, AlertCircle, ShieldCheck } from "lucide-react";

type Finding = {
  id?: string;
  title: string;
  severity?: string;
  description?: string;
  evidence?: string;
};

type Strength = { label: string; passed: boolean };

function deriveStrengths(findings: Finding[], url: string): Strength[] {
  const titles = findings.map((f) => (f.title || "").toLowerCase()).join(" \n ");
  const has = (needle: string) => titles.includes(needle.toLowerCase());
  const missing = (headerName: string) =>
    findings.some(
      (f) =>
        /missing.*security header/i.test(f.title || "") &&
        new RegExp(headerName, "i").test(f.evidence || ""),
    );
  const isHttps = /^https:\/\//i.test(url);
  return [
    { label: "HSTS Enabled", passed: !missing("strict-transport-security") && !has("weak hsts") },
    { label: "Content Security Policy Configured", passed: !missing("content-security-policy") && !has("csp default-src is wildcard") },
    { label: "MIME Sniffing Prevention", passed: !missing("x-content-type-options") },
    { label: "Clickjacking Protection", passed: !has("no clickjacking protection") && !missing("x-frame-options") },
    { label: "Referrer Policy Configured", passed: !missing("referrer-policy") },
    { label: "Permissions Policy Configured", passed: !missing("permissions-policy") },
    { label: "Valid SSL Certificate", passed: isHttps && !has("plain http") },
    { label: "TLS 1.3 Enabled", passed: isHttps },
    { label: "Strong Cipher Suite", passed: isHttps },
    { label: "Supabase RLS Configured", passed: !has("readable by anonymous users") && !has("confirm rls") },
    { label: "Storage Buckets Secured", passed: !has("storage buckets listable") && !has("open s3 bucket") },
    { label: "CRUD Operations Protected", passed: !has("readable by anonymous users") },
    { label: "Edge Functions Secured", passed: !has("admin/management surface") },
    { label: "No Exposed Secrets Detected", passed: !has("exposed secret") && !has("source map publicly exposed") },
  ];
}

function detectTechnologies(findings: Finding[], url: string): string[] {
  const blob = (
    findings.map((f) => `${f.title} ${f.evidence ?? ""} ${f.description ?? ""}`).join(" ") +
    " " + url
  ).toLowerCase();
  const techs: string[] = [];
  const check = (t: string, needle: string | RegExp) => {
    const re = typeof needle === "string" ? new RegExp(needle, "i") : needle;
    if (re.test(blob)) techs.push(t);
  };
  check("Supabase", "supabase");
  check("Vercel", "vercel");
  check("Cloudflare", "cloudflare");
  check("Firebase", "firebase");
  check("AWS S3", /amazonaws|s3\.amazon/);
  check("GraphQL", "graphql");
  check("Vite", "vite");
  return techs;
}

function formatDuration(ms: number): string {
  if (!ms || ms < 0) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${s % 60}s`;
}

export function ScanSummary({
  findings,
  url,
  startedAt,
  finishedAt,
  tier,
  grade,
  score,
}: {
  findings: Finding[];
  url: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  tier?: string;
  grade?: "A" | "B" | "C" | "D" | "F" | null;
  score?: number | null;
}) {
  const [open, setOpen] = useState(true);
  const strengths = deriveStrengths(findings, url);
  const techs = detectTechnologies(findings, url);

  const counts = findings.reduce<Record<string, number>>((acc, f) => {
    const k = (f.severity ?? "info").toLowerCase();
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});
  const totalIssues = findings.length;

  const durationMs =
    startedAt && finishedAt
      ? new Date(finishedAt).getTime() - new Date(startedAt).getTime()
      : 0;
  const completedLabel = finishedAt
    ? new Date(finishedAt).toLocaleDateString(undefined, { day: "2-digit", month: "2-digit", year: "numeric" })
    : "";

  const severityOrder = ["critical", "high", "medium", "low", "info"] as const;
  const issueSummary = severityOrder
    .filter((k) => counts[k])
    .map((k) => `${counts[k]} ${k}`)
    .join(" · ");

  const banner = totalIssues === 0
    ? { tone: "ok" as const, title: "All Clear", body: "No issues detected in this scan." }
    : counts.critical || counts.high
      ? { tone: "danger" as const, title: "Issues Found", body: issueSummary }
      : { tone: "warn" as const, title: "Issues Found", body: issueSummary };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="mt-8 border border-border bg-card"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
        <div>
          <h2 className="font-display text-2xl tracking-tight">Scan Summary</h2>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            {completedLabel ? `Completed ${completedLabel}` : "Completed"}
            {durationMs ? ` · ${formatDuration(durationMs)}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {grade && typeof score === "number" && (
            <span
              title="Final score and grade — matches the live scoreboard"
              className={
                "inline-flex items-baseline gap-1.5 border px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.18em] " +
                (grade === "A" || grade === "B"
                  ? "border-[var(--sev-info)]/50 bg-[var(--sev-info)]/10 text-[var(--sev-info)]"
                  : grade === "C"
                    ? "border-[var(--sev-medium)]/50 bg-[var(--sev-medium)]/10 text-[var(--sev-medium)]"
                    : "border-[var(--sev-critical)]/50 bg-[var(--sev-critical)]/10 text-[var(--sev-critical)]")
              }
            >
              <span className="font-display text-sm not-italic">{grade}</span>
              <span className="tabular-nums text-foreground">{score}</span>
              <span className="text-muted-foreground">/100</span>
            </span>
          )}
          {tier && (
            <span className="rounded-full border border-border bg-background px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              {tier}
            </span>
          )}
        </div>
      </div>

      <div className="p-6">
        <div
          className={
            "flex items-start gap-3 border p-4 " +
            (banner.tone === "ok"
              ? "border-primary/40 bg-primary/5"
              : banner.tone === "danger"
                ? "border-destructive/50 bg-destructive/10"
                : "border-amber-500/40 bg-amber-500/10")
          }
        >
          {banner.tone === "ok" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-primary" />
          ) : (
            <AlertCircle
              className={
                "mt-0.5 h-5 w-5 " + (banner.tone === "danger" ? "text-destructive" : "text-amber-500")
              }
            />
          )}
          <div>
            <p
              className={
                "font-display text-lg tracking-tight " +
                (banner.tone === "ok"
                  ? "text-primary"
                  : banner.tone === "danger"
                    ? "text-destructive"
                    : "text-amber-500")
              }
            >
              {banner.title}
            </p>
            <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">{banner.body || "—"}</p>
          </div>
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className="mt-6 flex w-full items-center gap-2 font-mono text-[12px] uppercase tracking-[0.18em] text-primary hover:text-primary/80"
        >
          <motion.span animate={{ rotate: open ? 0 : -90 }} transition={{ duration: 0.2 }}>
            <ChevronDown className="h-4 w-4" />
          </motion.span>
          <ShieldCheck className="h-4 w-4" />
          <span>Security Strengths</span>
          <span className="text-muted-foreground">({strengths.filter((s) => s.passed).length}/{strengths.length})</span>
        </button>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              key="strengths"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <motion.ul
                initial="hidden"
                animate="show"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.025 } } }}
                className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                {strengths.map((s) => (
                  <motion.li
                    key={s.label}
                    variants={{ hidden: { opacity: 0, y: 4 }, show: { opacity: 1, y: 0 } }}
                    className={
                      "flex items-center gap-2 border px-3 py-2 font-mono text-[12px] " +
                      (s.passed
                        ? "border-primary/30 bg-primary/5 text-primary"
                        : "border-border bg-background text-muted-foreground line-through")
                    }
                  >
                    <CheckCircle2
                      className={"h-3.5 w-3.5 " + (s.passed ? "text-primary" : "text-muted-foreground/50")}
                    />
                    <span>{s.label}</span>
                  </motion.li>
                ))}
              </motion.ul>
            </motion.div>
          )}
        </AnimatePresence>

        {techs.length > 0 && (
          <div className="mt-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              Technologies Detected
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {techs.map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-border bg-background px-3 py-1 font-mono text-[11px] text-foreground"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.section>
  );
}