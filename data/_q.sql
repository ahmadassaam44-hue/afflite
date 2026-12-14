select jsonb_build_object(
 'jobs', (select jsonb_agg(x) from (select id, status, models->>mi as model, left(coalesce(error,''),120) as err, created_at from public.ai_jobs order by created_at desc limit 3) x),
 'health', (select coalesce(jsonb_agg(h), '[]'::jsonb) from (select model, fails, blocked_until, left(coalesce(last_error,''),80) as e from public.ai_model_health) h),
 'resp', (select jsonb_agg(r) from (select id, status_code, left(content, 100) as c from net._http_response order by id desc limit 6) r)
) as diag;
