# VibeSafely v2 — Product Requirements Document

> A rebuild-ready PRD for VibeSafely. Preserves the current visual identity
> (mono/display type pairing, terminal-inspired badge logo, `//` motifs,
> oklch semantic tokens, minimal borders + card surfaces, StatusDot /
> SeverityPill / SectionLabel primitives) while modernizing the product
> around a **mature, multi-engine scanner** and a **continuous security
> posture platform** for AI-built apps.

---

## 1. Product summary

VibeSafely is a security posture platform for apps built with AI coding
tools (Lovable, Bolt, Cursor, v0, Replit Agent). It runs outside-in scans
of a deployed URL, correlates findings across engines, generates
copy-paste fix prompts tuned to the user's AI IDE, and monitors the app
continuously with alerting, trust pages, and an embeddable badge.

**Primary jobs-to-be-done**

1. "Is my vibe-coded app safe to share publicly right now?" — one-shot audit.
2. "Tell me the moment something regresses." — continuous monitoring.
3. "Prove to a customer / investor that this app was reviewed." — public trust page + badge.
4. "Give me the exact prompt to fix it in my IDE." — AI-generated remediations.

**Non-goals (v2)**

- Not a SAST/code scanner. We do not read the user's source repo.
- Not a pentesting service. No exploitation, no auth-required probing without opt-in.
- Not a WAF. We observe and report; we do not sit in the request path.
- No mobile app scanning (web + API only).

---

## 2. Users & plans

| Persona | Description | Plan fit |
| --- | --- | --- |
| Solo builder | Ships side projects on Lovable/Bolt, wants a green light before launch | Free / Starter |
| Indie SaaS | 1–5 production apps, wants continuous monitoring + share links | Pro |
| Agency | Ships client apps, needs multi-project + white-label trust pages | Team |
| Compliance-lite startup | Wants an artifact for SOC2-lite / customer questionnaires | Team / Business |

Plans (billing via Stripe; existing `admin.plans` surface is retained):

- **Free** — 3 starter scans / month, no continuous, public trust page allowed.
- **Starter** — 25 scans/mo, 1 continuous monitor, email alerts.
- **Pro** — 250 scans/mo, 10 continuous monitors, webhook/Slack/Discord alerts, API access, PDF export, historical diff.
- **Team** — 2000 scans/mo, 50 monitors, multi-seat, RBAC, white-label trust page, SSO (Google Workspace).
- **Business** — custom, private scanner regions, SAML SSO, audit log export, dedicated support.

Credits system (already present) remains the unit of metering; gifting flow (with reason modal) is kept.

---

## 3. Feature scope

### 3.1 Scanner (mature, multi-engine)

The core upgrade over v1. v1 was a single heuristic worker with retries.
v2 is a **pipeline** of independent engines whose findings are normalized
and correlated.

**Engines**

1. **Recon** — DNS, cert chain, subdomain enumeration (CT logs), tech
   fingerprint, favicon-hash pivot, WAF/CDN detection.
2. **Transport** — TLS version + cipher grading, HSTS strength, OCSP
   stapling, cert expiry + SAN sanity, mixed content, HTTP→HTTPS redirect.
3. **Headers & policy** — CSP parser (source-list, `unsafe-inline`/`unsafe-eval`,
   `strict-dynamic`, nonces), Permissions-Policy, Referrer-Policy,
   COOP/COEP/CORP, X-Frame-Options vs CSP `frame-ancestors`, cookie flags
   (`Secure`, `HttpOnly`, `SameSite`, `__Host-` prefix), CORS wildcard +
   credentialed CORS.
4. **Surface crawl** — Sitemap + link crawl (depth 2, 100 URLs cap, robots-aware),
   collects each page's headers, forms, JS bundles.
5. **Secret + artifact leak** — `/.env`, `/.git/config`, `/.git/HEAD`,
   `/.DS_Store`, `/backup.zip`, sourcemap presence, JS bundle regex sweep
   (Stripe live keys, AWS AKIA, GCP SA JSON, Supabase service role, Twilio,
   SendGrid, OpenAI, Anthropic, GitHub PAT).
