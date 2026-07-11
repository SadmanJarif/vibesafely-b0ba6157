import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Globe, Lock, Sparkles, Zap, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { createScan } from "@/lib/scans.functions";

export const Route = createFileRoute("/_authenticated/scans/new")({
  head: () => ({ meta: [{ title: "New Scan — VibeSafely" }] }),
  component: NewScanPage,
  errorComponent: ({ error, reset }) => (
    <RouteError error={error} reset={reset} title="We couldn't open the scan launcher" />
  ),
});

type Tier = "starter" | "deep" | "continuous";

const TIERS: Array<{
  id: Tier;
  title: string;
  price: string;
  priceSuffix?: string;
  icon: typeof Zap;
  tagline: string;
  bullets: string[];
  recommended?: boolean;
}> = [
  {
    id: "starter",
    title: "Starter Scan",
    price: "Free",
    icon: Zap,
    tagline: "10 checks in 2–3 minutes. Full report with copy-paste fixes.",
    bullets: [
      "Security score + every finding",
      "Checks keys, database rules & headers",
      "Every finding with a copy-paste fix",
    ],
  },
  {
    id: "deep",
    title: "Deep Scan",
    price: "$15",
    icon: Sparkles,
    tagline: "20+ checks over 20–30 minutes. Full coverage before you launch.",
    bullets: [
      "20+ checks across up to 150 pages",
      "Logs in & tests forms (SQLi, auth bypass, IDOR)",
      "Finds everything a Starter Scan can't reach",
    ],
    recommended: true,
  },
  {
    id: "continuous",
    title: "Continuous Protection",
    price: "$50",
    priceSuffix: "/mo",
    icon: Lock,
    tagline: "Weekly monitoring, plus 2 Deep Scan credits a month.",
    bullets: [
      "Weekly automated full scans",
      "Persistent alerts + breach monitoring",
      "Email security checks (SPF/DMARC)",
    ],
  },
];

function NewScanPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const createFn = useServerFn(createScan);
  const [tier, setTier] = useState<Tier>("deep");
  const [url, setUrl] = useState("");
  const [ack, setAck] = useState(false);

  const create = useMutation({
    mutationFn: (input: { url: string; type: Tier; authorization_ack: true }) =>
      createFn({ data: input }),
    onSuccess: (row) => {
      toast.success("Scan started");
      qc.invalidateQueries({ queryKey: ["my-scans"] });
      if (row?.id) router.navigate({ to: "/scans/$id", params: { id: row.id } });
      else router.navigate({ to: "/dashboard" });
    },
    onError: (err) => notifyError(err, "Couldn't start scan."),
  });

  const active = TIERS.find((t) => t.id === tier)!;
  const ctaLabel =
    tier === "continuous"
      ? "Subscribe to Continuous Protection"
      : `Get ${active.title} — ${active.price}${active.priceSuffix ?? ""}`;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ack) {
      toast.error("Please confirm you're authorized to scan this URL.");
      return;
    }
    let normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;
    try {
      new URL(normalized);
    } catch {
      toast.error("Enter a valid URL like https://example.com");
      return;
    }
    create.mutate({ url: normalized, type: tier, authorization_ack: true });
  }

  return (
    <main id="main-content" className="mx-auto max-w-5xl px-8 py-12">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 font-mono text-[12px] text-muted-foreground transition-colors hover:text-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
      </Link>
      <h1 className="mt-4 font-display text-4xl tracking-tight">Security Check</h1>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TIERS.map((t) => {
          const Icon = t.icon;
          const selected = tier === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setTier(t.id)}
              className={
                "relative flex flex-col rounded-md border p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                (selected
                  ? "border-primary bg-primary/[0.06] shadow-[0_0_0_1px_var(--primary)_inset]"
                  : "border-border bg-card/60 hover:border-border/80 hover:bg-card")
              }
            >
              {t.recommended && (
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full border border-primary/60 bg-primary/20 px-3 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
                  Recommended
                </span>
              )}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 font-display text-lg">
                  <Icon className="h-4 w-4 text-primary" aria-hidden />
                  {t.title}
                </div>
                <span className="rounded-full border border-border bg-background/60 px-2 py-0.5 font-mono text-[11px] text-foreground/80">
                  {t.price}{t.priceSuffix ?? ""}
                </span>
              </div>
              <p className="mt-2 font-mono text-[12px] leading-relaxed text-muted-foreground">
                {t.tagline}
              </p>
              <ul className="mt-4 space-y-2 font-mono text-[12px]">
                {t.bullets.map((b) => (
                  <li key={b} className="flex gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} className="mt-8 space-y-6">
        <section className="border border-border bg-card/50 p-6">
          <h2 className="font-display text-2xl tracking-tight">Target URL</h2>
          <p className="mt-1 font-mono text-[12px] text-muted-foreground">
            Your live app URL — not your backend project URL. We extract any backend config from the
            frontend automatically.
          </p>
          <div className="relative mt-5">
            <Globe
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Label htmlFor="target-url" className="sr-only">
              Target URL
            </Label>
            <Input
              id="target-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="example.com or https://example.com"
              className="pl-10 font-mono"
              required
              maxLength={2048}
              autoFocus
            />
          </div>
        </section>

        <section className="border border-border bg-card/50 p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="font-display text-lg tracking-tight">
              Authorization to scan
            </h2>
          </div>
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-md border border-border bg-background/40 p-4 hover:bg-background/60">
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
              className="mt-1 h-4 w-4 accent-primary"
              aria-describedby="ack-detail"
            />
            <span className="text-[13px] leading-relaxed text-foreground/90">
              I own this URL, or I am authorized in writing by the owner, and
              I accept the{" "}
              <Link to="/responsible-use" className="text-primary underline">
                Responsible Use Policy
              </Link>
              .
            </span>
          </label>
          <p id="ack-detail" className="mt-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
            We only send safe, read-only requests at low rate. We never write
            data, brute-force credentials, or submit destructive payloads.
          </p>
        </section>

        <Button
          type="submit"
          disabled={create.isPending || !ack}
          className="w-full font-mono text-[14px]"
          size="lg"
        >
          {create.isPending ? "Starting scan…" : ctaLabel}
        </Button>
        <p className="text-center font-mono text-[11px] text-muted-foreground">
          {tier === "continuous"
            ? "Recurring subscription. Cancel anytime."
            : "One-time payment. No subscription required."}{" "}
          By proceeding you agree to our{" "}
          <Link to="/terms" className="underline hover:text-primary">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link to="/responsible-use" className="underline hover:text-primary">
            Responsible Use Policy
          </Link>.
        </p>
      </form>
    </main>
  );
}