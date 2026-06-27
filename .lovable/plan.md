# VibeSafely — Build Plan

Building the full PRD on **Lovable Cloud** (managed Supabase). Your external project keys won't be used; everything runs on the auto-provisioned Cloud backend. Payments deferred.

## Milestone 1 — Foundation (this turn)

**Backend (Lovable Cloud migration)**
- Enums: `app_role` (`user`, `admin`, `superadmin`), `scan_type` (`starter`, `deep`, `continuous`), `scan_status` (`pending`, `running`, `complete`, `error`).
- Tables (all with GRANTs + RLS):
  - `profiles(user_id PK→auth.users, email, display_name, banned, created_at)`
  - `user_roles(user_id, role, PK(user_id, role))` — separate table per Lovable security rules.
  - `scans(id, user_id, url, type, status, results jsonb, error text, created_at, updated_at)`
  - `plans(id, slug, name, price_cents, interval, features jsonb, active)` — seeded with Starter/Deep/Continuous.
  - `app_settings(key PK, value jsonb, updated_at)` — non-secret config only; real API keys stay in Cloud secrets.
- Security-definer fn `has_role(uuid, app_role)` (per Lovable user-roles rule).
- Trigger `handle_new_user()` on `auth.users` insert → creates profile + assigns `superadmin` to `sadmanmubassir@gmail.com`, otherwise `user`.
- RLS: users see/insert own scans; admins/superadmins see all; profiles self-readable; user_roles read-self + admin manage; plans public read, admin write; app_settings admin-only.

**Frontend (TanStack Start)**
- Public routes: `/` (landing + pricing pulled from `plans`), `/pricing`, `/auth` (email+password + Google), `/auth/callback`.
- `_authenticated/` subtree: `/dashboard` (scan list + "New Scan" CTA), `/scans/new`, `/scans/$id` (status + findings), `/settings`.
- `_authenticated/admin/` (gated by `has_role(admin|superadmin)`): `/admin/users`, `/admin/scans`, `/admin/plans`, `/admin/settings`.
- Design: dark, security-product feel — deep navy/charcoal background, electric cyan/lime accent, mono headings (JetBrains Mono / Space Grotesk), no purple-gradient AI cliché.

**Server functions** (`src/lib/*.functions.ts`)
- `createScan`, `listMyScans`, `getScan` (auth middleware).
- `listAllScans`, `listUsers`, `setUserRole`, `banUser`, `upsertPlan`, `setAppSetting` (auth + admin check via `has_role`).

## Milestone 2 — Scan engine
- Edge logic in a server function: fetches target URL, runs heuristic checks (exposed Supabase anon vs service key in HTML/JS, missing security headers, open CORS, mixed content, public Supabase tables probe, common secret regex on bundles, robots/sitemap leaks, form CSRF hints), then calls **Lovable AI Gateway** (`google/gemini-3-flash-preview`) for fix-prompt generation per finding.
- Background processing via `EdgeRuntime.waitUntil`-style fire-and-forget; status transitions pending→running→complete.
- Starter = 10 checks, Deep = 20+ with deeper crawl (limited to N pages), Continuous = scheduled (pg_cron triggering a `/api/public/cron/run-due-scans` route guarded by `CRON_SECRET`).

## Milestone 3 — Admin polish + emails
- Resend integration (connector) for: scan complete, new finding on continuous scan, weekly digest.
- Admin: user ban toggle, role grant, plan editor, settings editor, scan retry/cancel, basic analytics (counts).
- Trust badge image served from Lovable Cloud Storage.

## Milestone 4 — Docs
- `README.md`, `DATABASE.md`, `API.md`, `SECURITY.md` in repo reflecting the actual implementation.

## Out of scope (per your answers)
- Payments / Stripe — pricing page is display-only; "Upgrade" CTAs disabled with "Coming soon".
- Connecting your external Supabase project — using Lovable Cloud instead.

## Notes / technical
- All server-side admin checks use the `has_role` security-definer fn — never trust client claims.
- Continuous scans need pg_cron + a public cron route with HMAC/secret guard.
- OpenRouter in the PRD is replaced by **Lovable AI Gateway** (same capability, no key management for you). If you specifically want OpenRouter instead, say so and I'll swap it and request `OPENROUTER_API_KEY`.
- The super-admin auto-assign trigger keys off the literal email `sadmanmubassir@gmail.com`.

Approve to start Milestone 1 (Cloud enable + schema + auth + base UI + admin shell).