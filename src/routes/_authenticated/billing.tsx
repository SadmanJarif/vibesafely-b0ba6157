import { createFileRoute, Link } from "@tanstack/react-router";
import { CreditCard } from "lucide-react";
import { RouteError } from "@/components/RouteError";

export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({ meta: [{ title: "Billing — VibeSafely" }] }),
  component: BillingPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function BillingPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-8 py-12">
      <h1 className="font-display text-4xl tracking-tight">Billing</h1>
      <p className="mt-2 font-mono text-sm text-muted-foreground">
        Manage your plan, invoices, and payment method.
      </p>
      <div className="mt-10 border border-dashed border-border bg-card/40 p-10 text-center">
        <span className="inline-grid h-10 w-10 place-items-center border border-primary/40 bg-primary/10 text-primary">
          <CreditCard className="h-5 w-5" aria-hidden />
        </span>
        <h2 className="mt-6 font-display text-2xl tracking-tight">Billing is coming soon.</h2>
        <p className="mx-auto mt-3 max-w-md font-mono text-[12px] text-muted-foreground">
          You'll manage subscriptions, invoices, and scan credits here. In the meantime, start a{" "}
          <Link to="/scans/new" className="text-primary underline">
            new scan
          </Link>{" "}
          or check out{" "}
          <Link to="/protect" className="text-primary underline">
            Continuous Protection
          </Link>
          .
        </p>
      </div>
    </main>
  );
}