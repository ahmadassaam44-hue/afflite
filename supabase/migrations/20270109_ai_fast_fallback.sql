-- ============================================================================
-- 20270109_ai_fast_fallback.sql
-- 1) الموديل المحفوظ gemini-3.8-flash مابيردّش خالص (طلب معلّق) → نستخدم
--    gemini-3.5-flash-lite اللي بيرد فعليًا
-- 2) لو موديل ماردّش في 25 ثانية، ننقل للموديل اللي بعده على طول
--    (قبل كده كنا بنستنى 95 ثانية — والعميل بيستسلم)
-- آمن: تحديث إعداد + create or replace
-- ============================================================================

update public.app_settings
   set value = 'gemini-3.5-flash-lite'
 where key = 'ai_model'
   and (value like 'gemini-3.8%' or value like '%muse%');

create or replace function public.ai_chat_poll(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  j public.ai_jobs%rowtype; r jsonb; code int; content text; body jsonb;
  txt text; err text; models jsonb; next_mi int; mm text; req bigint; part jsonb;
  soft boolean; fire_next boolean := false;
begin
  select * into j from public.ai_jobs where id = p_id;
  if not found then return jsonb_build_object('error', 'الطلب مش موجود'); end if;
  if j.status = 'done' then
    return jsonb_build_object('status', 'done', 'text', coalesce(j.answer, ''), 'model', j.models ->> j.mi);
  end if;
  if j.status = 'error' then
    return jsonb_build_object('status', 'error', 'text', coalesce(j.error, 'خطأ غير معروف'));
  end if;

  models := j.models;
  r := public.ai_resp(j.req_id);

  /* مفيش رد خالص من الموديل ده → ننقل للي بعده بسرعة */
  if r is null then
    if now() - j.created_at > interval '25 seconds' then
      next_mi := j.mi + 1;
      if next_mi < jsonb_array_length(models) then
        mm := models ->> next_mi;
        req := case when coalesce(j.nothink, false)
                    then public._ai_fire_plain(j.prompt, mm, j.max_tokens)
                    else public._ai_fire(j.prompt, mm, j.max_tokens) end;
        update public.ai_jobs
           set mi = next_mi, req_id = req, status = 'pending', tries = 0, created_at = now(),
               error = 'الموديل ماردّش في 25 ثانية — جرّبنا اللي بعده'
         where id = p_id;
        return jsonb_build_object('status', 'pending', 'model', mm, 'timeout_prev', true);
      end if;
      update public.ai_jobs set status = 'error',
             error = coalesce(nullif(error, ''), 'الموديل ماردّش في الوقت المناسب'), done_at = now()
       where id = p_id;
      return jsonb_build_object('status', 'error', 'text', 'الموديل ماردّش — جرّب تاني بعد شوية');
    end if;
    return jsonb_build_object('status', 'pending', 'model', j.models ->> j.mi);
  end if;

  code := (r ->> 'code')::int;
  content := coalesce(r ->> 'content', '');
  txt := null; err := null;
  begin
    body := content::jsonb;

    txt := body -> 'choices' -> 0 -> 'message' ->> 'content';

    if txt is null and jsonb_typeof(body -> 'candidates') = 'array' then
      txt := '';
      for part in select * from jsonb_array_elements(coalesce(body -> 'candidates' -> 0 -> 'content' -> 'parts', '[]'::jsonb)) loop
        if part ? 'text' then txt := txt || (part ->> 'text'); end if;
      end loop;
      if trim(txt) = '' then
        txt := null;
        err := coalesce(body -> 'candidates' -> 0 -> 'finishReason',
                        body -> 'promptFeedback' ->> 'blockReason');
        if err is not null then err := 'المزوّد مردّش نص (' || err || ')'; end if;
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

  /* الموديل رافض thinkingConfig → نفس الموديل من غيرها */
  if not coalesce(j.nothink, false)
     and coalesce(err, '') ~* '(thinking|Unknown name|Invalid JSON payload|Unknown field|didn''t recognize|not supported)'
     and coalesce(j.tries, 0) < 2 then
    mm := j.models ->> j.mi;
    req := public._ai_fire_plain(j.prompt, mm, j.max_tokens);
    update public.ai_jobs
       set nothink = true, tries = coalesce(tries, 0) + 1, req_id = req, status = 'pending',
           error = left(coalesce(err, ''), 300), created_at = now()
     where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'nothink', true,
                              'note', left(coalesce(err, ''), 160));
  end if;

  /* زحمة/مشغول → نعيد نفس الموديل مرة */
  soft := coalesce(err, '') ~* '(high demand|overload|temporar|try again|rate limit|busy|زحمة)';
  if soft and coalesce(j.tries, 0) < 1 then
    mm := j.models ->> j.mi;
    req := case when coalesce(j.nothink, false)
                then public._ai_fire_plain(j.prompt, mm, j.max_tokens)
                else public._ai_fire(j.prompt, mm, j.max_tokens) end;
    update public.ai_jobs
       set tries = coalesce(tries, 0) + 1, req_id = req, status = 'pending',
           error = left(coalesce(err, ''), 300), created_at = now()
     where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'retry', true,
                              'note', left(coalesce(err, ''), 160));
  end if;

  /* الموديل اللي بعده */
  next_mi := j.mi + 1;
  if next_mi < jsonb_array_length(models) then
    mm := models ->> next_mi;
    req := case when coalesce(j.nothink, false)
                then public._ai_fire_plain(j.prompt, mm, j.max_tokens)
                else public._ai_fire(j.prompt, mm, j.max_tokens) end;
    update public.ai_jobs
       set mi = next_mi, req_id = req, status = 'pending', tries = 0, created_at = now(),
           error = left(coalesce(err, ''), 300)
     where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'note', left(coalesce(err, ''), 160));
  end if;

  update public.ai_jobs set status = 'error', error = left(coalesce(err, 'مفيش رد'), 400), done_at = now()
   where id = p_id;
  return jsonb_build_object('status', 'error', 'text', left(coalesce(err, 'مفيش رد'), 300));
end $fn$;
grant execute on function public.ai_chat_poll(uuid) to anon, authenticated;
