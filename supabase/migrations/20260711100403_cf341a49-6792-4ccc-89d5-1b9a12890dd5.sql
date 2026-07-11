
REVOKE ALL ON FUNCTION public.get_user_tier(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_tier(UUID) TO service_role;
REVOKE ALL ON FUNCTION public.consume_scan_quota(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_scan_quota(UUID) TO service_role;
