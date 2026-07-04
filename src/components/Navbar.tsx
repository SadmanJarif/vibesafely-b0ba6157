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
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
        <Link to="/" className="group flex items-center gap-2.5">
          <span className="grid h-6 w-6 place-items-center rounded-sm border border-primary/60 bg-primary/10 font-mono text-[11px] font-bold text-primary">
            //
          </span>
          <span className="font-mono text-sm font-semibold tracking-tight">
            vibesafely<span className="text-primary">.</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-1 font-mono text-[12px] md:flex">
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
              className="rounded-sm px-2.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              activeProps={{ className: "text-foreground" }}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {loading ? null : user ? (
            <>
              <Link
                to="/notifications"
                className="relative rounded-sm p-1.5 text-muted-foreground hover:text-foreground"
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
              <Button asChild variant="ghost" size="sm" className="font-mono text-[12px]">
                <Link to="/auth">sign in</Link>
              </Button>
              <Button asChild size="sm" className="font-mono text-[12px]">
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