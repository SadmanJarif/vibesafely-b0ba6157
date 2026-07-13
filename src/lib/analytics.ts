/**
 * Minimal analytics stub. Fires a `track()` event that:
 *   - logs to console in dev
 *   - pushes to window.dataLayer (GTM-compatible) if present
 *   - calls window.analytics.track (Segment-compatible) if present
 *   - calls window.plausible if present
 *
 * Swap in a real provider later without changing call sites.
 */

type Props = Record<string, unknown>;

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
    analytics?: { track?: (name: string, props?: Props) => void };
    plausible?: (name: string, opts?: { props?: Props }) => void;
  }
}

export function track(event: string, props: Props = {}): void {
  if (typeof window === "undefined") return;
  const payload = { event, ...props, ts: Date.now() };
  try {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.debug("[analytics]", event, props);
    }
    window.dataLayer?.push(payload);
    window.analytics?.track?.(event, props);
    window.plausible?.(event, { props });
  } catch {
    /* never let analytics break UX */
  }
}
