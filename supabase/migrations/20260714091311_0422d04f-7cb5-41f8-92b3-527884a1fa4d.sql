
ALTER VIEW public.admin_mrr_v SET (security_invoker = on);
ALTER VIEW public.admin_revenue_daily_v SET (security_invoker = on);
REVOKE ALL ON FUNCTION public.scans_audit_trg_fn() FROM PUBLIC, anon, authenticated;