6. **Supabase / BaaS posture** — Detects Supabase project from bundle;
   probes anon `select *` on `public.*` tables (opt-in per project), flags
   tables readable without auth, checks `pg_meta` / `storage` public
   buckets, tests Firebase rules similarly, detects PocketBase / Appwrite.
7. **Auth surface** — Detects sign-in routes, checks for OAuth
   `redirect_uri` open-redirect, password reset token entropy, presence of
   MFA, `Set-Cookie` on auth endpoints, JWT `alg=none` acceptance.
8. **API probe** — Discovers `/api/*` from bundle, sends OPTIONS,
   checks CORS behavior, unauth GET on obvious endpoints, rate-limit
   heuristic (10 rapid requests → 429?).
9. **Client hygiene** — SRI on third-party scripts, third-party origin
   count, tracker inventory, sourcemap exposure, obvious debug flags
   (`window.__DEV__`, verbose console logs on prod).
10. **AI-IDE fingerprint** — Detects the framework/build tool (Lovable
    signature, Vite dev warnings, Next.js `_next/`, Bolt/StackBlitz hints)
    so fix prompts target the right IDE and stack.
11. **AI reviewer (LLM engine)** — Runs Gemini/Claude over collected
    evidence to (a) deduplicate and cluster findings, (b) draft the
    user-facing summary, (c) generate a tailored fix prompt per finding
    that references the detected stack.

**Pipeline properties**

- Each engine is a pure async function `(target, ctx) → EngineResult`.
- Engines run in parallel with per-engine budgets and one retry.
- Results are normalized to a `Finding` schema: `{ id, engine, title,
  severity, cwe?, cvss_vector?, evidence, remediation, references[],
  first_seen_at, last_seen_at }`.
- A **correlator** step deduplicates: e.g. "no HSTS" from Transport +
  "insecure cookie" from Headers cluster into one policy issue with
  linked evidence.
- A **scoring** step computes an A–F grade (weighted by severity,
  exploitability, exposure) and a 0–100 posture score.
- All findings persist with a stable `finding_key` per (host, engine,
  rule) so overrides / dismissals survive across scans.

**Scan tiers**

| Tier | Engines | Budget | Availability |
| --- | --- | --- | --- |
| Starter | 1, 2, 3, 5 (light), 9 | 20s | Free+ |
| Deep | all except 6 auth-required, 8 rate-limit | 90s | Starter+ |
| Continuous | Deep, cadence 6h/12h/24h, drift detection | | Pro+ |
| Authenticated (opt-in) | Deep + logged-in crawl via user-supplied session cookie or magic link | 180s | Team+ |

### 3.2 Findings UX

- **Scan detail** keeps the current shell (`ScanHeader`, `ScanSummary`,
  `ScanMetrics`, `FindingCard`, `SeverityPill`, `StatusDot`) — same
  typography and border/card treatment.
- New: **evidence tabs** on each finding — Response, Headers, Bundle
  snippet, Reproduce (curl), References.
- New: **diff mode** on continuous scans — "3 new, 1 resolved, 2 regressed"
  chip row, click to jump.
- New: **fix prompt** panel is per-IDE tabbed (Lovable / Cursor / Bolt /
  Copilot / plain) and includes the file path guess when detectable.
- Overrides: ignore / false-positive / resolved with required reason for
  team plans (audited in the security memory doc — mirrors the existing
  Gift-credits reason modal pattern).

### 3.3 Continuous monitoring

- Cadence: 6h, 12h, 24h. Jittered.
- Alert channels: in-app, email, webhook, Slack, Discord, PagerDuty.
- Alert rules: severity threshold, engine allowlist, host allowlist,
  quiet hours, dedupe window.
- Digest email (weekly) even when nothing changed — proof-of-life.
- SLO dashboard per monitor: scan success rate, avg duration, last 30 runs.

### 3.4 Trust page & badge

- Public `/trust/$id` retained; sanitized summary only.
- New: `/trust/$slug` — user-chosen slug per monitor (Pro+), so the URL
  stays stable across scans.
- New: **badge builder** — SVG + PNG, dark/light, size variants, copy
  as `<img>` / Markdown / iframe.
- New: **shareable report** — signed 7-day link with full findings for
  investors/customers, without giving them account access.

