## Milestone 4 — Live Multi-Engine Scan Pipeline

Delivered in three stages that match the brief. Choices already made:
polling (keep current 1.5s cache invalidation, no SSE), full parallel
orchestrator, refactor existing components, auto-detect IDE from UA/referer.

---

### Stage 1 — Parallel Orchestrator

**Extract 11 engine functions.** `src/lib/scanner.server.ts` is one big
sequential file. We split it into `src/lib/engines/*.server.ts`, one per
engine id (`recon`, `transport`, `headers`, `secrets`, `client-hygiene`,
`surface-crawl`, `baas`, `auth-surface`, `api`, `ai-ide`, `ai-reviewer`).
Each exports:

```ts
export const engine = {
  id: "transport" as const,
  version: "2.1.0",
  timeoutMs: 20_000,          // ai-reviewer: 15_000, secrets: 20_000
  dependsOn: ["recon"] as const,
  run: async (ctx: EngineCtx): Promise<Finding[]> => { ... },
};
```

Shared setup that all engines need (fetched host record, robots/security.txt,
initial homepage bytes) lives on `EngineCtx` and is produced by the `recon`
engine — every other engine depends on `recon`.

**New orchestrator** in `src/lib/scan-runner.server.ts`:

```text
1. Insert scans row (status=running), seed progress.engines[] = queued.
2. Run recon (blocking). Persist recon result into ctx.
3. Promise.allSettled(otherEngines.map(e =>
     withTimeout(e.run(ctx), e.timeoutMs)
       .then(findings => onEngineDone(e, findings))
       .catch(err  => onEngineFail(e, err))))
4. When each engine settles, atomically:
     - update progress.engines[i].{status,started_at,ended_at,findings_count,error}
     - merge its findings into results.findings_v2
     - recompute counts + provisional score
     - UPDATE scans SET progress=..., results=..., score=..., grade=...
5. After allSettled: finalise status=complete, run ai-reviewer over top-N
   findings, write final results, correlated_findings, engine_versions.
```

Failure classification: `withTimeout` rejection → `error: "Timeout"`; fetch
403/406 with WAF signature → `"WAF Blocked"`; DNS/socket error → `"Network"`;
otherwise `err.message` truncated to 200 chars. Never throws upward — one
engine's failure never aborts the scan.

**Streaming to the browser.** Kept as polling: `useQuery(getScan)` at 1.5s
plus the existing Supabase Realtime subscription in `LivePipeline`. Because
each engine writes its own findings into `results.findings_v2` as it
settles, the frontend sees findings appear engine-by-engine (~every 2–8s
during a scan) — enough granularity for the "pop-in" feed. No new
transport, no new endpoints.

---

### Stage 2 — Live Two-Column Scan UI

Rebuild `src/routes/_authenticated/scans.$id.tsx` layout only; keep
existing sub-components and refit them.

```text
┌────────────────────────────────────────────────────────────────┐
│  ScanHeader (host, status, actions, partial-results banner)    │
├──────────────────────────┬─────────────────────────────────────┤
│ LEFT RAIL (360px)        │ RIGHT FEED (1fr)                    │
│                          │                                     │
│  LiveScoreSummary        │  ┌ counters ─────────────────────┐ │
│  (Score/Grade/Findings/  │  │ CRIT 3   HIGH 7   MED 12       │ │
│   Elapsed)               │  └───────────────────────────────┘ │
│                          │                                     │
│  LivePipeline            │  LiveFindingsFeed (new)             │
│  ─ recon      ✓ 0.4s  2  │  ┌───────────────────────────────┐ │
│  ─ transport  ● 1.2s  0  │  │ [critical] Exposed .env       │ │
│  ─ headers    ● 0.8s  3  │  │ HTTP · 200 · vuln.test/.env   │ │
│  ─ secrets    ⚠ WAF   1  │  └───────────────────────────────┘ │
│  ─ …                     │  (framer-motion AnimatePresence,   │
│                          │   layout+opacity+y transitions,    │
│                          │   role=status aria-live=polite)    │
│                          │                                     │
│                          │  When complete → ReportDrawer opens │
└──────────────────────────┴─────────────────────────────────────┘
```

Changes:

1. `LivePipeline` — already renders per-engine rows. Add: pulsing ring on
   `running` (Tailwind `animate-pulse` + `ring-2 ring-primary/40`), keep
   per-engine `mm:ss` timer, tick the shared `now` ref only while any row
   is `running` (avoid re-render storms when idle).
