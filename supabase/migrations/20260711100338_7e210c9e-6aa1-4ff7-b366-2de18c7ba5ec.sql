
-- =========================================================================
-- billing_tiers: the catalog of subscription tiers
-- =========================================================================
CREATE TABLE public.billing_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  price_cents INTEGER NOT NULL DEFAULT 0,
  interval TEXT NOT NULL DEFAULT 'month' CHECK (interval IN ('month','year','free')),
  monthly_scans INTEGER NOT NULL DEFAULT 0,
  max_api_keys INTEGER NOT NULL DEFAULT 0,
  scheduled_scans BOOLEAN NOT NULL DEFAULT false,
  priority_queue BOOLEAN NOT NULL DEFAULT false,
  org_seats INTEGER NOT NULL DEFAULT 1,
  creem_product_id TEXT,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.billing_tiers TO anon, authenticated;
GRANT ALL ON public.billing_tiers TO service_role;

ALTER TABLE public.billing_tiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active tiers"
  ON public.billing_tiers FOR SELECT
  USING (active = true OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'superadmin'));

CREATE POLICY "Admins can manage tiers"
  ON public.billing_tiers FOR ALL
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'superadmin'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'superadmin'));

CREATE TRIGGER billing_tiers_updated_at
  BEFORE UPDATE ON public.billing_tiers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================================
-- user_subscriptions: per-user current subscription
-- =========================================================================
CREATE TABLE public.user_subscriptions (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tier_slug TEXT NOT NULL DEFAULT 'free' REFERENCES public.billing_tiers(slug),
  creem_customer_id TEXT,
  creem_subscription_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','trialing','past_due','canceled','paused')),
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  grace_used_this_period BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.user_subscriptions TO authenticated;
GRANT ALL ON public.user_subscriptions TO service_role;

ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own subscription"
  ON public.user_subscriptions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all subscriptions"
  ON public.user_subscriptions FOR SELECT
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'superadmin'));

CREATE TRIGGER user_subscriptions_updated_at
  BEFORE UPDATE ON public.user_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================================
-- usage_periods: rolling monthly usage counters
-- =========================================================================
CREATE TABLE public.usage_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  scans_used INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, period_start)
);

CREATE INDEX usage_periods_user_current_idx
  ON public.usage_periods(user_id, period_end DESC);

GRANT SELECT ON public.usage_periods TO authenticated;
GRANT ALL ON public.usage_periods TO service_role;

ALTER TABLE public.usage_periods ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own usage"
  ON public.usage_periods FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all usage"
  ON public.usage_periods FOR SELECT
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'superadmin'));

CREATE TRIGGER usage_periods_updated_at
  BEFORE UPDATE ON public.usage_periods
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================================
-- helper: get_user_tier — resolves the effective tier for a user
-- =========================================================================
CREATE OR REPLACE FUNCTION public.get_user_tier(_user_id UUID)
RETURNS public.billing_tiers
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tier public.billing_tiers;
  _slug TEXT;
BEGIN
  SELECT tier_slug INTO _slug
    FROM public.user_subscriptions
   WHERE user_id = _user_id
     AND status IN ('active','trialing')
     AND (current_period_end IS NULL OR current_period_end > now());

  IF _slug IS NULL THEN
    _slug := 'free';
  END IF;

  SELECT * INTO _tier FROM public.billing_tiers WHERE slug = _slug LIMIT 1;
  IF _tier.slug IS NULL THEN
    SELECT * INTO _tier FROM public.billing_tiers WHERE slug = 'free' LIMIT 1;
  END IF;

  RETURN _tier;
END;
$$;

-- =========================================================================
-- consume_scan_quota — atomic quota check + increment (hard block + 1 grace)
-- Returns jsonb { allowed, quota, used, remaining, grace_used, tier_slug }
-- =========================================================================
CREATE OR REPLACE FUNCTION public.consume_scan_quota(_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tier public.billing_tiers;
  _quota INTEGER;
  _period_start TIMESTAMPTZ;
  _period_end TIMESTAMPTZ;
  _used INTEGER;
  _sub public.user_subscriptions;
  _grace_used BOOLEAN := false;
  _allow_this BOOLEAN := false;
  _mark_grace BOOLEAN := false;
BEGIN
  _tier := public.get_user_tier(_user_id);
  _quota := COALESCE(_tier.monthly_scans, 0);

  SELECT * INTO _sub FROM public.user_subscriptions WHERE user_id = _user_id;

  IF _sub.current_period_start IS NOT NULL AND _sub.current_period_end IS NOT NULL
     AND _sub.current_period_end > now() THEN
    _period_start := _sub.current_period_start;
    _period_end := _sub.current_period_end;
    _grace_used := _sub.grace_used_this_period;
  ELSE
    -- Free tier / no active sub: use calendar-month window
    _period_start := date_trunc('month', now());
    _period_end := _period_start + interval '1 month';
    -- Track grace on the sub row when it exists
    _grace_used := COALESCE(_sub.grace_used_this_period, false);
  END IF;

  -- Ensure a usage row exists
  INSERT INTO public.usage_periods(user_id, period_start, period_end, scans_used)
    VALUES (_user_id, _period_start, _period_end, 0)
    ON CONFLICT (user_id, period_start) DO NOTHING;

  SELECT scans_used INTO _used
    FROM public.usage_periods
   WHERE user_id = _user_id AND period_start = _period_start
   FOR UPDATE;

  IF _used < _quota THEN
    _allow_this := true;
  ELSIF _used = _quota AND NOT _grace_used THEN
    _allow_this := true;
    _mark_grace := true;
  ELSE
    _allow_this := false;
  END IF;

  IF _allow_this THEN
    UPDATE public.usage_periods
       SET scans_used = scans_used + 1
     WHERE user_id = _user_id AND period_start = _period_start;
    _used := _used + 1;

    IF _mark_grace THEN
      INSERT INTO public.user_subscriptions(user_id, tier_slug, grace_used_this_period)
        VALUES (_user_id, COALESCE(_sub.tier_slug,'free'), true)
        ON CONFLICT (user_id) DO UPDATE SET grace_used_this_period = true;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'allowed', _allow_this,
    'quota', _quota,
    'used', _used,
    'remaining', GREATEST(_quota - _used, 0),
    'grace_used', _grace_used OR _mark_grace,
    'tier_slug', _tier.slug,
    'period_start', _period_start,
    'period_end', _period_end
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_scan_quota(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_scan_quota(UUID) TO service_role;

-- =========================================================================
-- Seed tiers
-- =========================================================================
INSERT INTO public.billing_tiers
  (slug, name, description, price_cents, interval, monthly_scans, max_api_keys, scheduled_scans, priority_queue, org_seats, features, sort_order)
VALUES
  ('free','Free','Get started. 5 scans per month.',0,'free',5,1,false,false,1,
    '["5 scans / month","1 API key","Public API access","Community support"]'::jsonb, 10),
  ('pro','Pro','For individual developers and small sites.',1900,'month',100,5,true,false,1,
    '["100 scans / month","5 API keys","Scheduled scans","Public API access","Email support"]'::jsonb, 20),
  ('team','Team','For teams and agencies.',9900,'month',1000,25,true,true,5,
    '["1,000 scans / month","25 API keys","Scheduled scans","Priority scan queue","5 org seats","Priority support"]'::jsonb, 30);
