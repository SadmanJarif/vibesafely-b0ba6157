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
        <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">// root access</div>
        <h1 className="mt-3 font-display text-5xl tracking-tight">Admin console.</h1>
        <nav className="mt-8 flex flex-wrap gap-0 border-b border-border">
          {tabs.map((t) => {
            const active = t.exact ? loc.pathname === t.to : loc.pathname.startsWith(t.to);
            return (
              <Link
                key={t.to}
                to={t.to as "/admin"}
                className={`-mb-px border-b px-4 py-2.5 font-mono text-[12px] uppercase tracking-[0.16em] transition-colors ${
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-10">
          <Outlet />
        </div>
      </div>
    </div>
  );
}