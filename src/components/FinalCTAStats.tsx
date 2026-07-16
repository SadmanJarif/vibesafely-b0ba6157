import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { useAuth } from "@/hooks/useAuth";

const STATS = [
  { v: "10", k: "checks in starter scan" },
  { v: "<2 min", k: "to first finding" },
  { v: "0", k: "install steps" },
  { v: "100%", k: "external attacker view" },
];

/**
 * Final landing CTA: bold headline + primary button + 4-up outcome stats.
 * Responsive: 2×2 on mobile, 4-across on md+. Uses only design tokens.
 */
export function FinalCTAStats() {
  const { session } = useAuth();
  const signedIn = !!session;
  const starterHref = signedIn
    ? "/billing?first=1"
    : "/auth?mode=signup&next=%2Fbilling%3Ffirst%3D1";
  return (
    <section className="relative overflow-hidden border-b border-border">
      <div aria-hidden className="absolute inset-0 grid-bg opacity-30" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-40 scanline opacity-30" />
      <div className="relative mx-auto max-w-4xl px-6 py-24 text-center md:py-28">
        <h2 className="font-display text-4xl leading-[1.05] tracking-tight md:text-6xl">
          Stop guessing.<br />
          <em className="text-primary">Start shipping safe.</em>
        </h2>
        <p className="mx-auto mt-6 max-w-lg text-sm leading-relaxed text-muted-foreground md:text-base">
          Run your first scan in under 2 minutes. No install. No card. Just receipts you can paste
          into Lovable, Bolt, or Cursor.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg" className="font-mono">
            <a
              href={starterHref}
              onClick={() =>
                track("cta_buy_starter", { location: "final_cta", signed_in: signedIn })
              }
            >
              get starter scan — $5 <ArrowRight className="h-4 w-4" />
            </a>
          </Button>
          <Button asChild size="lg" variant="ghost" className="font-mono">
            <Link to="/pricing" onClick={() => track("cta_view_pricing", { location: "final_cta" })}>
              view pricing →
            </Link>
          </Button>
        </div>
        <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          one-time $5 · ~2 min · no subscription
        </p>
      </div>

      <div className="relative mx-auto grid max-w-6xl grid-cols-2 gap-px overflow-hidden border-t border-border bg-border md:grid-cols-4">
        {STATS.map((s) => (
          <div key={s.k} className="bg-background px-5 py-7 text-center md:px-6">
            <div className="font-display text-3xl tracking-tight text-primary md:text-5xl">
              {s.v}
            </div>
            <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground md:text-[11px]">
              {s.k}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}