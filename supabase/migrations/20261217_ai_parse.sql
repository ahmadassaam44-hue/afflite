-- ============================================================================
-- 20261217 — إصلاح قراءة رد الموديل
-- السبب اللي اتكشف من التشخيص: OpenRouter بيرجع HTTP 200 وبمحاولة ناجحة،
-- لكن الموديل (reasoning) بيرجّع النص في message.reasoning أو content فاضي
-- لما max_tokens صغيرة. الكود القديم كان بيقرأ message.content بس → '' .
-- ============================================================================

-- استخراج النص من أي شكل رد
create or replace function public.ai_pick_text(p_body jsonb)
returns text language plpgsql immutable as $fn$
declare ch jsonb; msg jsonb; txt text; f text;
begin
  if p_body is null then return null; end if;
  if jsonb_typeof(p_body -> 'choices') <> 'array' then return null; end if;
  ch := p_body -> 'choices' -> 0;
  if ch is null then return null; end if;
  msg := ch -> 'message';

  if msg is not null then
    if jsonb_typeof(msg -> 'content') = 'array' then
      select string_agg(coalesce(part ->> 'text', ''), ' ')
        into txt from jsonb_array_elements(msg -> 'content') part;
    elsif jsonb_typeof(msg -> 'content') = 'string' then
      txt := msg ->> 'content';
    end if;
    if coalesce(trim(txt), '') = '' then
      txt := coalesce(msg ->> 'reasoning', msg ->> 'reasoning_content');
    end if;
  end if;

  if coalesce(trim(txt), '') = '' then
    txt := coalesce(ch ->> 'text', ch -> 'delta' ->> 'content');
  end if;

  f := ch ->> 'finish_reason';
  if coalesce(trim(txt), '') = '' and f = 'length' then
    return '⌛ الرد اتقطع قبل ما يكمّل (max_tokens صغيرة) — جرّب تاني';
  end if;

  return nullif(trim(coalesce(txt, '')), '');
end $fn$;
grant execute on function public.ai_pick_text(jsonb) to anon, authenticated;

create or replace function public.ai_chat_poll(p_id uuid)
returns jsonb language plpgsql security definer as $fn$
declare
  j public.ai_jobs%rowtype; b text; k text; r jsonb; code int; content text; body jsonb;
  txt text; err text; mm text; req bigint; next_mi int; models jsonb;
begin
  select * into j from public.ai_jobs where id = p_id;
  if not found then return jsonb_build_object('error', 'الطلب مش موجود'); end if;
  if j.status = 'done' then
    return jsonb_build_object('status', 'done', 'text', coalesce(j.answer, ''), 'model', j.models ->> j.mi);
  end if;
  if j.status = 'error' then
    return jsonb_build_object('status', 'error', 'text', coalesce(j.error, 'خطأ غير معروف'));
  end if;

  r := public.ai_resp(j.req_id);
  if r is null then
    if now() - j.created_at > interval '120 seconds' then
      update public.ai_jobs set status = 'error',
             error = coalesce(nullif(error, ''), 'الموديل ماردّش في الوقت المناسب'), done_at = now()
       where id = p_id;
      return jsonb_build_object('status', 'error', 'text', coalesce(j.error, 'الموديل ماردّش في الوقت المناسب — جرّب تاني'));
    end if;
    return jsonb_build_object('status', 'pending', 'model', j.models ->> j.mi, 'req', j.req_id,
                              'waited', extract(epoch from (now() - j.created_at))::int);
  end if;

  code := (r ->> 'code')::int;
  content := coalesce(r ->> 'content', '');
  txt := null; err := null;
  begin
    body := content::jsonb;
    txt := public.ai_pick_text(body);
    if txt is null then
      err := coalesce(body -> 'error' ->> 'message', body ->> 'message',
                      'رد فاضي من الموديل (HTTP ' || code ||
                      ' · finish=' || coalesce(body -> 'choices' -> 0 ->> 'finish_reason', '?') || ')');
    end if;
  exception when others then
    err := case when content = '' then 'مفيش رد من المزوّد (HTTP ' || code || ')'
                else 'رد غير مفهوم (HTTP ' || code || '): ' || left(content, 160) end;
  end;

  if txt is not null then
    update public.ai_jobs set status = 'done', answer = txt, done_at = now() where id = p_id;
    return jsonb_build_object('status', 'done', 'text', txt, 'model', j.models ->> j.mi,
                              'http', code, 'fallback', j.mi > 0);
  end if;

  models := j.models;
  next_mi := j.mi + 1;
  if next_mi < jsonb_array_length(models) then
    select value into b from public.app_settings where key = 'ai_base';
    select value into k from public.app_settings where key = 'ai_key';
    b := coalesce(nullif(rtrim(coalesce(b, ''), '/'), ''), 'https://openrouter.ai/api/v1');
    mm := models ->> next_mi;
    req := public.ai_post(
      b || '/chat/completions',
      jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k,
                         'HTTP-Referer', 'https://egytvpro.ct.ws', 'X-Title', 'Daily Store'),
      jsonb_build_object('model', mm,
                         'messages', jsonb_build_array(jsonb_build_object('role', 'user', 'content', j.prompt)),
                         'max_tokens', greatest(j.max_tokens, 300), 'temperature', 0.4));
    update public.ai_jobs
       set mi = next_mi, req_id = req, error = left(coalesce(err, ''), 300),
           status = 'pending', created_at = now()
     where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'req', req,
                              'note', left(coalesce(err, ''), 200));
  end if;

  update public.ai_jobs set status = 'error', error = left(coalesce(err, 'مفيش رد'), 400), done_at = now()
   where id = p_id;
  return jsonb_build_object('status', 'error', 'text', left(coalesce(err, 'مفيش رد'), 300));
