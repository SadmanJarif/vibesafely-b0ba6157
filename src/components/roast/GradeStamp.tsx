import { cn } from "@/lib/utils";

export type Grade = "A" | "B" | "C" | "D" | "F";

const TONE: Record<Grade, string> = {
  A: "border-emerald-500/40 text-emerald-400 shadow-[0_0_60px_-15px_rgba(16,185,129,0.55)]",
  B: "border-emerald-500/30 text-emerald-300 shadow-[0_0_60px_-15px_rgba(16,185,129,0.4)]",
  C: "border-amber-500/40 text-amber-400 shadow-[0_0_60px_-15px_rgba(245,158,11,0.5)]",
  D: "border-orange-500/40 text-orange-400 shadow-[0_0_60px_-15px_rgba(249,115,22,0.5)]",
  F: "border-red-500/45 text-red-400 shadow-[0_0_60px_-15px_rgba(239,68,68,0.6)]",
};

const SIZES = {
  sm: "h-14 w-14 text-2xl",
  lg: "h-32 w-32 text-6xl sm:h-40 sm:w-40 sm:text-7xl",
} as const;

/** The roast grade stamp — a rotated, glowing letter on a ring. */
export function GradeStamp({
  grade,
  size = "lg",
  className,
}: {
  grade: Grade;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`Grade ${grade}`}
      className={cn(
        "inline-grid place-items-center rounded-full border-2 bg-card/60 font-display font-black tabular-nums backdrop-blur",
        "rotate-[-8deg] select-none",
        TONE[grade],
        SIZES[size],
        className,
      )}
    >
      {grade}
    </div>
  );
}