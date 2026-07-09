import { memo } from "react";
import { motion } from "framer-motion";

// Grade → CSS var for the ring color. Uses the severity design tokens so
// dark-mode + theming keep working without hardcoded palette.
const GRADE_VAR: Record<string, string> = {
  A: "var(--sev-info)",
  B: "var(--sev-info)",
  C: "var(--sev-medium)",
  D: "var(--sev-high)",
  F: "var(--sev-critical)",
};

export const ScoreDial = memo(function ScoreDial({
  grade,
  score,
  size = 96,
}: {
  grade: "A" | "B" | "C" | "D" | "F";
  score: number;
  size?: number;
}) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, score));
  const dash = (clamped / 100) * c;
  const color = GRADE_VAR[grade] ?? GRADE_VAR.C;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Grade ${grade}, score ${clamped} of 100`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="hsl(var(--border))"
          strokeWidth={4}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - dash }}
          transition={{ duration: 0.9, ease: "easeOut" }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
        style={{ color }}
      >
        <span className="font-display text-3xl leading-none tracking-tight">{grade}</span>
        <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
          {clamped}/100
        </span>
      </div>
    </div>
  );
});