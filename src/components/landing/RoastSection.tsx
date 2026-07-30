import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowRight, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GradeStamp, type Grade } from "@/components/roast/GradeStamp";
import { listLaunchBoard, type LaunchBoardEntry } from "@/lib/roast.functions";

const cardBase =
  "group relative overflow-hidden rounded-2xl border border-border bg-card/50 card-sheen hover-lift-primary hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_24px_60px_-24px_var(--primary)]";

/**
 * Roast + Launch Board section. The board is a live read of recent public
 * roasts; when the table is empty (or the public client is unavailable) we
 * hide the board entirely rather than invent placeholder grades.
 */
export default function RoastSection() {
  const { data, isPending } = useQuery({
    queryKey: ["launch-board", "preview"],
    queryFn: () => listLaunchBoard(),
    staleTime: 5 * 60_000,
  });
  const rows = ((data ?? []) as LaunchBoardEntry[]).slice(0, 5);

  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="orbs">
        <div className="orb right-[6%] top-[10%] h-64 w-64 bg-primary/25" />
        <div className="orb left-[10%] bottom-[8%] h-56 w-56 bg-[color:var(--primary-glow)]/20 [animation-delay:-9s]" />
      </div>
      <div className="relative mx-auto max-w-6xl px-6 py-20 md:py-24">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
          <span className="text-muted-foreground">07/</span> roast my app
        </div>
        <div className="mt-6 grid gap-10 md:grid-cols-[1.1fr_1fr] md:items-start md:gap-12">
          <div>
            <h2 className="font-display text-3xl tracking-tight sm:text-4xl md:text-5xl">
              Get <em className="grad-text not-italic">roasted</em> before your users do.
            </h2>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
              Paste a URL and get a grade, a one-line verdict and one real technical fact
              about what your app leaks — free, no signup, read-only. The full finding list
              and copy-paste fixes are the paid part.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link to="/roast">
                  <Flame className="mr-2 h-4 w-4" aria-hidden />
                  Roast my app — free
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/launch-board">
                  See the Launch Board
                  <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
                </Link>
              </Button>
            </div>
            <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              grade · one-line verdict · one real finding
            </p>
          </div>

          {isPending ? (
            <div className={`${cardBase} p-5 md:p-6`} aria-hidden>
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                launch board · loading
              </div>
              <ul className="mt-5 space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <li
                    key={i}
                    className="h-14 animate-pulse rounded-xl border border-border/50 bg-background/40"
                  />
                ))}
              </ul>
            </div>
          ) : rows.length > 0 ? (
            <div className={`${cardBase} p-5 md:p-6`}>
              <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                <span>launch board · live</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                  recent
                </span>
              </div>
              <ul className="mt-5 space-y-2">
                {rows.map((r, i) => (
                  <motion.li
                    key={r.id}
                    initial={{ opacity: 0, y: 8 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.25, delay: i * 0.04 }}
                  >
                    <Link
                      to="/roast/$id"
                      params={{ id: r.id }}
                      className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/40 p-3 transition-colors hover:border-primary/40"
                    >
                      <GradeStamp grade={r.grade as Grade} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-mono text-[13px] text-foreground">{r.host}</div>
                        <div className="mt-0.5 line-clamp-1 text-[13px] text-muted-foreground">
                          {r.verdict}
                        </div>
                      </div>
                      <div className="shrink-0 font-display text-base tabular-nums">{r.score}</div>
                    </Link>
                  </motion.li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}