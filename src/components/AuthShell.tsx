import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  ScanSearch,
  Zap,
  Lock,
  CreditCard,
  Gift,
  User,
  LogOut,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type NavItem = { to: string; label: string; icon: typeof ScanSearch };

const items: NavItem[] = [
  { to: "/dashboard", label: "Scans", icon: ScanSearch },
  { to: "/scans/new", label: "New", icon: Zap },
  { to: "/protect", label: "Protect", icon: Lock },
  { to: "/billing", label: "Billing", icon: CreditCard },
  { to: "/refer", label: "Refer", icon: Gift },
  { to: "/settings", label: "Account", icon: User },
];

type Variant = "A" | "B" | "C";
const VARIANT_KEY = "vs.sidebar.variant";

function BrandBlock({ variant }: { variant: Variant }) {
  return (
    <Link to="/dashboard" aria-label="VibeSafely home" className="group flex flex-col items-center gap-1">
      <span
        aria-hidden
        className="grid h-10 w-10 place-items-center rounded-sm border border-primary/60 bg-primary/10 font-mono text-[13px] font-bold text-primary transition-colors group-hover:bg-primary/20"
      >
        //
      </span>
      <span aria-hidden className="font-mono text-[9px] tracking-tight text-foreground/80">
        vibesafely<span className="text-primary">.</span>
      </span>
      {variant === "C" && (
        <span aria-hidden className="mt-1 inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.24em] text-muted-foreground">
          <span className="h-1 w-1 rounded-full bg-primary animate-pulse" /> live
        </span>
      )}
    </Link>
  );
}

/* A — terminal ledger: hairline dividers, row indices, inverted active row. */
function NavA() {
  return (
    <nav className="flex w-20 flex-col" aria-label="Primary">
      {items.map((item, i) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to as "/dashboard"}
            className="group relative flex items-center gap-1.5 border-t border-border px-2 py-2.5 text-muted-foreground transition-colors last:border-b hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            activeProps={{ className: "bg-primary text-primary-foreground" }}
          >
            <span className="font-mono text-[9px] tabular-nums opacity-60">
              {String(i).padStart(2, "0")}
            </span>
            <span className="flex flex-1 flex-col items-center gap-0.5">
              <Icon className="h-4 w-4" aria-hidden />
              <span className="font-mono text-[9px] uppercase tracking-[0.14em]">{item.label}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/* B — segmented capsule stack, glowing pill on active. */
function NavB() {
  return (
    <nav className="flex flex-col items-center gap-1.5" aria-label="Primary">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to as "/dashboard"}
            className="group flex w-14 flex-col items-center gap-1 rounded-full border border-transparent px-1 py-2 text-muted-foreground transition-all hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            activeProps={{
              className:
                "bg-primary text-primary-foreground shadow-[0_0_24px_-6px_color-mix(in_oklab,var(--primary)_70%,transparent)]",
            }}
          >
            <Icon className="h-4 w-4" aria-hidden />
            <span className="font-mono text-[10px] uppercase tracking-[0.14em]">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/* C — command panel: bordered active tile with corner ticks; scanline field on rail. */
function NavC() {
  return (
    <nav className="flex flex-col items-center gap-2" aria-label="Primary">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to as "/dashboard"}
            className="group/item relative flex w-14 flex-col items-center gap-1 border border-transparent px-1 py-2 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            activeProps={{ className: "is-active border-primary/60 bg-primary/10 text-primary" }}
          >
            <span aria-hidden className="pointer-events-none absolute left-0 top-0 h-1.5 w-1.5 border-l border-t border-primary opacity-0 group-[.is-active]/item:opacity-100" />
            <span aria-hidden className="pointer-events-none absolute right-0 top-0 h-1.5 w-1.5 border-r border-t border-primary opacity-0 group-[.is-active]/item:opacity-100" />
            <span aria-hidden className="pointer-events-none absolute left-0 bottom-0 h-1.5 w-1.5 border-l border-b border-primary opacity-0 group-[.is-active]/item:opacity-100" />
            <span aria-hidden className="pointer-events-none absolute right-0 bottom-0 h-1.5 w-1.5 border-r border-b border-primary opacity-0 group-[.is-active]/item:opacity-100" />
            <Icon className="h-4 w-4" aria-hidden />
            <span className="font-mono text-[10px] uppercase tracking-[0.14em]">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function VariantPicker({ variant, onChange }: { variant: Variant; onChange: (v: Variant) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Sidebar design"
      className="flex flex-col items-center gap-1 border border-dashed border-border bg-background/60 px-1.5 py-1.5"
    >
      <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-muted-foreground">design</span>
      <div className="flex gap-1">
        {(["A", "B", "C"] as Variant[]).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={variant === v}
            aria-label={`Sidebar design ${v}`}
            onClick={() => onChange(v)}
            className={`grid h-5 w-5 place-items-center border font-mono text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              variant === v
                ? "border-primary bg-primary/20 text-primary"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [variant, setVariant] = useState<Variant>("B");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(VARIANT_KEY);
      if (saved === "A" || saved === "B" || saved === "C") setVariant(saved);
    } catch {}
  }, []);
  function pick(v: Variant) {
    setVariant(v);
    try { localStorage.setItem(VARIANT_KEY, v); } catch {}
  }
  async function signOut() {
    await supabase.auth.signOut();
    router.navigate({ to: "/" });
  }

  const scanline =
    variant === "C"
      ? "before:absolute before:inset-0 before:pointer-events-none before:opacity-[0.06] before:[background-image:repeating-linear-gradient(90deg,var(--foreground)_0_1px,transparent_1px_3px)]"
      : "";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-20 flex-col items-center justify-between overflow-hidden border-r border-border bg-card/40 py-6 ${scanline} relative`}
      >
        <div className="relative flex flex-col items-center gap-6">
          <BrandBlock variant={variant} />
          {variant === "A" ? <NavA /> : variant === "B" ? <NavB /> : <NavC />}
        </div>
        <div className="relative flex flex-col items-center gap-3">
          <VariantPicker variant={variant} onChange={pick} />
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            className="flex w-14 flex-col items-center gap-1 px-1 py-2 text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            <span className="font-mono text-[10px] uppercase tracking-[0.14em]">Logout</span>
          </button>
        </div>
      </aside>
      <div className="pl-20">{children}</div>
    </div>
  );
}