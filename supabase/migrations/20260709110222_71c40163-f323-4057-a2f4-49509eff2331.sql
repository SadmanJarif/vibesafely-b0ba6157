CREATE POLICY "scans_delete_own" ON public.scans
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);