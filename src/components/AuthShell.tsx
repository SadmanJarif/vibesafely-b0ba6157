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
  Bell,
  Menu,
  X,
  Plus,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { logSession } from "@/lib/admin-extras.functions";
import { unreadCount } from "@/lib/notifications.functions";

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

const TITLES: Record<string, string> = {
  "/dashboard": "Scans",
  "/scans/new": "New scan",
  "/monitoring": "Monitor",
  "/protect": "Protect",
  "/status": "Status",
  "/billing": "Billing",
  "/refer": "Refer",
  "/settings": "Account",
  "/admin": "Admin",
  "/notifications": "Notifications",
};

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      to="/dashboard"
      onClick={onClick}
      aria-label="VibeSafely home"
      className="group flex min-w-0 items-center gap-3"
    >
      <span
        aria-hidden
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-primary/40 bg-[image:var(--gradient-aurora)] bg-[length:220%_220%] font-mono text-[13px] font-bold text-primary aurora-drift"
      >
        //
      </span>
      <span className="truncate font-display text-lg tracking-tight">
        vibesafely<span className="text-primary">.</span>
      </span>
    </Link>
  );
}

function NavSection({
  label,
  items,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  onNavigate?: () => void;
}) {
  return (
    <div className="mt-6 first:mt-0">
      <p className="px-3 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
        {label}
      </p>
      <nav className="mt-2 flex flex-col gap-1" aria-label={label}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to as "/dashboard"}
              onClick={onNavigate}
              className="group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              activeProps={{
                className:
                  "bg-[image:var(--gradient-aurora-soft)] bg-[length:220%_220%] aurora-drift text-foreground",
              }}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden
                      className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-[image:var(--gradient-aurora)]"
                    />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? "text-primary" : ""}`}
                    aria-hidden
                  />
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function SidebarBody({
  isAdmin,
  email,
  onNavigate,
  onSignOut,
}: {
  isAdmin: boolean;
  email: string;
  onNavigate?: () => void;
  onSignOut: () => void;
}) {
  const items = isAdmin
    ? [...workspaceItems, { to: "/admin", label: "Admin", icon: Shield }]
    : workspaceItems;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-5">
        <Brand onClick={onNavigate} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-4">
        <NavSection label="Workspace" items={items} onNavigate={onNavigate} />
        <NavSection label="Account" items={accountItems} onNavigate={onNavigate} />
      </div>
      <div className="border-t border-border p-3">
        <div className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-2">
          <span
            aria-hidden
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[image:var(--gradient-aurora)] bg-[length:220%_220%] font-mono text-[12px] uppercase text-primary-foreground aurora-drift"
          >
            {email.slice(0, 1) || "u"}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px]">{email || "signed in"}</p>
            <Link
              to="/settings"
              onClick={onNavigate}
              className="font-mono text-[10px] text-muted-foreground transition-colors hover:text-primary"
            >
              view account
            </Link>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden />
          Sign out
        </button>
      </div>
    </div>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isAdmin, user } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const logFn = useServerFn(logSession);
  const unreadFn = useServerFn(unreadCount);
  const loggedRef = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (loggedRef.current) return;
    loggedRef.current = true;
    logFn().catch(() => void 0);
  }, [logFn]);

  const { data: unread } = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: () => unreadFn(),
    refetchInterval: 60_000,
  });

  async function signOut() {
    setOpen(false);
    await supabase.auth.signOut();
    router.navigate({ to: "/" });
  }

  const title =
    TITLES[pathname] ??
    Object.entries(TITLES).find(([p]) => p !== "/" && pathname.startsWith(p))?.[1] ??
    "Workspace";
  const email = user?.email ?? "";
  const count = unread?.count ?? 0;

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div aria-hidden className="orbs fixed inset-0">
        <span className="orb -left-32 top-[-10%] h-[26rem] w-[26rem] bg-primary/12" />
        <span
          className="orb right-[-10%] top-1/3 h-[22rem] w-[22rem] bg-[var(--accent-violet)]/12"
          style={{ animationDelay: "-6s" }}
        />
      </div>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[--sidebar-w] border-r border-border bg-card/50 backdrop-blur-xl lg:block [--sidebar-w:16rem]">
        <SidebarBody isAdmin={isAdmin} email={email} onSignOut={signOut} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
          />
          <div className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col border-r border-border bg-card shadow-2xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-full border border-border bg-background/60 text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarBody
              isAdmin={isAdmin}
              email={email}
              onNavigate={() => setOpen(false)}
              onSignOut={signOut}
            />
          </div>
        </div>
      )}

      <div className="relative lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background/80 px-4 py-3 backdrop-blur-xl sm:px-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-card/60 text-muted-foreground transition-colors hover:text-foreground lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              vibesafely <span className="text-border">/</span>{" "}
              <span className="text-foreground">{title}</span>
            </p>
          </div>
          <Link
            to="/notifications"
            aria-label={`Notifications${count ? `, ${count} unread` : ""}`}
            className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-card/60 text-muted-foreground transition-colors hover:text-foreground"
          >
            <Bell className="h-4 w-4" />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 font-mono text-[10px] text-primary-foreground">
                {count > 9 ? "9+" : count}
              </span>
            )}
          </Link>
          <Link
            to="/scans/new"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[image:var(--gradient-aurora)] bg-[length:220%_220%] px-3 py-2 font-mono text-[12px] text-primary-foreground transition-opacity aurora-drift hover:opacity-90 sm:px-4"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">New scan</span>
          </Link>
        </header>
        {children}
      </div>
    </div>
  );
}
