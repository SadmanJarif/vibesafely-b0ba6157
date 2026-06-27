# VibeSafely — Modern UI Rebuild

Goal: keep all existing backend, server functions, routes, and data flow exactly as-is. Only the **presentation layer** changes — design tokens, typography, layout, components, motion.

## Design direction

A single committed aesthetic — not generic SaaS:

- **Theme**: "Terminal meets editorial" — deep near-black background, sharp mono-grid lines, one electric accent (acid lime), warm off-white text. No purple gradients, no glassmorphism clichés.
- **Typography**: `JetBrains Mono` for labels/metrics/code, `Instrument Serif` for display headlines, `Inter` for body. Loaded via `<link>` in `__root.tsx`.
- **Color tokens** (oklch, in `src/styles.css`):
  - background: near-black `oklch(0.14 0.01 240)`
  - foreground: warm off-white
  - primary: acid lime `oklch(0.88 0.22 130)`
  - destructive: signal red
  - severity scale: crit / high / med / low / info as semantic tokens
- **Motion**: framer-motion for one hero scan-line animation + subtle stagger on list reveals. No bouncy micro-interactions everywhere.
- **Layout language**: thin 1px borders, ample negative space, monospaced data tables, status pills with dot indicators, ASCII-style section dividers.

## Scope of changes

### 1. Design system (`src/styles.css`)
Replace palette with the new tokens, add severity color tokens, add `--font-display`, `--font-mono`, `--font-sans`, add subtle grid background utility.

### 2. Fonts
Add `<link>` tags in `src/routes/__root.tsx` head for the three Google fonts.

### 3. Shared chrome
- `src/components/Navbar.tsx` — rebuild as a slim top bar with mono logo mark, route links, auth state.
- New `src/components/SeverityPill.tsx`, `src/components/StatusDot.tsx`, `src/components/SectionHeader.tsx` for reuse.

### 4. Pages rebuilt (UI only — same data, same server fns)
- `routes/index.tsx` — hero with animated scan-line, three-up feature grid, FAQ accordion.
- `routes/pricing.tsx` — editorial pricing table.
- `routes/auth.tsx` — split-screen with branded left panel.
- `routes/_authenticated/dashboard.tsx` — scan launcher + monospaced scans table + refined empty state.
- `routes/_authenticated/scans.$id.tsx` — finding cards grouped by severity, sticky summary header, share button.
- `routes/_authenticated/settings.tsx` — clean profile form.
- `routes/_authenticated/admin.*` — consistent admin shell with tab bar restyled, data tables restyled.
- `routes/trust.$id.tsx` — public report styled to match.

### 5. Motion
Install `framer-motion` if not already; add one hero animation + list stagger. Nothing else.

## Out of scope
- No changes to server functions, scanner, RLS, migrations, cron, or auth flow.
- No new features. No payments. No emails.
- No content rewrites beyond minor copy polish.

## Technical notes
- All colors via semantic tokens — zero hardcoded hex in components.
- Keep shadcn components; restyle via tokens + variants only.
- Verify build with `tsgo` after the rebuild.
