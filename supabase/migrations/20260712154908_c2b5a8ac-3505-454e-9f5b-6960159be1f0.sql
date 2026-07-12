CREATE TABLE public.security_fix_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL,
  admin_email TEXT,
  finding_key TEXT NOT NULL,
  scanner_name TEXT,
  title TEXT,
  severity TEXT,
  action TEXT NOT NULL DEFAULT 'fixed',
  summary TEXT,
  changes JSONB NOT NULL DEFAULT '{}'::jsonb,
  scan_id UUID,
  host TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_security_fix_audit_created_at ON public.security_fix_audit (created_at DESC);
CREATE INDEX idx_security_fix_audit_admin ON public.security_fix_audit (admin_user_id);
CREATE INDEX idx_security_fix_audit_finding ON public.security_fix_audit (finding_key);

GRANT SELECT, INSERT ON public.security_fix_audit TO authenticated;
GRANT ALL ON public.security_fix_audit TO service_role;

ALTER TABLE public.security_fix_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins_can_view_audit"
  ON public.security_fix_audit
  FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "admins_can_insert_audit"
  ON public.security_fix_audit
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin(auth.uid()) AND admin_user_id = auth.uid());