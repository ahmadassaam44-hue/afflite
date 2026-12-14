create temp table if not exists tt(i int, st text, mdl text, txt text);
drop table if exists tt;
create temp table tt(i int, st text, mdl text, txt text);
insert into tt(i, st, mdl, txt)
select 0, 'start', s->>'model', left(coalesce(s->>'text',''), 80)
  from (select public.ai_chat_start('اكتب كلمة واحدة بس: عنب ' || floor(random()*999999)::text, 32) as s) q;
do $$
declare j uuid; i int; rr jsonb;
begin
  select id into j from public.ai_jobs order by created_at desc limit 1;
  for i in 1..12 loop
    perform pg_sleep(2);
    rr := public.ai_chat_poll(j);
    insert into tt values (i, rr->>'status', rr->>'model', left(coalesce(rr->>'text',''), 120));
    exit when rr->>'status' in ('done','error');
  end loop;
end $$;
select i, st, mdl, txt from tt order by i;
