import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/SectionLabel";

const TITLE = "Fix “new row violates row-level security policy”";
const DESC =
  "Step-by-step fix for the Supabase error “new row violates row-level security policy for table”: why it happens, the INSERT policy and GRANT you're missing, and how to verify it.";
const URL = "https://vibesafely.lovable.app/guides/supabase-rls-fix";

const FAQ = [
  {
    q: "Why does my insert fail with “new row violates row-level security policy”?",
    a: "Row Level Security is enabled on the table but no INSERT policy has a WITH CHECK expression that the new row satisfies — so Postgres rejects the write.",
  },
  {
    q: "Does disabling RLS fix it?",
    a: "It stops the error but exposes the table to anyone with your anon key. Add a scoped INSERT policy instead of disabling RLS.",
  },
  {
    q: "Why do I get a permission error instead of an RLS error?",
    a: "Missing table GRANTs. PostgREST needs GRANT INSERT on the table for the authenticated (or anon) role in addition to the policy.",
  },
];

const CODE_POLICY = `-- 1. grants (PostgREST needs these, RLS alone is not enough)
grant select, insert, update, delete on public.posts to authenticated;

-- 2. enable RLS
alter table public.posts enable row level security;

-- 3. an INSERT policy whose WITH CHECK the new row satisfies
create policy "Users can insert their own posts"
on public.posts
for insert
to authenticated
with check (auth.uid() = user_id);`;

const CODE_CLIENT = `// the row must actually carry the column the policy checks
const { data: { user } } = await supabase.auth.getUser();

await supabase.from("posts").insert({
  title,
  user_id: user.id, // <- omitted user_id is the #1 cause of this error
});`;

export const Route = createFileRoute("/guides/supabase-rls-fix")({
  head: () => ({
    meta: [
      { title: `${TITLE} — VibeSafely` },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "article" },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: TITLE,
          description: DESC,
          author: { "@type": "Organization", name: "VibeSafely" },
          mainEntityOfPage: URL,
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }),
      },
    ],
  }),
  component: GuidePage,
});

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-4 overflow-x-auto border border-border bg-card p-4 font-mono text-[12px] leading-relaxed text-foreground">
      <code>{children}</code>
    </pre>
  );
}

function GuidePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-20">
        <SectionLabel n="00">guide</SectionLabel>
        <h1 className="mt-6 font-display text-4xl tracking-tight md:text-6xl">
          Troubleshooting Supabase RLS: fixing{" "}
          <em className="text-primary">new row violates policy</em> errors
        </h1>
        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          postgres error 42501 · insert blocked by row level security
        </p>

        <div className="mt-10 max-w-none text-[15px] leading-relaxed text-muted-foreground">
          <p>
            You call <code>insert()</code> and Supabase answers with{" "}
            <code>new row violates row-level security policy for table "posts"</code>. The
            table is protected, your write isn't allowed by any policy, and Postgres is
            doing exactly what it was told. Here's the fix, in the order to apply it.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">
            1. Understand what the error means
          </h2>
          <p>
            RLS is enabled on the table, but no <code>INSERT</code> policy has a{" "}
            <code>WITH CHECK</code> expression that evaluates true for the row you're
            writing. With RLS on and zero matching policies, every write is denied — the
            default is deny, not allow.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">
            2. Add grants, enable RLS, then write the policy
          </h2>
          <p>
            Order matters. Grants are separate from policies: without them PostgREST
            returns a permission error instead.
          </p>
          <Code>{CODE_POLICY}</Code>

          <h2 className="mt-10 font-display text-2xl text-foreground">
            3. Make sure the row satisfies the check
          </h2>
          <p>
            The most common cause isn't the policy — it's the payload. If the policy
            checks <code>auth.uid() = user_id</code> and the insert omits{" "}
            <code>user_id</code>, the check fails.
          </p>
          <Code>{CODE_CLIENT}</Code>

          <h2 className="mt-10 font-display text-2xl text-foreground">
            4. Confirm the request is authenticated
          </h2>
          <p>
            <code>auth.uid()</code> is null for anonymous requests, so any policy scoped to
            the current user fails. Check that the user is signed in and that the client
            sends the session token — a server-side client created without the user's
            token behaves as <code>anon</code>.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">
            5. Don't "fix" it by disabling RLS
          </h2>
          <p>
            <code>alter table ... disable row level security</code> makes the error go
            away and makes the table readable and writable by anyone holding your
            publishable key. That's the single most common data leak we find in AI-built
            apps.
          </p>

          <h2 className="mt-10 font-display text-2xl text-foreground">6. Verify</h2>
          <p>
            Sign in as a real user and insert a row; then sign in as a second user and
            confirm they can't read or modify the first user's rows. If both pass, the
            policy is scoped correctly.
          </p>

          <h2 className="mt-12 font-display text-2xl text-foreground">FAQ</h2>
          <dl className="mt-4 space-y-6">
            {FAQ.map((f) => (
              <div key={f.q}>
                <dt className="font-display text-lg text-foreground">{f.q}</dt>
                <dd className="mt-1">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-16 border border-border bg-card p-8">
          <div className="flex items-start gap-4">
            <ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-primary" />
            <div>
              <h3 className="font-display text-2xl tracking-tight">
                Check your RLS automatically
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                VibeSafely probes your live app for world-readable tables, missing
                policies and exposed keys — then hands you copy-paste fixes for Lovable,
                Bolt and Cursor.
              </p>
              <Button asChild className="mt-6 font-mono">
                <Link to="/auth" search={{ mode: "signup" }}>
                  scan my app <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