end $fn$;
grant execute on function public.ai_chat_poll(uuid) to anon, authenticated;

-- أرضية أدنى للتوكنز (الموديلات Reasoning بتحتاج مساحة للتفكير)
create or replace function public.ai_chat_start(p_prompt text, p_max int default 400)
returns jsonb language plpgsql security definer as $fn$
declare
  b text; k text; m text; models jsonb := '[]'::jsonb; mm text; req bigint; jid uuid; n int; mx int;
  arr text[] := array[
    'meta/muse-ember-1.1:free',
    'google/gemma-4-26b-a4b-it:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
  ];
begin
  if length(coalesce(trim(p_prompt), '')) < 1 then
    return jsonb_build_object('error', 'السؤال فاضي');
  end if;
  select count(*) into n from public.ai_jobs where created_at > now() - interval '10 minutes';
  if n > 80 then
    return jsonb_build_object('error', 'الطلبات كتير دلوقتي — استنى دقيقة وجرّب تاني');
  end if;

  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_model';
  if coalesce(k, '') = '' then
    return jsonb_build_object('error', 'مفتاح الذكاء الاصطناعي مش محفوظ — الأدمن يحفظه من لوحة التحكم');
  end if;
  b := coalesce(nullif(rtrim(coalesce(b, ''), '/'), ''), 'https://openrouter.ai/api/v1');
  mx := greatest(300, least(coalesce(p_max, 400), 1500));

  m := nullif(trim(coalesce(m, '')), '');
  if m is not null then models := models || to_jsonb(m); end if;
  foreach mm in array arr loop
    if mm is not null and mm <> coalesce(m, '') then models := models || to_jsonb(mm); end if;
  end loop;

  mm := models ->> 0;
  req := public.ai_post(
    b || '/chat/completions',
    jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k,
                       'HTTP-Referer', 'https://egytvpro.ct.ws', 'X-Title', 'Daily Store'),
    jsonb_build_object('model', mm,
                       'messages', jsonb_build_array(jsonb_build_object('role', 'user', 'content', p_prompt)),
                       'max_tokens', mx, 'temperature', 0.4));

  insert into public.ai_jobs(prompt, max_tokens, models, mi, req_id)
  values (p_prompt, mx, models, 0, req)
  returning id into jid;

  return jsonb_build_object('id', jid, 'model', mm, 'req', req, 'max_tokens', mx);
end $fn$;
grant execute on function public.ai_chat_start(text, int) to anon, authenticated;

-- تشخيص أدمن: بيجرب الموديل المحفوظ + بدائل ويورّي نص الرد أو الخطأ
create or replace function public.ai_diag()
returns jsonb language plpgsql security definer as $fn$
declare
  me text; b text; k text; m text; st jsonb; res jsonb; i int; jid uuid;
  tries jsonb := '[]'::jsonb; mm text; ok_any boolean := false;
  arr text[] := array['meta/muse-ember-1.1:free', 'google/gemma-4-26b-a4b-it:free',
                      'meta-llama/llama-3.3-70b-instruct:free'];
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if auth.jwt() is not null and not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_model';
  if coalesce(k, '') = '' then
    return jsonb_build_object('ok', false, 'base', coalesce(b, ''), 'model', coalesce(m, ''),
                              'has_key', false, 'error', 'المفتاح مش محفوظ في قاعدة البيانات');
  end if;

  foreach mm in array arr loop
    st := public.ai_chat_start_model('اكتب كلمة واحدة: تمام', 300, mm);
    if st ? 'error' then
      tries := tries || jsonb_build_array(jsonb_build_object('model', mm, 'status', 'error',
                                                              'text', st ->> 'error'));
      continue;
    end if;
    jid := (st ->> 'id')::uuid;
    res := '{}'::jsonb;
    for i in 1 .. 45 loop
      perform pg_sleep(1);
      res := public.ai_chat_poll(jid);
      if (res ->> 'status') in ('done', 'error') then exit; end if;
    end loop;
    tries := tries || jsonb_build_array(jsonb_build_object(
      'model', mm, 'status', coalesce(res ->> 'status', 'timeout'),
      'text', left(coalesce(res ->> 'text', ''), 200),
      'net', public.ai_net_state((st ->> 'req')::bigint)));
    if (res ->> 'status') = 'done' then ok_any := true; exit; end if;
  end loop;

  return jsonb_build_object('ok', ok_any, 'base', coalesce(b, ''), 'model', coalesce(m, ''),
                            'has_key', true, 'key_tail', right(coalesce(k, ''), 4), 'tries', tries);
end $fn$;
grant execute on function public.ai_diag() to authenticated;

-- جسم الرد كامل (للأدمن فقط) عشان لو محتاجين نشوف شكل الـJSON
create or replace function public.ai_net_state(p_req bigint)
returns jsonb language plpgsql security definer as $fn$
declare resp jsonb;
begin
  if auth.jwt() is not null and not exists (
       select 1 from public.app_admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))) then
    raise exception 'not admin';
  end if;
  begin
    execute 'select jsonb_build_object(''code'', status_code, ''len'', length(coalesce(content,'''')),
             ''head'', left(coalesce(content,''''), 1200), ''at'', created)
             from net._http_response where id = $1 limit 1'
      into resp using p_req;
  exception when others then resp := jsonb_build_object('note', 'response table not readable'); end;
  return jsonb_build_object('req', p_req, 'response', resp);
end $fn$;
grant execute on function public.ai_net_state(bigint) to authenticated;
