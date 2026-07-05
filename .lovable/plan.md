## Goal

Ship a moderate-risk pass across auth, dashboard+scans, tools, and marketing/admin covering three areas in this priority order:

1. **Error handling** (correctness first — cheap, high impact)
2. **Performance** (measurable wins on the two hot routes)
3. **UI/UX + a11y polish** (visible improvements without a redesign)

Auth is already well-hardened from recent turns, so it's mostly left alone.

## Priority 1 — Error handling

- Add a shared `AsyncBoundary` (error + suspense) plus a root-level `ErrorBoundary` and a friendly `errorComponent` on every route with a loader (dashboard, scans.$id, admin.*, trust.$id, notifications, settings). Each shows a titled message, cause when safe, and a Retry that calls `router.invalidate()`.
- Wrap every `createServerFn` handler in the codebase with try/catch that maps known failures (Zod, PostgREST 401/403/404, network) to typed `{ code, message }` responses; unknown errors return a generic message and are logged server-side.
- Add Zod `inputValidator` to any server fn that's currently untyped.
- Tools pages (`tools.*`): standardize on a `useAsync` hook that surfaces `{ data, error, loading }` with friendly copy — replace ad-hoc `try/catch → toast` patterns. Add input Zod schemas per tool (URL, domain, email, hash input, JWT, etc.) with inline field errors.
- Public API routes (`api/public/*`): validate params with Zod, return JSON `{ error }` with correct status, never leak stack traces.
- Global `toast` helper `notifyError(err, fallback)` that recognizes `PostgrestError`, `Error`, and unknowns.

## Priority 2 — Performance

- **`_authenticated/scans.$id.tsx` (668 lines)**: split into subcomponents (already have ScanSummary/Metrics/Diagnostics), memoize derived data with `useMemo`, wrap heavy children in `React.memo`, move the loader to `ensureQueryData` + `useSuspenseQuery` so re-navigation is instant.
- **`dashboard.tsx`**: convert list rendering to virtualized list only if >100 rows (check first); at minimum add `useMemo` for filters/sorts and stable `key`s.
- **`index.tsx` (569 lines)** landing: lazy-load below-the-fold sections with `React.lazy` + `Suspense`; preload the LCP hero image via route `head().links`.
- **DB indexes**: check `scans` table for indexes on `(user_id, created_at desc)` and `(status)`; add via migration if missing. Run supabase--slow_queries first to confirm.
- **Query cache**: set `staleTime: 30_000` on scan detail and dashboard queries so tab-switching doesn't refetch.
- **Bundle**: verify no `export function Component` in route files (defeats code splitting) — fix any offenders.

## Priority 3 — UI/UX + accessibility

- **Responsive**: audit `Navbar` and every route header for the two-column grid pattern (`grid-cols-[minmax(0,1fr)_auto]` + `min-w-0` + `shrink-0` + `truncate`). Fix any that break under 375px.
- **A11y quick wins**:
  - `aria-label` on all icon-only buttons across tools + admin
  - Ensure single `<main>` per route
  - `h-dvh` in place of any `h-screen`
  - `role="status"` / `aria-live="polite"` on tool result panels
  - Focus-visible rings on custom interactive elements
  - Skip-to-content link in `__root`
- **Modernization (light, no redesign)**:
  - Consistent card elevation + spacing tokens across tools pages (they currently vary)
  - Empty states with an icon + one-line copy + primary action on dashboard, notifications, admin lists
  - Loading skeletons (not spinners) for dashboard rows and scan detail
- **SEO / head metadata**: verify every top-level route has a unique `title` + `description` in `head()`; add og tags where missing.

## Technical notes

- New files: `src/lib/errors.ts` (mapping + `notifyError`), `src/lib/useAsync.ts`, `src/components/AsyncBoundary.tsx`, `src/components/EmptyState.tsx`, `src/components/Skeletons.tsx`.
- Migrations only if `slow_queries` shows an index-missable pattern; otherwise skip to stay moderate.
- No visual redesign — same tokens, same fonts, same layout language.
- No behavior changes to auth (recent focus/retry work stays intact).

## Verification

- `bun run build` + typecheck must pass.
- Playwright: run the existing auth-focus specs to confirm no regression.
- Manually sanity-check dashboard, one scan detail, one tool page, and admin.users at 375px and 1280px viewports via Playwright screenshots.

## What I'm NOT doing

- No new features, no schema changes beyond optional perf indexes, no auth flow changes, no font/palette changes, no rewrite of `index.tsx` content.
