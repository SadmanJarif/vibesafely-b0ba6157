
-- 1) scanner_presets
CREATE TABLE public.scanner_presets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  config JSONB NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Uniqueness: within a user's namespace, and within the shared/global namespace.
CREATE UNIQUE INDEX scanner_presets_user_name_uidx
  ON public.scanner_presets (user_id, name)
  WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX scanner_presets_shared_name_uidx
  ON public.scanner_presets (name)
  WHERE user_id IS NULL;
CREATE INDEX scanner_presets_user_idx ON public.scanner_presets (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.scanner_presets TO authenticated;
GRANT ALL ON public.scanner_presets TO service_role;

ALTER TABLE public.scanner_presets ENABLE ROW LEVEL SECURITY;

-- Read: own presets + shared (user_id IS NULL) presets.
CREATE POLICY "scanner_presets_read_own_or_shared"
  ON public.scanner_presets FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR user_id IS NULL);

-- Write: own presets only.
CREATE POLICY "scanner_presets_insert_own"
  ON public.scanner_presets FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "scanner_presets_update_own"
  ON public.scanner_presets FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "scanner_presets_delete_own"
  ON public.scanner_presets FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- Admin-managed shared presets (user_id IS NULL): admins can insert/update/delete.
CREATE POLICY "scanner_presets_admin_insert_shared"
  ON public.scanner_presets FOR INSERT
  TO authenticated
  WITH CHECK (user_id IS NULL AND public.is_admin(auth.uid()));
CREATE POLICY "scanner_presets_admin_update_shared"
  ON public.scanner_presets FOR UPDATE
  TO authenticated
  USING (user_id IS NULL AND public.is_admin(auth.uid()))
  WITH CHECK (user_id IS NULL AND public.is_admin(auth.uid()));
CREATE POLICY "scanner_presets_admin_delete_shared"
  ON public.scanner_presets FOR DELETE
  TO authenticated
  USING (user_id IS NULL AND public.is_admin(auth.uid()));

-- Ensure only one is_default per user (and one per shared namespace).
CREATE UNIQUE INDEX scanner_presets_user_default_uidx
  ON public.scanner_presets (user_id)
  WHERE is_default = true AND user_id IS NOT NULL;
CREATE UNIQUE INDEX scanner_presets_shared_default_uidx
  ON public.scanner_presets ((true))
  WHERE is_default = true AND user_id IS NULL;

CREATE TRIGGER scanner_presets_set_updated_at
  BEFORE UPDATE ON public.scanner_presets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2) scans.preset_id — remember which preset a scan was run with.
ALTER TABLE public.scans
  ADD COLUMN preset_id UUID REFERENCES public.scanner_presets(id) ON DELETE SET NULL;

CREATE INDEX scans_preset_id_idx ON public.scans (preset_id);
