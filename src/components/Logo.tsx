import { Link } from "@tanstack/react-router";

type LogoMarkProps = {
  size?: number;
  className?: string;
  title?: string;
};

/**
 * VibeSafely brand mark — a glassy paper-plane / arrow shard with
 * a blue → violet gradient and a soft violet glow. Rendered as an
 * inline SVG so it inherits size and stays crisp at every DPI.
 */
export function LogoMark({ size = 28, className, title = "VibeSafely" }: LogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={className}
    >
      <defs>
        <linearGradient id="vs-brand-a" x1="4" y1="8" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c7d2fe" />
          <stop offset="45%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id="vs-brand-b" x1="20" y1="6" x2="30" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
        <filter id="vs-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {/* main plane */}
      <path
        d="M6 30 L32 6 L23 33 L18 24 Z"
        fill="url(#vs-brand-a)"
        stroke="#e0e7ff"
        strokeWidth="0.6"
        strokeLinejoin="round"
        filter="url(#vs-glow)"
      />
      {/* fold */}
      <path
        d="M32 6 L18 24 L23 33 Z"
        fill="url(#vs-brand-b)"
        opacity="0.9"
        stroke="#c4b5fd"
        strokeWidth="0.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type LogoProps = {
  to?: string;
  className?: string;
  size?: number;
  showWordmark?: boolean;
  wordmarkClassName?: string;
};

/**
 * Full brand lockup: mark + "vibesafely." wordmark. Wraps in a Link
 * so it can be used interchangeably in the top nav and auth shell.
 */
export function Logo({
  to = "/",
  className,
  size = 28,
  showWordmark = true,
  wordmarkClassName,
}: LogoProps) {
  return (
    <Link
      to={to as "/"}
      aria-label="VibeSafely home"
      className={"group inline-flex items-center gap-2 " + (className ?? "")}
    >
      <LogoMark size={size} className="drop-shadow-[0_0_10px_color-mix(in_oklch,var(--primary)_45%,transparent)] transition-transform group-hover:scale-105" />
      {showWordmark && (
        <span
          className={
            "font-mono text-sm font-semibold tracking-tight " + (wordmarkClassName ?? "")
          }
        >
          vibesafely
          <span className="bg-gradient-to-r from-primary to-primary-glow bg-clip-text text-transparent">
            .
          </span>
        </span>
      )}
    </Link>
  );
}