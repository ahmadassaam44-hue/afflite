-- ============================================================================
-- 20270228 — صحة الموديلات: لو موديل فشل (404 / مش متاح) بيتخطاه تلقائي
--             + ترتيب موديلات مضمونة + رسالة خطأ لطيفة من غير تفاصيل تقنية
-- إضافي فقط
-- ============================================================================

create table if not exists public.ai_model_health (
  model         text primary key,
  fails         integer not null default 0,
  last_error    text,
  blocked_until timestamptz,
  updated_at    timestamptz not null default now()
);
alter table public.ai_model_health enable row level security;

-- تنظيف أي موديلات قديمة متبلوكة بشكل غلط عند أول تشغيل
delete from public.ai_model_health where blocked_until is null;

create or replace function public.ai_chat_start(p_prompt text, p_max int default 400)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  b text; k text; m text; mm text; mm2 text; req bigint; jid uuid; n int; goog boolean;
  custom text; models jsonb := '[]'::jsonb; ph text; cached text; cached_model text;
  arr_google text[] := array['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.8-flash',
                             'gemini-3.5-flash-lite', 'gemini-2.0-flash'];
  good jsonb := '[]'::jsonb;
  arr_open text[] := array['meta-llama/llama-3.3-70b-instruct:free',
                           'deepseek/deepseek-chat-v3-0324:free',
                           'google/gemini-2.0-flash-exp:free',
                           'qwen/qwen-2.5-72b-instruct:free'];
begin
  if length(coalesce(trim(p_prompt), '')) < 1 then
    return jsonb_build_object('error', 'السؤال فاضي');
  end if;

  -- كاش: نفس السؤال بالظبط (بعد تنظيف المسافات) → رد فوري
  ph := md5(regexp_replace(lower(trim(p_prompt)), '\s+', ' ', 'g'));
  select c.answer, c.model into cached, cached_model
    from public.ai_cache c
   where c.prompt_hash = ph and c.created_at > now() - interval '14 days'
   limit 1;
  if cached is not null and length(cached) > 1 then
    update public.ai_cache set hits = coalesce(hits, 0) + 1 where prompt_hash = ph;
    return jsonb_build_object('cached', true, 'text', cached, 'model', cached_model);
  end if;

  select count(*) into n from public.ai_jobs where created_at > now() - interval '10 minutes';
  if n > 220 then
    return jsonb_build_object('error', 'الطلبات كتير دلوقتي — استنى دقيقة وجرّب تاني');
  end if;

  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_model';
  select value into custom from public.app_settings where key = 'ai_models';
  if coalesce(trim(k), '') = '' then
    return jsonb_build_object('error', 'مفتاح الذكاء الاصطناعي مش محفوظ — الأدمن يحفظه من لوحة التحكم');
  end if;

  goog := public._ai_google();

  if coalesce(trim(custom), '') <> '' then
    foreach mm2 in array string_to_array(custom, ',') loop
      mm2 := nullif(trim(mm2), '');
      if mm2 is not null and not (models @> to_jsonb(mm2)) then models := models || to_jsonb(mm2); end if;
    end loop;
  end if;

  m := nullif(trim(coalesce(m, '')), '');
  if m is not null and not (models @> to_jsonb(m)) then models := models || to_jsonb(m); end if;

  if goog then
    foreach mm2 in array arr_google loop
      if not (models @> to_jsonb(mm2)) then models := models || to_jsonb(mm2); end if;
    end loop;
  else
    foreach mm2 in array arr_open loop
      if not (models @> to_jsonb(mm2)) then models := models || to_jsonb(mm2); end if;
    end loop;
  end if;

  begin
    select coalesce(jsonb_agg(t.value order by t.ord), '[]'::jsonb) into good
      from jsonb_array_elements_text(models) with ordinality as t(value, ord)
     where not exists (select 1 from public.ai_model_health h
                        where h.model = t.value and h.blocked_until > now());
    if jsonb_array_length(good) > 0 then models := good; end if;
  exception when others then null;
  end;

  mm := models ->> 0;
  req := public._ai_fire(p_prompt, mm, p_max);

  insert into public.ai_jobs(prompt, max_tokens, models, mi, req_id, status, tries, nothink)
  values (p_prompt, greatest(32, least(coalesce(p_max, 400), 1200)), models, 0, req, 'pending', 0, false)
  returning id into jid;

  return jsonb_build_object('id', jid, 'model', mm, 'req', req,
                            'provider', case when goog then 'google' else 'openai' end);
end $fn$;

grant execute on function public.ai_chat_start(text, int) to anon, authenticated;

