import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";
import { ScanInput } from "@/components/scan/ScanInput";
import { useAuth } from "@/hooks/useAuth";
import { track } from "@/lib/analytics";

export const Route = createFileRoute("/scan")({
  head: () => ({
    meta: [
      { title: "Scan your app — VibeSafely" },
      {
        name: "description",
        content:
          "Paste your app URL and get a read-only security, SEO, accessibility and privacy scan with copy-paste fixes for Lovable, Bolt and Cursor.",
      },
      { property: "og:title", content: "Scan your app — VibeSafely" },
      {
        property: "og:description",
        content: "Paste a URL. Get findings, a grade and ready-to-run fix prompts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/scan" }],
  }),
  component: ScanPage,
});

function ScanPage() {
  const router = useRouter();
  const { session } = useAuth();
  const signedIn = !!session;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="relative overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
        />
        <div className="relative mx-auto max-w-3xl px-6 pt-24 pb-28 text-center">
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
            Scan your app
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            Read-only checks from the outside — the way an attacker would see it. No
            install, no agent, no writes to your data.
          </p>
          <ScanInput
            className="mt-10"
            autoFocus
            ctaLabel="Run the scan"
            onSubmit={({ url, depth }) => {
              track("cta_scan_page", { location: "scan_page", signed_in: signedIn, depth });
              if (signedIn) {
                router.navigate({ to: "/scans/new", search: { url, depth } });
              } else {
                router.navigate({
                  to: "/auth",
                  search: {
                    mode: "signup",
                    redirect: `/scans/new?url=${encodeURIComponent(url)}&depth=${depth}`,
                  },
                });
              }
            }}
          />
        </div>
      </main>
    </div>
  );
}