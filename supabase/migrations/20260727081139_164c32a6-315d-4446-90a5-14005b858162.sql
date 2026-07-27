CREATE TABLE public.blocked_attempts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  host TEXT NOT NULL,
  url TEXT NOT NULL,
  reason TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'app',
  ip TEXT,
  user_agent TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT ON public.blocked_attempts TO authenticated;
GRANT ALL ON public.blocked_attempts TO service_role;

ALTER TABLE public.blocked_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins_can_read_blocked_attempts"
  ON public.blocked_attempts FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE INDEX blocked_attempts_created_at_idx ON public.blocked_attempts (created_at DESC);
CREATE INDEX blocked_attempts_user_id_idx ON public.blocked_attempts (user_id);