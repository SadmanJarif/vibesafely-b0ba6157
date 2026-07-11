DROP POLICY IF EXISTS "anyone_can_report_csp" ON public.csp_reports;
REVOKE INSERT ON public.csp_reports FROM anon;