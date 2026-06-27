# Scanner v2 — more detections, fewer lies, more reliable

The scanner today runs ~10 starter / ~20 deep checks, has a few false-positive bugs, and silently swallows failures. This plan rewrites `src/lib/scanner.server.ts` and tightens `src/lib/scan-runner.server.ts`. No UI changes — all wins flow into the existing scan detail page.

## 1. New detections

### More secret patterns (high-value, low false-positive)
GitHub PAT (`ghp_`, `gho_`, `ghs_`), Slack tokens (`xoxb-`, `xoxp-`), Slack/Discord webhook URLs, SendGrid (`SG.`), Twilio (`AC…` + `SK…`), Mapbox (`pk.eyJ…`), Mailgun (`key-…`), npm tokens (`npm_`), Firebase API keys + config blob, GitLab PAT (`glpat-`), Square (`sq0…`), Datadog, Cloudflare API token, JWT inspector that decodes payload and only flags `service_role` / `admin` / non-`anon` roles.

### New external probes
- **Sourcemap exposure** — for each script in the bundle, HEAD `<script>.map`; flag critical if it's a real source map (`"version":3,"sources":`).
- **Backup / config file probe** — `/.env.local`, `/.env.production`, `/config.json`, `/package.json`, `/composer.json`, `/wp-config.php.bak`, `/backup.sql`, `/database.sqlite`, `/dump.sql`. Same 200-non-HTML heuristic as `.env`.
- **Admin-panel discovery** — `/admin`, `/administrator`, `/wp-admin`, `/phpmyadmin`, `/server-status`, `/_next/data` index — flag any 200 with a login form.
- **GraphQL introspection** — POST `__schema` query to `/graphql`, `/api/graphql`, `/v1/graphql`; flag critical if introspection returns the schema.
- **Firebase RTDB open rules** — when a `firebaseio.com` URL is in the bundle, GET `<db>/.json`; flag critical on non-401.
- **Open S3 bucket** — when a `s3.amazonaws.com` URL is in the bundle, GET the bucket root; flag if XML listing returns.
- **Server / framework fingerprint disclosure** — flag low when `Server`, `X-Powered-By`, `X-AspNet-Version` headers leak versions.
- **`.well-known/security.txt` missing** — informational/low.
- **Reflected XSS canary** — append `?vibesafely_xss=<svg/onload=alert(1)>` to root; flag medium if the unescaped string lands inside the HTML body (not just URL).
- **Clickjacking** — already covered by missing `X-Frame-Options`, but additionally inspect CSP `frame-ancestors`; downgrade severity when CSP already covers it.
- **Cookies — `__Host-` / `__Secure-` prefix mismatch**, plus `Set-Cookie` with `Domain=.` overly broad.
- **Public Supabase Storage bucket listing** — when a Supabase URL is detected, hit `/storage/v1/bucket` with the anon key; flag any unexpectedly listable bucket.

## 2. False-positive + scoring bugs

- **JWT pattern**: today `payload.role === "service_role"` returns true (correct) but other JWTs (anon already filtered, but custom roles like `authenticated`) silently get reported. Tighten: only flag when `role` is `service_role` OR JWT lacks an `iss=supabase` claim and looks privileged.
- **Generic `.env-style secret` regex** matches Tailwind/util constants like `SECRET=hash` in bundled CSS-in-JS. Require the matched value to contain at least one digit AND have ≥20 chars of entropy (Shannon > 3.5).
- **Duplicate findings across pages** — `scanForSecrets` currently pushes per-page hits but the cross-page crawl re-pushes the same secret with a different `source`, producing 3-5 duplicate cards. Dedupe by `findingKey(title, evidence)` before push.
- **Mixed-content false positive** — currently any `src="http://` triggers; ignore well-known schemas like `http://www.w3.org/2000/svg` (SVG xmlns).
- **Missing-headers spam** — collapse 5 separate "Missing X header" findings into ONE finding with an `evidence` listing the missing headers; keeps severity at the highest in the set.
- **"Site unreachable" hides everything else** — currently returns early. Keep it as a finding but still attempt secondary probes (`/.env`, headers via HEAD) — most hosts that 500 on `/` still serve assets.
- **Robots.txt false positive** — flagging `/admin` in robots.txt is fine; downgrade to `info` (we don't have that severity yet → keep `low` but reword so users don't panic).

## 3. Reliability

- **Per-check timeout + error boundary** — wrap every probe in a `safeCheck(name, fn)` helper that catches, logs a structured `_diag` entry, and never aborts the whole scan.
- **Concurrency cap** — current code awaits scripts sequentially (slow) and probes parallel-unbounded (rate-limit risk). Add a small `pLimit(4)` for asset fetches and `pLimit(2)` for write-shaped probes (open-redirect, GraphQL, XSS canary).
- **Retry with backoff** — `fetchText` retries once on 5xx / network reset, with 500 ms jitter. Caps at 2 tries.
- **Progress writes** — after every section (headers / secrets / crawl / supabase), patch `scans.results.summary.progress = "checking cookies"` so the dashboard's 5 s poll shows live status instead of just "running".
- **Diagnostics surface** — store `_diag: [{check, error}]` in `results` and render a tiny collapsible "scan diagnostics" block on the scan detail page so we can see WHY a probe was skipped (without changing the design).
- **Engine version bump** — `summary.engine` → `"starter-v2"` / `"deep-v2"`. This lets the runner re-run a scan and the dashboard surface "engine updated since last scan".
- **Background-task safety** — wrap `runScanJob` in an outer `try/finally` that always writes a terminal status, so a crash inside `addFixPrompts` no longer leaves a scan stuck on `running` forever (today the catch covers it; verify and add `waitUntil`-style guard).

## 4. Out of scope (call out explicitly)

- No new UI surfaces. Only the existing scan detail page gains the diagnostics collapsible.
- No DB schema changes — diag and progress live inside the existing `scans.results` JSONB.
- No paid-only checks gating — Starter stays free, Deep stays Deep; the new checks are split appropriately (admin probe + sourcemap + extra secret patterns → Starter; XSS canary + GraphQL + Firebase + S3 + Supabase storage → Deep).

## Technical breakdown

```text
src/lib/scanner.server.ts
├── SECRET_PATTERNS         (+12 patterns, entropy guard)
├── safeCheck()             new wrapper
├── pLimit()                tiny inline limiter
├── runStarterScan()        + admin paths, sourcemaps, backups, fingerprint, collapsed headers, dedupe
├── runDeepScan()           + GraphQL, Firebase, S3, XSS canary, supabase storage, security.txt
├── decodeJwt()             centralized — used by secrets + supabase probe
└── progressWriter()        receives scanId, patches results.summary.progress

src/lib/scan-runner.server.ts
├── pass progressWriter into scanner
└── tighter outer try/finally — always sets terminal status

src/routes/_authenticated/scans.$id.tsx
└── small <details>Diagnostics</details> block reading results._diag (only when non-empty)
```

Build verification: `tsgo --noEmit`, then a live run against this very preview URL through the dashboard to confirm the engine logs a deeper finding set without false alarms.