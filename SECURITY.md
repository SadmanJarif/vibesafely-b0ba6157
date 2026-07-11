# Security model

VibeSafely is a security product, so we try to take our own advice.

## Authentication

- Email/password and Google OAuth via Supabase Auth, brokered through
  Lovable's OAuth helper so the redirect flow works inside both the
  preview iframe and published deployments.
- Sessions are stored in `localStorage` by the Supabase JS client.
  Authenticated routes live under `src/routes/_authenticated/`, which is
  gated by a `ssr: false` layout that calls `supabase.auth.getUser()`
  client-side and redirects to `/auth` on failure.

## Authorization

- Roles are kept in a **separate** `user_roles` table — never on
  `profiles`. This prevents profile-update endpoints from escalating
  privileges.
- All role checks go through the `has_role()` security-definer function in
  Postgres. Client-side role display is presentation only; every
  privileged server function re-checks via `assertAdmin()`.
- The `handle_new_user` trigger is the *only* place a role is auto-
  granted (super-admin email + the default `user` role).

## Row-Level Security

RLS is enabled on every `public` table. Policies scope by
`auth.uid()` for owner-only tables (`profiles`, `scans`) and by
`has_role(auth.uid(), 'admin')` for admin-managed tables (`plans`,
`app_settings`, all-user `scans` reads).

`anon` only has `SELECT` on `plans WHERE active = true`. No other tables
expose data to anonymous users.

## Secrets

- `SUPABASE_SERVICE_ROLE_KEY` is server-only and imported via
  `await import('@/integrations/supabase/client.server')` *inside* handler
  bodies, never at module scope of a `.functions.ts` file (which would
  leak into client bundles).
- `LOVABLE_API_KEY` is read inside the scanner handler.
- `CRON_SECRET` guards the public cron endpoint with a `timingSafeEqual`-
  style bearer compare (any non-matching value returns 401 before any
  database access).
- No secret is ever returned to the browser, logged, or echoed in error
  messages.

## Scanner safety

- Scans send GET requests with a fixed `User-Agent`, a 10s timeout, and
  follow redirects. No POSTs, no auth headers, no destructive payloads.
- The Supabase RLS probe uses the anon key already published in the
  target's bundle and queries with `limit=1` — it would not bypass any
  properly configured RLS policy.
- The open-redirect probe sends a single request per known parameter name
  with `redirect: manual`; it inspects the `Location` header and never
  follows the redirect.
- The crawl is depth-1, capped at 8 same-origin pages.

## Public sharing

`/trust/<id>` and the SVG badge intentionally leak only an aggregate
summary (host + counts by severity + pass/fail). Findings, evidence,
fix prompts, and user identity stay private.

Scan IDs are 128-bit UUIDs — unguessable, so we treat the ID itself as
the share token. If a user later wants to revoke a shared report, the
roadmap entry is a `public` boolean column + a "Revoke link" button in
the scan detail view.

## Reporting a vulnerability

Email `security@vibesafely.app` with a description and reproduction steps.
We aim to acknowledge within 48 hours.

## Observability

- `installCspReporter()` (`src/lib/csp-reporter.ts`) is installed in the
  root route and forwards `SecurityPolicyViolationEvent`s to
  `POST /api/public/csp-report`. It is deduped by
  `(directive, blocked, sourceFile, line)` and capped at 25 reports per
  session so a runaway policy can't DoS the endpoint.
- Reports land in `public.csp_reports`. IPs are salted-SHA-256 hashed
  (`CSP_IP_SALT`, first 8 bytes) — no raw IPs stored. Only admins can
  read the table (`is_admin(auth.uid())` policy).
- `/status` shows per-user scan stats (success rate, average duration)
  and — for admins — the last 50 CSP reports plus a 24h count. The
  observability snapshot is served by `getObservabilitySnapshot`
  (`src/lib/observability.functions.ts`), gated by `requireSupabaseAuth`.