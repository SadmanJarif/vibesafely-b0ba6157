# VibeSafely — Design System

> Source of truth for the visual language. All tokens live in
> `src/styles.css`; components consume them via Tailwind utilities and
> shadcn variants. Never hardcode colors, fonts, or shadows in components.

---

## 1. Design direction

**"Terminal × Editorial."** A security tool that reads like a piece of
long-form typography, not a dashboard template.

- Near-black canvas, warm off-white type, single acid-lime accent.
- Serif display headings against a monospace meta layer.
- Sparse borders, generous whitespace, no decorative gradients.
- Motion clarifies state (scan progress, diff enter/leave). Never decorative.

Rejected by default: purple/indigo gradients on white, Inter/Poppins
headings, glassy cards, neon rainbow palettes, generic SaaS hero shots.

---

## 2. Color tokens (oklch)

All defined in `src/styles.css` under `:root` and mapped to Tailwind via
`@theme inline`. Consume as `bg-background`, `text-foreground`,
`border-border`, `bg-primary`, `text-primary-foreground`, etc.

### Surface

| Token | Value | Usage |
| --- | --- | --- |
| `--background` | `oklch(0.145 0.008 240)` | Page canvas |
| `--foreground` | `oklch(0.955 0.012 90)` | Body type |
| `--card` | `oklch(0.175 0.009 240)` | Panels, finding cards |
| `--muted` | `oklch(0.21 0.009 240)` | Inline chips, subtle fills |
| `--muted-foreground` | `oklch(0.66 0.015 90)` | Meta text, timestamps |
| `--border` | `oklch(0.27 0.012 240)` | 1px hairlines only |
| `--input` | `oklch(0.225 0.01 240)` | Form fields |

### Accent

| Token | Value | Usage |
| --- | --- | --- |
| `--primary` / `--accent` | `oklch(0.89 0.21 128)` (acid lime) | CTAs, focus ring, status glyph "ok" |
| `--primary-foreground` | `oklch(0.16 0.02 130)` | Text on primary |
| `--ring` | same as primary | Focus-visible outline |

Only one accent hue exists. Do not introduce a secondary brand color.

### Severity scale (dedicated)

| Token | Value | Usage |
| --- | --- | --- |
| `--sev-critical` | `oklch(0.68 0.24 25)` | Critical findings, destructive |
| `--sev-high` | `oklch(0.76 0.18 45)` | High findings |
| `--sev-medium` | `oklch(0.82 0.16 85)` | Medium findings |
| `--sev-low` | `oklch(0.66 0.015 90)` | Low findings (neutral) |
| `--sev-info` | `oklch(0.7 0.08 220)` | Informational |

Consumed via `bg-sev-critical`, `text-sev-high`, etc. Always pair a
severity color with a text glyph (`SeverityPill`, `StatusDot`) — never
color alone.

---

## 3. Typography

Three fonts, no more:

| Role | Family | Utility |
| --- | --- | --- |
| Display | **Instrument Serif** | `font-display` |
| Mono / meta | **JetBrains Mono** | `font-mono` |
| Body | **Inter** | default `font-sans` |

Loaded via `<link>` in `src/routes/__root.tsx` head — never `@import` in
CSS.

### Scale

- Hero display: `text-5xl md:text-7xl font-display leading-[1.05] tracking-[-0.01em]`
- Section heading: `text-3xl md:text-4xl font-display`
- H3 / card title: `text-lg font-medium`
- Body: `text-base leading-relaxed`
- Meta / labels: `text-xs font-mono uppercase tracking-[0.16em]` — often
  prefixed with `//` via `SectionLabel`.
- Code / evidence: `text-sm font-mono` inside `bg-muted` blocks.

### Rules

- Never mix a second serif or a sans-serif display.
- Uppercase tracking only on `font-mono` labels between `0.16em` and
  `0.2em`.
- Numeric readouts (scores, counts, timers) use `font-mono` with tabular
  nums.

---

## 4. Motifs

These carry the brand — every new surface must use at least one.

