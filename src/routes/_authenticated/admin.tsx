import { createFileRoute, Link, Outlet, useLocation, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Navbar } from "@/components/Navbar";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.user.id)
      .in("role", ["admin", "superadmin"]);
    if (!roles || roles.length === 0) throw redirect({ to: "/dashboard" });
  },
  component: AdminLayout,
});

const tabs: { to: string; label: string; exact?: boolean }[] = [
  { to: "/admin", label: "Overview", exact: true },
  { to: "/admin/users", label: "Users" },
  { to: "/admin/scans", label: "Scans" },
  { to: "/admin/plans", label: "Plans" },
  { to: "/admin/settings", label: "Settings" },
];

function AdminLayout() {
  const loc = useLocation();
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="mx-auto max-w-6xl px-6 py-10">
        <h1 className="font-mono text-3xl font-semibold tracking-tight">Admin</h1>
        <nav className="mt-6 flex flex-wrap gap-1 rounded-lg border border-border/60 bg-card p-1">
          {tabs.map((t) => {
            const active = t.exact ? loc.pathname === t.to : loc.pathname.startsWith(t.to);
            return (
              <Link
                key={t.to}
                to={t.to as "/admin"}
                className={`rounded-md px-3 py-1.5 font-mono text-sm transition-colors ${
                  active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-8">
          <Outlet />
        </div>
      </div>
    </div>
  );
}