### 3.5 Tools (retained + expanded)

Keep all v1 mini-tools (`tools.base64`, `tools.breach`, `tools.cors`,
`tools.csp`, `tools.dns`, `tools.email`, `tools.hash`, `tools.jwt`,
`tools.password`, `tools.secrets`, `tools.security-txt`, `tools.sri`,
`tools.ssl`). Add:

- `tools.cookies` — paste a `Set-Cookie` and get a graded breakdown.
- `tools.subdomain` — CT-log lookup.
- `tools.rls` — paste a Supabase anon URL + key, get the readable tables.
- `tools.mixed-content` — one URL → mixed-content report.
- `tools.oauth-redirect` — enter an OAuth start URL, probe `redirect_uri`
  reflection.

### 3.6 Admin

- Retain `admin.users`, `admin.plans`, `admin.scans`, `admin.settings`.
- Add `admin.engines` — enable/disable engines globally, adjust budgets,
  view engine health metrics.
- Add `admin.audit` — every privileged action (role grant, credit gift,
  plan change, finding override) with reason + actor.

### 3.7 API (public, versioned)

`/api/v1/scans` (POST/GET), `/api/v1/monitors`, `/api/v1/findings`,
`/api/v1/badge/:id.svg`. Bearer-token auth with per-key scopes and rate
limits. Webhooks: `scan.completed`, `finding.new`, `finding.resolved`,
`monitor.failed`.

### 3.8 Integrations

- GitHub App (Team+): comment on PRs with a delta scan of the preview URL.
- Vercel / Netlify deploy webhooks: auto-scan on production deploy.
- Lovable deep link: "Open fix in Lovable" button that pre-fills the chat.

---

## 4. Design system (preserve current identity)

Non-negotiable — the visual language stays intact:

- **Type**: `font-display` for headings, `font-mono` for meta/labels,
  Inter/system for body. No new fonts.
- **Color**: existing oklch tokens in `src/styles.css`. No hardcoded
  colors in components. Dark mode via `.dark` class.
- **Motifs**: `//` prefix on section labels, terminal badge logo, dot
  separators (`·`) in meta rows, uppercase tracking-[0.16–0.2em] on
  labels.
- **Surface**: `border border-border bg-card` panels, sparse shadows,
  StatusDot / SeverityPill for status glyphs.
- **Motion**: Motion for React only where it clarifies state (progress
  ticker, finding-diff enter/leave). No decorative animation.
- **Layout**: full-width sections, mono-heavy meta rows, generous
  whitespace. Mobile: existing Sheet-based nav.

New surfaces (evidence tabs, diff chip row, badge builder, engine admin)
must be composed from existing primitives — no new visual language.

---

## 5. Data model (deltas over v1)

```
scans          + engine_versions jsonb, grade text, score int, correlated_findings jsonb
findings       new table: (id, scan_id, finding_key, engine, title, severity,
                 cwe, cvss_vector, evidence jsonb, remediation text, references jsonb,
                 first_seen_at, last_seen_at)
monitors       new table: (id, user_id, url, cadence interval, slug text unique,
                 alert_rules jsonb, last_run_at, next_run_at, status)
monitor_runs   FK monitors, links to scans
alert_channels (id, user_id, kind, config jsonb, verified_at)
api_keys       (id, user_id, name, prefix, hash, scopes text[], last_used_at, revoked_at)
audit_log      (id, actor_id, action, target_type, target_id, reason, meta jsonb, at)
finding_overrides (kept) — add reason NOT NULL for team plans
```

All new `public` tables: `GRANT` + RLS + `has_role()` policies per
existing conventions. Roles table stays authoritative for admin/superadmin.

---

## 6. Architecture

- **Stack**: TanStack Start v1 on Cloudflare Workers (unchanged).
- **Server logic**: `createServerFn` for app-internal; server routes
  under `src/routes/api/public/*` for webhooks, cron, badge SVG, and
  versioned public API.
- **Backend**: Lovable Cloud (Supabase) — Postgres, Auth, RLS.
- **Scanner runtime**: engines live in `src/lib/engines/*.server.ts`.
  Runner in `src/lib/scan-runner.server.ts` orchestrates parallel
  execution with per-engine timeouts. Long tail work runs via
  `waitUntil` from the request handler. No child processes (Worker
  runtime forbids it).
