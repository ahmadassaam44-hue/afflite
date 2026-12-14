drop table if exists tt;
create temp table tt(i int, st text, mdl text, note text, txt text);
insert into tt(i, st, mdl, note, txt)
select 0, 'start', s->>'model', '', left(coalesce(s->>'text',''), 60)
  from (select public.ai_chat_start('قول كلمة واحدة بس: فراولة ' || floor(random()*9999999)::text, 32) as s) q;
do $$
declare j uuid; i int; rr jsonb;
begin
  select id into j from public.ai_jobs order by created_at desc limit 1;
  for i in 1..25 loop
    perform pg_sleep(2);
    rr := public.ai_chat_poll(j);
    insert into tt values (i, rr->>'status', rr->>'model',
                           left(coalesce(rr->>'note', rr->>'timeout_prev',''), 60),
                           left(coalesce(rr->>'text',''), 120));
    exit when rr->>'status' in ('done','error');
  end loop;
end $$;
select i, st, mdl, note, txt from tt where st <> 'pending' or i in (1,5,10,15,20) order by i;
