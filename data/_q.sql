select jsonb_agg(x) as r from (
  select r.id, r.status_code, left(replace(r.content, chr(10), ' '), 180) as c
    from net._http_response r where r.status_code is not null
   order by r.id desc limit 6
) x;
