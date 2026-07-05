import { useRouter } from "@tanstack/react-router";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { friendlyMessage } from "@/lib/errors";

type RouteErrorProps = {
  error: unknown;
  reset?: () => void;
  title?: string;
};

/**
 * Friendly, accessible error UI for TanStack `errorComponent`s.
 * - role="alert" so screen readers announce the failure
 * - Retry button re-runs the route loader via router.invalidate()
 */
export function RouteError({ error, reset, title = "This page didn't load" }: RouteErrorProps) {
  const router = useRouter();
  const message = friendlyMessage(error, "We couldn't load this page.");

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="mx-auto flex max-w-lg flex-col items-center px-6 py-16 text-center"
    >
      <span
        aria-hidden="true"
        className="inline-grid h-10 w-10 place-items-center rounded-full border border-destructive/40 bg-destructive/10 text-destructive"
      >
        <AlertTriangle className="h-5 w-5" />
      </span>
      <h2 className="mt-6 font-display text-2xl tracking-tight text-foreground">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button
          onClick={() => {
            void router.invalidate();
            reset?.();
          }}
          className="font-mono"
        >
          <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    </div>
  );
}