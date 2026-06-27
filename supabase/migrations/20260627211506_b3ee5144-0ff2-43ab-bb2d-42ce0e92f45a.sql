-- finding_overrides: per-user dismissal state for a stable finding key on a host
CREATE TABLE public.finding_overrides (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  host TEXT NOT NULL,
  finding_key TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('ignored','false_positive','resolved')),
  reason TEXT,
  title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, host, finding_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.finding_overrides TO authenticated;
GRANT ALL ON public.finding_overrides TO service_role;

ALTER TABLE public.finding_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own overrides select" ON public.finding_overrides
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own overrides insert" ON public.finding_overrides
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own overrides update" ON public.finding_overrides
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own overrides delete" ON public.finding_overrides
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER trg_finding_overrides_updated
  BEFORE UPDATE ON public.finding_overrides
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_finding_overrides_user_host ON public.finding_overrides (user_id, host);

-- notification_settings: one row per user
CREATE TABLE public.notification_settings (
  user_id UUID NOT NULL PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  in_app_enabled BOOLEAN NOT NULL DEFAULT true,
  webhook_enabled BOOLEAN NOT NULL DEFAULT false,
  webhook_url TEXT,
  alert_severities TEXT[] NOT NULL DEFAULT ARRAY['critical','high'],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_settings TO authenticated;
GRANT ALL ON public.notification_settings TO service_role;

ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own notif settings" ON public.notification_settings
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER trg_notification_settings_updated
  BEFORE UPDATE ON public.notification_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- notifications: in-app inbox entries written by scan runner (service_role)
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  scan_id UUID REFERENCES public.scans ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  severity TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own notifications select" ON public.notifications
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own notifications update" ON public.notifications
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own notifications delete" ON public.notifications
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX idx_notifications_user_unread ON public.notifications (user_id, created_at DESC) WHERE read_at IS NULL;