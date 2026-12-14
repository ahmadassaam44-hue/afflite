select jsonb_build_object(
  'startdef_has_latest_first', position('gemini-flash-latest'', ''gemini-3.5-flash' in pg_get_functiondef('public.ai_chat_start(text,int)'::regprocedure)) > 0,
  'has_1_5s', position('1.5 seconds' in pg_get_functiondef('public.ai_chat_poll(uuid)'::regprocedure)) > 0,
  'has_8s', position('8 seconds' in pg_get_functiondef('public.ai_chat_poll(uuid)'::regprocedure)) > 0,
  'has_12s', position('12 seconds' in pg_get_functiondef('public.ai_chat_poll(uuid)'::regprocedure)) > 0,
  'last_job_models', (select models from public.ai_jobs order by created_at desc limit 1),
  'last_job_req', (select req_id from public.ai_jobs order by created_at desc limit 1),
  'resp_for_req', (select count(*) from net._http_response where id = (select req_id from public.ai_jobs order by created_at desc limit 1))
) as chk;
