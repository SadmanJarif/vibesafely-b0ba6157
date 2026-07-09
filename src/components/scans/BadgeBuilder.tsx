import { useMemo, useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Copyable Markdown / HTML / <img> snippets for a scan's public badge.
 * Renders the live SVG so the user sees exactly what visitors will see.
 */
export function BadgeBuilder({ scanId, host }: { scanId: string; host: string }) {
  const [copied, setCopied] = useState<string | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const badgeUrl = `${origin}/api/public/badge/${scanId}.svg`;
  const pageUrl = `${origin}/trust/${scanId}`;
  const alt = `VibeSafely scan of ${host}`;

  const snippets = useMemo(
    () => [
      {
        id: "markdown",
        label: "Markdown",
        body: `[![${alt}](${badgeUrl})](${pageUrl})`,
      },
      {
        id: "html",
        label: "HTML",
        body: `<a href="${pageUrl}"><img src="${badgeUrl}" alt="${alt}" height="28" /></a>`,
      },
      {
        id: "img",
        label: "Image URL",
        body: badgeUrl,
      },
    ],
    [badgeUrl, pageUrl, alt],
  );

  async function copy(id: string, body: string) {
    await navigator.clipboard.writeText(body);
    setCopied(id);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <section
      aria-labelledby="badge-builder-heading"
      className="border border-border bg-card"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
        <h2
          id="badge-builder-heading"
          className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground"
        >
          badge builder
        </h2>
        <Button asChild size="sm" variant="ghost" className="font-mono">
          <a href={badgeUrl} target="_blank" rel="noreferrer" aria-label="Open badge SVG in a new tab">
            <ExternalLink className="h-3.5 w-3.5" /> svg
          </a>
        </Button>
      </div>
      <div className="space-y-4 p-5">
        <div className="flex items-center gap-3 border border-border bg-background p-4">
          <img src={badgeUrl} alt={alt} height={28} className="h-7" />
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            live preview · updates every 60s
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Drop this badge in your README, docs, or product footer. It automatically
          reflects the latest scan grade and greys out if scans are older than 48 hours.
        </p>
        <ul className="space-y-3" role="list">
          {snippets.map((s) => (
            <li key={s.id}>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor={`snippet-${s.id}`}
                  className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
                >
                  {s.label}
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 font-mono text-[11px]"
                  onClick={() => copy(s.id, s.body)}
                  aria-label={`Copy ${s.label} snippet`}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied === s.id ? "copied" : "copy"}
                </Button>
              </div>
              <textarea
                id={`snippet-${s.id}`}
                readOnly
                rows={s.id === "html" ? 2 : 1}
                value={s.body}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full resize-none border border-border bg-background px-3 py-2 font-mono text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}