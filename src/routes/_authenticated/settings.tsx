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
      <main className="mx-auto max-w-2xl px-6 py-12">
        <h1 className="font-mono text-3xl font-semibold tracking-tight">Settings</h1>
        <div className="mt-8 rounded-2xl border border-border/60 bg-card p-6">
          <h2 className="font-mono text-lg font-semibold">Account</h2>
          <dl className="mt-4 grid grid-cols-[120px_1fr] gap-y-3 text-sm">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="font-mono">{user?.email}</dd>
            <dt className="text-muted-foreground">User ID</dt>
            <dd className="font-mono truncate text-xs">{user?.id}</dd>
            <dt className="text-muted-foreground">Roles</dt>
            <dd className="font-mono">{roles.join(", ") || "user"}</dd>
          </dl>
        </div>
      </main>
    </div>
  );
}