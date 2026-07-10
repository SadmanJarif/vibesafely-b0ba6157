import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ChevronDown, Globe, Lock, Sparkles, Zap } from "lucide-react";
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
  const [authOpen, setAuthOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");

  const create = useMutation({
    mutationFn: (input: { url: string; type: Tier }) => createFn({ data: input }),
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
    let normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;
    try {
      new URL(normalized);
    } catch {
      toast.error("Enter a valid URL like https://example.com");
      return;
    }
    create.mutate({ url: normalized, type: tier });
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

        <section className="border border-border bg-card/50">
          <button
            type="button"
            onClick={() => setAuthOpen((v) => !v)}
            className="flex w-full items-center justify-between px-6 py-4 text-left"
            aria-expanded={authOpen}
          >
            <span>
              <span className="block font-display text-lg tracking-tight">
                Authenticated Testing
              </span>
              <span className="mt-0.5 block font-mono text-[12px] text-muted-foreground">
                Provide login credentials to test as a logged-in user
              </span>
            </span>
            <span className="flex items-center gap-3">
              <span className="rounded-full border border-border bg-background/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                Optional
              </span>
              <ChevronDown
                className={"h-4 w-4 text-muted-foreground transition-transform " + (authOpen ? "rotate-180" : "")}
                aria-hidden
              />
            </span>
          </button>
          {authOpen && (
            <div className="grid gap-3 border-t border-border px-6 py-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="auth-email" className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                  Email
                </Label>
                <Input
                  id="auth-email"
                  type="email"
                  autoComplete="off"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="mt-1 font-mono"
                />
              </div>
              <div>
                <Label htmlFor="auth-password" className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                  Password
                </Label>
                <Input
                  id="auth-password"
                  type="password"
                  autoComplete="off"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="mt-1 font-mono"
                />
              </div>
              <p className="col-span-full font-mono text-[11px] text-muted-foreground">
                Credentials are used only for this scan run and are never stored.
              </p>
            </div>
          )}
        </section>

        <Button
          type="submit"
          disabled={create.isPending}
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
          <Link to="/" className="underline hover:text-primary">
            Terms of Service
          </Link>
          .
        </p>
      </form>
    </main>
  );
}