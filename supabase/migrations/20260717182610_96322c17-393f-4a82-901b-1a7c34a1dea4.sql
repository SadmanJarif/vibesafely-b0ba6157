DROP POLICY IF EXISTS "Anyone can submit contact form" ON public.contact_submissions;

CREATE POLICY "Anyone can submit contact form"
ON public.contact_submissions
FOR INSERT
TO anon, authenticated
WITH CHECK (
  status = 'new'
  AND (user_id IS NULL OR user_id = auth.uid())
  AND char_length(email) BETWEEN 3 AND 254
  AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  AND char_length(topic) BETWEEN 1 AND 80
  AND char_length(message) BETWEEN 1 AND 5000
  AND (user_agent IS NULL OR char_length(user_agent) <= 500)
);