import { memo } from "react";

type Props = {
  /** Screen-reader label announced while the section loads. */
  label?: string;
  /** Reserves vertical space so scrolling doesn't jump when content mounts. */
  minHeight?: number;
};

/**
 * Accessible loading placeholder for lazy below-the-fold sections.
 *
 * - `role="status"` + `aria-live="polite"` announces the pending state
 *   without interrupting the user.
 * - `aria-busy="true"` marks the region as in-flight.
 * - The animated bars are `aria-hidden`; the sr-only label carries meaning.
 * - `tabIndex` is intentionally omitted so the placeholder never becomes
 *   a focus target — when it unmounts, focus stays put.
 */
export const SectionSkeleton = memo(function SectionSkeleton({
  label = "Loading more content",
  minHeight = 480,
}: Props) {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
      style={{ minHeight }}
      className="border-b border-border bg-background"
    >
      <span className="sr-only">{label}…</span>
      <div aria-hidden="true" className="mx-auto max-w-6xl px-6 py-16">
        <div className="h-3 w-32 animate-pulse bg-muted" />
        <div className="mt-6 h-10 w-3/4 max-w-2xl animate-pulse bg-muted md:h-14" />
        <div className="mt-4 h-4 w-2/3 max-w-xl animate-pulse bg-muted/70" />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          <div className="h-32 animate-pulse border border-border bg-card" />
          <div className="h-32 animate-pulse border border-border bg-card" />
          <div className="h-32 animate-pulse border border-border bg-card" />
        </div>
      </div>
    </section>
  );
});