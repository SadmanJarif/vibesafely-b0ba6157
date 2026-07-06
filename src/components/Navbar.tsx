import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { unreadCount } from "@/lib/notifications.functions";

export function Navbar() {
  const { user, isAdmin, loading } = useAuth();
  const unreadFn = useServerFn(unreadCount);
  const { data: unread } = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => unreadFn(),
    enabled: !!user,
    refetchInterval: 60_000,
  });

  async function handleSignOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <header className="sticky top-4 z-40 px-4">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 rounded-2xl border border-border/70 bg-card/70 px-5 py-3 shadow-2xl shadow-black/40 ring-1 ring-white/5 backdrop-blur-xl">
        <Link to="/" className="group flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-sm border border-primary/60 bg-primary/10 font-mono text-[11px] font-bold text-primary">
            //
          </span>
          <span className="font-mono text-sm font-semibold tracking-tight">
            vibesafely<span className="text-primary">.</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-10 font-mono text-[13px] md:flex">
          {[
            { to: "/", label: "home" },
            { to: "/tools", label: "tools" },
            { to: "/pricing", label: "pricing" },
            ...(user ? [{ to: "/dashboard", label: "dashboard" }] : []),
            ...(isAdmin ? [{ to: "/admin", label: "admin" }] : []),
          ].map((l) => (
            <Link
              key={l.to}
              to={l.to as "/"}
              className="lowercase text-muted-foreground transition-colors duration-200 hover:text-primary"
              activeProps={{ className: "text-primary" }}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-4">
          {loading ? null : user ? (
            <>
              <Link
                to="/notifications"
                className="relative rounded-md p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unread && unread.count > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-primary px-1 font-mono text-[9px] font-bold text-primary-foreground">
                    {unread.count > 99 ? "99+" : unread.count}
                  </span>
                ) : null}
              </Link>
              <span className="hidden font-mono text-[11px] text-muted-foreground md:inline">
                {user.email}
              </span>
              <Button variant="ghost" size="sm" onClick={handleSignOut} className="font-mono text-[12px]">
                sign out
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="font-mono text-[13px] text-foreground/80 hover:text-foreground">
                <Link to="/auth">sign in</Link>
              </Button>
              <Button
                asChild
                size="sm"
                className="rounded-lg font-mono text-[13px] font-semibold shadow-[0_0_20px_color-mix(in_oklch,var(--primary)_25%,transparent)] transition-transform hover:scale-[1.02] active:scale-95"
              >
                <Link to="/auth" search={{ mode: "signup" }}>
                  get started →
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}