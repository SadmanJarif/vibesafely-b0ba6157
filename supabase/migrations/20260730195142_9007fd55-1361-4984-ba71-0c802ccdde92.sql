CREATE TABLE public.roasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host text NOT NULL,
  url text NOT NULL,
  score integer NOT NULL,
  grade text NOT NULL CHECK (grade IN ('A','B','C','D','F')),
  verdict text NOT NULL,
  technical_fact text NOT NULL,
  findings_count integer NOT NULL DEFAULT 0,
  counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  categories jsonb NOT NULL DEFAULT '[]'::jsonb,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  is_public boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX roasts_public_created_idx ON public.roasts (is_public, created_at DESC);
CREATE INDEX roasts_host_idx ON public.roasts (host);
CREATE INDEX roasts_user_idx ON public.roasts (user_id);

GRANT SELECT ON public.roasts TO anon;
GRANT SELECT ON public.roasts TO authenticated;
GRANT ALL ON public.roasts TO service_role;

ALTER TABLE public.roasts ENABLE ROW LEVEL SECURITY;

-- Roasts are a public, deliberately shallow artifact: a grade, a one-line
-- verdict and a single technical fact. No finding detail is stored here.
CREATE POLICY "Anyone can read public roasts"
  ON public.roasts FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

CREATE POLICY "Owners can read their own roasts"
  ON public.roasts FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Owners can hide their own roasts"
  ON public.roasts FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins manage roasts"
  ON public.roasts FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));