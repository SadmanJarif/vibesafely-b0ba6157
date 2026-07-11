Big scope — I'll ship in ordered phases, each in its own turn so you can review before the next. Nothing below is speculative: it maps directly to your notes.

## Phase A — Critical credibility & legal (turn 1)

**Landing page (`src/routes/index.tsx`, `FinalCTAStats.tsx`, `LandingBelowFold.tsx`)**
- Replace fabricated stats block with a server-fn (`getPublicStats`) that returns real counts from `scans` + `finding_overrides` (total completed scans, secrets found, exposed-table findings, median duration). If a metric is <100, hide the block and show honest framing: "10 checks · ~2 min · no card".
- Remove the anonymous "solo founder · lovable build · 2026" testimonial until a real named one exists.
- Add inline "Is this legal?" block near the scan CTA answering: only scan what you own; safe read-only probes; no exploitation; rate-limited.
- Add "How we handle your data" trust card: secrets truncated to last 4 chars, encrypted at rest, deletable, no full-secret storage.
- Add tool logos (Supabase, Lovable, Bolt, Cursor, Vite) as SVGs in the ecosystem row.
- Verify comparison-table ✓/✗ icons render (fix Unicode/icon usage).
- Add "See a sample report →" link to an existing public `/trust/:slug`.
- Add FAQ entries: accuracy / false-positive rate; legality; data handling.

**Scan authorization (`src/routes/_authenticated/scans.new.tsx` + `src/routes/api/public/v1/scans.ts`)**
- Required checkbox at scan time: "I own or am authorized to scan this URL and accept the responsible-use policy." Blocks submit until checked. Persist `authorization_ack_at` on the `scans` row.
- Public API: require `authorization_ack: true` in the POST body; reject with 400 otherwise.
- New migration: `scans.authorization_ack_at TIMESTAMPTZ`.

**Legal pages (`privacy.tsx`, `terms.tsx`, `cookies.tsx`)**
- Verify each has real content; fill gaps.
- Add to Terms: an Authorization to Scan clause (user warrants ownership/authorization; indemnifies VibeSafely; scope of allowed probes; prohibited targets).
- Add to Privacy: data-handling section that matches the landing trust card.
- New page `/responsible-use` (formal responsible-use / scope statement — mirrors FAQ but linkable).

**Newsletter decouple (`NewsletterCTA.tsx`)**
- POST straight to `subscribeToNewsletter` — do not route to `/auth?mode=signup`.

## Phase B — Pricing clarity + medium polish (turn 2)

**Pricing (`src/routes/pricing.tsx`)**
- Explicit billing model per tier: Free (recurring free), Deep (one-time credit, per scan), Continuous (monthly subscription). Table row: "Billing" with "Free" / "$15 per scan" / "$50/mo".
- Between tiers, add "What if I need more than one free scan?" answer pointing to Deep credits.
- Show current tier's remaining scans if signed in.

**Comparison table**
- Replace text ✓/✗ with `<Check>` / `<X>` lucide icons + semantic colors.

## Phase C — Scanner rebuild to your tier spec (turn 3)

**Structural change (`src/lib/engines/`)**
- Formalize `CheckModule` interface: `id`, `category`, `severity`, `run(target, ctx) → Finding[]`, `applies(tier)`.
- Standardize `Finding` shape to your spec exactly:
  ```
  { id, scan_id, severity, category: "secrets"|"database"|"auth"|"headers"|"files"|"transport"|"cors",
    title, location, evidence, fix_prompt, fix_prompts: {lovable,cursor,bolt,plain},
    status, first_seen, last_seen }
  ```
- Categories replace the current `EngineName` map for reporting (engines stay as execution buckets).
- Tier config in `registry.server.ts`:
  - Starter (free): ~10 modules — headers, `.env`/`.git` probe, bundle secret regex, CORS, mixed content, Supabase RLS hint, cookie flags, HSTS, X-Frame-Options, HTTPS enforcement.
  - Deep ($15 one-time): 70+ — starter + full crawl, RLS active probe, CSRF heuristics, auth-flow checks, open-redirect `?next=`, backup files, source maps, entropy scan, Supabase table anon probe, public storage buckets, permissive CORS, unprotected admin routes.
  - Continuous ($50/mo): Deep + scheduled + diff engine + alerts (existing `run-due-scans` cron already wired).
- Pipeline: validate & queue → fetch page+bundles+crawl → parallel modules → normalize → dedupe/severity rank (existing `correlator.ts`) → attach evidence+fix prompt → store → render.

**Server-side**
- Update `scanner.server.ts` to load modules by tier from a registry rather than the current label-based routing.
- Ensure `consume_scan_quota` still gates every entry (UI + public API + cron).

## Phase D — Report UI rebuild (turn 4)

**Report page (`src/routes/_authenticated/scans.$id.tsx` + `components/scans/*`)**
- Header: target URL, tier, timestamp, duration, severity summary bar (`4C · 3H · 5M · 2L`), letter grade A–F (`GradeHeader.tsx` already exists — wire prominently).
- Findings grouped by severity, critical first, collapsible cards. Each card:
  - Title + severity chip + category tag
  - Evidence block (truncated proof: location, snippet, response code)
  - Fix prompt block with Copy button and IDE toggle (Lovable / Bolt / Cursor / Plain)
  - Actions: mark resolved / dismiss / false positive (persist in `finding_overrides`)
- Continuous diff banner at top when previous scan exists: "🆕 N new · ✅ N resolved · ➖ N unchanged".
- Public trust page (`/trust/$id`) already sanitizes evidence — extend to show only counts + grade (already close).

**One shared card component** `FindingCard.tsx` (exists) — extend to accept the new Finding shape + IDE toggle so the report is `header + LiveScoreSummary + <FindingCard>` mapped over severity groups.

## Technical notes

- Every schema change goes through one migration per phase, with GRANTs.
- New `authorization_ack_at` column + Zod validator on the public API endpoint.
- Fix-prompt generation stays in `src/lib/engines/normalize.ts`; extend to emit all four IDE variants.
- Diff view reuses existing `getPreviousScanFindings`.
- Grade math stays as defined in Phase 5 of the existing plan (already implemented in `scorer.ts`).

## Rollout order (turn-by-turn)

```text
Turn 1 → Phase A  (credibility, legal, authorization gate)
Turn 2 → Phase B  (pricing clarity, comparison-table fix)
Turn 3 → Phase C  (scanner tiers + Finding shape)
Turn 4 → Phase D  (report UI rebuild)
```

At the end of each turn I'll show what changed and pause for your OK before the next. Ready to start with Phase A?
