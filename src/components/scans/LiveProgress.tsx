import { memo, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Activity, Check, Radar, Shield, Zap, Lock, Eye, Fingerprint, Bug, Terminal } from "lucide-react";

const TIPS = [
  { icon: Shield, text: "Probing TLS handshake, certificate chain, and HSTS posture." },
  { icon: Lock, text: "Inspecting security headers: CSP, X-Frame-Options, Referrer-Policy." },
  { icon: Eye, text: "Fingerprinting exposed servers, frameworks and admin panels." },
  { icon: Bug, text: "Scanning for open redirects, mixed content and secret leakage." },
  { icon: Fingerprint, text: "Checking DNS records, SPF, DKIM and DMARC alignment." },
  { icon: Zap, text: "Measuring response latency and rate-limit behavior." },
];

function ScanRadar() {
  return (
    <div className="relative mx-auto h-28 w-28 shrink-0">
      <div className="absolute inset-0 rounded-full border border-primary/30" />
      <div className="absolute inset-3 rounded-full border border-primary/20" />
      <div className="absolute inset-6 rounded-full border border-primary/15" />
      <div className="absolute inset-9 rounded-full border border-primary/10" />
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          background:
            "conic-gradient(from 0deg, transparent 0deg, hsl(var(--primary) / 0.35) 40deg, transparent 80deg)",
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }}
      />
      <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" />
      <motion.div
        className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
        animate={{ scale: [1, 6, 1], opacity: [0.6, 0, 0.6] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
      />
      <Radar className="absolute left-1/2 top-2 h-3 w-3 -translate-x-1/2 text-primary/60" />
    </div>
  );
}

function GridBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 opacity-[0.08]"
      style={{
        backgroundImage:
          "linear-gradient(hsl(var(--primary)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary)) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
        maskImage: "radial-gradient(ellipse at top, black, transparent 70%)",
      }}
    />
  );
}

const Metric = memo(function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-border/70 bg-background/60 p-3">
      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
      <motion.p
        key={value}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mt-1 font-display text-xl tracking-tight"
      >
        {value}
      </motion.p>
    </div>
  );
});

export const LiveProgress = memo(function LiveProgress({
  label, probeCount, attempts, maxAttempts, workerRestarts, maxWorkerRestarts, lastError, startedAt, tier, status,
}: {
  label?: string;
  probeCount: number;
  attempts: number;
  maxAttempts: number;
  workerRestarts: number;
  maxWorkerRestarts: number;
  lastError: string | null;
  startedAt: string;
  tier: "starter" | "deep" | "continuous";
  status: "pending" | "running";
}) {
  const [history, setHistory] = useState<string[]>([]);
  const clean = (label ?? "").trim();
  useEffect(() => {
    if (!clean) return;
    setHistory((h) => (h[0] === clean ? h : [clean, ...h].slice(0, 6)));
  }, [clean]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const startedMs = new Date(startedAt).getTime();
  const elapsedMs = Math.max(0, now - startedMs);
  const elapsedS = (elapsedMs / 1000).toFixed(1);

  const budgetMs = tier === "deep" ? 35_000 : 20_000;
  const pct = Math.min(99, Math.round((elapsedMs / budgetMs) * 100));

  const [tipIdx, setTipIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTipIdx((i) => (i + 1) % TIPS.length), 3200);
    return () => clearInterval(t);
  }, []);
  const Tip = TIPS[tipIdx];
  const TipIcon = Tip.icon;

  return (
    <div className="relative mt-10 overflow-hidden border border-dashed border-primary/40 bg-gradient-to-b from-primary/5 to-transparent">
      <GridBackdrop />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 h-16 bg-gradient-to-b from-primary/20 via-primary/5 to-transparent"
        initial={{ top: "-4rem" }}
        animate={{ top: ["-4rem", "100%"] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "linear" }}
      />
      <div className="relative flex items-center gap-3 border-b border-primary/20 px-5 py-3">
        <motion.span
          className="inline-block h-2 w-2 rounded-full bg-primary"
          animate={{ scale: [1, 1.6, 1], opacity: [1, 0.4, 1] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary">
          {status === "pending" ? "queued" : "scan running"}
        </span>
        <span className="ml-auto flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          <Activity className="h-3 w-3" /> live
        </span>
      </div>
      <div className="relative p-6">
        <div className="flex items-center gap-5">
          <ScanRadar />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">current stage</p>
            <AnimatePresence mode="wait">
              <motion.p
                key={clean || "…"}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
                className="mt-2 truncate font-display text-2xl tracking-tight"
              >
                {clean || "warming up…"}
                <motion.span
                  aria-hidden
                  className="ml-1 inline-block h-5 w-[2px] translate-y-0.5 bg-primary align-middle"
                  animate={{ opacity: [1, 0, 1] }}
                  transition={{ duration: 0.9, repeat: Infinity }}
                />
              </motion.p>
            </AnimatePresence>
            <AnimatePresence mode="wait">
              <motion.div
                key={tipIdx}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3 }}
                className="mt-3 flex items-center gap-2 font-mono text-[11px] text-muted-foreground"
              >
                <TipIcon className="h-3.5 w-3.5 text-primary/80" />
                <span className="truncate">{Tip.text}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className="mt-5">
          <div className="relative h-2 w-full overflow-hidden bg-primary/10">
            <motion.div
              className="h-full bg-gradient-to-r from-primary/70 via-primary to-primary/70"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
            <motion.div
              aria-hidden
              className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/30 to-transparent mix-blend-overlay"
              animate={{ x: ["-6rem", "120%"] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            <span>{pct}% · elapsed {elapsedS}s</span>
            <span>budget ~{(budgetMs / 1000) | 0}s</span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="probes run" value={String(probeCount)} />
          <Metric label="attempt" value={`${Math.max(1, attempts)}/${maxAttempts}`} />
          <Metric label="worker retries" value={`${workerRestarts}/${maxWorkerRestarts}`} />
          <Metric label="tier" value={tier} />
        </div>

        {workerRestarts > 0 && (
          <div className="mt-4 border border-primary/30 bg-primary/5 p-3 font-mono text-[11px] text-primary">
            worker stalled — automatic retry {workerRestarts}/{maxWorkerRestarts} in progress
          </div>
        )}

        {lastError && (
          <div className="mt-5 border border-destructive/40 bg-destructive/10 p-3 font-mono text-[11px] text-destructive">
            last error · {lastError}
          </div>
        )}

        {history.length > 1 && (
          <div className="mt-6 border border-border/70 bg-background/70">
            <div className="flex items-center gap-2 border-b border-border/70 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              <Terminal className="h-3 w-3" />
              <span>probe log</span>
              <span className="ml-auto flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-destructive/60" />
                <span className="h-1.5 w-1.5 rounded-full bg-yellow-500/60" />
                <span className="h-1.5 w-1.5 rounded-full bg-primary/70" />
              </span>
            </div>
            <ul className="max-h-40 space-y-1 overflow-hidden p-3 font-mono text-[11px] text-muted-foreground">
              <AnimatePresence initial={false}>
                {history.slice(1).map((h, i) => (
                  <motion.li
                    key={h + i}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1 - i * 0.14, x: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2"
                  >
                    <span className="text-primary/70">›</span>
                    <Check className="h-3 w-3 text-primary/70" />
                    <span className="truncate">{h}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        )}
        <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">auto-refreshing every 1.5s</p>
      </div>
    </div>
  );
});