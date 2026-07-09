import { createFileRoute } from "@tanstack/react-router";
import { Gift } from "lucide-react";
import { RouteError } from "@/components/RouteError";

export const Route = createFileRoute("/_authenticated/refer")({
  head: () => ({ meta: [{ title: "Refer — VibeSafely" }] }),
  component: ReferPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function ReferPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-8 py-12">
      <h1 className="font-display text-4xl tracking-tight">Refer a friend</h1>
      <p className="mt-2 font-mono text-sm text-muted-foreground">
        Share VibeSafely and earn scan credits.
      </p>
      <div className="mt-10 border border-dashed border-border bg-card/40 p-10 text-center">
        <span className="inline-grid h-10 w-10 place-items-center border border-primary/40 bg-primary/10 text-primary">
          <Gift className="h-5 w-5" aria-hidden />
        </span>
        <h2 className="mt-6 font-display text-2xl tracking-tight">Referrals are coming soon.</h2>
        <p className="mx-auto mt-3 max-w-md font-mono text-[12px] text-muted-foreground">
          Personal referral links and credit rewards will land here. We'll notify you when it's live.
        </p>
      </div>
    </main>
  );
}