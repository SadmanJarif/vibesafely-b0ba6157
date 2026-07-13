import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Check, Mail } from "lucide-react";
import { subscribeToNewsletter } from "@/lib/newsletter.functions";
import { track } from "@/lib/analytics";

/**
 * Landing-page newsletter signup. Terminal/mono aesthetic — no gradients or
 * hex colors outside the design tokens. Fully responsive: stacks on mobile,
 * two-column on md+.
 */
export function NewsletterCTA() {
  const subscribe = useServerFn(subscribeToNewsletter);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "loading" || state === "done") return;
    setState("loading");
    setError(null);
    track("newsletter_signup", { step: "submit", source: "landing" });
    try {
      await subscribe({ data: { email, source: "landing" } });
      setState("done");
      setEmail("");
      track("newsletter_signup", { step: "success", source: "landing" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please enter a valid email.");
      setState("error");
      track("newsletter_signup", {
        step: "error",
        source: "landing",
        message: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  return (
    <section className="border-b border-border">
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
        <div className="relative overflow-hidden border border-border bg-card/40">
          <div aria-hidden className="absolute inset-0 grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
          <div aria-hidden className="absolute -top-24 -right-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative grid gap-10 p-8 md:grid-cols-2 md:items-center md:p-12">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 border border-border bg-background/60 px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
                <Mail className="h-3.5 w-3.5" aria-hidden /> // dispatch · weekly
              </div>
              <h2 className="mt-6 font-display text-3xl leading-[1.05] tracking-tight md:text-5xl">
                One scan report a week.<br />
                <em className="text-primary">Zero noise.</em>
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground md:text-base">
                New attack patterns, RLS gotchas, and copy-paste fix prompts for Lovable, Bolt, and Cursor —
                straight to your inbox.
              </p>
            </div>

            <form onSubmit={onSubmit} className="w-full min-w-0" noValidate>
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="newsletter-email"
                  type="email"
                  required
                  inputMode="email"
                  autoComplete="email"
                  placeholder="founder@startup.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={state === "loading" || state === "done"}
                  className="min-w-0 flex-1 border border-border bg-background px-4 py-3 font-mono text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={state === "loading" || state === "done"}
                  className="inline-flex shrink-0 items-center justify-center gap-2 border border-primary bg-primary px-5 py-3 font-mono text-[13px] font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                >
                  {state === "done" ? (
                    <>
                      <Check className="h-4 w-4" /> subscribed
                    </>
                  ) : state === "loading" ? (
                    "subscribing…"
                  ) : (
                    <>
                      subscribe <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
              <div
                className="mt-3 min-h-[1.25rem] font-mono text-[11px] uppercase tracking-[0.18em]"
                aria-live="polite"
              >
                {state === "error" ? (
                  <span className="text-destructive normal-case tracking-normal">{error}</span>
                ) : state === "done" ? (
                  <span className="text-primary">you're in · check your inbox soon</span>
                ) : (
                  <span className="text-muted-foreground">no spam · unsubscribe in one click</span>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}