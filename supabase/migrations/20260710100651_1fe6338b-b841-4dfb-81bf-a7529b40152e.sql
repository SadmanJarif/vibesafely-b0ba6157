DROP POLICY IF EXISTS "trust_slugs_select_public" ON public.trust_slugs;
CREATE POLICY "trust_slugs_select_own" ON public.trust_slugs FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE SELECT ON public.trust_slugs FROM anon;