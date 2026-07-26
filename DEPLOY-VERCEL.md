# Deploying VibeSafely to Vercel

`vercel.json` is already configured:

- `framework: null` + `buildCommand: NITRO_PRESET=vercel bun run build`
- `outputDirectory: .vercel/output` so Vercel serves Nitro's Build Output API bundle
- `bunVersion: 1.x` so the install/build runtime matches the project package manager
- long-lived cache headers for `/assets/*`
- security headers (HSTS, nosniff, frame-deny, referrer policy, COOP, etc.)

## Required environment variables (Project → Settings → Environment Variables)

Without these, **every page returns the "This page didn't load" error** —
the SSR handler throws as soon as a server function needs the backend.

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | yes | inlined at build time (client) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | yes | inlined at build time (client) |
| `VITE_SUPABASE_PROJECT_ID` | yes | |
| `SUPABASE_URL` | yes | read at runtime by server functions |
| `SUPABASE_PUBLISHABLE_KEY` | yes | read at runtime by server functions |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | admin/privileged server operations |
| `SITE_URL` | yes | e.g. `https://vibesafely.vercel.app` (checkout redirects) |
| `SHARE_SIGNING_SECRET` | yes | signs public report/trust share links |
| `LOVABLE_API_KEY` | for AI fixes | AI-generated fix prompts |
| `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET` | for billing | checkout + webhook verification |
| `CRON_SECRET` | for scheduled scans | guards `/api/public/cron/run-due-scans` |
| `CSP_IP_SALT` | optional | salt for hashed IPs in CSP reports |

Set them for **Production, Preview and Development**, then redeploy
(env changes do not apply to an existing build).

Note: `SUPABASE_SERVICE_ROLE_KEY` is not retrievable from Lovable Cloud —
self-hosting on Vercel requires a Supabase project you own the keys for.
