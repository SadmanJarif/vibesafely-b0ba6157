# Admin Panel Rebuild — Implementation Plan

Rebuild `/admin` as a full control surface for user management, subscriptions, coupons, revenue analytics, and IP tracking. Reuses the `AuthShell` sidebar look so admin nav matches the dashboard. Admin entry point is only rendered inside the authenticated dashboard for users with the `admin`/`superadmin` role — nothing on the landing page changes.

## 1. Navigation & shell

- Extend `AuthShell` sidebar to conditionally append an **Admin** icon (shield) when the current user has `admin`/`superadmin`. Fetched once via `useAuth` + a lightweight `has_role` server fn (cached).
- Replace `src/routes/_authenticated/admin.tsx` layout: instead of the current top-tab layout, render a **secondary sidebar** (identical visual language to `AuthShell` — narrow icon rail) inside the admin route with sections:
  - Overview · Users · Scans · Subscriptions · Coupons · Revenue · IP / Security · Plans · Settings · Audit log
- The admin route stays gated by role check in `beforeLoad` (already exists).

## 2. Data model (new migrations)

New tables (all `public`, RLS enabled, admin-only policies via `has_role`, plus grants):

```text
ip_events            id, user_id, ip, country, region, city, ua, event_type
                     (login|signup|scan|purchase), created_at, meta jsonb
ip_blocks            id, ip (unique), reason, created_by, created_at, expires_at
scan_audit           id, user_id, scan_id, url, type, action (created|deleted),
                     ip, country, created_at
                     (populated via trigger on scans INSERT / DELETE so deleted
                      scans still count toward lifetime totals)
coupons              id, code (unique), description, discount_type
                     (percent|amount|free_plan|credits), discount_value,
                     applies_to_plan_slug (nullable), max_redemptions,
                     max_per_user, expires_at, assigned_user_id (nullable →
                     personalized), active, created_by, created_at
coupon_redemptions   id, coupon_id, user_id, redeemed_at, order_id, amount_cents
purchases            id, user_id, plan_slug, amount_cents, currency,
                     creem_order_id, coupon_id, status
                     (paid|refunded|failed), created_at, meta jsonb
                     (backfill from webhook events; going forward the Creem
                      webhook writes here)
admin_audit          id, admin_id, action, target_user_id, payload jsonb,
                     created_at
```

Triggers:
- `scans_audit_trg` on `scans` — writes to `scan_audit` on INSERT/DELETE.
- `auth_login_ip_trg` — populated from a lightweight client-side ping (server fn `logSession`) rather than a DB trigger; edge log for signups is added via `handle_new_user` extension.

Views for revenue:
- `admin_mrr_v` — sum of active recurring subscription prices grouped by month.
- `admin_arr_v` — MRR × 12.
- `admin_revenue_daily_v` — daily paid `purchases` totals.

## 3. Server functions (`src/lib/admin.functions.ts` extensions + new `admin-*.functions.ts`)

All guarded by `assertAdmin`.

- `getUserDetail({user_id})` — returns:
  - profile (email, name, created_at, banned, credits)
  - subscription (tier, status, period, cancel flag)
  - lifetime stats: total scans (from `scan_audit`), current scans, scans deleted, unique URLs scanned
  - purchases list + lifetime revenue
  - IP history (last 50) with geo
  - coupon redemptions
- `listUserScannedUrls({user_id})` — from `scan_audit` (includes deleted).
- `setUserTier({user_id, tier_slug, period_end?})` — admin override; writes `user_subscriptions` + `admin_audit` row.
- `blockIp({ip, reason, expires_at?})` / `unblockIp({ip})` / `listIpBlocks()`.
- `listIpEvents({filter})` — paginated feed with country/city.
- `createCoupon({...})` / `updateCoupon` / `deactivateCoupon` / `listCoupons` / `listCouponRedemptions`.
- `generateCouponCode()` — helper that returns a fresh unique slug.
- `revenueOverview()` — { mrr, arr, revenue_30d, revenue_ytd, new_subs_30d, churn_30d, arpu, ltv_estimate }.
- `revenueSeries({range})` — for chart.

