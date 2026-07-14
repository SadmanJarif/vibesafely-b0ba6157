import { createFileRoute, Link, Outlet, useLocation, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import {
  LayoutDashboard,
  Users,
  ScanSearch,
  CreditCard,
  Ticket,
  DollarSign,
  Globe,
  Boxes,
  ShieldAlert,
  ScrollText,
  Settings as SettingsIcon,
} from "lucide-react";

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

const tabs: {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/scans", label: "Scans", icon: ScanSearch },
  { to: "/admin/subscriptions", label: "Subs", icon: CreditCard },
  { to: "/admin/coupons", label: "Coupons", icon: Ticket },
  { to: "/admin/revenue", label: "Revenue", icon: DollarSign },
  { to: "/admin/ips", label: "IPs", icon: Globe },
  { to: "/admin/plans", label: "Plans", icon: Boxes },
  { to: "/admin/security-audit", label: "Security", icon: ShieldAlert },
  { to: "/admin/audit", label: "Audit", icon: ScrollText },
  { to: "/admin/settings", label: "Settings", icon: SettingsIcon },
];

function AdminLayout() {
  const loc = useLocation();
  return (
    <div className="min-h-screen bg-background">
      <div className="flex">
        <aside className="sticky top-0 z-20 flex h-screen w-52 flex-col border-r border-border bg-card/40 py-6">
          <div className="px-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
              // root access
            </div>
            <div className="mt-1 font-display text-lg tracking-tight">Admin</div>
          </div>
          <nav className="mt-6 flex flex-col gap-0.5 px-2" aria-label="Admin">
            {tabs.map((t) => {
              const active = t.exact
                ? loc.pathname === t.to
                : loc.pathname.startsWith(t.to);
              const Icon = t.icon;
              return (
                <Link
                  key={t.to}
                  to={t.to as "/admin"}
                  className={`flex items-center gap-2.5 rounded-sm border border-transparent px-3 py-2 font-mono text-[11px] uppercase tracking-[0.16em] transition-colors ${
                    active
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {t.label}
                </Link>
              );
            })}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 px-8 py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}