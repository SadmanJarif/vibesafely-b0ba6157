# API

VibeSafely exposes two surfaces:

1. **Internal RPC** via TanStack `createServerFn` — called by the React app
   over a same-origin POST. Inputs are validated with Zod. Auth flows
   through the `requireSupabaseAuth` middleware which validates the bearer
   token attached client-side by `functionMiddleware` in `src/start.ts`.

2. **Public HTTP routes** under `src/routes/api/public/*` — for external
   callers (cron, badge image hotlinking).

## Server functions

### User scope (`src/lib/scans.functions.ts`)

| Function | Input | Effect |
| --- | --- | --- |
| `createScan` | `{ url, type }` | Inserts a `pending` scan for the current user and fires the background runner. Throttled to ≤5 in-flight per user. |
| `listMyScans` | — | Returns the caller's 50 most recent scans. |
| `getScan` | `{ id }` | Returns one scan (RLS scopes to caller). |
| `cancelScan` | `{ id }` | Marks an in-flight scan as `cancelled`. |

### Admin scope (`src/lib/admin.functions.ts`)

Every function calls `assertAdmin()` first; only `admin` / `superadmin`
roles pass.

| Function | Purpose |
| --- | --- |
| `adminStats` | User/scan/in-flight counts for the overview tab. |
| `listAllScans` | 200 most recent scans across all users. |
| `retryScan` / `adminCancelScan` | Re-queue or cancel any scan. |
| `listUsers` | Profiles + their roles. |
| `setUserRole` | Grant/revoke a role on a user. |
| `setUserBanned` | Toggle `profiles.banned`. |
| `listAppSettings` / `setAppSetting` | Edit non-secret JSON config. |
| `upsertPlan` | Update plan display rows. |

### Public scope (`src/lib/public-scans.functions.ts`)

| Function | Input | Returns |
| --- | --- | --- |
| `getPublicScanSummary` | `{ id }` | Sanitized summary: host, status, counts by severity, pass/fail. **Never** returns findings, evidence, fix prompts, or user identity. |

## Public HTTP routes

### `POST /api/public/cron/run-due-scans`

Re-runs every continuous scan whose `next_run_at` is in the past (up to 20
per call).

Headers: `Authorization: Bearer $CRON_SECRET` — anything else returns 401.

Response: `{ queued: number, ids: string[] }`.

Schedule it from pg_cron, GitHub Actions, Upstash QStash, or any HTTP
scheduler.

### `GET /api/public/badge/<scanId>.svg`

Returns a small SVG badge for embedding. The `scanId` may be suffixed with
`.svg` for nice URLs; only the first 36 characters are used as the UUID.

- `complete` + 0 critical + 0 high → green "secure"
- `complete` with criticals/highs → red "<n> critical"
- otherwise → grey "<status>"

`Cache-Control: public, max-age=60` so it refreshes shortly after each new
scan.

### `POST /api/public/csp-report`

CSP violation sink for the client-side reporter installed in
`src/routes/__root.tsx` via `installCspReporter()`. Accepts three payload
shapes:

- Legacy `report-uri` body — `{ "csp-report": { "document-uri": ..., ... } }`
- Reporting API array — `[{ type: "csp-violation", body: { ... } }]`
- Client shape emitted by `csp-reporter.ts` — flat camelCase JSON

Fields are normalized by `parseCspReport()` (`src/lib/csp-report-parse.ts`)
and inserted into `public.csp_reports` via the service-role client. The
caller's IP is hashed with `CSP_IP_SALT` (SHA-256, first 8 bytes) before
storage — no raw IPs land in the database.

Public by design. Anyone can POST; only admins can `SELECT` (see
`getObservabilitySnapshot`). Malformed payloads return `202 Ignored` so
the browser doesn't retry.

### Public trust page

`/trust/<scanId>` — a same-origin React route, not part of the API, but
linkable from anywhere. It calls `getPublicScanSummary` during SSR so
social cards (`og:title`, `og:description`) render correctly.