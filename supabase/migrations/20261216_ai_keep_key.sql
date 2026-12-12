-- ============================================================================
-- 20261216 — إصلاحات مهمة للذكاء الاصطناعي
-- 1) حفظ الإعدادات كان بيمسح المفتاح لو خانة المفتاح فاضية → بقى يحتفظ بالقديم
-- 2) مهلة انتظار الموديل بقت أطول (الموديلات المجانية بطيئة)
-- 3) دوال تشخيص أدق للأدمن
-- إضافي فقط — مفيش حذف لأي بيانات.
-- ============================================================================

create or replace function public.admin_save_ai(p_base text, p_key text, p_model text)
returns boolean language plpgsql security definer as $fn$
declare me text; old_key text;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;

  if coalesce(trim(p_base), '') <> '' then
    insert into public.app_settings(key, value) values ('ai_base', trim(p_base))
      on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;

  if coalesce(trim(p_model), '') <> '' then
    insert into public.app_settings(key, value) values ('ai_model', trim(p_model))
      on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;

  -- المفتاح: بيتحدّث بس لو المستخدم كتب مفتاح جديد (عشان الحفظ ما يمسحوش)
  if coalesce(trim(p_key), '') <> '' then
    insert into public.app_settings(key, value) values ('ai_key', trim(p_key))
      on conflict (key) do update set value = excluded.value, updated_at = now();
  else
    select value into old_key from public.app_settings where key = 'ai_key';
    if coalesce(old_key, '') = '' then
      insert into public.app_settings(key, value) values ('ai_key', '')
        on conflict (key) do nothing;
    end if;
  end if;

  return true;
end $fn$;
grant execute on function public.admin_save_ai(text, text, text) to authenticated;

-- مهلة أطول + إعادة ترتيب النماذج البديلة (كلها موجودة فعليًا على OpenRouter)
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
    txt := body -> 'choices' -> 0 -> 'message' ->> 'content';
    if txt is null or trim(txt) = '' then
      err := coalesce(body -> 'error' ->> 'message', body ->> 'message',
                      'رد غير متوقع (HTTP ' || code || '): ' || left(content, 160));
    end if;
  exception when others then
    err := case when content = '' then 'مفيش رد من المزوّد (HTTP ' || code || ')'
                else 'رد غير مفهوم (HTTP ' || code || '): ' || left(content, 160) end;
  end;

  if txt is not null and trim(txt) <> '' then
    update public.ai_jobs set status = 'done', answer = trim(txt), done_at = now() where id = p_id;
    return jsonb_build_object('status', 'done', 'text', trim(txt), 'model', j.models ->> j.mi,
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
                         'max_tokens', j.max_tokens, 'temperature', 0.4));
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

-- تشخيص للأدمن: بيجرب الموديل المحفوظ + 2 بدائل ويرجّع تفاصيل كل واحد
create or replace function public.ai_diag()
returns jsonb language plpgsql security definer as $fn$
declare
  me text; b text; k text; m text; st jsonb; res jsonb; i int; jid uuid;
  tries jsonb := '[]'::jsonb; sys jsonb; ok_any boolean := false;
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

  for sys in select value from jsonb_array_elements(jsonb_build_array(
               coalesce(m, ''), 'meta/muse-ember-1.1:free',
               'google/gemma-4-26b-a4b-it:free', 'meta-llama/llama-3.3-70b-instruct:free')) loop
    if coalesce(sys #>> '{}', '') = '' then continue; end if;
    st := public.ai_chat_start_model('اكتب كلمة واحدة: تمام', 16, sys #>> '{}');
    if st ? 'error' then
      tries := tries || jsonb_build_array(jsonb_build_object('model', sys #>> '{}', 'error', st ->> 'error'));
      continue;
    end if;
    jid := (st ->> 'id')::uuid;
    res := '{}'::jsonb;
    for i in 1 .. 60 loop
      perform pg_sleep(1);
      res := public.ai_chat_poll(jid);
      if (res ->> 'status') in ('done', 'error') then exit; end if;
    end loop;
    tries := tries || jsonb_build_array(jsonb_build_object(
      'model', sys #>> '{}', 'status', coalesce(res ->> 'status', 'timeout'),
      'text', left(coalesce(res ->> 'text', ''), 160),
      'net', public.ai_net_state((st ->> 'req')::bigint)));
    if (res ->> 'status') = 'done' then ok_any := true; exit; end if;
  end loop;

  return jsonb_build_object('ok', ok_any, 'base', coalesce(b, ''), 'model', coalesce(m, ''),
                            'has_key', true, 'key_tail', right(coalesce(k, ''), 4), 'tries', tries);
end $fn$;
grant execute on function public.ai_diag() to authenticated;
