
-- 1. Grandfather flag on subscriptions
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS legacy_free BOOLEAN NOT NULL DEFAULT false;

UPDATE public.user_subscriptions
   SET legacy_free = true
 WHERE tier_slug = 'free';

-- 2. Allow 'once' interval on billing_tiers
ALTER TABLE public.billing_tiers
  DROP CONSTRAINT IF EXISTS billing_tiers_interval_check;
ALTER TABLE public.billing_tiers
  ADD CONSTRAINT billing_tiers_interval_check
  CHECK (interval IN ('month','year','free','once'));

-- 3. Introduce paid Starter tier (Creem product id pasted later via /admin/plans)
INSERT INTO public.billing_tiers
  (slug, name, description, price_cents, interval, monthly_scans, sort_order, active)
VALUES
  ('starter', 'Starter Scan',
   'One-time $5 — Full report, Verify Fix, and Trust badge included.',
   500, 'once', 0, 5, true)
ON CONFLICT (slug) DO UPDATE
  SET price_cents = EXCLUDED.price_cents,
      interval    = EXCLUDED.interval,
      description = EXCLUDED.description,
      sort_order  = EXCLUDED.sort_order,
      active      = EXCLUDED.active;

-- 4. Public pricing card copy for /pricing
UPDATE public.plans
   SET price_cents = 500,
       interval    = 'once',
       name        = 'Starter Scan',
       description = 'One-time $5. A full security report with copy-paste fixes and Verify-Fix included. No subscription.',
       features    = '["Full site security report",
                       "Copy-paste fix prompts (Lovable, Cursor, Bolt)",
                       "Verify Fix — one-tap re-check per finding",
                       "Dual-pane fix sandbox",
                       "Public Trust badge you can embed"]'::jsonb
 WHERE slug = 'starter';
