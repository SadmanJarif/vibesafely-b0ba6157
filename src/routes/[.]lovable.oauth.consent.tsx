import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck } from "lucide-react";

// Local typed wrapper around the beta `supabase.auth.oauth` namespace so
// TypeScript can see the three methods we need without spelunking node_modules.
type AuthorizationDetails = {
  client?: { name?: string; client_uri?: string } | null;
  redirect_url?: string;
  redirect_to?: string;
};
type OAuthResponse<T> = { data: T | null; error: { message: string } | null };
type OAuthAPI = {
  getAuthorizationDetails: (id: string) => Promise<OAuthResponse<AuthorizationDetails>>;
  approveAuthorization: (id: string) => Promise<OAuthResponse<AuthorizationDetails>>;
  denyAuthorization: (id: string) => Promise<OAuthResponse<AuthorizationDetails>>;
};
const oauth = (supabase.auth as unknown as { oauth: OAuthAPI }).oauth;

export const Route = createFileRoute("/.lovable/oauth/consent")({
  // Browser-only: the Supabase client reads its session from localStorage,
  // which is absent on the SSR pass — server-side getSession() would return
  // null and bounce every signed-in user to /auth.
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s.authorization_id === "string" ? s.authorization_id : "",
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("Missing authorization_id");
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      const next = location.pathname + location.searchStr;
      throw redirect({ to: "/auth", search: { redirect: next } });
    }
  },
  loader: async ({ location }) => {
    const authorizationId = new URLSearchParams(location.search).get("authorization_id")!;
    const { data, error } = await oauth.getAuthorizationDetails(authorizationId);
    if (error) throw error;
    // Already-approved client: authorization server resolves immediately.
    const immediate = data?.redirect_url ?? data?.redirect_to;
    if (immediate && !data?.client) throw redirect({ href: immediate });
    return data;
  },
  component: Consent,
  errorComponent: ({ error }) => (
    <main className="mx-auto max-w-md px-6 py-24 text-center text-muted-foreground">
      Couldn&apos;t load this authorization request:{" "}
      {String((error as Error)?.message ?? error)}
    </main>
  ),
});

function Consent() {
  const details = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState<null | "approve" | "deny">(null);
  const [error, setError] = useState<string | null>(null);
  const clientName = details?.client?.name ?? "an application";

  async function decide(approve: boolean) {
    setBusy(approve ? "approve" : "deny");
    const { data, error } = approve
      ? await oauth.approveAuthorization(authorization_id)
      : await oauth.denyAuthorization(authorization_id);
    if (error) {
      setBusy(null);
      setError(error.message);
      return;
    }
    const target = data?.redirect_url ?? data?.redirect_to;
    if (!target) {
      setBusy(null);
      setError("No redirect returned by the authorization server.");
      return;
    }
    window.location.href = target;
  }

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-6 py-16">
        <div className="rounded-2xl border border-border bg-card/60 p-8 shadow-[0_30px_80px_-30px_var(--primary)]">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-primary/50 bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" aria-hidden />
            </span>
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              vibesafely · connect
            </div>
          </div>
          <h1 className="mt-6 font-display text-2xl tracking-tight sm:text-3xl">
            Connect <span className="text-primary">{clientName}</span> to your VibeSafely account?
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            {clientName} is requesting read-only access to your scans and findings via the VibeSafely
            MCP server. It will act as you — nothing more than what you can already see in the app.
            You can revoke this connection at any time.
          </p>
          {error && (
            <p role="alert" className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row">
            <Button
              variant="outline"
              className="flex-1 font-mono"
              disabled={busy !== null}
              onClick={() => decide(false)}
            >
              {busy === "deny" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Deny"}
            </Button>
            <Button
              className="flex-1 font-mono"
              disabled={busy !== null}
              onClick={() => decide(true)}
            >
              {busy === "approve" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Approve"}
            </Button>
          </div>
          <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            authorization · {authorization_id.slice(0, 8)}…
          </p>
        </div>
      </div>
    </main>
  );
}