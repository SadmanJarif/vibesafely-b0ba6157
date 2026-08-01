import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  ScanSearch,
  Zap,
  Lock,
  CreditCard,
  Gift,
  User,
  LogOut,
  Activity,
  Shield,
  Radar,
  ChevronsLeft,
  Menu,
  X,
  Settings,
  Bell,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { logSession } from "@/lib/admin-extras.functions";
import { unreadCount } from "@/lib/notifications.functions";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

type NavItem = { to: string; label: string; icon: typeof ScanSearch };

const workspaceItems: NavItem[] = [
  { to: "/dashboard", label: "Scans", icon: ScanSearch },
  { to: "/scans/new", label: "New scan", icon: Zap },
  { to: "/monitoring", label: "Monitor", icon: Radar },
  { to: "/protect", label: "Protect", icon: Lock },
  { to: "/status", label: "Status", icon: Activity },
];

const accountItems: NavItem[] = [
  { to: "/billing", label: "Billing", icon: CreditCard },
  { to: "/refer", label: "Refer", icon: Gift },
  { to: "/settings", label: "Account", icon: User },
];

const STORAGE_KEY = "vs-sidebar-collapsed";

const TITLES: Record<string, string> = {
  "/dashboard": "Scans",
  "/scans/new": "New scan",
  "/monitoring": "Monitor",
  "/protect": "Protect",
  "/status": "Status",
  "/billing": "Billing",
  "/refer": "Refer",
  "/settings": "Account",
  "/notifications": "Notifications",
  "/api-keys": "API keys",
  "/admin": "Admin",
};

function useUnread() {
  const fn = useServerFn(unreadCount);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    fn()
      .then((n: unknown) => {
        if (alive) setCount(typeof n === "number" ? n : Number(n) || 0);
      })
      .catch(() => void 0);
    return () => {
      alive = false;
    };
  }, [fn]);
  return count;
}

