import { createFileRoute } from "@tanstack/react-router";
import { RouteError } from "@/components/RouteError";
import { UnifiedScanView } from "@/components/scans/UnifiedScanView";

export const Route = createFileRoute("/_authenticated/scans/")({
  head: () => ({
    meta: [
      { title: "Your safety report — VibeSafely" },
      { name: "description", content: "Your app's safety score, plain-English findings and 1-click fix prompts." },
      { property: "og:title", content: "Your safety report — VibeSafely" },
      { property: "og:description", content: "Your app's safety score, plain-English findings and 1-click fix prompts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ScanDetail,
  errorComponent: ({ error, reset }) => (
    <RouteError error={error} reset={reset} title="We couldn't load this report" />
  ),
  notFoundComponent: () => <div className="p-10 text-center">Report not found</div>,
});

function ScanDetail() {
  const { id } = Route.useParams();
  return (
    <main id="main-content" className="min-h-screen bg-background">
      <UnifiedScanView scanId={id} />
    </main>
  );
}
