import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { BLOCKED_DOMAIN_MESSAGE, isDomainBlocked } from "@/lib/blocklist";
import { cn } from "@/lib/utils";

export type ScanDepth = "security" | "full" | "roast";

const DEPTHS: Array<{ id: ScanDepth; label: string; hint: string }> = [
  { id: "security", label: "Security", hint: "Core security checks only" },
  { id: "full", label: "Full Suite", hint: "Security + SEO, AEO, a11y, perf, privacy" },
  { id: "roast", label: "Roast Only", hint: "One-line verdict + a real technical fact" },
];

/** Best-effort hostname parse — accepts bare domains as well as full URLs. */
export function parseHost(raw: string): string | null {
  const v = raw.trim();
  if (v.length < 4) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return u.hostname.includes(".") ? u.hostname : null;
  } catch {
    return null;
  }
}

type Props = {
  onSubmit: (input: { url: string; depth: ScanDepth }) => void;
  ctaLabel?: string;
  defaultDepth?: ScanDepth;
  /** Show the "I'm authorized" checkbox and require it before submit. */
  requireAck?: boolean;
  showDepthPills?: boolean;
  autoFocus?: boolean;
  className?: string;
};

/**
 * The single scan entry point, reused by the landing hero, /scan and the
 * dashboard empty state so the primary CTA looks identical everywhere.
 *
 * Blocklist enforcement runs here on blur/submit as a first layer; the server
 * re-checks on every scan create, so this is UX, never the guarantee.
 */
export function ScanInput({
  onSubmit,
  ctaLabel = "Scan my site — free",
  defaultDepth = "security",
  requireAck = true,
  showDepthPills = true,
  autoFocus = false,
  className,
}: Props) {
  const [url, setUrl] = useState("");
  const [depth, setDepth] = useState<ScanDepth>(defaultDepth);
  const [ack, setAck] = useState(!requireAck);
  const [touched, setTouched] = useState(false);

  const host = useMemo(() => parseHost(url), [url]);
  const blocked = useMemo(() => url.trim().length > 3 && isDomainBlocked(url), [url]);

  // Reveal the domain preview only once the user pauses typing.
  const [previewHost, setPreviewHost] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setPreviewHost(host), 350);
    return () => clearTimeout(t);
  }, [host]);

  const disabled = blocked || !ack || !host;

  return (
    <div className={cn("mx-auto w-full max-w-2xl", className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (disabled) return;
          onSubmit({ url: url.trim(), depth });
        }}
        className={cn(
          "group relative flex flex-col items-stretch gap-2 rounded-2xl border bg-card/80 p-2 backdrop-blur transition-colors sm:flex-row sm:items-center sm:pl-4",
          blocked
            ? "border-destructive"
            : "border-border focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/30",
        )}
      >
        <Search className="ml-3 h-5 w-5 shrink-0 text-muted-foreground sm:ml-0" aria-hidden />
        <input
          type="text"
          inputMode="url"
          autoFocus={autoFocus}
          placeholder="https://your-app.com"
          aria-label="Your app URL"
          aria-invalid={blocked}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={() => setTouched(true)}
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-2 py-3 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <button
          type="submit"
          disabled={disabled}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-mono text-sm font-semibold text-primary-foreground transition-all duration-150 hover:scale-[1.02] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="whitespace-nowrap">{blocked ? "Cannot scan" : ctaLabel}</span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </form>

      {/* live domain preview */}
      {previewHost && !blocked && (
        <div className="mt-3 flex items-center justify-center gap-2 font-mono text-[12px] text-muted-foreground">
          <img
            src={`https://www.google.com/s2/favicons?sz=32&domain=${encodeURIComponent(previewHost)}`}
            alt=""
            width={16}
            height={16}
            loading="lazy"
            className="h-4 w-4 rounded-sm"
          />
          <span className="truncate">{previewHost}</span>
        </div>
      )}

      {blocked && (
        <p
          role="alert"
          className="mt-3 border-l-2 border-destructive bg-destructive/10 p-3 text-left font-mono text-[12px] leading-relaxed text-destructive"
        >
          {BLOCKED_DOMAIN_MESSAGE}
        </p>
      )}

      {showDepthPills && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {DEPTHS.map((d) => (
            <button
              key={d.id}
              type="button"
              title={d.hint}
              aria-pressed={depth === d.id}
              onClick={() => setDepth(d.id)}
              className={cn(
                "min-h-9 rounded-full border px-4 py-1.5 font-mono text-[12px] transition-colors duration-150",
                depth === d.id
                  ? "border-primary/60 bg-primary/15 text-foreground"
                  : "border-border bg-card/60 text-muted-foreground hover:border-border-strong hover:text-foreground",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}

      {requireAck && (
        <label className="mt-4 inline-flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1 font-mono text-xs text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
          <input
            type="checkbox"
            checked={ack}
            onChange={(e) => setAck(e.target.checked)}
            className="h-4 w-4 shrink-0 cursor-pointer accent-primary"
          />
          I own or am authorized to scan this site
        </label>
      )}

      {touched && !host && url.trim().length > 0 && !blocked && (
        <p className="mt-2 font-mono text-[12px] text-muted-foreground">
          Enter a full domain, e.g. your-app.lovable.app
        </p>
      )}
    </div>
  );
}

export default ScanInput;