- **AI**: Lovable AI Gateway (`google/gemini-3-flash-preview` default,
  fallback `anthropic/claude-haiku`). Prompts are versioned; outputs
  logged for eval.
- **Rate limiting**: sliding-window per-key + per-IP, backed by Postgres.
- **Queue**: `scans.status IN ('pending','running')` + `next_run_at` +
  advisory lock; cron endpoint pulls due monitors.
- **Observability**: structured server logs (`{level, scan_id, engine,
  ms}`), admin health page reads aggregates.

---

## 7. Security & compliance

- Never store customer session cookies in plaintext — encrypt with a
  KMS-held key; auto-expire after scan.
- Scans identify themselves via `User-Agent: VibeSafely/2.0 (+https://
  vibesafely.lovable.app/bot)` and honor `robots.txt`.
- Only scan targets the user proves ownership of (DNS TXT, meta tag, or
  well-known file) for authenticated / aggressive tiers.
- All admin actions logged to `audit_log` with actor + reason.
- Security memory doc (existing) governs scanner behavior + agent edits.
- No PII in trust pages or badges.

---

## 8. Performance targets

- Starter scan P50 < 12s, P95 < 22s.
- Deep scan P50 < 45s, P95 < 90s.
- Dashboard TTI < 1.5s on 4G (loader-based, no client-only fetch).
- Scan detail cold nav < 800ms with `ensureQueryData` + suspense.
- Cron endpoint processes 50 monitors / minute steady state.

---

## 9. Accessibility

- Every icon-only button has `aria-label`.
- Single `<main>` per route.
- `role="status"` + `aria-live="polite"` on scan progress + tool results.
- Focus-visible rings on all custom interactive elements.
- Skip-to-content link in `__root`.
- Sheet-based mobile nav (already shipped) keeps ESC + focus trap.

---

## 10. Rollout plan

| Phase | Scope | Exit criteria |
| --- | --- | --- |
| **M0 — Foundation** | Findings table, correlator, grade/score, new evidence tabs UI. Migrate v1 findings in place. | All v1 scans re-render on new detail page with no visual regression. |
| **M1 — Mature scanner** | Engines 1–5 + 9 + AI reviewer productionized. | Deep scan P95 < 90s on 20-URL sample. |
| **M2 — Continuous & alerts** | Monitors, cadence, Slack/Discord/webhook, digest emails. | 100 monitors running for 7 days with < 1% failure rate. |
| **M3 — Trust & sharing** | Badge builder, slug trust pages, signed shareable reports. | 10 pilot users embed the badge. |
| **M4 — BaaS + Auth engines** | Engines 6, 7, 8, authenticated crawl (opt-in). | Verified ownership flow live. |
| **M5 — API + integrations** | `/api/v1/*`, GitHub App, Vercel/Netlify hooks. | 3 external integrations calling the API in prod. |
| **M6 — Team plan** | Multi-seat, RBAC, white-label trust, SSO. | First paying team customer. |

---

## 11. Success metrics

- Activation: % of signups that run ≥ 1 deep scan within 24h. Target 60%.
- Retention: % of accounts with ≥ 1 monitor running after 30d. Target 35%.
- Trust: badge embeds per active account. Target 0.4 avg.
- Scan quality: false-positive override rate per finding_key < 8%.
- Revenue: Pro conversion from Starter within 30d. Target 12%.

---

## 12. Open questions

1. Do we ship authenticated crawl in v2.0 or hold for v2.1? (Legal + abuse risk.)
2. Which AI provider is the default reviewer — Gemini 3 Flash vs Claude Haiku — after eval?
3. Do we offer a self-hosted scanner region for Business, or defer to v3?
4. Should the badge grade auto-degrade if the monitor hasn't run in > 48h? (Suggested: yes, show "stale".)

---

*This PRD supersedes the ad-hoc feature list in `README.md` and the
iteration plan in `.lovable/plan.md`. Both remain useful as
implementation notes; this doc is the source of truth for scope.*