create or replace function public.ai_chat_poll(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  j public.ai_jobs%rowtype; r jsonb; r2 jsonb; code int; content text; body jsonb;
  txt text; err text; models jsonb; next_mi int; mm text; req bigint; part jsonb;
  soft boolean; model_at int;
begin
  select * into j from public.ai_jobs where id = p_id;
  if not found then return jsonb_build_object('error', 'الطلب مش موجود'); end if;
  if j.status = 'done' then
    return jsonb_build_object('status', 'done', 'text', coalesce(j.answer, ''), 'model', j.models ->> j.mi);
  end if;
  if j.status = 'error' then
    return jsonb_build_object('status', 'error', 'text', coalesce(j.error, 'خطأ غير معروف'));
  end if;

  models  := j.models;
  model_at := j.mi;

  /* 1) رد الموديل الأساسي */
  r := public.ai_resp(j.req_id);

  /* 2) مفيش رد أساسي؟ نشوف موديل الاحتياط اللي اتبعت بالتوازي */
  if r is null and j.req2 is not null then
    r2 := public.ai_resp(j.req2);
    if r2 is not null then
      /* الاحتياط رد الأول → نكمّل بيه ونلغي الأساسي */
      update public.ai_jobs
         set mi = coalesce(j.hedge_mi, j.mi + 1), req_id = j.req2, req2 = null, hedge_mi = null
       where id = p_id;
      r := r2;
      model_at := coalesce(j.hedge_mi, j.mi + 1);
    end if;
  end if;

  /* 3) لسه مفيش رد → نشغّل الاحتياط بالتوازي بعد 3.5 ثانية */
  if r is null then
    if j.req2 is null
       and coalesce(j.hedge_mi, 0) = 0
       and (j.mi + 1) < jsonb_array_length(models)
       and now() - j.created_at > interval '3.5 seconds' then
      next_mi := j.mi + 1;
      mm  := models ->> next_mi;
      req := public._ai_fire_plain(j.prompt, mm, j.max_tokens);
      update public.ai_jobs set req2 = req, hedge_mi = next_mi where id = p_id;
      return jsonb_build_object('status', 'pending', 'model', models ->> j.mi,
                                'hedged', true, 'hedge_model', mm);
    end if;

    /* 4) عدّى 12 ثانية من غير رد → ننقل للي بعده */
    if now() - j.created_at > interval '12 seconds' then
      if j.req2 is not null then
        next_mi := coalesce(j.hedge_mi, j.mi + 1) + 1;
      else
        next_mi := j.mi + 1;
      end if;
      if next_mi < jsonb_array_length(models) then
        mm  := models ->> next_mi;
        req := case when coalesce(j.nothink, false)
                    then public._ai_fire_plain(j.prompt, mm, j.max_tokens)
                    else public._ai_fire(j.prompt, mm, j.max_tokens) end;
        update public.ai_jobs
           set mi = next_mi, req_id = req, req2 = null, hedge_mi = null,
               status = 'pending', tries = 0, created_at = now(),
               error = 'الموديل ماردّش في 12 ثانية — جرّبنا اللي بعده'
         where id = p_id;
        return jsonb_build_object('status', 'pending', 'model', mm, 'timeout_prev', true);
      end if;
      update public.ai_jobs set status = 'error',
             error = coalesce(nullif(error, ''), 'الموديل ماردّش في الوقت المناسب'), done_at = now()
       where id = p_id;
      return jsonb_build_object('status', 'error', 'text', 'الموديل ماردّش — جرّب تاني بعد شوية');
    end if;

    return jsonb_build_object('status', 'pending', 'model', models ->> j.mi);
  end if;

  /* 5) تحليل الرد (جوجل أو OpenAI-شكل) */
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
      if trim(coalesce(txt, '')) = '' then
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

  /* 6) نجاح → نحفظ الرد + نحطه في الكاش */
  if txt is not null and trim(txt) <> '' then
    update public.ai_jobs
       set status = 'done', answer = trim(txt), done_at = now(),
           mi = model_at, req2 = null, hedge_mi = null
     where id = p_id;

    begin
      insert into public.ai_cache(prompt_hash, prompt, answer, model)
      values (md5(regexp_replace(lower(trim(j.prompt)), '\s+', ' ', 'g')),
              left(j.prompt, 4000), trim(txt), models ->> model_at)
      on conflict (prompt_hash) do update
        set answer = excluded.answer, model = excluded.model, created_at = now();
    exception when others then null;
    end;

    return jsonb_build_object('status', 'done', 'text', trim(txt),
                              'model', models ->> model_at, 'http', code, 'fallback', model_at > 0);
  end if;

  /* 7) الموديل رافض thinkingConfig → نفس الموديل من غيرها */
  if not coalesce(j.nothink, false)
     and coalesce(err, '') ~* '(thinking|Unknown name|Invalid JSON payload|Unknown field|didn''t recognize|not supported|invalid argument)'
     and coalesce(j.tries, 0) < 2 then
    mm := models ->> model_at;
    req := public._ai_fire_plain(j.prompt, mm, j.max_tokens);
    update public.ai_jobs
       set nothink = true, tries = coalesce(tries, 0) + 1, req_id = req, req2 = null, hedge_mi = null,
           status = 'pending', mi = model_at,
           error = left(coalesce(err, ''), 300), created_at = now()
     where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'nothink', true,
                              'note', left(coalesce(err, ''), 160));
  end if;

  /* 8) زحمة/مشغول → نعيد نفس الموديل مرة */
  soft := coalesce(err, '') ~* '(high demand|overload|temporar|try again|rate limit|busy|زحمة)';
  if soft and coalesce(j.tries, 0) < 1 and (model_at + 1) >= jsonb_array_length(models) then
    mm := models ->> model_at;
    req := case when coalesce(j.nothink, false)
                then public._ai_fire_plain(j.prompt, mm, j.max_tokens)
                else public._ai_fire(j.prompt, mm, j.max_tokens) end;
    update public.ai_jobs
       set tries = coalesce(tries, 0) + 1, req_id = req, req2 = null, hedge_mi = null,
           status = 'pending', mi = model_at,
           error = left(coalesce(err, ''), 300), created_at = now()
     where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'retry', true,
                              'note', left(coalesce(err, ''), 160));
  end if;

  if coalesce(err, '') ~* '(404|not found|no longer available|invalid argument|not supported|unsupported|API key|invalid json|unknown)'
     or soft then
    begin
      insert into public.ai_model_health(model, fails, last_error, blocked_until)
      values (models ->> model_at, 1, left(coalesce(err, ''), 240),
              now() + case when coalesce(err, '') ~* '(404|no longer available|not supported|invalid argument)'
                           then interval '6 hours' else interval '5 minutes' end)
      on conflict (model) do update
        set fails = public.ai_model_health.fails + 1,
            last_error = excluded.last_error,
            blocked_until = greatest(public.ai_model_health.blocked_until, excluded.blocked_until);
    exception when others then null;
    end;
  end if;

  /* 9) الموديل اللي بعده */
  next_mi := model_at + 1;
  if next_mi < jsonb_array_length(models) then
    mm := models ->> next_mi;
    req := case when coalesce(j.nothink, false)
                then public._ai_fire_plain(j.prompt, mm, j.max_tokens)
                else public._ai_fire(j.prompt, mm, j.max_tokens) end;
    update public.ai_jobs
       set mi = next_mi, req_id = req, req2 = null, hedge_mi = null, status = 'pending', tries = 0, created_at = now(),
           error = left(coalesce(err, ''), 300)
     where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'note', left(coalesce(err, ''), 160));
  end if;

  update public.ai_jobs set status = 'error', error = left(coalesce(err, 'مفيش رد'), 400), done_at = now()
   where id = p_id;
  return jsonb_build_object('status', 'error', 'text', 'المساعد مش قادر يرد دلوقتي — جرّب تاني بعد شوية');
