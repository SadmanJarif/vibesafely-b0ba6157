import { createFileRoute, Link, Outlet, useLocation, redirect, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  LayoutDashboard,
  ScanSearch,
  CreditCard,
  Ticket,
  DollarSign,
  Globe,
  Boxes,
  ShieldAlert,
  SlidersHorizontal,
  Settings as SettingsIcon,
  Inbox,
  Ban,
  LogOut,
  Menu,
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
  { to: "/admin/scans", label: "User scans", icon: ScanSearch },
  { to: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
  { to: "/admin/coupons", label: "Coupons", icon: Ticket },
  { to: "/admin/revenue", label: "Revenue", icon: DollarSign },
  { to: "/admin/ips", label: "IDs", icon: Globe },
  { to: "/admin/blocked", label: "Blocked targets", icon: Ban },
  { to: "/admin/plans", label: "Plans", icon: Boxes },
  { to: "/admin/security-audit", label: "Security", icon: ShieldAlert },
  { to: "/admin/scanner", label: "Scanner", icon: SlidersHorizontal },
  { to: "/admin/contact", label: "Contact", icon: Inbox },
  { to: "/admin/settings", label: "Audit settings", icon: SettingsIcon },
];

function AdminLayout() {
  const loc = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Auto-close the mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [loc.pathname]);

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const NavItems = ({ onNavigate }: { onNavigate?: () => void }) => (
    <>
      {tabs.map((t) => {
        const active = t.exact
          ? loc.pathname === t.to
          : loc.pathname.startsWith(t.to);
        const Icon = t.icon;
        return (
          <Link
            key={t.to}
            to={t.to as "/admin"}
            onClick={onNavigate}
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
      <button
        type="button"
        onClick={handleSignOut}
        className="mt-1 flex items-center gap-2.5 rounded-sm border border-transparent px-3 py-2 text-left font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:text-foreground"
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden />
        Logout
      </button>
    </>
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="flex">
        <aside className="sticky top-0 z-20 hidden h-screen w-52 flex-col border-r border-border bg-card/40 py-6 lg:flex">
          <div className="px-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
              // root access
            </div>
            <div className="mt-1 font-display text-lg tracking-tight">Admin</div>
          </div>
          <nav className="mt-6 flex flex-col gap-0.5 px-2" aria-label="Admin">
            <NavItems />
          </nav>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
          {/* Mobile top bar */}
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-border pb-3 lg:hidden">
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
                // root access
              </div>
              <div className="mt-0.5 font-display text-base tracking-tight">Admin</div>
            </div>
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Open admin menu"
                  className="inline-flex items-center gap-2 border border-border bg-card px-3 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  <Menu className="h-4 w-4" aria-hidden />
                  Menu
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 border-r border-border bg-card/95 p-0">
                <SheetHeader className="border-b border-border px-5 py-4 text-left">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-primary">
                    // root access
                  </div>
                  <SheetTitle className="mt-0.5 font-display text-lg tracking-tight">
                    Admin
                  </SheetTitle>
                </SheetHeader>
                <nav className="flex flex-col gap-0.5 px-2 py-4" aria-label="Admin mobile">
                  <NavItems onNavigate={() => setMobileOpen(false)} />
                </nav>
              </SheetContent>
            </Sheet>
          </div>
          <AdminHeader pathname={loc.pathname} />
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function AdminHeader({ pathname }: { pathname: string }) {
  const match =
    [...tabs].sort((a, b) => b.to.length - a.to.length).find((t) =>
      t.exact ? pathname === t.to : pathname === t.to || pathname.startsWith(t.to + "/"),
    ) ?? tabs[0];
  const isOverview = match.to === "/admin";
  return (
    <div className="mb-8 border-b border-border pb-5">
      <nav aria-label="Breadcrumb" className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
        <Link to="/admin" className="hover:text-foreground">Admin</Link>
        {!isOverview && (
          <>
            <span aria-hidden className="px-2 text-muted-foreground/50">/</span>
            <span className="text-primary">{match.label}</span>
          </>
        )}
      </nav>
      <h1 className="mt-2 font-display text-3xl tracking-tight">{match.label}</h1>
    </div>
  );
}