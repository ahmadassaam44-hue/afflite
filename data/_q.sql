with j as (select * from public.ai_jobs order by created_at desc limit 1)
select jsonb_build_object(
  'job', (select id from j),
  'req_id', (select req_id from j),
  'req2', (select req2 from j),
  'hedge_mi', (select hedge_mi from j),
  'mi', (select mi from j),
  'status', (select status from j),
  'resp1_code', (select status_code from net._http_response where id = (select req_id from j)),
  'resp2_code', (select status_code from net._http_response where id = (select req2 from j)),
  'ai_resp1_null', (select public.ai_resp((select req_id from j)) is null),
  'ai_resp2_null', (select public.ai_resp((select req2 from j)) is null)
) as chk;
