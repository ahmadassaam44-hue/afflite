-- ============================================================================
-- 20270105_ai_provider_google.sql
-- دعم مزوّدين مختلفين للمساعد: Google Gemini (generativelanguage) + OpenRouter/OpenAI
-- قبل كده الكود كان بيبعت صيغة OpenAI على رابط Gemini → كل الطلبات بتفشل
-- والمساعد بيرجع لردود جاهزة. هنا بقى:
--  * _ai_google()  — بنكتشف المزوّد من الـbase أو من شكل المفتاح (AIza… = جوجل)
--  * _ai_fire()    — يبني الرابط والهيدرز والجسم الصح لكل مزوّد
--  * ai_chat_start / ai_chat_poll — بيقرا الرد من الصيغتين (choices أو candidates)
-- آمن: create or replace بس، ونفس التوقيعات
-- ============================================================================

create or replace function public._ai_google()
returns boolean language sql stable security definer set search_path = public as $fn$
  select (coalesce((select value from public.app_settings where key = 'ai_base'), '') like '%googleapis%')
      or (coalesce((select value from public.app_settings where key = 'ai_key'), '') like 'AIza%')
$fn$;
grant execute on function public._ai_google() to authenticated;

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

  return public.ai_post(url, hdrs, body);
end $fn$;
revoke all on function public._ai_fire(text, text, int) from anon, authenticated;

-- ----------------------------- بدء محاولة -----------------------------
create or replace function public.ai_chat_start(p_prompt text, p_max int default 400)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  b text; k text; m text; mm text; req bigint; jid uuid; n int; goog boolean;
  models jsonb := '[]'::jsonb;
  arr_google text[] := array['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite',
                             'gemini-flash-latest', 'gemini-1.5-flash'];
  arr_open text[] := array['meta-llama/llama-3.3-70b-instruct:free',
                           'deepseek/deepseek-chat-v3-0324:free',
                           'google/gemini-2.0-flash-exp:free',
                           'qwen/qwen-2.5-72b-instruct:free',
                           'mistralai/mistral-small-3.2-24b-instruct:free'];
  mm2 text;
begin
  if length(coalesce(trim(p_prompt), '')) < 1 then
    return jsonb_build_object('error', 'السؤال فاضي');
  end if;

  select count(*) into n from public.ai_jobs where created_at > now() - interval '10 minutes';
  if n > 220 then
    return jsonb_build_object('error', 'الطلبات كتير دلوقتي — استنى دقيقة وجرّب تاني');
  end if;

  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_model';
  if coalesce(trim(k), '') = '' then
    return jsonb_build_object('error', 'مفتاح الذكاء الاصطناعي مش محفوظ — الأدمن يحفظه من لوحة التحكم');
  end if;

  goog := public._ai_google();

  /* الموديل المختار من الأدمن أولًا (لو مش فاضي) وبعده السلسلة البديلة */
  m := nullif(trim(coalesce(m, '')), '');
  if m is not null then models := models || to_jsonb(m); end if;
  if goog then
    foreach mm2 in array arr_google loop
      if mm2 <> coalesce(m, '') then models := models || to_jsonb(mm2); end if;
    end loop;
  else
    foreach mm2 in array arr_open loop
      if mm2 <> coalesce(m, '') then models := models || to_jsonb(mm2); end if;
    end loop;
  end if;

  mm := models ->> 0;
  req := public._ai_fire(p_prompt, mm, p_max);

  insert into public.ai_jobs(prompt, max_tokens, models, mi, req_id, status)
  values (p_prompt, greatest(32, least(coalesce(p_max, 400), 1200)), models, 0, req, 'pending')
  returning id into jid;

  return jsonb_build_object('id', jid, 'model', mm, 'req', req,
                            'provider', case when goog then 'google' else 'openai' end);
end $fn$;
grant execute on function public.ai_chat_start(text, int) to anon, authenticated;

-- ----------------------------- متابعة النتيجة -----------------------------
create or replace function public.ai_chat_poll(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  j public.ai_jobs%rowtype; r jsonb; code int; content text; body jsonb;
  txt text; err text; models jsonb; next_mi int; mm text; req bigint; part jsonb;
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
    if now() - j.created_at > interval '90 seconds' then
      update public.ai_jobs set status = 'error',
             error = coalesce(nullif(error, ''), 'الموديل ماردّش في الوقت المناسب'), done_at = now()
       where id = p_id;
      return jsonb_build_object('status', 'error', 'text', 'الموديل ماردّش في الوقت المناسب — جرّب تاني');
    end if;
    return jsonb_build_object('status', 'pending', 'model', j.models ->> j.mi);
  end if;

  code := (r ->> 'code')::int;
  content := coalesce(r ->> 'content', '');
  txt := null; err := null;
  begin
    body := content::jsonb;

    /* 1) صيغة OpenAI / OpenRouter */
    txt := body -> 'choices' -> 0 -> 'message' ->> 'content';

    /* 2) صيغة Google Gemini */
    if txt is null and jsonb_typeof(body -> 'candidates') = 'array' then
      txt := '';
      for part in select * from jsonb_array_elements(coalesce(body -> 'candidates' -> 0 -> 'content' -> 'parts', '[]'::jsonb)) loop
        if part ? 'text' then txt := txt || (part ->> 'text'); end if;
      end loop;
      if trim(txt) = '' then
        txt := null;
        err := coalesce(body -> 'candidates' -> 0 -> 'finishReason',
                        body -> 'promptFeedback' ->> 'blockReason');
        if err is not null then err := 'المزوّد رفض الرد (' || err || ')'; end if;
      end if;
    end if;

    if txt is null or trim(coalesce(txt, '')) = '' then
      err := coalesce(err,
                      body -> 'error' ->> 'message',
                      body ->> 'message',
                      'رد غير متوقع (HTTP ' || code || '): ' || left(content, 160));
    end if;
  exception when others then
    err := case when content = '' then 'مفيش رد من المزوّد (HTTP ' || code || ')'
                else 'رد غير مفهوم (HTTP ' || code || '): ' || left(content, 160) end;
  end;

  if txt is not null and trim(txt) <> '' then
    update public.ai_jobs set status = 'done', answer = trim(txt), done_at = now() where id = p_id;
    return jsonb_build_object('status', 'done', 'text', trim(txt),
                              'model', j.models ->> j.mi, 'http', code, 'fallback', j.mi > 0);
  end if;

  /* نجرّب الموديل اللي بعده */
  models := j.models;
  next_mi := j.mi + 1;
  if next_mi < jsonb_array_length(models) then
    mm := models ->> next_mi;
    req := public._ai_fire(j.prompt, mm, j.max_tokens);
    update public.ai_jobs
       set mi = next_mi, req_id = req, status = 'pending',
           error = left(coalesce(err, ''), 300), created_at = now()
     where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'note', left(coalesce(err, ''), 200));
  end if;

  update public.ai_jobs set status = 'error', error = left(coalesce(err, 'مفيش رد'), 400), done_at = now()
   where id = p_id;
  return jsonb_build_object('status', 'error', 'text', left(coalesce(err, 'مفيش رد'), 300));
end $fn$;
grant execute on function public.ai_chat_poll(uuid) to anon, authenticated;
