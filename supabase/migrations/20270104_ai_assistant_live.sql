-- ============================================================================
-- 20270104_ai_assistant_live.sql
-- تشغيل المساعد على الذكاء الاصطناعي فعليًا:
-- 1) تنضيف أسماء موديلات غلط في app_settings (مش موجودة على المزوّد)
-- 2) ai_chat_start بسلسلة موديلات مجانية صالحة + تنضيف/فريد
-- 3) ai_status() — حالة المساعد بكلمة سر؟ لأ: بس has_key/model/last_job
-- آمن: محوّلات (create or replace) بس — مفيش حذف بيانات
-- ============================================================================

-- 1) أسماء موديلات غلط اتسجلت قبل كده → بنشيلها ونرجع للافتراضي
update public.app_settings
   set value = ''
 where key in ('ai_model', 'ai_vision_model')
   and (value like 'meta/muse%' or value like '%muse-ember%');

-- 2) ai_chat_start — سلسلة موديلات سليمة
create or replace function public.ai_chat_start(p_prompt text, p_max int default 400)
returns jsonb language plpgsql security definer as $fn$
declare
  b text; k text; m text; mm text; req bigint; jid uuid; n int;
  models jsonb := '[]'::jsonb;
  arr text[] := array[
    'meta-llama/llama-3.3-70b-instruct:free',
    'deepseek/deepseek-chat-v3-0324:free',
    'google/gemini-2.0-flash-exp:free',
    'qwen/qwen-2.5-72b-instruct:free',
    'mistralai/mistral-small-3.2-24b-instruct:free',
    'microsoft/phi-4-reasoning:free'
  ];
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
  if coalesce(k, '') = '' then
    return jsonb_build_object('error', 'مفتاح الذكاء الاصطناعي مش محفوظ — الأدمن يحفظه من لوحة التحكم');
  end if;
  b := coalesce(nullif(rtrim(coalesce(b, ''), '/'), ''), 'https://openrouter.ai/api/v1');

  /* الموديل المختار من الأدمن — بس لو شكله موديل حقيقي (فيه سلاش) */
  m := nullif(trim(coalesce(m, '')), '');
  if m is not null and position('/' in m) > 0 then
    models := models || to_jsonb(m);
  end if;
  foreach mm in array arr loop
    if mm is not null and mm <> coalesce(m, '') and not (models @> to_jsonb(mm)) then
      models := models || to_jsonb(mm);
    end if;
  end loop;

  if jsonb_array_length(models) = 0 then
    return jsonb_build_object('error', 'مفيش موديل متاح — الأدمن يظبط إعدادات المساعد');
  end if;

  mm := models ->> 0;
  req := public.ai_post(
    b || '/chat/completions',
    jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k,
                       'HTTP-Referer', 'https://egytvpro.ct.ws', 'X-Title', 'Lang Store'),
    jsonb_build_object('model', mm,
                       'messages', jsonb_build_array(jsonb_build_object('role', 'user', 'content', p_prompt)),
                       'max_tokens', greatest(32, least(coalesce(p_max, 400), 1200)),
                       'temperature', 0.4));

  insert into public.ai_jobs(prompt, max_tokens, models, mi, req_id)
  values (p_prompt, greatest(32, least(coalesce(p_max, 400), 1200)), models, 0, req)
  returning id into jid;

  return jsonb_build_object('id', jid, 'model', mm, 'req', req, 'chain', models);
end $fn$;
grant execute on function public.ai_chat_start(text, int) to anon, authenticated;

-- 3) حالة المساعد (للأدمن): مفتاح؟ موديل؟ آخر محاولة ونتيجتها
create or replace function public.ai_status()
returns jsonb language plpgsql security definer as $fn$
declare me text; j public.ai_jobs%rowtype;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;

  select * into j from public.ai_jobs order by created_at desc limit 1;

  return jsonb_build_object(
    'has_key', coalesce(nullif(trim((select value from public.app_settings where key = 'ai_key')), '') is not null, false),
    'base', coalesce((select value from public.app_settings where key = 'ai_base'), 'https://openrouter.ai/api/v1'),
    'model', coalesce((select value from public.app_settings where key = 'ai_model'), ''),
    'last_status', coalesce(j.status, 'none'),
    'last_error', left(coalesce(j.error, ''), 300),
    'last_answer', left(coalesce(j.answer, ''), 200),
    'last_model', coalesce(j.models ->> j.mi, ''),
    'last_at', j.created_at,
    'jobs_24h', (select count(*)::int from public.ai_jobs where created_at > now() - interval '24 hours'),
    'ok_24h', (select count(*)::int from public.ai_jobs where created_at > now() - interval '24 hours' and status = 'done')
  );
end $fn$;
grant execute on function public.ai_status() to authenticated;
