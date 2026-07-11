# VibeSafely — Scanner Hardening & Auth Fix Plan (7 Phases)

> **Phase 8 (add-on) — Billing tiers via Creem.io** *(shipped)*
>
> - DB: `billing_tiers`, `user_subscriptions`, `usage_periods`; helpers `get_user_tier(uid)` and `consume_scan_quota(uid)` (hard block + 1 grace scan).
> - Seeded tiers: Free (5 scans/mo, 1 API key), Pro (100 scans/mo, 5 API keys, scheduled scans), Team (1,000 scans/mo, 25 API keys, priority queue, org seats).
> - Server: `src/lib/tier.server.ts`, `src/lib/billing.server.ts` (Creem client + HMAC verify), `src/lib/billing.functions.ts` (`getMyBilling`, `startCheckout`, `openBillingPortal`).
> - Enforcement wired into `createScan` (UI) and `POST /api/public/v1/scans` (CI) — both share one monthly bucket. API-key creation is capped by `tier.max_api_keys` instead of hardcoded 10.
> - Webhook: `POST /api/public/webhooks/creem` — verifies signature, upserts `user_subscriptions`, downgrades to free on cancel, resets grace on period rollover.
> - UI: `/billing` shows current tier, usage bar, plan grid with checkout, billing-portal link.
> - **Secrets to add later**: `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`. Also fill `billing_tiers.creem_product_id` for `pro`/`team` (admin can UPDATE via SQL or add a small admin UI).
> - Webhook URL for Creem dashboard: `https://vibesafely.lovable.app/api/public/webhooks/creem`.

---


Goal: make sign-in reliable on the deployed domain, then rebuild the scan pipeline so scans actually run to completion, findings are accurate, scoring is defensible, and failures are observable.

---

## Phase 1 — Fix Google Auth on the Deployed Domain

Symptom: "Continue with Google" bounces back to `/` and no session is set.

Root causes to check and fix in order:
1. Deployment target. Managed Google OAuth (`/~oauth/initiate`, `/~oauth/callback`) is served by Lovable's proxy — it works on `*.lovable.app` and Lovable-connected custom domains, not on a Vercel origin. If `vibesafely.xyz` is still pointed at Vercel, sign-in will always fail. Fix by connecting `vibesafely.xyz` through **Project Settings → Domains** (A record `185.158.133.1`, `_lovable` TXT), then publishing from Lovable.
2. `redirect_uri`. In `src/routes/auth.tsx`, ensure `lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin })` — not a protected route.
3. Post-auth return path. Store the intended `next` path in `sessionStorage`, and only navigate after `supabase.auth.onAuthStateChange` reports a session — never before.
4. Consent route preservation. Verify the auth route consumes `next` from search params on password sign-in, signup `emailRedirectTo`, and social `redirect_uri`.

Deliverable: sign-in works on `vibesafely.xyz` end-to-end; verified with a Playwright run.

---

## Phase 2 — Fix Scan Job Execution (why scans never run)

Symptom: new scans stay "running" forever or immediately error.

