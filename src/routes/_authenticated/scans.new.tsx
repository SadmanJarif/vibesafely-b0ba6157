import { createFileRoute } from "@tanstack/react-router";
import { RouteError } from "@/components/RouteError";
import { UnifiedScanView } from "@/components/scans/UnifiedScanView";

export const Route = createFileRoute("/_authenticated/scans/new")({
  head: () => ({
    meta: [
      { title: "Check your app — VibeSafely" },
      { name: "description", content: "Run a plain-English security check on your AI-built app and get 1-click fixes." },
      { property: "og:title", content: "Check your app — VibeSafely" },
      { property: "og:description", content: "Run a plain-English security check on your AI-built app and get 1-click fixes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <main id="main-content"><UnifiedScanView /></main>,
  errorComponent: ({ error, reset }) => (
    <RouteError error={error} reset={reset} title="We couldn't open the scan page" />
  ),
});
