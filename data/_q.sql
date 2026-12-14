-- Improved Supabase query runner (commit message must contain sb-query)
select jsonb_build_object(
  'ai_model', (select value from public.app_settings where key='ai_model'),
  'blocked', (select coalesce(jsonb_agg(model)::text,'[]') from public.ai_model_health),
  'last_jobs', (select jsonb_agg(x) from (
      select status, models ->> mi as model, left(coalesce(error,''), 60) as err
        from public.ai_jobs order by created_at desc limit 5) x)
) as chk;
