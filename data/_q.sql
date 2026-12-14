select jsonb_build_object(
 'job', (select jsonb_agg(x) from (select id, status, req_id, req2, hedge_mi, mi, models->>mi as model, tries, nothink from public.ai_jobs order by created_at desc limit 2) x),
 'queue', (select count(*) from net.http_request_queue),
 'resp_n', (select count(*) from net._http_response),
 'last_resp', (select max(id) from net._http_response),
 'recent_q', (select jsonb_agg(y) from (select id, method, left(url,70) as url from net.http_request_queue order by id desc limit 3) y)
) as d;
