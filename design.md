# Landing Page — Design Notes

Scope: `/` (src/routes/index.tsx) only — hero, stats/trust strip, and footer.
All values below are the ones actually used on that page.

---

## Colors

Consumed as semantic Tailwind tokens; raw values live in `src/styles.css`
(dark mode is the default surface on landing).

| Token | Dark value (oklch) | Where it shows up |
| --- | --- | --- |
| `background` | `0.12 0.03 275` | Page canvas, footer base, stat cells |
| `foreground` | `0.97 0.008 275` | Headline line 1, body copy strong |
| `card` | `0.17 0.04 275` | Pill, URL bar, stats strip fill (`bg-card/40`, `bg-card/80`) |
| `muted-foreground` | `0.75 0.03 275` | Sub-copy, meta labels, footer text |
| `border` | `oklch(1 0 0 / 10%)` | 1px hairlines between sections & inside grids |
| `primary` | `0.62 0.24 275` (indigo) | Headline line 2, CTA fill, checks, dots, `.` accent |
| `primary-foreground` | `0.99 0.005 275` | Text on the CTA button |

Accent effects derived from `--primary`:
- Pulse dot glow: `shadow-[0_0_10px_var(--primary)]`
- URL-bar lift: `shadow-[0_20px_60px_-30px_var(--primary)]`

No hardcoded hex, no `text-white` / `bg-black`, no secondary hue.

---

## Typography

Three families, all declared in `:root` and used via Tailwind utilities.

| Role | Family | Utility | Usage on landing |
| --- | --- | --- | --- |
| Display | **Sora** | `font-display` | H1 hero, stat numbers, trust card titles |
| Body | **Manrope** | default `font-sans` | Sub-headline paragraph, trust card copy |
| Mono | **JetBrains Mono** | `font-mono` | Pill, URL input, CTA label, checks row, meta labels, footer nav |

Scale used on the landing:
- Hero H1: `text-5xl md:text-7xl font-display font-bold leading-[1.02] tracking-tight` — split into two lines (`text-foreground` + `text-primary`).
- Hero paragraph: `text-base md:text-lg leading-relaxed text-muted-foreground`, `max-w-2xl`.
- Stat number: `font-display text-4xl tracking-tight`.
- Trust card title: `font-display text-lg tracking-tight`.
- Meta / labels: `font-mono text-[11px] uppercase tracking-[0.20em]` (footer bottom bar uses `0.18em`, column headings `0.24em`).
- CTA button + URL input: `font-mono text-sm`, button `font-semibold`.
- Feature check row: `font-mono text-[13px]`.

---

## Effects

### Background textures
- `grid-bg` utility — 56px lined grid from `--color-border`.
  - Hero: `grid-bg opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]`
  - Footer: `grid-bg opacity-30 [mask-image:radial-gradient(ellipse_at_bottom,black,transparent_70%)]`
- `scanline` utility — repeating 3px lime/indigo overlay along the top 64px of the hero at `opacity-30`.

### Shadows / glow
- Primary-tinted lift under the URL bar: `shadow-[0_20px_60px_-30px_var(--primary)]`.
- Live-status dot glow: `shadow-[0_0_10px_var(--primary)]`.
- No card drop-shadows anywhere else — elevation comes from `border-border` on `bg-card/xx`.

### Borders & radii
- Section dividers: `border-b border-border` (footer top + inner bar).
- Pill: `rounded-full border border-border bg-card/80 backdrop-blur`.
- URL bar: `rounded-2xl border border-border bg-card/80 backdrop-blur`.
- CTA button: `rounded-xl`.
- Stats & trust grids: `gap-px` over `bg-border` with `bg-background` cells — 1px hairline grid, no rounding on cells.
- Footer brand mark: `rounded-sm border border-primary/60 bg-primary/10`.

### Motion
- `animate-pulse` on the two status dots (hero pill, footer status chip).
- `transition-all hover:brightness-110` on the CTA button.
- `transition-colors hover:text-primary` on every footer link.
- No scroll, parallax, or entrance animations on this page.

### Layout rhythm
- Hero container: `max-w-4xl px-6 pt-24 pb-20 md:pt-32 md:pb-28`, centered.
- Stats / trust: `max-w-6xl`, 4-column `md:grid-cols-4` with `gap-px` hairlines.
- Footer: `max-w-6xl px-6 py-16 md:py-20`, 4-column grid (`md:col-span-2` brand + Platform + Company), with a secondary bar for legal links.
