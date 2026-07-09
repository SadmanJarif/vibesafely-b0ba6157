# VibeSafely v2 — Scanner depth + live scan UI

Two-phase upgrade. Preserve design tokens, RLS, `has_role`/`user_roles`, and auth flows. Compose existing primitives (`SectionLabel`, `StatusDot`, `SeverityPill`, `FindingCard`, `ScanHeader`, `ScanSummary`, `ScanMetrics`). No pricing changes.

---

## Phase 1 — Deeper, structured scanning

### 1.1 Engine contract (`src/lib/engines/types.ts`)

- `Engine = { name; version; run(target, ctx): Promise<EngineResult> }`
- `EngineResult = { engine; version; findings: Finding[]; duration_ms; error?: { reason; stack? } }`
- `Finding` required fields: `finding_key`, `title`, `severity`, `confidence`, `evidence: Evidence[]` (≥1), `engine`, `engine_version`, `first_seen_at`, `last_seen_at`. Optional: `cwe`, `cvss_vector`, `cvss_score`, `remediation`, `references[]`, `cluster_hint`.
- `Evidence` discriminated union: `http_response | header | bundle_match | dns | tls | baas_probe | reproduce_curl`.
- Validator `assertFinding()` in the runner drops malformed findings and pushes an `engine_failed`-style warning to logs — never surfaces bad data.

### 1.2 Engine modules (`src/lib/engines/*.server.ts`)

New files, each pure `(target, ctx) => Promise<EngineResult>`:

- `recon.server.ts` — DNS, cert chain, tech fingerprint.
- `transport.server.ts` — TLS version+cipher grade, HSTS parse (max-age ≥ 15768000, includeSubDomains, preload), OCSP stapling, cert expiry days, mixed content scan, HTTP→HTTPS redirect chain.
- `headers.server.ts` — Full CSP parser (source-lists, `unsafe-inline`/`unsafe-eval`, `strict-dynamic`, nonces, `frame-ancestors` vs `X-Frame-Options`), Permissions-Policy, Referrer-Policy, COOP/COEP/CORP, per-cookie flag audit, CORS wildcard + credentialed.
- `surface-crawl.server.ts` — Sitemap + depth-2 crawl (100 URL cap, robots-aware); feeds bundles to later engines via `ctx.artifacts`.
- `secrets.server.ts` — Probe `/.env`, `/.git/config`, `/.git/HEAD`, `/.DS_Store`, `/backup.zip`; sourcemap detection; regex sweep JS bundles for Stripe live, AWS AKIA, GCP SA JSON, Supabase service-role, OpenAI, Anthropic, Twilio, SendGrid, GitHub PAT. Evidence records file path + truncated match.
- `baas.server.ts` — Detect Supabase from bundle; behind opt-in flag probe `select *` on discovered `public.*` tables; enumerate public storage buckets.
- `auth-surface.server.ts` — Sign-in route detection, OAuth `redirect_uri` open-redirect probe, `Set-Cookie` audit on auth endpoints, JWT `alg=none` acceptance test.
- `client-hygiene.server.ts` — SRI, sourcemap exposure, debug flags. (existing content moved here)
- `ai-reviewer.server.ts` — Optional; only runs on assembled evidence, produces `remediation` + fix prompts.

### 1.3 Runner (`src/lib/scan-runner.server.ts` rewrite)

- Parallel `Promise.allSettled` over enabled engines with per-engine budget (Starter 3s, Deep 12s) + 1 retry on `TimeoutError`/network.
- On engine failure: record `{ engine, reason, ms }` in `engines_failed[]`, continue.
- Structured logs `{ level, scan_id, engine, ms }` via a thin `log()` helper.
- Correlator step (`src/lib/scan/correlator.ts`): clusters findings by `cluster_hint` and by fixed rules (e.g. "no HSTS" + "insecure cookie" → `transport-policy` cluster).
- Scorer (`src/lib/scan/scorer.ts`): 0–100 posture score = weighted `severity × exploitability × exposure × confidence`; grade `A–F` from bands.
- Persists `scans.results = { summary: ScanSummary, findings: Finding[], clusters: Cluster[] }` and top-level `scans.grade`, `scans.score`, `scans.engine_versions`, `scans.engines_failed`, `scans.correlated_findings`.

