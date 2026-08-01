import { Link, useRouter } from "@tanstack/react-router";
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
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { logSession } from "@/lib/admin-extras.functions";

type NavItem = { to: string; label: string; icon: typeof ScanSearch };

const items: NavItem[] = [
  { to: "/dashboard", label: "Scans", icon: ScanSearch },
  { to: "/scans/new", label: "New", icon: Zap },
  { to: "/monitoring", label: "Monitor", icon: Radar },
  { to: "/protect", label: "Protect", icon: Lock },
  { to: "/status", label: "Status", icon: Activity },
  { to: "/billing", label: "Billing", icon: CreditCard },
  { to: "/refer", label: "Refer", icon: Gift },
  { to: "/settings", label: "Account", icon: User },
];

export function AuthShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const logFn = useServerFn(logSession);
  const loggedRef = useRef(false);
  useEffect(() => {
    if (loggedRef.current) return;
    loggedRef.current = true;
    logFn().catch(() => void 0);
  }, [logFn]);
  async function signOut() {
    await supabase.auth.signOut();
    router.navigate({ to: "/" });
  }

  const navItems: NavItem[] = isAdmin
    ? [...items, { to: "/admin", label: "Admin", icon: Shield }]
    : items;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 flex w-20 flex-col items-center justify-between border-r border-border bg-card/40 py-6">
        <div className="flex flex-col items-center gap-8">
          <Link
            to="/dashboard"
            aria-label="VibeSafely home"
            className="group flex flex-col items-center gap-1"
          >
            <span
              aria-hidden
              className="grid h-10 w-10 place-items-center rounded-sm border border-primary/60 bg-primary/10 font-mono text-[13px] font-bold text-primary transition-colors group-hover:bg-primary/20"
            >
              //
            </span>
            <span aria-hidden className="font-mono text-[9px] tracking-tight text-foreground/80">
              vibesafely<span className="text-primary">.</span>
            </span>
          </Link>
          <nav className="flex flex-col items-center gap-2" aria-label="Primary">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to as "/dashboard"}
                  className="group flex w-14 flex-col items-center gap-1 border border-transparent px-1 py-2 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  activeProps={{
                    className:
                      "border-primary/50 bg-primary/10 text-primary",
                  }}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em]">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
        <button
          type="button"
          onClick={signOut}
          aria-label="Sign out"
          className="flex w-14 flex-col items-center gap-1 px-1 py-2 text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          <span className="font-mono text-[10px] uppercase tracking-[0.14em]">
            Logout
          </span>
        </button>
      </aside>
      <div className="pl-20">{children}</div>
    </div>
  );
}