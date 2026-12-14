select public.ai_chat_start('اكتب كلمة واحدة بس من غير أي شرح: برتقان', 32) as started;
select pg_sleep(6);
select public.ai_chat_poll((select id from public.ai_jobs order by created_at desc limit 1)) as p1;
select pg_sleep(8);
select public.ai_chat_poll((select id from public.ai_jobs order by created_at desc limit 1)) as p2;
select pg_sleep(10);
select public.ai_chat_poll((select id from public.ai_jobs order by created_at desc limit 1)) as p3;