### 1.4 Schema changes (single migration)

```text
ALTER TABLE public.scans
  ADD COLUMN grade text,
  ADD COLUMN score int,
  ADD COLUMN engine_versions jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN engines_failed jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN correlated_findings jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN progress jsonb NOT NULL DEFAULT '{}'::jsonb;
```

- `progress`: `{ engines: [{ name, status: queued|running|done|failed, started_at, ended_at, findings_count }], updated_at }`. Runner updates this row as engines transition — enables live UI without extra tables.
- No new tables in Phase 1. Existing RLS + GRANTs cover new columns.

### 1.5 Server-fn deltas

- `getScan` unchanged shape but now returns typed `ScanSummary`.
- New `getScanProgress({ id })` — thin read of `progress` for polling.
- Backward-compat: old scans (no `progress`) render as "legacy" and skip live view.

**STOP after 1.5 and summarize schema for the user before Phase 2.**

---

## Phase 2 — Live staged scan UI

### 2.1 Live pipeline view (`src/components/scans/LivePipeline.tsx`)

- Replaces current `LiveProgress` on `/scans/$id`.
- One row per engine: `StatusDot` (queued/running/done/failed), name via `SectionLabel`, live elapsed `mm:ss`, streaming findings count, failure reason on hover.
- Polls `getScanProgress` at 1s cadence while `status = running`; stops on terminal.
- `role="status"` + `aria-live="polite"` on the container.

### 2.2 Result header (`src/components/scans/GradeHeader.tsx`)

- Grade badge (A–F) reusing `ScanHeader` typography.
- Posture score dial (SVG, semantic tokens only).
- Severity count chips using `SeverityPill` (critical/high/medium/low).
- "N engines failed — partial results" banner when `engines_failed.length > 0`.

### 2.3 Findings layout (`src/components/scans/ClusteredFindings.tsx`)

- Group by cluster, sort clusters by max severity, then findings by severity then confidence.
- Each `FindingCard` extended (composition, not rewrite):
  - Confidence tag next to `SeverityPill`.
  - Tabbed evidence: Response / Headers / Bundle / Reproduce (curl) / References.
  - Fix-prompt tabs: Lovable / Cursor / Bolt / plain — one-click copy, guessed file path.
  - Override actions: ignore / false-positive / resolved (writes to existing `finding_overrides`).

### 2.4 States & polish

- Empty (no findings → "clean" state), error (scan failed), partial (some engines failed).
- Keyboard: focus-visible rings from existing tokens, ESC closes any panel.
- Every icon-only button gets `aria-label`.
- Route loader uses `ensureQueryData` for TTI; polling starts after mount.

### 2.5 Tests

- Vitest: correlator clusters, scorer bands, `assertFinding` rejects malformed.
- Playwright smoke: run a Deep scan against a local fixture URL, assert ≥3 engine rows transition queued→running→done, grade renders, one clustered finding shows evidence tabs and copyable Lovable prompt.

---

## Files touched

**New:** `src/lib/engines/{types,recon,transport,headers,surface-crawl,secrets,baas,auth-surface,client-hygiene,ai-reviewer}.server.ts`, `src/lib/scan/{correlator,scorer,logger}.ts`, `src/components/scans/{LivePipeline,GradeHeader,ClusteredFindings,EvidenceTabs,FixPromptTabs,ScoreDial}.tsx`, migration file, Playwright spec.

**Edited:** `src/lib/scan-runner.server.ts` (rewrite), `src/lib/scans.functions.ts` (add `getScanProgress`), `src/components/scans/FindingCard.tsx` (compose new tabs), `src/routes/_authenticated/scans.$id.tsx` (mount new components).

**Untouched:** design tokens, `styles.css`, auth flow, pricing, `user_roles`, RLS policies, integration-managed files.

---

## Non-goals for this iteration

- No GitHub App, no `/api/v1/*` public API, no monitors/alerts UI, no trust badge builder — those stay in the PRD backlog.
- No new fonts, no color literals, no react-router-dom.
