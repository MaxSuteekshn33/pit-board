-- Escalation, auto-close and interim-reply flags every 15 minutes.
-- Requires the pg_cron extension (Database -> Extensions in the Supabase dashboard).
create extension if not exists pg_cron;

select cron.schedule('pit-board-sla-jobs', '*/15 * * * *', $$select public.run_sla_jobs()$$);

-- Email delivery for notifications created by the database (escalations, auto-close)
-- is done by the app's /api/cron/dispatch route. To call it every 5 minutes from
-- Supabase, enable pg_net and run this once with your own URL and CRON_SECRET
-- (see README, "Scheduled jobs"):
--
-- create extension if not exists pg_net;
-- select cron.schedule('pit-board-email-dispatch', '*/5 * * * *', $$
--   select net.http_post(
--     url := 'https://YOUR-APP.vercel.app/api/cron/dispatch',
--     headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET')
--   )
-- $$);
