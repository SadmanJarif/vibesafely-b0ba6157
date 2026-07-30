import { useState } from "react";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Flame } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { ScanInput } from "@/components/scan/ScanInput";
import { createRoast } from "@/lib/roast.functions";
import { track } from "@/lib/analytics";

export const Route = createFileRoute("/roast/")({
  head: () => ({
    meta: [
      { title: "Roast my app — free AI security roast | VibeSafely" },
      {
        name: "description",
        content:
          "Paste your URL and get a free grade, a one-line roast and one real technical fact about your app's public surface. No signup.",
      },
      { property: "og:title", content: "Roast my app — free security roast" },
      {
        property: "og:description",
        content: "A grade, a roast and one real finding about your app. Free, no signup.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/roast" }],
  }),
  component: RoastPage,
});

function RoastPage() {
  const router = useRouter();
  const run = useServerFn(createRoast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="relative overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
        />
        <div className="relative mx-auto max-w-3xl px-6 pt-24 pb-28 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/60 px-3 py-1 text-xs text-muted-foreground">
            <Flame className="h-3.5 w-3.5 text-primary" aria-hidden />
            Free · no signup · read-only
          </span>
          <h1 className="mt-6 font-display text-3xl font-bold tracking-tight sm:text-5xl">
            Roast my app
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            One grade. One line. One real technical fact about what your app leaks to
            the internet. The full finding list is the paid part.
          </p>

          <ScanInput
            className="mt-10"
            autoFocus
            showDepthPills={false}
            ctaLabel={busy ? "Roasting…" : "Roast it"}
            onSubmit={async ({ url }) => {
              if (busy) return;
              setBusy(true);
              setError(null);
              track("roast_started", { location: "roast_page" });
              try {
                const res = await run({ data: { url } });
                router.navigate({ to: "/roast/$id", params: { id: res.id } });
              } catch (e) {
                setError((e as Error).message || "Could not roast that URL.");
                setBusy(false);
              }
            }}
          />

          {busy && (
            <p className="mt-6 inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Probing the public surface. This takes about 20 seconds.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-6 text-sm text-destructive">
              {error}
            </p>
          )}

          <p className="mt-10 text-sm text-muted-foreground">
            Curious what everyone else scored?{" "}
            <Link to="/launch-board" className="text-primary underline underline-offset-4">
              See the Launch Board
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}