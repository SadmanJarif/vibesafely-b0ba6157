import { memo, useMemo, useState } from "react";
import { ChevronDown, ShieldCheck, Search, Bot, Accessibility, Gauge, Lock } from "lucide-react";
import type { Finding, FindingCategory } from "./types";
import { categoryForTitle } from "./utils";

/**
 * One-page, plain-English scan overview. Groups every finding into six
 * areas (security, SEO, answer engines, accessibility, performance,
 * privacy) and explains — without jargon — what the problem is and why it
 * matters. No navigation required: each area expands inline.
 */

type AreaKey = "security" | "seo" | "aeo" | "accessibility" | "performance" | "privacy";

const AREA_OF: Record<FindingCategory, AreaKey> = {
  secrets: "security", database: "security", auth: "security", headers: "security",
  files: "security", transport: "security", cors: "security", cookies: "security",
  client: "security", other: "security",
  seo: "seo", aeo: "aeo", accessibility: "accessibility",
  performance: "performance", privacy: "privacy",
};

const AREA_META: Record<AreaKey, { label: string; icon: typeof ShieldCheck; blurb: string; why: string }> = {
  security: {
    label: "Security", icon: ShieldCheck,
    blurb: "Leaked keys, open databases, weak headers and exposed files.",
    why: "These are the issues an attacker can use today to read your data or take over accounts.",
  },
  seo: {
    label: "SEO", icon: Search,
    blurb: "Titles, descriptions, headings, links and crawlability.",
    why: "If Google can't understand the page, it won't rank it — you lose free traffic.",
  },
  aeo: {
    label: "AI answer engines", icon: Bot,
    blurb: "Structured data and content signals that ChatGPT, Perplexity and AI Overviews read.",
    why: "Without these, AI assistants describe your product wrong — or skip it entirely.",
  },
  accessibility: {
    label: "Accessibility", icon: Accessibility,
    blurb: "Alt text, contrast, labels and keyboard support.",
    why: "Real users get locked out, and it's a legal risk in many markets.",
  },
  performance: {
    label: "Performance", icon: Gauge,
    blurb: "Page weight, render-blocking assets, image sizing and caching.",
    why: "Every extra second of load time costs conversions and search ranking.",
  },
  privacy: {
    label: "Privacy", icon: Lock,
    blurb: "Trackers, third-party scripts, cookies and data leaks.",
    why: "Shipping user data to unexpected third parties breaks trust and GDPR-style rules.",
  },
};

const SEV_WEIGHT: Record<string, number> = { critical: 25, high: 15, medium: 7, low: 3, info: 1 };
const SEV_ORDER = ["critical", "high", "medium", "low", "info"];

function areaScore(findings: Finding[]): number {
  const lost = findings.reduce((n, f) => n + (SEV_WEIGHT[String(f.severity ?? "info")] ?? 1), 0);
  return Math.max(0, 100 - lost);
}

function verdict(score: number, count: number): { text: string; tone: string } {
  if (count === 0) return { text: "All clear", tone: "var(--sev-info)" };
  if (score >= 85) return { text: "Minor polish", tone: "var(--sev-low)" };
  if (score >= 60) return { text: "Needs attention", tone: "var(--sev-medium)" };
  if (score >= 35) return { text: "Weak", tone: "var(--sev-high)" };
  return { text: "Urgent", tone: "var(--sev-critical)" };
}

function plainWhy(f: Finding): string {
  if (f.description && f.description.trim().length > 0) return f.description.trim();
  const sev = String(f.severity ?? "info");
  if (sev === "critical" || sev === "high")
    return "This one is exploitable as-is — fix it before anything else on this page.";
  return "Low-risk today, but it weakens your overall posture and is cheap to fix.";
}

export const ScanOverview = memo(function ScanOverview({
  findings,
  score,
  grade,
}: {
  findings: Finding[];
  score: number | null;
  grade?: string;
}) {
  const [open, setOpen] = useState<AreaKey | null>(null);

  const areas = useMemo(() => {
    const map = new Map<AreaKey, Finding[]>();
    for (const raw of findings) {
      const cat = (raw.category ?? categoryForTitle(raw.title)) as FindingCategory;
      const area = AREA_OF[cat] ?? "security";
      const arr = map.get(area) ?? [];
      arr.push(raw);
      map.set(area, arr);
    }
    return (Object.keys(AREA_META) as AreaKey[]).map((key) => {
      const list = (map.get(key) ?? []).slice().sort(
        (a, b) => SEV_ORDER.indexOf(String(a.severity ?? "info")) - SEV_ORDER.indexOf(String(b.severity ?? "info")),
      );
      return { key, list, score: areaScore(list) };
    });
  }, [findings]);

  const worst = areas.filter((a) => a.list.length > 0).sort((a, b) => a.score - b.score)[0];
  const total = findings.length;

  return (
    <section aria-label="Plain-English overview" className="border border-border bg-card">
      <header className="border-b border-border px-5 py-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          in plain english
        </p>
        <p className="mt-2 text-sm leading-relaxed text-foreground/90">
          {total === 0 ? (
            <>We ran every check and found <strong>nothing broken</strong>. Your site is clean across security, SEO, accessibility, performance and privacy.</>
          ) : (
            <>
              We found <strong>{total} issue{total === 1 ? "" : "s"}</strong>
              {score !== null && <> and scored the site <strong>{score}/100{grade ? ` (${grade})` : ""}</strong></>}.
              {worst && (
                <> The weakest area is <strong>{AREA_META[worst.key].label}</strong> — {AREA_META[worst.key].why.toLowerCase()}</>
              )}{" "}
              Everything you need is on this page: open an area below to see what's wrong and how to fix it.
            </>
          )}
        </p>
      </header>

      <ul className="divide-y divide-border">
        {areas.map(({ key, list, score: s }) => {
          const meta = AREA_META[key];
          const Icon = meta.icon;
          const v = verdict(s, list.length);
          const isOpen = open === key;
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : key)}
                aria-expanded={isOpen}
                className="flex w-full items-start gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base tracking-tight">{meta.label}</span>
                    <span
                      className="border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em]"
                      style={{ color: `hsl(${v.tone})`, borderColor: `hsl(${v.tone} / 0.5)` }}
                    >
                      {v.text}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {list.length} issue{list.length === 1 ? "" : "s"}
                    </span>
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">
                    {meta.blurb}
                  </span>
                  <span className="mt-2 block h-1 w-full overflow-hidden rounded-sm bg-border/60">
                    <span
                      className="block h-full transition-[width] duration-500"
                      style={{ width: `${s}%`, background: `hsl(${v.tone})` }}
                    />
                  </span>
                </span>
                <ChevronDown
                  className={"mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform " + (isOpen ? "rotate-180" : "")}
                  aria-hidden
                />
              </button>

              {isOpen && (
                <div className="border-t border-border/60 bg-background/40 px-5 py-4">
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Why it matters: </strong>
                    {meta.why}
                  </p>
                  {list.length === 0 ? (
                    <p className="mt-3 font-mono text-[12px] text-muted-foreground">
                      no problems detected in this area.
                    </p>
                  ) : (
                    <ol className="mt-4 space-y-3">
                      {list.map((f, i) => (
                        <li key={f.id ?? `${key}-${i}`} className="border-l-2 border-border pl-3">
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: `hsl(var(--sev-${String(f.severity ?? "info")}))` }}>
                              {String(f.severity ?? "info")}
                            </span>
                            <span className="text-[13px] font-medium text-foreground">{f.title}</span>
                          </p>
                          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                            {plainWhy(f)}
                          </p>
                          {f.location && (
                            <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground/70">
                              {f.location}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
});
