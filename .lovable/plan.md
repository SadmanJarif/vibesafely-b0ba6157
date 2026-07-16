# VibeSafely — Incremental Build Plan

Item 1 (**Verify Fix** per-finding button) is already shipped. This plan sequences the remaining four blueprint items so each ships independently and layers on top of the last.

---

## Item 2 — Public Trust Badge + `/trust/:domain` polish

**Goal:** Every paying customer gets a public "Secured by VibeSafely" badge they can embed, linking to a clean, shareable trust page.

**Deliverables**
- `src/routes/api/public/badge.$slug.svg.ts` — signed SVG generator. Reads the latest passing scan for the slug's domain via a publishable-key Supabase client + narrow `TO anon` SELECT policy. Returns SVG with `Cache-Control: public, max-age=300`. States: `secure` (green), `checking` (amber), `at-risk` (red — falls back to neutral "recently scanned" wording so we never publicly leak vuln counts).
- `src/routes/trust.$id.tsx` — already exists; add:
  - Embed panel with copy-paste HTML/Markdown/React snippets.
  - "Last verified" timestamp + list of enabled controls (headers, TLS, CSP present, no client secrets detected).
  - No raw evidence, finding titles, or counts — only positive controls (per `trust-page-generation` rules).
- Owner-only "Regenerate slug" action on `/billing` or scan detail.

**Data**
- Reuse existing `trust_slugs` table. Verify RLS: `TO anon SELECT` limited to `slug, domain, last_scan_at, grade_bucket` (no raw findings). Add a `badge_state` computed helper (SQL fn or view) that maps grade → `secure|checking|at-risk`.

**Success criteria**
- `curl /api/public/badge.<slug>.svg` returns valid SVG in <200ms.
- `/trust/<slug>` loads unauthenticated, renders no PII, passes existing `tests/public-trust-sanitize.test.ts`.
- Embed snippet copy button works and includes `rel="noopener"` on the anchor.

---

## Item 3 — Dual-Pane Fix Sandbox

**Goal:** For each finding, show insecure code on the left, patched code on the right, with an IDE-targeted copy button in the middle. Turns fix prompts into review-ready diffs.

**Deliverables**
- `src/components/scans/FixSandbox.tsx` — split-pane component:
  - Left: `f.evidence` rendered as syntax-highlighted code (use `shiki` or a lightweight regex highlighter — check bundle first).
  - Right: patched snippet extracted from the fix prompt (parse fenced ```code blocks``` out of `fix_prompts.plain`).
  - Middle column: copy buttons for Lovable / Cursor / Bolt / Plain (reuse existing IDE tabs from `FindingCard`).
- Integrate as a collapsible section inside `FindingCard`, below the existing prompt block. Default collapsed for `low`/`info`, expanded for `high`/`critical`.
- Extend `src/lib/scanner.server.ts` `addFixPrompts` to include a `patched_code` field alongside `plain` when the AI reviewer already emits a code block — do NOT re-prompt the AI on read.

**Success criteria**
- No new npm deps >50KB gzipped (prefer `prismjs` core or hand-rolled tokenizer over `shiki` if bundle grows).
- Falls back gracefully when a finding has no evidence or no code block in the prompt (component returns null; existing prompt block stays).
- Snapshot test in `tests/` covers the parser: fenced blocks, indented blocks, no-block case.

---

## Item 4 — Deep-Bundle Leak Scanner

**Goal:** Upgrade the current file-name-level scanner to actually crack open JS bundles, walk source maps, and surface nested secrets + framework-specific misconfigurations.

