import { createFileRoute } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RouteError } from "@/components/RouteError";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/protect")({
  head: () => ({ meta: [{ title: "Continuous Protection — VibeSafely" }] }),
  component: ProtectPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

const FEATURES = [
  "Weekly full scans",
  "Persistent alerts",
  "SPF/DMARC checks",
  "Breach monitoring",
  "2 Deep Scan credits/mo",
];

function ProtectPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-8 py-16">
      <section className="border border-border bg-card/60 p-10 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center border border-primary/40 bg-primary/10 text-primary">
          <Lock className="h-8 w-8" aria-hidden />
        </span>
        <h1 className="mt-6 font-display text-3xl tracking-tight">Continuous Protection</h1>
        <p className="mx-auto mt-3 max-w-lg font-mono text-[13px] leading-relaxed text-muted-foreground">
          Weekly automated scans, persistent alert tracking, email security checks, and breach
          monitoring for your production apps, plus 2 Deep Scan credits a month.
        </p>

        <ul className="mx-auto mt-8 grid max-w-md grid-cols-1 gap-x-8 gap-y-3 text-left font-mono text-[13px] sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-2">
              <span className="h-1 w-1 rounded-full bg-primary" aria-hidden />
              {f}
            </li>
          ))}
        </ul>

        <p className="mt-10">
          <span className="font-display text-4xl text-primary">$29</span>
          <span className="font-mono text-sm text-muted-foreground">/month</span>
        </p>

        <Button
          size="lg"
          className="mt-6 w-full font-mono text-[13px]"
          onClick={() =>
            toast.info("Billing coming soon — reach out and we'll turn it on for you.")
          }
        >
          <Lock className="h-4 w-4" /> Subscribe to Continuous Protection
        </Button>
      </section>
    </main>
  );
}