import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Mail, Send, MessageSquare, Bug, Sparkles, Briefcase, Loader2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";

const TITLE = "Contact — VibeSafely";
const DESC =
  "Get in touch with VibeSafely: send feedback, report a bug, ask sales questions, or say hi. We reply within one business day.";
const URL = "https://vibesafely.lovable.app/contact";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: ContactPage,
});

const TOPICS = [
  { id: "feedback", label: "Feedback", icon: Sparkles, desc: "Ideas, suggestions, what we should build next" },
  { id: "bug", label: "Bug report", icon: Bug, desc: "Something broken, unexpected, or confusing" },
  { id: "sales", label: "Sales", icon: Briefcase, desc: "Custom plans, enterprise, procurement questions" },
  { id: "general", label: "General", icon: MessageSquare, desc: "Anything else — say hi, ask a question" },
] as const;

type Topic = typeof TOPICS[number]["id"];

const schema = z.object({
  email: z.string().trim().email("Enter a valid email").max(320),
  topic: z.enum(["feedback", "bug", "sales", "general", "other"]),
  message: z.string().trim().min(10, "Add a bit more detail (10+ chars)").max(4000, "Keep it under 4000 chars"),
});

function ContactPage() {
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<Topic>("feedback");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ email, topic, message });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    setSubmitting(true);
    try {
      const { data: sess } = await supabase.auth.getUser();
      const { error } = await supabase.from("contact_submissions").insert({
        email: parsed.data.email,
        topic: parsed.data.topic,
        message: parsed.data.message,
        user_id: sess.user?.id ?? null,
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 500) : null,
      });
      if (error) throw error;
      setSent(true);
      setMessage("");
      toast.success("Message sent — we'll be in touch");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-16 md:py-24">
        <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">// contact</div>
        <h1 className="mt-3 font-display text-4xl leading-tight tracking-tight md:text-5xl">
          Talk to us.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
          Feedback, bug reports, sales questions, or just a hello — pick what fits and send it over.
          We read every message and reply within one business day.
        </p>

        {sent ? (
          <div className="mt-10 rounded-md border border-primary/40 bg-primary/5 p-6">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
              <Mail className="h-3.5 w-3.5" /> received
            </div>
            <h2 className="mt-2 font-display text-2xl tracking-tight">Thanks — we've got it.</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              We'll reply to <span className="font-mono text-foreground">{email}</span> soon.
            </p>
            <Button
              variant="outline"
              className="mt-5 font-mono text-[12px]"
              onClick={() => { setSent(false); setEmail(""); setMessage(""); setTopic("feedback"); }}
            >
              Send another
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-10 space-y-8">
            <div>
              <Label className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                What's this about?
              </Label>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {TOPICS.map((t) => {
                  const active = topic === t.id;
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTopic(t.id)}
                      className={
                        "flex items-start gap-3 rounded-md border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                        (active
                          ? "border-primary bg-primary/[0.06] shadow-[0_0_0_1px_var(--primary)_inset]"
                          : "border-border bg-card/60 hover:border-border/80 hover:bg-card")
                      }
                    >
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} aria-hidden />
                      <div>
                        <div className="font-display text-base tracking-tight">{t.label}</div>
                        <div className="mt-1 text-xs text-muted-foreground">{t.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <Label htmlFor="email" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                Your email
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                maxLength={320}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-2"
              />
            </div>

            <div>
              <Label htmlFor="message" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                Message
              </Label>
              <Textarea
                id="message"
                required
                minLength={10}
                maxLength={4000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what's on your mind…"
                className="mt-2 min-h-[160px]"
              />
              <div className="mt-1 text-right font-mono text-[10px] text-muted-foreground">
                {message.length}/4000
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="font-mono font-semibold">
              {submitting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending…</>
              ) : (
                <><Send className="mr-2 h-4 w-4" /> Send message</>
              )}
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}