**Deliverables**
- New engine `src/lib/engines/bundle-leak.server.ts`:
  1. Fetch HTML → collect `<script src>` URLs (respect same-origin + `safeFetch`).
  2. For each JS asset ≤2MB: fetch, run existing secret regexes against the raw body **and** decoded string literals.
  3. If a sibling `.map` exists and is ≤5MB, parse `sources` + `sourcesContent` and rescan (this is where nested secrets hide).
  4. Framework fingerprint: detect Next.js (`__NEXT_DATA__`, `/_next/static/`), Vite (`/@vite/`, `assets/`), Supabase (`supabase.co` URL), Firebase (`firebaseConfig`), Clerk (`clerk.accounts.dev`). Emit tailored findings ("Your Supabase publishable key is fine — but this file also embeds `SUPABASE_SERVICE_ROLE_KEY`").
- Register in `src/lib/engines/registry.server.ts` behind a tier gate: Starter runs a fast 3-asset variant; Deep runs unbounded (up to 20 assets + maps).
- Ship as `starter+`/`deep` — free tier keeps the shallow pass to preserve current landing-page latency budget.

**Data / limits**
- Hard timeout: 8s Starter, 25s Deep.
- Per-asset cap: 2MB; skip and note in diagnostics if larger.
- All findings normalize through `toStandardFinding()` — no schema changes.

**Success criteria**
- `tests/scanner.test.ts` extended with a fixture that serves a bundle containing a fake `service_role` key inside a source map's `sourcesContent`; scanner must flag it as `critical`.
- Framework fingerprint appears in scan `diagnostics.detected_stack`.

---

## Item 5 — $5 Starter pricing switch

**Goal:** Flip Starter from free → $5 one-time gated onboarding, without breaking existing free-tier users grandfathered in.

**Deliverables**
- Migration: update `billing_tiers` — set `starter.price_cents = 500`, keep `free` tier as the grandfathered zero-price entry. Add a `legacy_free` flag column and mark existing free-tier subscriptions.
- `src/routes/pricing.tsx` — rewrite Starter card:
  - New price display + "One-time · Full report · Verify Fix included".
  - Kill the "start free" CTA; new CTA `buy starter scan` → `startCheckout({ tier_slug: "starter" })`.
- `src/routes/auth.tsx` sign-up flow: after email confirm, if the user has no active plan and no `legacy_free` grandfather, land on `/billing?first=1` with the Starter checkout pre-selected instead of the dashboard.
- Creem product: user creates the $5 product in Creem, pastes `creem_product_id` into `billing_tiers.starter` (existing admin UI at `/admin/plans`).
- Update `src/routes/api/public/webhooks/creem.ts` — on Starter purchase, grant exactly 1 Deep-scan credit via `credit_grants` (not a monthly quota bump).
- Pricing copy on `/pricing` FAQ: clarify Starter is now one-time, not recurring; grandfathered users see a green "you're on legacy free" banner on `/billing`.

**Success criteria**
- New sign-ups cannot start a scan without either the $5 Starter purchase or an admin-granted credit.
- Existing users with `legacy_free = true` retain their 1 free scan/month indefinitely.
- `tests/coupons.test.ts` + `tests/checkout-metadata.test.ts` still pass; add a test asserting the Starter tier now requires payment.

---

## Sequencing & handoffs

```text
[shipped] Item 1  Verify Fix
    │
    ▼
Item 2  Trust Badge + /trust/:domain
    │   (independent — pure frontend/public route)
    ▼
Item 3  Dual-Pane Fix Sandbox
    │   (independent — component-only)
    ▼
Item 4  Deep-Bundle Scanner
    │   (touches engine registry + tests)
    ▼
Item 5  $5 Starter pricing
        (touches billing, auth, webhook — ship last)
```

Each item is a single approvable step. After you approve this plan, I'll build Item 2 and stop for review before moving on.

## Technical notes

- All new server work uses `createServerFn` or `/api/public/*` server routes per stack rules.
- Public reads (`/trust`, badge SVG) go through a publishable-key client + `TO anon` policies — never `supabaseAdmin`.
- No new secrets required for items 2–4. Item 5 only needs the Creem product ID pasted by the user into `/admin/plans`.
- Design tokens: all new UI uses existing `border-border`, `bg-card`, `text-primary` — no hardcoded colors, matches current mono/display type system.
