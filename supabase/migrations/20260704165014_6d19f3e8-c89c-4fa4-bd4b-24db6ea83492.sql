UPDATE public.scans
SET
  status = 'error',
  finished_at = now(),
  error = 'Scan was stuck before the fast-start runner update. Please run a new scan.',
  results = COALESCE(results, '{"summary":{"progress":"stuck scan cleaned up","probe_count":0}}'::jsonb)
WHERE status IN ('pending', 'running')
  AND created_at < now() - interval '10 minutes';