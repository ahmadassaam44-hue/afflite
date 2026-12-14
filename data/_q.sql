drop table if exists tt;
create temp table tt(i int, st text, mdl text, txt text);
insert into tt(i, st, mdl, txt)
select 0,'start', s->>'model', '' from (select public.ai_chat_start('عايز جملة إعلانية قصيرة لمنتج عطر', 120) as s) q;
do $$
declare j uuid; i int; rr jsonb;
begin
  select id into j from public.ai_jobs order by created_at desc limit 1;
  for i in 1..18 loop
    perform pg_sleep(2);
    rr := public.ai_chat_poll(j);
    insert into tt values (i, rr->>'status', rr->>'model', left(coalesce(rr->>'text',''), 160));
    exit when rr->>'status' in ('done','error');
  end loop;
end $$;
select i, st, mdl, txt from tt order by i;