Fixes:
1. Confirm `createScan` runs on the Cloudflare Worker runtime (Lovable-hosted). On Vercel, `ctx.waitUntil` is dropped and the background job is killed — same domain fix as Phase 1 resolves this.
2. Harden `waitUntilBackground` in `src/lib/wait-until.ts`: log when `waitUntil` is unavailable and fall back to awaiting inline.
3. Add a heartbeat: `scan-runner.server.ts` writes `results.summary.progress` + `probe_count` every ~2s so the UI proves the worker is alive.
4. Verify `LOVABLE_API_KEY` is read **inside** the AI engine handler, not at module scope (it's undefined at import time on Workers).
5. Add a `/api/public/cron/rescue-stuck-scans` route that flips scans stuck > 5 min into `error` with a real message.

Deliverable: starter scan completes in < 60s on the deployed domain.

---

## Phase 3 — Expand Scanner Coverage (real checks, not stubs)

Add / harden engines in `src/lib/engines/`:
1. **Headers engine**: CSP (strict-dynamic, unsafe-inline), HSTS (max-age, includeSubDomains, preload), X-Frame-Options / frame-ancestors, Referrer-Policy, Permissions-Policy, COOP/COEP/CORP, X-Content-Type-Options.
2. **TLS engine**: cert chain, expiry, protocol versions, weak ciphers (via a public TLS probe API — no native binaries on Workers).
3. **DNS/email engine**: SPF, DKIM selectors, DMARC policy, MX, CAA.
4. **Secrets/leak engine**: fetch HTML + top JS bundles, regex-scan for Supabase anon keys, Firebase configs, Stripe live keys, AWS keys, Sentry DSNs, `.env` fragments.
5. **Auth/config engine**: probe common exposed paths (`/.env`, `/.git/config`, `/wp-admin`, `/admin`, `/api/debug`), robots.txt, security.txt, sitemap.
6. **Deep scan additions**: crawl up to N pages (BFS, same-origin), test forms for reflected input (XSS canary), open redirect via `?next=`, CORS misconfig probe.
7. **AI engine (Lovable AI Gateway)**: send collected evidence to Gemini via the AI Gateway to cluster/prioritize findings and generate a plain-English summary and copy-paste fixes. Call from a server function; key comes from `LOVABLE_API_KEY` at handler scope.

Deliverable: starter scan runs ≥ 10 real probes; deep scan runs ≥ 20.

---

## Phase 4 — Harden Findings (dedupe, evidence, false-positive control)

1. Every finding gets: `id`, `engine`, `title`, `severity`, `cwe`, `description`, `evidence` (raw request/response snippet), `remediation` (copy-paste), `references` (links).
2. Correlator (`src/lib/scan/correlator.ts`): merge duplicates across engines by `(cwe, target, canonical_key)`; the higher-severity one wins, evidence merges.
3. Confidence tiers: `confirmed | likely | possible`. `possible` findings are shown but excluded from grade weighting.
4. Allowlist rules (e.g. don't flag `unsafe-inline` when a nonce is present; don't flag missing HSTS on `http://` targets).
5. Snapshot tests in `tests/` for each engine against fixture HTML/headers so regressions are caught.

Deliverable: no duplicate findings across engines; every finding has evidence + remediation.

---

## Phase 5 — Rebuild the Scoring Model

Replace ad-hoc scoring in `src/lib/scan/scorer.ts` with a transparent model:

```
base = 100
for each confirmed finding:
  base -= { critical: 25, high: 12, medium: 5, low: 2, info: 0 }[severity]
score = max(0, base)
grade = A(90+) B(80+) C(70+) D(55+) F(<55)
```

Also:
1. Cap total deductions per engine (e.g. headers engine max -30) so one weak category can't dominate.
2. Return `engine_scores` breakdown so `EngineScoreBreakdown.tsx` shows per-category grades.
3. Store `score_version` on each scan so historical scores are comparable.
4. Diff view: `getPreviousScanFindings` powers NEW / RESOLVED badges — already wired, just ensure new findings feed it.

Deliverable: two runs against the same target produce the same score ± 0.

---

## Phase 6 — Observability & Diagnostics

Build on the existing `/status` page:
1. Server-side scan logs: append structured JSON lines to `scans.results.logs` (engine, phase, ms, ok/err).
2. AI Gateway logs surfaced on `/status` (calls, tokens, errors) via a server fn wrapping `ai_gateway_logs`.
3. Client CSP violation reporter → POST to `/api/public/csp-report` → stored in a new `csp_reports` table (RLS: admin read only).
4. `/status` shows: last 20 scans with engine timings, last 20 AI calls, last 20 CSP reports, and any stuck-scan rescues.
5. Add `notifyError` calls at every `catch` in engines so nothing fails silently.

Deliverable: any failed scan tells you which engine, which probe, and why.

---

## Phase 7 — Verify, Publish, Document

1. Playwright smoke test: sign in with Google → start starter scan → wait for completion → assert findings + score render.
2. Vitest for each engine + scorer + correlator.
3. Update `PRD.md`, `SECURITY.md`, `API.md` with the new engines, scoring model, and status endpoints.
4. Update `<head>` metadata on `/`, `/pricing`, `/tools/*` to include real title/description/og:image now that the domain is live.
5. Publish from Lovable to `vibesafely.xyz`.
6. Post-publish: run one scan against `vibesafely.xyz` itself; anything it flags on us, we fix before announcing.

Deliverable: green tests, live site on `vibesafely.xyz`, sign-in and scans working, `/status` clean.

---

## Technical notes (for the implementer)

- All engines run inside `createServerFn` handlers or server routes — never in loaders. Read `process.env.LOVABLE_API_KEY` inside `.handler()`.
- Do not import `client.server.ts` at module scope of any `*.functions.ts`; dynamic-import inside the handler.
- Every new `public.*` table needs `GRANT` + RLS + policies in the same migration.
- Keep `waitUntilBackground` on the Worker; do not port to Vercel.
- New engines must return the `Finding` shape in `src/components/scans/types.ts`; extend the type once, not per-engine.

## Rollout order

Phase 1 → 2 unblocks everything else. 3–5 can proceed in parallel once 2 is green. 6 lands with 3–5. 7 is the gate before announcing.