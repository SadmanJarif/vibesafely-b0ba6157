import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** How far before the sentinel enters the viewport to trigger loading. */
  rootMargin?: string;
  /** Reserves layout space so scrolling doesn't jump when children mount. */
  minHeight?: number | string;
  /** Optional placeholder rendered while offscreen. */
  fallback?: ReactNode;
};

/**
 * Renders `children` only after the sentinel scrolls close to the viewport.
 *
 * Used to defer expensive below-the-fold sections on the landing page so
 * their JS chunk and DOM setup don't compete with hero paint / hydration.
 * SSR-safe: the fallback is what the server renders; children mount on
 * intersect after hydration.
 */
export function LazyOnVisible({
  children,
  rootMargin = "400px 0px",
  minHeight = 400,
  fallback = null,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;
    // Old browsers or SSR: mount immediately so we never hide content.
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible, rootMargin]);

  return (
    <div
      ref={ref}
      // Keep the wrapper focus-neutral: no tabIndex, no role. When the
      // fallback unmounts and children mount, the DOM node (and any
      // ancestor focus) stays where it was — React never reassigns
      // document.activeElement on mount.
      style={visible ? undefined : { minHeight, contentVisibility: "auto" as const }}
    >
      {visible ? children : fallback}
    </div>
  );
}