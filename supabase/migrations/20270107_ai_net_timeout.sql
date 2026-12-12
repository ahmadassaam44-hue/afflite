-- ============================================================================
-- 20270107_ai_net_timeout.sql
-- مشكلة: pg_net بيسيب الرد فاضي (status_code = null) لما المزوّد ياخد أكتر من 5 ثواني
--         (ده الوقت الافتراضي لـ http_post) — فالمساعد كان بيعلّق ويرجع لردود جاهزة.
-- الحل: _ai_post_to بتحدد مهلة 45 ثانية، و_ai_fire بقت تستخدمها.
-- آمن: دوال جديدة/محوّلة بس
-- ============================================================================

create or replace function public._ai_post_to(p_url text, p_headers jsonb, p_body jsonb, p_timeout int default 45000)
returns bigint language plpgsql security definer as $fn$
declare req bigint; sch text;
begin
  foreach sch in array array['net', ''] loop
    begin
      if sch = '' then
        execute 'select http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := $4)'
          into req using p_url, p_headers, p_body, p_timeout;
      else
        execute format('select %I.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := $4)', sch)
          into req using p_url, p_headers, p_body, p_timeout;
      end if;
      exit;
    exception when others then
      begin
        if sch = '' then
          execute 'select http_post(url := $1, headers := $2, body := $3)'
            into req using p_url, p_headers, p_body;
        else
          execute format('select %I.http_post(url := $1, headers := $2, body := $3)', sch)
            into req using p_url, p_headers, p_body;
        end if;
        exit;
      exception when others then req := null;
      end;
    end;
  end loop;
  return req;
end $fn$;
revoke all on function public._ai_post_to(text, jsonb, jsonb, int) from anon, authenticated;

create or replace function public._ai_fire(p_prompt text, p_model text, p_max int)
returns bigint language plpgsql security definer set search_path = public as $fn$
declare b text; k text; n int; url text; hdrs jsonb; body jsonb; goog boolean;
begin
  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  k := coalesce(k, '');
  goog := public._ai_google();
  b := coalesce(nullif(rtrim(coalesce(b, ''), '/'), ''), 'https://openrouter.ai/api/v1');
  if goog then b := 'https://generativelanguage.googleapis.com'; end if;
  n := greatest(32, least(coalesce(p_max, 400), 1200));

  if goog then
    url := b || '/v1beta/models/' || p_model || ':generateContent';
    hdrs := jsonb_build_object('Content-Type', 'application/json', 'x-goog-api-key', k);
    body := jsonb_build_object(
      'contents', jsonb_build_array(jsonb_build_object('role', 'user',
                  'parts', jsonb_build_array(jsonb_build_object('text', p_prompt)))),
      'generationConfig', jsonb_build_object('maxOutputTokens', n, 'temperature', 0.4));
  else
    url := b || '/chat/completions';
    hdrs := jsonb_build_object('Content-Type', 'application/json',
                               'Authorization', 'Bearer ' || k,
                               'HTTP-Referer', 'https://egytvpro.ct.ws', 'X-Title', 'Lang Store');
    body := jsonb_build_object('model', p_model,
              'messages', jsonb_build_array(jsonb_build_object('role', 'user', 'content', p_prompt)),
              'max_tokens', n, 'temperature', 0.4);
  end if;

  return public._ai_post_to(url, hdrs, body, 45000);
end $fn$;
revoke all on function public._ai_fire(text, text, int) from anon, authenticated;
