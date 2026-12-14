-- sb-query check
select jsonb_build_object(
  'ai_model', (select value from public.app_settings where key='ai_model'),
  'poll_17s', position('17 seconds' in pg_get_functiondef('public.ai_chat_poll(uuid)'::regprocedure)) > 0,
  'keep_hedge', position('coalesce(j.req2, j.req_id)' in pg_get_functiondef('public.ai_chat_poll(uuid)'::regprocedure)) > 0,
  'start_plain', position('_ai_fire_plain' in pg_get_functiondef('public.ai_chat_start(text,int)'::regprocedure)) > 0
) as chk;
