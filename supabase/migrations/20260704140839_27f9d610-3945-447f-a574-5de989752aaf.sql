UPDATE public.scans
SET status = 'error',
    error = COALESCE(error, 'Scan runner terminated before completion. Please retry.'),
    finished_at = COALESCE(finished_at, now())
WHERE status IN ('pending', 'running')
  AND created_at < now() - interval '15 minutes';