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

## CI integrations — Public API v1

Machine-to-machine surface for triggering scans and fetching results from
CI pipelines and scripts. All routes live under `/api/public/v1/`, accept
`Bearer` tokens created at `/api-keys`, and respond in JSON.

### Authentication

Send the token in the standard `Authorization` header:

```
Authorization: Bearer vs_<prefix>.<secret>
```

Tokens are shown once at creation. VibeSafely stores only the SHA-256 hash
plus the 8-character prefix so a lost token cannot be recovered — revoke it
and create a new one. Each user can hold up to 10 active keys.

Every response includes:

```
X-RateLimit-Limit: 60
X-RateLimit-Remaining: <n>
X-RateLimit-Reset: <unix-seconds>
```

Rate limit: 60 requests per minute per key. Exceeding it returns `429`.
In-flight scan concurrency is capped at 5 per user (same as the web UI).

### `POST /api/public/v1/scans`

Create and start a scan. Body:

```json
{ "url": "https://example.com", "type": "starter" }
```

`type` is one of `starter` (default), `deep`, or `continuous`.

Response `202 Accepted` includes `id`, `status`, and `status_url` /
`findings_url` for polling.

### `GET /api/public/v1/scans/:id`

Returns scan status, score, grade, per-engine breakdown, and severity
counts. Poll every 5–10s until `status` is `complete`, `error`, or
`cancelled`. `404` if the scan belongs to another user.

### `GET /api/public/v1/scans/:id/findings`

Full findings list. Filter with `?min_severity=high` (values:
`critical`, `high`, `medium`, `low`, `info`).

### Example — GitHub Actions

```yaml
name: VibeSafely
on: [push]
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - name: Kick off scan
        run: |
          SCAN_ID=$(curl -sS -X POST https://vibesafely.lovable.app/api/public/v1/scans \
            -H "Authorization: Bearer $VIBESAFELY_TOKEN" \
            -H "Content-Type: application/json" \
            -d '{"url":"https://staging.example.com","type":"starter"}' | jq -r .id)
          echo "SCAN_ID=$SCAN_ID" >> "$GITHUB_ENV"

      - name: Wait for result & fail on critical/high
        run: |
          for i in $(seq 1 60); do
            RES=$(curl -sS https://vibesafely.lovable.app/api/public/v1/scans/$SCAN_ID \
              -H "Authorization: Bearer $VIBESAFELY_TOKEN")
            STATUS=$(echo "$RES" | jq -r .status)
            [ "$STATUS" = "complete" ] && break
            [ "$STATUS" = "error" ] && { echo "$RES"; exit 1; }
            sleep 5
          done
          CRIT=$(echo "$RES" | jq -r .severity_counts.critical)
          HIGH=$(echo "$RES" | jq -r .severity_counts.high)
          if [ "$CRIT" != "0" ] || [ "$HIGH" != "0" ]; then
            echo "Blocking: $CRIT critical / $HIGH high" && exit 1
          fi
        env:
          VIBESAFELY_TOKEN: ${{ secrets.VIBESAFELY_TOKEN }}
```

### Public trust page

`/trust/<scanId>` — a same-origin React route, not part of the API, but
linkable from anywhere. It calls `getPublicScanSummary` during SSR so
social cards (`og:title`, `og:description`) render correctly.