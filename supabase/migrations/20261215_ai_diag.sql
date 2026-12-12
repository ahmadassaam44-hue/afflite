-- ============================================================================
-- 20261215 — أدوات تشخيص للذكاء الاصطناعي (إضافي فقط)
-- بتسمح بتجربة موديل معيّن ومشاهدة حالة طلب pg_net نفسه.
-- ============================================================================

-- بدء محاولة بموديل محدد (للتشخيص فقط)
create or replace function public.ai_chat_start_model(p_prompt text, p_max int, p_model text)
returns jsonb language plpgsql security definer as $fn$
declare b text; k text; req bigint; jid uuid; mm text;
begin
  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  if coalesce(k, '') = '' then
    return jsonb_build_object('error', 'مفتاح الذكاء الاصطناعي مش محفوظ');
  end if;
  b := coalesce(nullif(rtrim(coalesce(b, ''), '/'), ''), 'https://openrouter.ai/api/v1');
  mm := nullif(trim(coalesce(p_model, '')), '');
  if mm is null then return jsonb_build_object('error', 'model required'); end if;

  req := public.ai_post(
    b || '/chat/completions',
    jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k,
                       'HTTP-Referer', 'https://egytvpro.ct.ws', 'X-Title', 'Daily Store'),
    jsonb_build_object('model', mm,
                       'messages', jsonb_build_array(jsonb_build_object('role', 'user', 'content', p_prompt)),
                       'max_tokens', greatest(16, least(coalesce(p_max, 64), 800)),
                       'temperature', 0.3));
  insert into public.ai_jobs(prompt, max_tokens, models, mi, req_id)
  values (p_prompt, greatest(16, least(coalesce(p_max, 64), 800)), to_jsonb(array[mm]), 0, req)
  returning id into jid;
  return jsonb_build_object('id', jid, 'model', mm, 'req', req);
end $fn$;
grant execute on function public.ai_chat_start_model(text, int, text) to authenticated;

-- حالة طلب pg_net (هل اتبعت؟ هل رجع؟ إيه الخطأ؟)
create or replace function public.ai_net_state(p_req bigint)
returns jsonb language plpgsql security definer as $fn$
declare queued jsonb; resp jsonb; err text;
begin
  begin
    execute 'select to_jsonb(t) from (select id, method, url, created from net._http_request_queue where id = $1 limit 1) t'
      into queued using p_req;
  exception when others then queued := jsonb_build_object('note', 'queue table not readable'); end;
  begin
    execute 'select jsonb_build_object(''code'', status_code, ''len'', length(coalesce(content,'''')), ''head'', left(coalesce(content,''''), 300), ''at'', created) from net._http_response where id = $1 limit 1'
      into resp using p_req;
  exception when others then resp := jsonb_build_object('note', 'response table not readable'); end;
  return jsonb_build_object('req', p_req, 'queued', queued, 'response', resp);
end $fn$;
grant execute on function public.ai_net_state(bigint) to authenticated;

-- وجود pg_net نفسه
create or replace function public.ai_env()
returns jsonb language sql security definer as $fn$
  select jsonb_build_object(
    'pg_net', exists (select 1 from pg_extension where extname = 'pg_net'),
    'net_schema', exists (select 1 from pg_namespace where nspname = 'net'),
    'jobs', (select count(*) from public.ai_jobs),
    'base', (select value from public.app_settings where key = 'ai_base'),
    'model', (select value from public.app_settings where key = 'ai_model'),
    'has_key', coalesce((select value from public.app_settings where key = 'ai_key'), '') <> ''
  )
$fn$;
grant execute on function public.ai_env() to authenticated;
