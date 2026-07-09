ALTER TABLE public.scans
  ADD COLUMN IF NOT EXISTS grade text,
  ADD COLUMN IF NOT EXISTS score int,
  ADD COLUMN IF NOT EXISTS engine_versions jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS engines_failed jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS correlated_findings jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS progress jsonb NOT NULL DEFAULT '{}'::jsonb;