IP geo lookup: call `https://ipapi.co/{ip}/json/` inside `logSession` server fn (no key, rate-limited; cache in `ip_events`). No new secret required.

## 4. Middleware — IP block enforcement

Add a request middleware in `src/start.ts` (`requestMiddleware`) that reads `x-forwarded-for`, checks `ip_blocks` (cached 60s in memory), and returns 403 when blocked. Applies to all server fns and app routes.

## 5. Coupon integration

- New `applyCoupon({code})` server fn for the checkout flow — validates active, not expired, under redemption caps, matches `assigned_user_id` when set, plan applicability.
- Billing checkout (`src/lib/billing.functions.ts`) accepts an optional coupon code, applies discount before creating the Creem checkout session, records `coupon_redemptions` on webhook success.
- Coupon types:
  - `percent` (e.g. 20% off)
  - `amount` (fixed cents off)
  - `free_plan` (grants tier for N days, no Creem charge — direct `setUserTier`)
  - `credits` (adds to `profiles.credits`)

## 6. Admin UI routes (all under `src/routes/_authenticated/admin.*`)

- `admin.index.tsx` — KPI grid: users, active subs, MRR, ARR, 30d revenue, scans today, blocked IPs. Small revenue sparkline.
- `admin.users.tsx` — search + table. Row click → `admin.users.$id.tsx`.
- `admin.users.$id.tsx` — full user detail page (tabs: Overview / Scans / Purchases / IPs / Coupons / Actions). Actions include: ban/unban, gift credits, **change plan** (dropdown of all `plans` + optional end-date), reset password, force-signout.
- `admin.subscriptions.tsx` — list of active subs with tier, MRR contribution, next renewal, cancel-at-period-end flag; inline tier change.
- `admin.coupons.tsx` — list + create dialog (all fields above, generate code button, per-user assignment picker). Row expand shows redemptions.
- `admin.revenue.tsx` — MRR/ARR headline, revenue-over-time chart (recharts), top plans, churn, ARPU, LTV estimate; export CSV.
- `admin.ips.tsx` — IP events feed with country flags + block/unblock buttons; separate "Blocked" tab.
- `admin.plans.tsx` — keep existing.
- `admin.settings.tsx` — keep existing.
- `admin.audit.tsx` — read-only feed of `admin_audit`.

## 7. Landing page

No changes. Confirmed: the current `src/routes/index.tsx` has no admin link. The admin entry lives only inside the authenticated sidebar (step 1), gated by role.

## 8. Rollout order

1. Migration for `ip_events`, `ip_blocks`, `scan_audit` + trigger, `coupons`, `coupon_redemptions`, `purchases`, `admin_audit`, revenue views. Grants + RLS.
2. Backfill `purchases` from existing Creem webhook history (best-effort; may be empty).
3. Server fns + IP block middleware + login IP logger.
4. Admin sidebar layout + conditional admin link in `AuthShell`.
5. Rebuild each admin page in the order: Users → User detail → Coupons → Revenue → IPs → Subscriptions → Audit.
6. Wire coupon into checkout.
7. Tests: RLS (non-admin denied), coupon redemption caps, IP block middleware, scan_audit trigger keeps count after delete.

## Technical notes

- **Geo lookup**: uses `ipapi.co` free tier server-side; results cached in `ip_events.meta`. If rate-limited, we fall back to storing raw IP only.
- **Deleted scan retention**: enforced at DB level via trigger, so admin lifetime totals survive user deletes without changing the existing user-facing delete UX.
- **RLS**: every new table uses `has_role(auth.uid(),'admin')` policies plus a `service_role` GRANT for edge/webhook writers.
- **Personalized coupons**: `assigned_user_id NOT NULL` + policy allowing that user to read their own coupon so it can be surfaced in their billing page.
- **MRR formula**: `SUM(billing_tiers.price_cents_month)` over `user_subscriptions WHERE status IN ('active','trialing') AND (cancel_at_period_end=false OR current_period_end>now())`. ARR = MRR × 12.
- **No landing page changes**; admin surface strictly inside `_authenticated`.
