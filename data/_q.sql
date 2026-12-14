select jsonb_agg(x) as r from (
  select r.id, r.status_code,
         coalesce(nullif(r.content::jsonb->'error'->>'message',''), left(r.content, 90)) as msg
    from net._http_response r order by r.id desc limit 10
) x;
