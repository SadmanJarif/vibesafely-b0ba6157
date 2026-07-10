import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { unreadCount } from "@/lib/notifications.functions";

export function Navbar() {
  const { user, isAdmin, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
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

  const navLinks = [
    { to: "/", label: "home" },
    { to: "/tools", label: "tools" },
    { to: "/pricing", label: "pricing" },
    ...(user ? [{ to: "/dashboard", label: "dashboard" }] : []),
    ...(isAdmin ? [{ to: "/admin", label: "admin" }] : []),
  ];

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
          {navLinks.map((l) => (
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
        <div className="hidden items-center gap-4 md:flex">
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
              <Button
                asChild
                size="sm"
                className="rounded-lg font-mono text-[13px] font-semibold shadow-[0_0_20px_color-mix(in_oklch,var(--primary)_25%,transparent)] transition-transform hover:scale-[1.02] active:scale-95"
              >
                <Link to="/dashboard">dashboard →</Link>
              </Button>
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

        {/* Mobile: notifications bell + hamburger */}
        <div className="flex items-center gap-1 md:hidden">
          {!loading && user ? (
            <Link
              to="/notifications"
              className="relative rounded-md p-2 text-muted-foreground transition-colors hover:text-foreground"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unread && unread.count > 0 ? (
                <span className="absolute right-0.5 top-0.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-primary px-1 font-mono text-[9px] font-bold text-primary-foreground">
                  {unread.count > 99 ? "99+" : unread.count}
                </span>
              ) : null}
            </Link>
          ) : null}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open menu"
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav"
                className="min-h-11 min-w-11"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              id="mobile-nav"
              side="right"
              className="w-[86vw] max-w-sm border-l border-border/70 bg-card/95 backdrop-blur-xl"
            >
              <SheetHeader>
                <SheetTitle className="text-left font-mono text-sm">
                  <span className="text-primary">//</span> menu
                </SheetTitle>
              </SheetHeader>
              <nav
                className="mt-6 flex flex-col gap-1 px-1 font-mono text-base"
                aria-label="Mobile"
              >
                {navLinks.map((l) => (
                  <SheetClose asChild key={l.to}>
                    <Link
                      to={l.to as "/"}
                      className="rounded-md px-3 py-3 lowercase text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      activeProps={{ className: "bg-muted text-primary" }}
                    >
                      {l.label}
                    </Link>
                  </SheetClose>
                ))}
              </nav>
              <div className="mt-6 border-t border-border/70 px-1 pt-6">
                {loading ? null : user ? (
                  <div className="flex flex-col gap-3">
                    <span className="px-3 font-mono text-[11px] text-muted-foreground">
                      {user.email}
                    </span>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setMobileOpen(false);
                        handleSignOut();
                      }}
                      className="font-mono"
                    >
                      sign out
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <SheetClose asChild>
                      <Button asChild variant="outline" className="font-mono">
                        <Link to="/auth">sign in</Link>
                      </Button>
                    </SheetClose>
                    <SheetClose asChild>
                      <Button asChild className="font-mono font-semibold">
                        <Link to="/auth" search={{ mode: "signup" }}>
                          get started →
                        </Link>
                      </Button>
                    </SheetClose>
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}