# VibeSafely

Security scans for AI-built apps. Paste a URL, get back a ranked list of
findings plus copy-paste fix prompts you can drop into Lovable, Bolt, or
Cursor.

## What it does

- **Starter Scan (free)** — 10 outside-in checks: exposed secrets, missing
  security headers, open CORS, mixed content, public `/.env` or `/.git`,
  robots leaks, Supabase project detection.
- **Deep Scan** — everything above plus CSP value analysis, cookie flag
  audit, HSTS strength, CSRF heuristics, open-redirect probe, multi-page
  crawl, and an anonymous-Supabase-table probe to verify RLS.
- **Continuous Protection** — re-runs the deep scan on a 24h schedule via a
  cron endpoint and stores history.
- **Public trust page + embeddable SVG badge** per completed scan.
- **Admin console** for user/role/plan/settings management and scan retry.

## Stack

- TanStack Start v1 (React 19, Vite 7, Cloudflare Worker runtime)
- Tailwind v4 + shadcn/ui
- Lovable Cloud (managed Supabase): Postgres, Auth, RLS
- Lovable AI Gateway (`google/gemini-3-flash-preview`) for fix-prompt generation

No Supabase Edge Functions are used — all server logic runs as TanStack
`createServerFn` handlers or server routes under `src/routes/api/`.

## Local development

```bash
bun install
bun run dev
```

Environment is auto-provisioned by Lovable Cloud. Required secrets:

| Name | Purpose |
| --- | --- |
| `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` | Server publishable client |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged admin work (server-only) |
| `LOVABLE_API_KEY` | AI fix-prompt generation |
| `CRON_SECRET` | Bearer secret for the continuous-scan cron endpoint |

## Project layout

```
src/
  routes/               TanStack file-based routes
    index.tsx           Landing
    pricing.tsx         Pricing
    auth.tsx            Sign-in / sign-up (email + Google)
    trust.$id.tsx       Public scan trust page
    _authenticated/     Auth-gated subtree (dashboard, scan detail, admin)
    api/public/         Public HTTP endpoints (cron, badge SVG)
  lib/
    scans.functions.ts          User scan server fns
    admin.functions.ts          Admin server fns
    public-scans.functions.ts   Anonymous trust-page summary
    scanner.server.ts           Heuristic scanner + AI fix prompts
    scan-runner.server.ts       Background scan executor
  integrations/supabase/        Auto-generated Cloud client
  components/                   Navbar + shadcn/ui primitives
```

See [`DATABASE.md`](./DATABASE.md), [`API.md`](./API.md), and
[`SECURITY.md`](./SECURITY.md) for details.

## Continuous scans

Scheduled by an external cron (pg_cron, GitHub Actions, etc.) hitting:

```
POST https://<your-app>/api/public/cron/run-due-scans
Authorization: Bearer $CRON_SECRET
```

The handler picks up continuous scans whose `next_run_at` is in the past
(up to 20 per call), clones them as new `pending` rows, and kicks off the
background runner.

### Recurring per-domain monitoring

Users add domains at `/monitoring` with a daily / weekly / monthly cadence.
A second cron endpoint runs the due schedules, compares the new risk status
(critical → high → medium → low → clear) against the last known one, and
sends an in-app notification plus webhook alert whenever it changes:

```
POST https://<your-app>/api/public/cron/run-schedules
Authorization: Bearer $CRON_SECRET
```

Run it hourly; each call processes up to 10 due schedules.

## Super admin

The user whose email is `sadmanmubassir@gmail.com` is auto-granted the
`superadmin` and `admin` roles on first sign-up via the `handle_new_user`
trigger. Edit `supabase/migrations/*` to change.