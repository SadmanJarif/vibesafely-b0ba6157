-- trust_slugs
CREATE TABLE IF NOT EXISTS public.trust_slugs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  host text NOT NULL,
  slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trust_slugs_slug_unique UNIQUE (slug),
  CONSTRAINT trust_slugs_user_host_unique UNIQUE (user_id, host),
  CONSTRAINT trust_slugs_slug_format CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])?$')
);

CREATE INDEX IF NOT EXISTS trust_slugs_user_id_idx ON public.trust_slugs (user_id);
CREATE INDEX IF NOT EXISTS trust_slugs_host_idx ON public.trust_slugs (host);

GRANT SELECT ON public.trust_slugs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trust_slugs TO authenticated;
GRANT ALL ON public.trust_slugs TO service_role;

ALTER TABLE public.trust_slugs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "trust_slugs_select_public"
  ON public.trust_slugs FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "trust_slugs_insert_own_pro"
  ON public.trust_slugs FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (public.has_role(auth.uid(), 'pro'::public.app_role) OR public.is_admin(auth.uid()))
  );

CREATE POLICY "trust_slugs_update_own"
  ON public.trust_slugs FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "trust_slugs_delete_own"
  ON public.trust_slugs FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE TRIGGER trust_slugs_set_updated_at
  BEFORE UPDATE ON public.trust_slugs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- scan_shares
CREATE TABLE IF NOT EXISTS public.scan_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  scan_id uuid NOT NULL REFERENCES public.scans(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS scan_shares_created_by_idx ON public.scan_shares (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS scan_shares_scan_id_idx ON public.scan_shares (scan_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.scan_shares TO authenticated;
GRANT ALL ON public.scan_shares TO service_role;

ALTER TABLE public.scan_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "scan_shares_select_own"
  ON public.scan_shares FOR SELECT
  TO authenticated
  USING (auth.uid() = created_by);

CREATE POLICY "scan_shares_insert_own"
  ON public.scan_shares FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = created_by
    AND EXISTS (
      SELECT 1 FROM public.scans s
      WHERE s.id = scan_id AND s.user_id = auth.uid()
    )
  );

CREATE POLICY "scan_shares_update_own"
  ON public.scan_shares FOR UPDATE
  TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "scan_shares_delete_own"
  ON public.scan_shares FOR DELETE
  TO authenticated
  USING (auth.uid() = created_by);