2. `LiveFindingsFeed` — **new** component `src/components/scans/LiveFindingsFeed.tsx`.
   - Input: `Finding[]` from the current scan row.
   - Sorts by `severity` desc then `first_seen_at` desc.
   - Renders `motion.li` inside `AnimatePresence`, `initial={{opacity:0,y:8}}`
     `animate={{opacity:1,y:0}}`, keyed by `finding_key`.
   - Top `role="status" aria-live="polite"` region with the three counters
     using `useDeferredValue` to keep the pop-in smooth at 100+ findings.
   - Virtualises with `@tanstack/react-virtual` (already a dep) once the
     list crosses 60 items so the DOM stays cheap.
   - Clicking a card selects it → opens `ReportDrawer` scrolled to that
     finding, so the evidence viewer is one component.
3. `ScanHeader` — inline partial-results banner when
   `engines_failed.length > 0`: "Partial results — N engines failed
   (Timeout · WAF Blocked). Grade shown for completed engines." No layout
   shift, uses `bg-destructive/10 text-destructive` tokens.

All colors go through `bg-primary`, `bg-success`, `bg-destructive`,
`text-muted-foreground`, `border-border`. No hex, no `text-white`.

---

### Stage 3 — Evidence-Rich Finding Card

`FindingCard` already renders `EvidenceTabs` and reads `fix_prompt`. Two
gaps to close.

**Real evidence capture.** Per-engine `run()` returns findings with
populated `evidence: Evidence[]`. Each engine captures what it already
fetches:

| Engine | New evidence kind(s) it produces |
|---|---|
| `headers` | `header` (missing flag + full response headers snapshot), `reproduce_curl` |
| `transport` | `tls`, `reproduce_curl` |
| `secrets` | `http_response` with 200-char excerpt around match + `mask` offsets, `bundle_match`, `reproduce_curl` |
| `surface-crawl` | `http_response` (status + trimmed body) |
| `baas` | `baas_probe` (probe URL, status, JSON excerpt) |
| `api`, `auth-surface` | `http_response`, `reproduce_curl` |
| `client-hygiene` | `bundle_match`, `header` |
| `recon`, `ai-ide` | `dns`, `header` fingerprints |

`EvidenceTabs` already handles all seven kinds — the change is filling the
data, not the renderer. Response-body evidence adds a `highlight: {start,end}`
range so the tab can wrap the secret in `<mark class="bg-destructive/20">`.

**IDE-aware fix prompt.** Two-step:

1. `ai-reviewer` engine changes its Lovable AI call to request structured
   JSON output `{lovable, cursor, bolt}` (three short prompts, same
   underlying advice, tailored preamble per IDE). Falls back to the same
   string in all three slots when parsing fails.
2. New server fn `detectPreferredIde` reads `getRequestHeader("user-agent")`
   + `getRequestHeader("referer")`:
   - referer contains `lovable.dev|lovable.app` → `lovable`
   - UA contains `Cursor/` → `cursor`
   - UA/referer contains `stackblitz|bolt.new` → `bolt`
   - default: `lovable`
   Called once from the scan detail loader; result flows into `FindingCard`
   props. Card renders three tabs but pre-selects the detected one; also
   remembers the user's manual switch via `localStorage`.

Copy buttons use the existing `Copy` icon pattern from `BadgeBuilder`
(clipboard + "copied" state + toast).

---

### Definition of Done checklist

- Engines run in parallel post-recon; opening a fresh scan shows 10 rows
  transition to `running` within one poll.
- Findings appear engine-by-engine, animated in, with live counters. Feed
  handles 100+ items via `@tanstack/react-virtual`.
- Any engine timeout / WAF / network error leaves that row `failed` with
  a reason; scan continues; ScanHeader shows the partial-results banner;
  grade + other findings remain interactive.
- Every color is a semantic token. Grep guard: `rg "text-white|bg-\[#" src`
  returns nothing in touched files.

---

### Technical notes

- The `runEngine` helper is a small file `src/lib/engines/dispatch.server.ts`
  — timeout wrapper + failure classification + progress writer. No shared
  helpers live inside `.functions.ts` (would break TSS server-fn splitting).
- Migration required for one new column: `scans.captured_evidence jsonb`
  (nullable) to hold engine-captured raw bytes without bloating `results`.
  Table stays under 1 MB per row in practice — snippets are capped at
  512 bytes per finding.
- Backwards compatibility: existing scans keep working. Old
  `results.findings` array is still written; the UI reads
  `findings_v2` first and falls back.
- No new secrets, no new deps (framer-motion + react-virtual + lucide
  already in the tree).
- Tests: extend `tests/scanner.test.ts` fixtures to assert (a) engines run
  concurrently (three engines return within a tighter total wall clock
  than their sum), (b) a forced-timeout engine yields
  `progress.engines[x].status === "failed"` with `error: "Timeout"` while
  other engines still complete, (c) `findings_v2` is written incrementally
  (row seen with 1 finding, then N findings within the same test run).
