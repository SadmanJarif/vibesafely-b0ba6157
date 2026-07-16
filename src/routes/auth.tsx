import { createFileRoute, useNavigate, useSearch, Link } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, Loader2, ArrowRight, Mail, Lock, AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useServerFn } from "@tanstack/react-start";
import { logAuthEvent } from "@/lib/admin-extras.functions";

const searchSchema = z.object({
  mode: z.enum(["signin", "signup"]).optional(),
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Sign in — VibeSafely" },
      { name: "description", content: "Sign in or create your VibeSafely account to run free security scans on your AI-built apps and share trust reports." },
      { property: "og:title", content: "Sign in — VibeSafely" },
      { property: "og:description", content: "Sign in to VibeSafely to run security scans on your AI-built apps." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vibesafely.lovable.app/auth" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://vibesafely.lovable.app/auth" }],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = useSearch({ from: "/auth" });
  const navigate = useNavigate();
  const logAuth = useServerFn(logAuthEvent);
  const [mode, setMode] = useState<"signin" | "signup">(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState<false | "email" | "google">(false);
  const [checking, setChecking] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [errorNonce, setErrorNonce] = useState(0);
  const [lastAction, setLastAction] = useState<null | "email" | "google">(null);
  const [emailErr, setEmailErr] = useState<string>("");
  const [pwErr, setPwErr] = useState<string>("");
  const [touched, setTouched] = useState<{ email: boolean; password: boolean }>({ email: false, password: false });
  const redirected = useRef(false);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const retryBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasChecking = useRef(true);

  // Detect a silent OAuth failure: the user clicked "continue with google",
  // was bounced to the provider, and landed back here without a session.
  // On non-Lovable-hosted origins the managed OAuth broker (/~oauth/*) 404s
  // and the redirect completes with no tokens set. Surface a real message
  // instead of silently sitting on the sign-in screen.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const flag = sessionStorage.getItem("vs.oauth.inflight");
    if (!flag) return;
    sessionStorage.removeItem("vs.oauth.inflight");
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) return;
      setLastAction("google");
      setError(
        "Google returned without a session. If you're on a custom domain, it must be connected through Lovable — the OAuth broker doesn't run on other hosts.",
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After session check completes, move focus to the email field so
  // keyboard/screen-reader users land in the form.
  useEffect(() => {
    if (wasChecking.current && !checking) {
      emailInputRef.current?.focus();
    }
    wasChecking.current = checking;
  }, [checking]);

  // Move focus to the retry button whenever a new submission-level error
  // surfaces — including repeated failures after Retry. `errorNonce` ticks
  // on every setError call, so re-emitting the same message still fires.
  useEffect(() => {
    if (!errorNonce || loading) return;
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        retryBtnRef.current?.focus();
      });
    });
    const t = setTimeout(() => {
      if (retryBtnRef.current) {
        retryBtnRef.current.focus();
      } else if (emailErr) {
        emailInputRef.current?.focus();
      } else if (pwErr) {
        passwordInputRef.current?.focus();
      } else {
        emailInputRef.current?.focus();
      }
    }, 60);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorNonce, loading]);

  function setError(msg: string) {
    setErrorMsg(msg);
    setErrorNonce((n) => n + 1);
  }

  const goNext = () => {
    if (redirected.current) return;
    redirected.current = true;
    const dest = search.redirect && search.redirect.startsWith("/") ? search.redirect : "/dashboard";
    navigate({ to: dest });
  };

  useEffect(() => {
    // Fast-path: if already signed in, bounce immediately.
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session) goNext();
      })
      .finally(() => setChecking(false));
    // Also react to sign-in as soon as it lands (avoids double round-trip).
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) goNext();
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rotate a status line while an auth call is in-flight so nothing ever
  // looks stuck. Consistent copy across sign in and sign up.
  useEffect(() => {
    if (!loading) {
      setStatusMsg("");
      return;
    }
    const emailSteps =
      mode === "signup"
        ? ["provisioning account", "hashing credentials", "issuing session token", "almost there"]
        : ["verifying credentials", "checking session", "issuing token", "almost there"];
    const googleSteps = ["opening google", "waiting for consent", "finalizing session"];
    const steps = loading === "google" ? googleSteps : emailSteps;
    let i = 0;
    setStatusMsg(steps[0]);
    const t = setInterval(() => {
      i = Math.min(i + 1, steps.length - 1);
      setStatusMsg(steps[i]);
    }, 1400);
    return () => clearInterval(t);
  }, [loading, mode]);

  const emailSchema = z
    .string()
    .trim()
    .min(1, { message: "Email is required." })
    .max(255, { message: "Email must be under 255 characters." })
    .email({ message: "Enter a valid email address." });
  const passwordSchema = z
    .string()
    .min(1, { message: "Password is required." })
    .min(8, { message: "Password must be at least 8 characters." })
    .max(72, { message: "Password must be under 72 characters." });

  function validateEmail(value: string): string {
    const r = emailSchema.safeParse(value);
    return r.success ? "" : r.error.issues[0]?.message ?? "Invalid email.";
  }
  function validatePassword(value: string): string {
    const r = passwordSchema.safeParse(value);
    return r.success ? "" : r.error.issues[0]?.message ?? "Invalid password.";
  }

  function friendlyError(msg: string): string {
    const m = msg.toLowerCase();
    if (m.includes("invalid login")) return "Wrong email or password.";
    if (m.includes("email not confirmed")) return "Please confirm your email first.";
    if (m.includes("already registered") || m.includes("already exists")) return "An account with that email exists. Try signing in.";
    if (m.includes("rate")) return "Too many attempts. Wait a moment and try again.";
    if (m.includes("password") && m.includes("weak")) return "Password is too weak. Use 8+ characters.";
    return msg;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setErrorMsg("");
    setLastAction("email");
    // Field-level validation before firing the network request.
    const eErr = validateEmail(email);
    const pErr = validatePassword(password);
    setEmailErr(eErr);
    setPwErr(pErr);
    setTouched({ email: true, password: true });
    if (eErr || pErr) {
      // Focus the first invalid field for keyboard/SR users.
      if (eErr) emailInputRef.current?.focus();
      else passwordInputRef.current?.focus();
      return;
    }
    setLoading("email");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/dashboard" },
        });
        if (error) throw error;
        if (data.session) {
          logAuth({ data: { event: "signup", provider: "email" } }).catch(() => void 0);
          toast.success("Welcome to VibeSafely.");
          goNext();
        } else {
          toast.success("Check your inbox to confirm your email.");
          setMode("signin");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        logAuth({ data: { event: "login", provider: "email" } }).catch(() => void 0);
        // onAuthStateChange will fire and call goNext(); also nudge directly.
        goNext();
      }
    } catch (err) {
      const msg = friendlyError(err instanceof Error ? err.message : "Authentication failed");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    if (loading) return;
    setErrorMsg("");
    setLastAction("google");
    setLoading("google");
    try {
      // Flag so we can detect a silent failure if the browser redirects
      // back to /auth with no session (see effect above).
      try { sessionStorage.setItem("vs.oauth.inflight", "1"); } catch { /* ignore */ }
      // Preserve the ?redirect= target through the Google round-trip so the
      // MCP consent flow (and any other deep link) returns the user to the
      // right page instead of dropping them on `/`.
      const next =
        search.redirect && search.redirect.startsWith("/") ? search.redirect : "/dashboard";
      const returnTo =
        window.location.origin + "/auth?redirect=" + encodeURIComponent(next);
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: returnTo,
      });
      if (result.error) {
        try { sessionStorage.removeItem("vs.oauth.inflight"); } catch { /* ignore */ }
        const msg = "Google sign-in failed. Please try again.";
        setError(msg);
        toast.error(msg);
        return;
      }
      if (result.redirected) return;
      goNext();
    } catch (err) {
      try { sessionStorage.removeItem("vs.oauth.inflight"); } catch { /* ignore */ }
      const msg = friendlyError(err instanceof Error ? err.message : "Google sign-in failed");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleRetry() {
    if (loading) return;
    setErrorMsg("");
    if (lastAction === "google") {
      void handleGoogle();
    } else {
      // Re-submit the email form programmatically.
      const form = document.getElementById("auth-form") as HTMLFormElement | null;
      form?.requestSubmit();
    }
  }

  return (
    <div className="grid min-h-screen bg-background md:grid-cols-2">
      {/* Top progress bar shared across sign in and sign up */}
      <AnimatePresence>
        {loading && (
          <motion.div
            key="auth-topbar"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary/10 md:col-span-2"
          >
            <motion.div
              className="h-full w-1/3 bg-primary"
              initial={{ x: "-100%" }}
              animate={{ x: ["-100%", "300%"] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
            />
          </motion.div>
        )}
      </AnimatePresence>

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
          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              <h1 className="mt-3 font-display text-4xl tracking-tight">
                {mode === "signup" ? "Start scanning." : "Welcome back."}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {mode === "signup" ? "Free Starter Scan included." : "Sign in to view your scans."}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Mode toggle */}
          <div className="mt-6 grid grid-cols-2 gap-1 rounded-sm border border-border bg-muted/30 p-1 font-mono text-[11px] uppercase tracking-[0.18em]">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className="relative px-3 py-2 text-muted-foreground transition-colors data-[active=true]:text-primary-foreground"
                data-active={mode === m}
              >
                {mode === m && (
                  <motion.span
                    layoutId="auth-toggle-pill"
                    className="absolute inset-0 rounded-sm bg-primary"
                    transition={{ type: "spring", stiffness: 400, damping: 32 }}
                  />
                )}
                <span className="relative">{m === "signin" ? "sign in" : "sign up"}</span>
              </button>
            ))}
          </div>

          {checking ? (
            <div
              className="mt-6 space-y-4"
              role="status"
              aria-busy="true"
              aria-live="polite"
              aria-label="Checking your session"
            >
              <span className="sr-only">Checking your session, please wait…</span>
              <div aria-hidden="true" className="h-10 w-full animate-pulse rounded-sm bg-muted/60" />
              <div aria-hidden="true" className="my-6 flex items-center gap-3">
                <span className="h-px flex-1 bg-border" />
                <span className="h-3 w-14 animate-pulse rounded-sm bg-muted/60" />
                <span className="h-px flex-1 bg-border" />
              </div>
              <div aria-hidden="true" className="h-3 w-12 animate-pulse rounded-sm bg-muted/60" />
              <div aria-hidden="true" className="h-10 w-full animate-pulse rounded-sm bg-muted/60" />
              <div aria-hidden="true" className="h-3 w-20 animate-pulse rounded-sm bg-muted/60" />
              <div aria-hidden="true" className="h-10 w-full animate-pulse rounded-sm bg-muted/60" />
              <div aria-hidden="true" className="h-10 w-full animate-pulse rounded-sm bg-muted/60" />
              <p aria-hidden="true" className="text-center font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                checking session…
              </p>
            </div>
          ) : (
          <>
          <Button
            type="button"
            variant="outline"
            className="mt-6 w-full font-mono"
            onClick={handleGoogle}
            disabled={!!loading}
          >
            {loading === "google" ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> connecting…</>
            ) : (
              <>continue with google</>
            )}
          </Button>

          <div className="my-6 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or email
            <span className="h-px flex-1 bg-border" />
          </div>

          <form
            id="auth-form"
            onSubmit={handleSubmit}
            className="space-y-4"
            aria-busy={!!loading}
          >
            <AnimatePresence>
              {(emailErr || pwErr) && (touched.email || touched.password) && (
                <motion.div
                  key="auth-summary"
                  role="alert"
                  aria-live="assertive"
                  aria-labelledby="auth-summary-title"
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: "auto" }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <div className="rounded-sm border border-destructive/40 bg-destructive/10 p-3">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                      <div className="flex-1 min-w-0">
                        <p
                          id="auth-summary-title"
                          className="font-mono text-[11px] uppercase tracking-[0.18em] text-destructive"
                        >
                          {mode === "signup" ? "fix these fields to create your account" : "fix these fields to sign in"}
                        </p>
                        <ul className="mt-1.5 space-y-1 text-sm">
                          {emailErr && (
                            <li>
                              <a
                                href="#email"
                                onClick={(e) => {
                                  e.preventDefault();
                                  emailInputRef.current?.focus();
                                }}
                                className="text-foreground underline underline-offset-4 hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm"
                              >
                                Email — {emailErr}
                              </a>
                            </li>
                          )}
                          {pwErr && (
                            <li>
                              <a
                                href="#password"
                                onClick={(e) => {
                                  e.preventDefault();
                                  passwordInputRef.current?.focus();
                                }}
                                className="text-foreground underline underline-offset-4 hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm"
                              >
                                Password — {pwErr}
                              </a>
                            </li>
                          )}
                        </ul>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div>
              <Label htmlFor="email" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">email</Label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={emailInputRef}
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    const v = e.target.value;
                    setEmail(v);
                    if (touched.email) setEmailErr(validateEmail(v));
                  }}
                  onBlur={() => {
                    setTouched((t) => ({ ...t, email: true }));
                    setEmailErr(validateEmail(email));
                  }}
                  aria-invalid={!!emailErr}
                  aria-describedby={emailErr ? "email-error" : undefined}
                  autoComplete="email"
                  className="pl-9 font-mono"
                  placeholder="you@company.com"
                  disabled={!!loading}
                  aria-disabled={!!loading}
                />
              </div>
              <AnimatePresence>
                {emailErr && (
                  <motion.p
                    key="email-err"
                    id="email-error"
                    role="alert"
                    aria-live="polite"
                    initial={{ opacity: 0, y: -2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -2 }}
                    transition={{ duration: 0.15 }}
                    className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-destructive"
                  >
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {emailErr}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
            <div>
              <Label htmlFor="password" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">password</Label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  ref={passwordInputRef}
                  type={showPw ? "text" : "password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPassword(v);
                    if (touched.password) setPwErr(validatePassword(v));
                  }}
                  onBlur={() => {
                    setTouched((t) => ({ ...t, password: true }));
                    setPwErr(validatePassword(password));
                  }}
                  aria-invalid={!!pwErr}
                  aria-describedby={pwErr ? "password-error" : mode === "signup" ? "password-hint" : undefined}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  className="pl-9 pr-10 font-mono"
                  placeholder={mode === "signup" ? "min 8 characters" : "••••••••"}
                  disabled={!!loading}
                  aria-disabled={!!loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-sm text-muted-foreground hover:text-foreground"
                  aria-label={showPw ? "Hide password" : "Show password"}
                  tabIndex={-1}
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <AnimatePresence mode="wait">
                {pwErr ? (
                  <motion.p
                    key="pw-err"
                    id="password-error"
                    role="alert"
                    aria-live="polite"
                    initial={{ opacity: 0, y: -2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -2 }}
                    transition={{ duration: 0.15 }}
                    className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-destructive"
                  >
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {pwErr}
                  </motion.p>
                ) : mode === "signup" ? (
                  <motion.p
                    key="pw-hint"
                    id="password-hint"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground"
                  >
                    min 8 characters · use letters + numbers
                  </motion.p>
                ) : null}
              </AnimatePresence>
            </div>
            <Button type="submit" className="w-full font-mono" disabled={!!loading}>
              {loading === "email" ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> {mode === "signup" ? "creating…" : "signing in…"}</>
              ) : (
                <>{mode === "signup" ? "create account" : "sign in"} <ArrowRight className="h-4 w-4" /></>
              )}
            </Button>
            <AnimatePresence>
              {errorMsg && !loading && (
                <motion.div
                  key="auth-error"
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: "auto" }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                  transition={{ duration: 0.18 }}
                  role="alert"
                  aria-live="assertive"
                  className="overflow-hidden"
                >
                  <div className="flex items-start gap-2 rounded-sm border border-destructive/40 bg-destructive/10 p-3">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                    <div className="flex-1 min-w-0">
                      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-destructive">
                        {lastAction === "google" ? "google sign-in failed" : mode === "signup" ? "sign-up failed" : "sign-in failed"}
                      </p>
                      <p className="mt-1 text-sm text-foreground break-words">{errorMsg}</p>
                    </div>
                    <button
                      type="button"
                      ref={retryBtnRef}
                      onClick={handleRetry}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-destructive/40 bg-background px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <RotateCw className="h-3 w-3" /> retry
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="h-4" aria-live="polite" aria-atomic="true">
              <AnimatePresence mode="wait">
                {loading && statusMsg && (
                  <motion.p
                    key={statusMsg}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className="text-center font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground"
                  >
                    <span aria-hidden="true">· </span>
                    <span className="sr-only">
                      {loading === "google" ? "Google sign-in: " : mode === "signup" ? "Creating account: " : "Signing in: "}
                    </span>
                    {statusMsg}
                    <span aria-hidden="true"> ·</span>
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </form>

          <p className="mt-6 text-center font-mono text-[11px] text-muted-foreground">
            {mode === "signup" ? (
              <>have an account?{" "}
                <button type="button" onClick={() => setMode("signin")} className="text-foreground underline underline-offset-4 hover:text-primary">sign in</button>
              </>
            ) : (
              <>new here?{" "}
                <button type="button" onClick={() => setMode("signup")} className="text-foreground underline underline-offset-4 hover:text-primary">create an account</button>
              </>
            )}
          </p>
          </>
          )}
        </div>
      </div>
    </div>
  );
}