DROP POLICY IF EXISTS "anyone_can_subscribe" ON public.newsletter_subscribers;

CREATE POLICY "anyone_can_subscribe"
ON public.newsletter_subscribers
FOR INSERT
TO anon, authenticated
WITH CHECK (
  email IS NOT NULL
  AND length(email) BETWEEN 3 AND 254
  AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  AND (source IS NULL OR length(source) <= 64)
);