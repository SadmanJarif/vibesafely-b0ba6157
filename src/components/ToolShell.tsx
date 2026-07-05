import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Navbar } from "@/components/Navbar";

export function ToolShell({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-12 md:py-16">
        <Link
          to="/tools"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3 w-3" /> all tools
        </Link>
        <div className="mt-6 border-b border-border pb-8">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
            {eyebrow}
          </div>
          <h1 className="mt-3 font-display text-4xl leading-tight tracking-tight md:text-5xl">
            {title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            {description}
          </p>
        </div>
        <div className="mt-8">{children}</div>
        <div className="mt-16 border-t border-border pt-8 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            need the full picture?
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            These tools test one thing at a time.{" "}
            <Link to="/auth" search={{ mode: "signup" }} className="text-primary underline underline-offset-4 hover:no-underline">
              Run a full VibeSafely scan
            </Link>{" "}
            for a complete report with fix prompts.
          </p>
        </div>
      </main>
    </div>
  );
}

export function ResultCard({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "bad" | "warn" }) {
  const border =
    tone === "good"
      ? "border-primary/60 bg-primary/5"
      : tone === "bad"
        ? "border-destructive/60 bg-destructive/10"
        : tone === "warn"
          ? "border-[color:var(--sev-medium)]/60 bg-[color:var(--sev-medium)]/10"
          : "border-border bg-card";
  return <div className={`rounded-md border ${border} p-4`}>{children}</div>;
}

export function KV({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border/60 py-2 last:border-b-0">
      <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{k}</span>
      <span className="break-all text-right text-sm text-foreground">{v}</span>
    </div>
  );
}