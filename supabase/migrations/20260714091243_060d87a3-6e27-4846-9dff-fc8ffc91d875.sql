
CREATE TABLE public.ip_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ip text NOT NULL,
  country text,
  region text,
  city text,
  ua text,
  event_type text NOT NULL CHECK (event_type IN ('login','signup','scan','purchase','session')),
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ip_events_user_idx ON public.ip_events(user_id, created_at DESC);
CREATE INDEX ip_events_ip_idx ON public.ip_events(ip, created_at DESC);
GRANT SELECT ON public.ip_events TO authenticated;
GRANT ALL ON public.ip_events TO service_role;
ALTER TABLE public.ip_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ip_events_admin_select" ON public.ip_events FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.ip_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip text NOT NULL UNIQUE,
  reason text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ip_blocks TO authenticated;
GRANT ALL ON public.ip_blocks TO service_role;
ALTER TABLE public.ip_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ip_blocks_admin_all" ON public.ip_blocks FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.scan_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  scan_id uuid,
  url text NOT NULL,
  type text NOT NULL,
  action text NOT NULL CHECK (action IN ('created','deleted')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scan_audit_user_idx ON public.scan_audit(user_id, created_at DESC);
GRANT SELECT ON public.scan_audit TO authenticated;
GRANT ALL ON public.scan_audit TO service_role;
ALTER TABLE public.scan_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scan_audit_admin_select" ON public.scan_audit FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.scans_audit_trg_fn()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.scan_audit(user_id, scan_id, url, type, action)
      VALUES (NEW.user_id, NEW.id, NEW.url, NEW.type::text, 'created');
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.scan_audit(user_id, scan_id, url, type, action)
      VALUES (OLD.user_id, OLD.id, OLD.url, OLD.type::text, 'deleted');
    RETURN OLD;
  END IF;
  RETURN NULL;
END; $$;

DROP TRIGGER IF EXISTS scans_audit_ins ON public.scans;
CREATE TRIGGER scans_audit_ins AFTER INSERT ON public.scans FOR EACH ROW EXECUTE FUNCTION public.scans_audit_trg_fn();
DROP TRIGGER IF EXISTS scans_audit_del ON public.scans;
CREATE TRIGGER scans_audit_del AFTER DELETE ON public.scans FOR EACH ROW EXECUTE FUNCTION public.scans_audit_trg_fn();

INSERT INTO public.scan_audit(user_id, scan_id, url, type, action, created_at)
SELECT user_id, id, url, type::text, 'created', created_at FROM public.scans;

CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('percent','amount','free_plan','credits')),
  discount_value integer NOT NULL DEFAULT 0,
  applies_to_plan_slug text,
  free_plan_days integer,
  max_redemptions integer,
  max_per_user integer NOT NULL DEFAULT 1,
  expires_at timestamptz,
  assigned_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coupons_assigned_idx ON public.coupons(assigned_user_id) WHERE assigned_user_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "coupons_admin_all" ON public.coupons FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "coupons_assignee_read" ON public.coupons FOR SELECT TO authenticated USING (assigned_user_id = auth.uid() AND active);
CREATE TRIGGER coupons_updated_at BEFORE UPDATE ON public.coupons FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id text,
  amount_cents integer NOT NULL DEFAULT 0,
  redeemed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coupon_redemptions_user_idx ON public.coupon_redemptions(user_id);
CREATE INDEX coupon_redemptions_coupon_idx ON public.coupon_redemptions(coupon_id);
GRANT SELECT ON public.coupon_redemptions TO authenticated;
GRANT ALL ON public.coupon_redemptions TO service_role;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "coupon_redemptions_admin_select" ON public.coupon_redemptions FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "coupon_redemptions_own_select" ON public.coupon_redemptions FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_slug text,
  amount_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'usd',
  creem_order_id text,
  coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','refunded','failed','pending')),
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX purchases_user_idx ON public.purchases(user_id, created_at DESC);
CREATE INDEX purchases_created_idx ON public.purchases(created_at DESC);
GRANT SELECT ON public.purchases TO authenticated;
GRANT ALL ON public.purchases TO service_role;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "purchases_admin_select" ON public.purchases FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "purchases_own_select" ON public.purchases FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_created_idx ON public.admin_audit(created_at DESC);
GRANT SELECT, INSERT ON public.admin_audit TO authenticated;
GRANT ALL ON public.admin_audit TO service_role;
ALTER TABLE public.admin_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin_audit_admin_select" ON public.admin_audit FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "admin_audit_admin_insert" ON public.admin_audit FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));

CREATE OR REPLACE VIEW public.admin_mrr_v AS
SELECT COALESCE(SUM(
  CASE WHEN bt.interval = 'month' THEN bt.price_cents
       WHEN bt.interval = 'year' THEN bt.price_cents / 12
       ELSE 0 END
), 0)::bigint AS mrr_cents,
COUNT(*)::bigint AS active_subs
FROM public.user_subscriptions us
JOIN public.billing_tiers bt ON bt.slug = us.tier_slug
WHERE us.status IN ('active','trialing')
  AND (us.current_period_end IS NULL OR us.current_period_end > now())
  AND bt.price_cents > 0;

CREATE OR REPLACE VIEW public.admin_revenue_daily_v AS
SELECT date_trunc('day', created_at)::date AS day,
       COALESCE(SUM(amount_cents), 0)::bigint AS revenue_cents,
       COUNT(*)::bigint AS orders
FROM public.purchases
WHERE status = 'paid'
GROUP BY 1
ORDER BY 1 DESC;

GRANT SELECT ON public.admin_mrr_v TO authenticated, service_role;
GRANT SELECT ON public.admin_revenue_daily_v TO authenticated, service_role;
