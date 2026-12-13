DO $unschedule$
DECLARE
  v_job_id bigint;
BEGIN
  FOR v_job_id IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'poll-mtn-orders'
  LOOP
    PERFORM cron.unschedule(v_job_id);
  END LOOP;
END
$unschedule$;

SELECT cron.schedule(
  'poll-mtn-orders',
  '* * * * *',
  $job$
    SELECT net.http_post(
      url := 'https://mqnoycruffqfmwcrjnfs.supabase.co/functions/v1/poll-mtn-orders',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('triggered_at', now())
    );
  $job$
);