end $fn$;

grant execute on function public.ai_chat_poll(uuid) to anon, authenticated;

-- شيل أسماء موديلات ميتة من إعدادات الأدمن (عشان السلسلة تبدأ بموديل شغّال)
delete from public.app_settings where key = 'ai_models';
update public.app_settings set value = 'gemini-3.5-flash' where key = 'ai_model' and value in ('', 'gemini-2.5-flash');

-- إصلاح منتج التجربة: upsert من غير الاعتماد على unique(uid)
do $demo$
declare n int;
begin
  update public.products
     set name = 'منتج تجربة — أدمن لاند (Test)',
         price_num = 199, price_text = '199 جنيه',
         commission_num = 40, cashback_num = 15, cashback_extra_num = 5,
         stock_num = greatest(coalesce(stock_num, 0), 999),
         category = 'تجربة', rank_num = 1, is_active = true,
         short_code = coalesce(nullif(short_code, ''), 'ADMDEMO'),
         updated_at = now()
   where uid = 'demo-admin-landing';
  get diagnostics n = row_count;
  if n = 0 then
    insert into public.products
      (uid, name, price_num, price_text, commission_num, cashback_num, cashback_extra_num,
       stock_num, images, description, category, rank_num, is_active, short_code)
    values
      ('demo-admin-landing', 'منتج تجربة — أدمن لاند (Test)', 199, '199 جنيه', 40, 15, 5, 999,
       '["/assets/icons/icon-192.png"]'::jsonb,
       'منتج تجريبي من الأدمن عشان تجرّب عليه كل حاجة: الأوردر، العمولة، الكاش باك، البونص، ولينك المنتج. مش للبيع الحقيقي.',
       'تجربة', 1, true, 'ADMDEMO');
  end if;
end $demo$;

select jsonb_build_object(
  'health_table', to_regclass('public.ai_model_health') is not null,
  'demo_product', (select count(*) from public.products where uid = 'demo-admin-landing'),
  'models', (select string_agg(model, ',') from public.ai_model_health where blocked_until > now())
) as check_20270228;
