import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";
import { GradeStamp, type Grade } from "@/components/roast/GradeStamp";
import { listLaunchBoard, type LaunchBoardEntry } from "@/lib/roast.functions";

function BoardShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="relative overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
        />
        <div className="relative mx-auto max-w-4xl px-6 pt-24 pb-28">{children}</div>
      </main>
    </div>
  );
}

function BoardHeader() {
  return (
    <header className="text-center">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
        Launch Board
      </h1>
      <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
        Every public roast, newest first. Real grades from real scans — no finding
        detail, just the verdict.
      </p>
    </header>
  );
}

export const Route = createFileRoute("/launch-board")({
  loader: async () => listLaunchBoard(),
  head: () => ({
    meta: [
      { title: "Launch Board — how vibe-coded apps really score | VibeSafely" },
      {
        name: "description",
        content:
          "A running board of freshly roasted apps: grade, posture score and the number of issues found on each public surface.",
      },
      { property: "og:title", content: "Launch Board — VibeSafely" },
      {
        property: "og:description",
        content: "Live grades from freshly roasted AI-built apps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/launch-board" }],
  }),
  component: LaunchBoard,
  pendingComponent: () => (
    <BoardShell>
      <BoardHeader />
      <ul className="mt-12 space-y-3" aria-hidden>
        {Array.from({ length: 6 }).map((_, i) => (
          <li
            key={i}
            className="h-20 animate-pulse rounded-2xl border border-border/60 bg-card/40"
          />
        ))}
      </ul>
      <p className="sr-only" role="status">
        Loading the Launch Board…
      </p>
    </BoardShell>
  ),
  errorComponent: () => (
    <BoardShell>
      <BoardHeader />
      <div className="mt-16 text-center">
        <p role="alert" className="text-sm text-muted-foreground">
          The board could not be loaded right now.
        </p>
        <Link
          to="/roast"
          className="mt-4 inline-block text-sm text-primary underline underline-offset-4"
        >
          Roast an app instead
        </Link>
      </div>
    </BoardShell>
  ),
});

function LaunchBoard() {
  const rows = Route.useLoaderData() as LaunchBoardEntry[];

  return (
    <BoardShell>
      <BoardHeader />
      {rows.length === 0 ? (
            <p className="mt-16 text-center text-sm text-muted-foreground">
              No roasts yet.{" "}
              <Link to="/roast" className="text-primary underline underline-offset-4">
                Be the first
              </Link>
              .
            </p>
          ) : (
            <ul className="mt-12 space-y-3">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link
                    to="/roast/$id"
                    params={{ id: r.id }}
                    className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card/60 p-4 backdrop-blur transition-colors hover:border-primary/40 sm:gap-4"
                  >
                    <GradeStamp grade={r.grade as Grade} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-sm text-foreground">{r.host}</div>
                      <div className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                        {r.verdict}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-display text-lg font-bold tabular-nums">{r.score}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.findings_count} issue{r.findings_count === 1 ? "" : "s"}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
    </BoardShell>
  );
}