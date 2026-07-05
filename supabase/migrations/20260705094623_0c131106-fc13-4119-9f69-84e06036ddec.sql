
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS credits integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.credit_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  amount integer NOT NULL,
  note text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.credit_grants TO authenticated;
GRANT ALL ON public.credit_grants TO service_role;

ALTER TABLE public.credit_grants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "credit_grants_select_own" ON public.credit_grants
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "credit_grants_select_admin" ON public.credit_grants
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY "credit_grants_insert_admin" ON public.credit_grants
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS credit_grants_user_id_idx ON public.credit_grants(user_id, created_at DESC);
