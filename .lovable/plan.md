## VibeSafely v2 — "Midnight" build plan

The PRD is ~6 phases of work. I'll build it incrementally, one phase per turn, starting with the foundation. Existing strengths I'll keep and re-skin rather than rebuild: the scan engine (`src/lib/scanner.server.ts`), blocklist enforcement, billing, admin, and MCP.

### Phase 1 — Midnight design system + scan flow (this turn)

- Replace the current light indigo theme in `src/styles.css` with the Midnight palette as oklch tokens: base/elevated surfaces, subtle/strong borders, three text levels, accent blue + glow, violet, success/warning/danger, and a restricted gold token. Dark-first (`.dark` on `<html>`), soft-glow elevation instead of drop shadows, 12px/20px radii.
- Type scale: Inter/Geist for UI, JetBrains Mono for logs, code, and fix prompts.
- Rebuild the scan input as one shared `ScanInput` component used on the landing hero, `/scan`, and the dashboard empty state — large centered field, live favicon/domain preview, depth pills (Security / Full Suite / Roast Only), blocklist check on blur with the one-line refusal.
- Rebuild the live progress screen as a cinematic terminal: circular ring tied to real completion, streaming monospace log lines with `⋯ / ✓ / !` states, category chips lighting up, running issue count only (no detail reveal).
- Re-skin the results page: score header with count-up, category dial row, diff banner, collapsible severity-sorted findings with evidence toggle and copy-paste fix.

### Phase 2 — Full scan suite
SEO, AEO, Accessibility, Performance, Privacy checks added to the engine and surfaced as their own dials and sections.

### Phase 3 — Roast Engine
Free roast page with grade stamp + one real technical fact, Deep Roast paywall unlock, Launch Board, Trust Badge SVG.

### Phase 4 — Landing page rebuild
Hero with animated glow, live proof strip, how-it-works, bento feature grid, roast section, launch-board preview, pricing preview, final CTA.

### Phase 5 — Dashboard
Multi-project KPIs, project cards with sparklines, score-over-time chart, scan history, scheduled re-scans, webhook alerts.

### Phase 6 — Polish (done)
Motion spec now honours `prefers-reduced-motion` globally (loops, ticker, orbs, gradient shift and transitions collapse to static). Launch Board has real pending/error/empty states, the landing roast board has a loading skeleton, and a 390px audit of `/`, `/roast` and `/launch-board` shows no horizontal overflow and no console errors.

### Technical notes

- Routes in this app are `/scans/$id` under `_authenticated`, not `/scan/[id]`. I'll add the PRD's public/roast/launch-board routes as new files and keep existing authenticated paths rather than breaking links and the sitemap.
- Data model: the existing `scans` table already carries `score`, `grade`, `progress`, `correlated_findings`. Phase 2/3 add `projects`, `roasts`, and `launch_board_entries` tables with GRANTs + RLS; findings stay in `scans.results` to avoid a risky migration mid-redesign.
- Queue/worker pool and at-rest encryption of finding detail are infrastructure items — I'll flag them rather than silently half-implement them on the current serverless runtime.
- Aceternity/Magic UI blocks are MIT; I'll implement the effects directly with Framer Motion (already installed) rather than copying registry code, so licensing is a non-issue.

Open question flagged in the PRD: component licensing — resolved as above unless you want the registry components pulled in verbatim.
