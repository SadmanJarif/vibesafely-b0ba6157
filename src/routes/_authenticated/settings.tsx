import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "@/components/Navbar";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — VibeSafely" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, roles } = useAuth();
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">// settings</div>
        <h1 className="mt-3 font-display text-5xl tracking-tight">Account.</h1>
        <div className="mt-10 border border-border bg-card">
          <div className="border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            identity
          </div>
          <dl className="grid grid-cols-[140px_1fr] gap-y-4 p-6 text-sm">
            <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">email</dt>
            <dd className="font-mono">{user?.email}</dd>
            <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">user id</dt>
            <dd className="font-mono text-xs text-muted-foreground break-all">{user?.id}</dd>
            <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">roles</dt>
            <dd className="flex flex-wrap gap-1.5">
              {(roles.length ? roles : ["user"]).map((r) => (
                <span key={r} className="border border-border bg-background px-2 py-0.5 font-mono text-[11px]">{r}</span>
              ))}
            </dd>
          </dl>
        </div>
      </main>
    </div>
  );
}