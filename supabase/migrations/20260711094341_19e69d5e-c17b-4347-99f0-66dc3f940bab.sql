CREATE TABLE IF NOT EXISTS public.csp_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  document_uri TEXT,
  referrer TEXT,
  violated_directive TEXT,
  effective_directive TEXT,
  blocked_uri TEXT,
  source_file TEXT,
  line_number INTEGER,
  column_number INTEGER,
  script_sample TEXT,
  disposition TEXT,
  status_code INTEGER,
  user_agent TEXT,
  ip_hash TEXT
);

CREATE INDEX IF NOT EXISTS csp_reports_created_at_idx
  ON public.csp_reports (created_at DESC);

GRANT INSERT ON public.csp_reports TO anon;
GRANT INSERT ON public.csp_reports TO authenticated;
GRANT SELECT ON public.csp_reports TO authenticated;
GRANT ALL ON public.csp_reports TO service_role;

ALTER TABLE public.csp_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anyone_can_report_csp"
  ON public.csp_reports
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "admins_can_read_csp_reports"
  ON public.csp_reports
  FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));