- **`//` prefix** on section labels via `<SectionLabel>` — mono, uppercase.
- **Dot separator `·`** in meta rows (`target · tier · duration`).
- **Terminal badge logo** — square, mono glyph. Never restyled.
- **StatusDot** — 6px filled circle for state (ok / warn / crit / idle).
- **SeverityPill** — pill with mono label + colored dot.
- **Grid background** (`grid-bg` utility) — used sparingly behind hero
  and empty states.
- **Scanline overlay** (`scanline` utility) — only on live-scan surfaces.

---

## 5. Surface & elevation

- Default panel: `border border-border bg-card rounded-md p-6`.
- No drop shadows on cards. Elevation is expressed with border contrast
  and the `card` fill vs `background`.
- Radius scale is tight: `--radius: 0.375rem`. Nothing rounder than
  `rounded-xl` (~11px). No pills except `SeverityPill` and tag chips.
- Dividers are 1px `border-border`. Never gray gradients.

---

## 6. Motion

- Library: **Motion for React** (`motion/react`). Framer-motion legacy
  imports are forbidden.
- Durations: 120ms (hover/press), 220ms (enter/leave), 400ms (page-level
  transitions). Ease: `[0.22, 1, 0.36, 1]` for enter, `easeIn` for exit.
- Allowed: progress ticker in `LiveProgress`, diff chip enter/leave in
  the report, `Sheet` slide-ins, focus ring transitions.
- Forbidden: parallax, decorative floats, mouse-follow gradients,
  auto-playing hero video.

---

## 7. Layout

- Max content width: `max-w-6xl` for dashboards, `max-w-3xl` for
  editorial pages (privacy, guides, trust).
- Section rhythm: `py-16 md:py-24` between full-width bands on landing.
- Grid: 12-col on desktop via `grid grid-cols-12 gap-6`. Mobile stacks
  single column with `gap-4`.
- Nav: fixed top bar, mono links, one primary CTA. Mobile uses `Sheet`.

---

## 8. Primitives (canonical components)

Everything new must be composed from these. No new visual language.

| Component | Purpose |
| --- | --- |
| `SectionLabel` | `// LABEL` mono heading above a section |
| `StatusDot` | 6px dot with state color |
| `SeverityPill` | Severity chip for a finding |
| `ScanHeader` | Target + tier + timestamp meta row |
| `ScanSummary` / `ScanMetrics` | Grade + counts block |
| `FindingCard` | Collapsible finding with evidence + fix prompt tabs |
| `EvidenceTabs` | Response / Headers / Bundle / Repro / References |
| `GradeHeader` | Big A–F grade with score |
| `ToolShell` | Mini-tool page frame |
| `AuthShell` | Auth pages frame |

---

## 9. Accessibility

- Contrast: body ≥ 7:1, meta text ≥ 4.5:1 against `--card` and
  `--background`.
- Every icon-only button has `aria-label`.
- Focus ring: `focus-visible:ring-2 ring-ring ring-offset-2
  ring-offset-background` — never remove.
- Live regions: `role="status" aria-live="polite"` on scan progress and
  tool results.
- Single `<main>` per route. Skip-to-content link in `__root`.
- Sheet nav preserves ESC + focus trap.

---

## 10. Do / Don't

**Do**
- Compose new pages from existing primitives.
- Reach for a mono label + serif heading before any icon.
- Keep one accent hue; earn attention with hierarchy, not color.
- Ship dark-mode-first; verify light mode as a follow-up.

**Don't**
- Hardcode `text-white`, `bg-black`, `bg-[#hex]`, or Tailwind color
  palette classes (`bg-slate-900`, `text-emerald-500`, …).
- Introduce a new font, gradient, or shadow token without adding it to
  `src/styles.css` first.
- Use color alone to convey severity — always pair with a glyph or label.
- Add decorative motion, hero videos, or 3D scenes.

---

*Changes to this document must land in the same PR as the CSS/token
change they describe. If a rule here conflicts with a component, the
component is wrong.*