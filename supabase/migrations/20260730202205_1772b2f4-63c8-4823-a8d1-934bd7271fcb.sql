CREATE TABLE public.scan_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  url text NOT NULL,
  host text NOT NULL,
  scan_type public.scan_type NOT NULL DEFAULT 'starter',
  frequency text NOT NULL DEFAULT 'weekly',
  enabled boolean NOT NULL DEFAULT true,
  next_run_at timestamptz NOT NULL DEFAULT now(),
  last_run_at timestamptz,
  last_scan_id uuid,
  last_risk_level text,
  last_score integer,
  last_grade text,
  last_critical integer NOT NULL DEFAULT 0,
  last_high integer NOT NULL DEFAULT 0,
  consecutive_failures integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT scan_schedules_frequency_chk CHECK (frequency IN ('daily','weekly','monthly')),
  CONSTRAINT scan_schedules_user_host_uniq UNIQUE (user_id, host)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.scan_schedules TO authenticated;
GRANT ALL ON public.scan_schedules TO service_role;

ALTER TABLE public.scan_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own schedules" ON public.scan_schedules
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
CREATE POLICY "Users create own schedules" ON public.scan_schedules
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own schedules" ON public.scan_schedules
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own schedules" ON public.scan_schedules
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX scan_schedules_due_idx ON public.scan_schedules (next_run_at) WHERE enabled;
CREATE INDEX scan_schedules_user_idx ON public.scan_schedules (user_id);

CREATE TRIGGER scan_schedules_set_updated_at
  BEFORE UPDATE ON public.scan_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();