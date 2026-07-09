import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, Link2, Lock, Trash2, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BadgeBuilder } from "@/components/scans/BadgeBuilder";
import { listMySlugs, upsertSlug } from "@/lib/trust-slugs.functions";
import {
  listMyShares,
  createShare,
  revokeShare,
} from "@/lib/scan-shares.functions";

function slugValid(s: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])?$/.test(s);
}

/**
 * Owner-only Trust & Sharing panel for a scan detail page.
 * - Public trust page link (always)
 * - Vanity slug (Pro+ enforced by RLS)
 * - Badge builder
 * - Signed 7-day full-report share links
 */
export function TrustSharePanel({
  scanId,
  host,
  currentSlug,
}: {
  scanId: string;
  host: string;
  currentSlug: string | null;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const listSlugsFn = useServerFn(listMySlugs);
  const upsertSlugFn = useServerFn(upsertSlug);
  const listSharesFn = useServerFn(listMyShares);
  const createShareFn = useServerFn(createShare);
  const revokeShareFn = useServerFn(revokeShare);

  const slugsQ = useQuery({ queryKey: ["trust-slugs"], queryFn: () => listSlugsFn() });
  const sharesQ = useQuery({
    queryKey: ["scan-shares", scanId],
    queryFn: () => listSharesFn({ data: { scanId } }),
  });

  const mine = slugsQ.data?.find((s) => s.host === host) ?? null;
  const displaySlug = mine?.slug ?? currentSlug ?? null;

  const [slugDraft, setSlugDraft] = useState(displaySlug ?? "");
  const draftDirty = slugDraft !== (displaySlug ?? "");
  const draftValid = slugDraft === "" || slugValid(slugDraft);

  const saveSlug = useMutation({
    mutationFn: () => upsertSlugFn({ data: { scanId, slug: slugDraft } }),
    onSuccess: (row) => {
      toast.success(`Slug set to /trust/${row?.slug ?? slugDraft}`);
      qc.invalidateQueries({ queryKey: ["trust-slugs"] });
      qc.invalidateQueries({ queryKey: ["public-scan"] });
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      if (/permission|denied|violates row-level/i.test(msg)) {
        toast.error("Pro plan required to claim a vanity slug.");
      } else {
        toast.error(msg);
      }
    },
  });

  const mkShare = useMutation({
    mutationFn: () => createShareFn({ data: { scanId } }),
    onSuccess: (row) => {
      const url = `${window.location.origin}/report/${row.token}?sig=${row.sig}`;
      navigator.clipboard.writeText(url).catch(() => {});
      toast.success("Share link copied to clipboard", {
        description: "Anyone with this link can view the full report for 7 days.",
      });
      qc.invalidateQueries({ queryKey: ["scan-shares", scanId] });
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Failed to create share link"),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => revokeShareFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Share link revoked");
      qc.invalidateQueries({ queryKey: ["scan-shares", scanId] });
    },
  });

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const publicUrl = displaySlug
    ? `${origin}/trust/${displaySlug}`
    : `${origin}/trust/${scanId}`;

  return (
    <section
      aria-labelledby="trust-share-heading"
      className="mt-10 space-y-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
        <h2
          id="trust-share-heading"
          className="font-display text-lg tracking-tight"
        >
          Trust &amp; sharing
        </h2>
        <Link
          to="/trust/$id"
          params={{ id: displaySlug ?? scanId }}
          target="_blank"
          className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.18em] text-primary hover:underline"
        >
          open public page <ArrowUpRight className="h-3 w-3" aria-hidden />
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Slug claim */}
        <div className="border border-border bg-card">
          <div className="border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            vanity url · pro
          </div>
          <div className="space-y-3 p-5">
            <p className="text-sm text-muted-foreground">
              Give this scan a stable public URL that always points at your latest passing scan of{" "}
              <span className="font-mono text-foreground">{host}</span>.
            </p>
            <div className="flex items-center border border-border bg-background focus-within:ring-2 focus-within:ring-ring">
              <span
                aria-hidden
                className="border-r border-border px-3 py-2 font-mono text-[12px] text-muted-foreground"
              >
                /trust/
              </span>
              <input
                aria-label="Vanity slug"
                value={slugDraft}
                onChange={(e) => setSlugDraft(e.target.value.toLowerCase())}
                placeholder="my-cool-app"
                pattern="[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])?"
                className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-[13px] focus-visible:outline-none"
              />
            </div>
            {!draftValid && (
              <p role="alert" className="font-mono text-[11px] text-destructive">
                3–64 chars · lowercase letters, numbers, and dashes only.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => saveSlug.mutate()}
                disabled={!draftDirty || !draftValid || slugDraft.length < 3 || saveSlug.isPending}
                className="font-mono"
              >
                {saveSlug.isPending ? "saving…" : mine ? "update slug" : "claim slug"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(publicUrl).catch(() => {});
                  toast.success("Copied");
                }}
                className="font-mono"
              >
                <Copy className="h-3.5 w-3.5" /> copy url
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  navigate({
                    to: "/trust/$id",
                    params: { id: displaySlug ?? scanId },
                  })
                }
                className="font-mono"
              >
                preview
              </Button>
            </div>
            <p className="font-mono text-[11px] text-muted-foreground break-all">
              → {publicUrl}
            </p>
          </div>
        </div>

        {/* Signed share */}
        <div className="border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            <Lock className="h-3 w-3" aria-hidden />
            <span>private share · full findings · 7 days</span>
          </div>
          <div className="space-y-3 p-5">
            <p className="text-sm text-muted-foreground">
              Generate a signed link that shows the full report — findings, evidence, and
              fix guidance — without requiring the recipient to sign in.
            </p>
            <Button
              size="sm"
              onClick={() => mkShare.mutate()}
              disabled={mkShare.isPending}
              className="font-mono"
            >
              <Link2 className="h-3.5 w-3.5" />
              {mkShare.isPending ? "generating…" : "create share link"}
            </Button>

            <ul role="list" className="mt-3 space-y-2">
              {(sharesQ.data ?? [])
                .filter((s) => !s.revoked_at && new Date(s.expires_at).getTime() > Date.now())
                .map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 border border-border bg-background px-3 py-2 font-mono text-[11px]"
                  >
                    <span className="min-w-0 truncate">
                      …{s.token.slice(-8)} · expires {new Date(s.expires_at).toLocaleDateString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => revoke.mutate(s.id)}
                      aria-label="Revoke share link"
                      className="inline-flex items-center gap-1 text-destructive hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Trash2 className="h-3 w-3" /> revoke
                    </button>
                  </li>
                ))}
              {sharesQ.data && sharesQ.data.filter((s) => !s.revoked_at && new Date(s.expires_at).getTime() > Date.now()).length === 0 && (
                <li className="font-mono text-[11px] text-muted-foreground">
                  no active share links.
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>

      <BadgeBuilder scanId={scanId} host={host} />
    </section>
  );
}