export function AuthShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isAdmin, user } = useAuth();
  const logFn = useServerFn(logSession);
  const loggedRef = useRef(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setIsDesktop(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    setCollapsed(localStorage.getItem(STORAGE_KEY) === "1");
  }, []);

  useEffect(() => {
    if (loggedRef.current) return;
    loggedRef.current = true;
    logFn().catch(() => void 0);
  }, [logFn]);

  function toggle() {
    setCollapsed((c) => {
      localStorage.setItem(STORAGE_KEY, c ? "0" : "1");
      return !c;
    });
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.navigate({ to: "/" });
  }

  const email = user?.email ?? "";
  const initial = (email[0] ?? "?").toUpperCase();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const unread = useUnread();
  const title =
    TITLES[pathname] ??
    (pathname.startsWith("/admin")
      ? "Admin"
      : pathname.startsWith("/scans")
        ? "Scan detail"
        : "Workspace");
  const railWidth = collapsed ? "4rem" : "16rem";

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const groups: { label: string; items: NavItem[] }[] = [
    { label: "Workspace", items: workspaceItems },
    {
      label: "Account",
      items: isAdmin
        ? [...accountItems, { to: "/admin", label: "Admin", icon: Shield }]
        : accountItems,
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-stretch border-b border-border bg-card/60 backdrop-blur">
        <div className="flex shrink-0 items-center gap-2 px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            className="grid h-9 w-9 place-items-center rounded-lg border border-border/70 bg-muted/30 text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Menu className="h-[18px] w-[18px]" aria-hidden />
          </button>
          <Link to="/dashboard" aria-label="VibeSafely home">
            <span
              aria-hidden
              className="grid h-9 w-9 place-items-center rounded-xl border border-primary/60 bg-primary/10 font-mono text-[13px] font-bold text-primary"
            >
              //
            </span>
          </Link>
        </div>

        <div
          className="hidden shrink-0 items-center gap-2 overflow-hidden border-r border-border lg:flex transition-[width,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ width: railWidth, paddingInline: collapsed ? "0.75rem" : "1rem" }}
        >
          <Link
            to="/dashboard"
            aria-label="VibeSafely home"
            className={`flex min-w-0 items-center gap-2.5 ${collapsed ? "mx-auto" : ""}`}
          >
            <span
              aria-hidden
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/60 bg-primary/10 font-mono text-[13px] font-bold text-primary"
            >
              //
            </span>
            <span
              aria-hidden={collapsed}
              className={`truncate text-sm font-bold tracking-tight transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                collapsed ? "w-0 overflow-hidden -translate-x-1 opacity-0" : "w-auto opacity-100"
              }`}
            >
              vibesafely<span className="text-primary">.</span>
            </span>
          </Link>
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 sm:px-6">
          <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="flex min-w-0 items-center gap-2 text-sm">
              <li className="hidden font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground sm:block">
                <Link to="/dashboard">Vibesafely</Link>
              </li>
              <li aria-hidden className="hidden text-muted-foreground/50 sm:block">
                /
              </li>
              <li className="min-w-0 truncate font-semibold">{title}</li>
            </ol>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/notifications"
              aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
              className="relative grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden />
              {unread > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 font-mono text-[10px] font-bold text-primary-foreground">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
            <Link
              to="/scans/new"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Zap className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">New scan</span>
            </Link>
          </div>
        </div>
      </header>

      <aside
        className="fixed bottom-0 left-0 top-16 z-30 hidden flex-col lg:flex overflow-hidden border-r border-border bg-card/40 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ width: railWidth }}
      >
        <nav
          className={`flex min-h-0 flex-1 flex-col overflow-hidden py-[clamp(8px,1.8vh,18px)] transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${collapsed ? "px-0" : "px-3"}`}
          aria-label="Primary"
        >
          {groups.map((group, gi) => (
            <div
              key={group.label}
              className={collapsed ? "mb-[clamp(8px,1.8vh,18px)]" : "mb-[clamp(8px,2.2vh,24px)]"}
            >
              {collapsed && gi > 0 && (
                <div aria-hidden className="mb-[clamp(8px,1.8vh,18px)] h-px w-full bg-border/60" />
              )}
              <div
                aria-hidden={collapsed}
                className={`mb-[clamp(2px,0.8vh,8px)] px-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground/70 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  collapsed
                    ? "mb-0 h-0 overflow-hidden opacity-0"
                    : "h-[14px] opacity-100"
                }`}
              >
                {group.label}
              </div>
              <div className="flex flex-col gap-[clamp(4px,1.1vh,12px)]">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to as "/dashboard"}
                      title={collapsed ? item.label : undefined}
                      className={`group relative flex h-[clamp(34px,5vh,44px)] items-center rounded-xl text-sm text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${collapsed ? "mx-auto h-[clamp(34px,4.6vh,40px)] w-[clamp(34px,4.6vh,40px)] justify-center gap-0 rounded-lg px-0" : "gap-3 px-3"}`}
                      activeProps={{
                        className:
                          collapsed
                            ? "border border-border/80 bg-muted/40 text-foreground before:absolute before:-left-3 before:top-1/2 before:h-6 before:w-[3px] before:-translate-y-1/2 before:rounded-r-full before:bg-primary"
                            : "bg-primary/10 text-primary before:absolute before:left-0 before:top-1/2 before:h-5 before:w-[3px] before:-translate-y-1/2 before:rounded-r before:bg-primary",
                      }}
                    >
                      <Icon
                        className={`shrink-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${collapsed ? "h-[18px] w-[18px]" : "h-4 w-4"}`}
                        aria-hidden
                      />
                      <span
                        aria-hidden={collapsed}
                        className={`truncate transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                          collapsed
                            ? "w-0 overflow-hidden -translate-x-1 opacity-0"
                            : "w-auto translate-x-0 opacity-100"
                        }`}
                      >
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={`shrink-0 border-t border-border/70 py-[clamp(8px,1.6vh,14px)] transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${collapsed ? "px-0" : "px-3"}`}>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={`flex h-[clamp(36px,5vh,46px)] items-center rounded-xl text-left transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${collapsed ? "mx-auto w-[clamp(34px,4.6vh,40px)] justify-center gap-0 px-0" : "w-full gap-2 px-2"}`}
                aria-label="Account menu"
                title={collapsed ? email : undefined}
              >
                <span className="grid h-[clamp(28px,4vh,36px)] w-[clamp(28px,4vh,36px)] shrink-0 place-items-center rounded-full bg-primary/15 font-mono text-xs font-bold text-primary transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                  {initial}
                </span>
                <span
                  aria-hidden={collapsed}
                  className={`min-w-0 flex-1 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    collapsed ? "w-0 flex-none overflow-hidden -translate-x-1 opacity-0" : "opacity-100"
                  }`}
                >
                  <span className="block truncate text-xs font-medium">{email}</span>
                  <span className="block font-mono text-[10px] text-muted-foreground">
                    view account
                  </span>
                </span>
              </button>
            </PopoverTrigger>
            <PopoverContent side="right" align="end" className="w-60 p-2">
              <div className="px-2 py-1.5">
                <div className="text-xs font-semibold">Signed in as</div>
                <div className="truncate font-mono text-[11px] text-primary">{email}</div>
              </div>
              <div className="my-1 h-px bg-border" />
              <Link
                to="/settings"
                className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              >
                <Settings className="h-4 w-4" aria-hidden /> Account settings
              </Link>
              <Link
                to="/billing"
                className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              >
                <CreditCard className="h-4 w-4" aria-hidden /> Billing
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-destructive hover:bg-destructive/10"
              >
                <LogOut className="h-4 w-4" aria-hidden /> Sign out
              </button>
            </PopoverContent>
          </Popover>

          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className={`mt-[clamp(2px,0.6vh,6px)] flex h-[clamp(32px,4.4vh,40px)] items-center rounded-xl text-xs text-muted-foreground transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${collapsed ? "mx-auto mt-[clamp(4px,1vh,10px)] w-[clamp(34px,4.6vh,40px)] justify-center gap-0 px-0" : "w-full gap-2 px-3"}`}
          >
            <ChevronsLeft
              className={`shrink-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${collapsed ? "h-[18px] w-[18px] rotate-180" : "h-4 w-4"}`}
              aria-hidden
            />
            <span
              aria-hidden={collapsed}
              className={`font-mono uppercase tracking-[0.14em] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                collapsed ? "w-0 -translate-x-1 overflow-hidden opacity-0" : "w-auto opacity-100"
              }`}
            >
              Collapse
            </span>
          </button>
        </div>
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-background/70 backdrop-blur-sm"
          />
          <div className="absolute inset-y-0 left-0 flex w-[min(18rem,85vw)] flex-col border-r border-border bg-card shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-4">
              <Link to="/dashboard" className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="grid h-9 w-9 place-items-center rounded-xl border border-primary/60 bg-primary/10 font-mono text-[13px] font-bold text-primary"
                >
                  //
                </span>
                <span className="text-sm font-bold tracking-tight">
                  vibesafely<span className="text-primary">.</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="grid h-8 w-8 place-items-center rounded-full border border-border/70 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-3 pb-4">
              {groups.map((group) => (
                <div key={group.label} className="mb-5">
                  <div className="mb-2 px-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground/70">
                    {group.label}
                  </div>
                  <div className="flex flex-col gap-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.to}
                          to={item.to as "/dashboard"}
                          className="relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                          activeProps={{
                            className:
                              "bg-muted/50 text-foreground before:absolute before:-left-3 before:top-1/2 before:h-6 before:w-[3px] before:-translate-y-1/2 before:rounded-r-full before:bg-primary",
                          }}
                        >
                          <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            <div className="shrink-0 border-t border-border/70 p-3">
              <button
                type="button"
                onClick={signOut}
                className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-[18px] w-[18px]" aria-hidden /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        className="pt-16 transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ paddingLeft: isDesktop ? railWidth : 0 }}
      >
        {children}
      </div>
    </div>
  );
}