import { createFileRoute, useNavigate, useSearch, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

const searchSchema = z.object({
  mode: z.enum(["signin", "signup"]).optional(),
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Sign in — VibeSafely" },
      { name: "description", content: "Sign in or create your VibeSafely account." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = useSearch({ from: "/auth" });
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard" });
    });
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const schema = z.object({
        email: z.string().email().max(255),
        password: z.string().min(8).max(72),
      });
      const parsed = schema.safeParse({ email, password });
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
        return;
      }
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/dashboard" },
        });
        if (error) throw error;
        toast.success("Account created. You're signed in.");
        navigate({ to: "/dashboard" });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/dashboard" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        toast.error("Google sign-in failed");
        return;
      }
      if (result.redirected) return;
      navigate({ to: "/dashboard" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-background md:grid-cols-2">
      {/* Left brand panel */}
      <div className="relative hidden overflow-hidden border-r border-border md:flex md:flex-col md:justify-between md:p-10">
        <div className="absolute inset-0 grid-bg opacity-40" />
        <div className="absolute inset-0 scanline opacity-30" />
        <Link to="/" className="relative flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-sm border border-primary/60 bg-primary/10 font-mono text-xs font-bold text-primary">//</span>
          <span className="font-mono text-sm font-semibold">vibesafely<span className="text-primary">.</span></span>
        </Link>
        <div className="relative">
          <p className="font-display text-5xl leading-[1.05] tracking-tight">
            "Found 3 leaked keys and an open table in ninety seconds."
          </p>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            — solo founder · lovable · 2026
          </p>
        </div>
        <div className="relative font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          ssh: scanner@vibesafely · port 443
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-10 flex items-center gap-2 font-mono text-sm md:hidden">
            <span className="grid h-6 w-6 place-items-center rounded-sm border border-primary/60 bg-primary/10 text-[11px] font-bold text-primary">//</span>
            vibesafely.
          </Link>
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            {mode === "signup" ? "01 · create account" : "01 · sign in"}
          </div>
          <h1 className="mt-3 font-display text-4xl tracking-tight">
            {mode === "signup" ? "Start scanning." : "Welcome back."}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "signup" ? "Free Starter Scan included." : "Sign in to view your scans."}
          </p>

          <Button
            type="button"
            variant="outline"
            className="mt-8 w-full font-mono"
            onClick={handleGoogle}
            disabled={loading}
          >
            continue with google
          </Button>

          <div className="my-6 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or email
            <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="mt-1.5 font-mono" />
            </div>
            <div>
              <Label htmlFor="password" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">password</Label>
              <Input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} className="mt-1.5 font-mono" />
            </div>
            <Button type="submit" className="w-full font-mono" disabled={loading}>
              {loading ? "…" : mode === "signup" ? "create account →" : "sign in →"}
            </Button>
          </form>

          <button
            type="button"
            onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
            className="mt-6 block w-full text-center font-mono text-[12px] text-muted-foreground hover:text-foreground"
          >
            {mode === "signup" ? "have an account? sign in →" : "new here? create account →"}
          </button>
        </div>
      </div>
    </div>
  );
}