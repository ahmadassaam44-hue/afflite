-- ============================================================================
-- 20261229_ai_always.sql
-- الهدف: المساعد الذكي يفضل شغال على طول (مجاني) — ترتيب موديلات أوسع،
--        رسائل فشل واضحة، ومن غير أي مسح لمفتاح الأدمن (ai_key).
-- آمن: create or replace فقط، مفيش drop/mutation لبيانات.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) ai_chat_start — نفس التوقيع (text, int) بس بسلسلة موديلات أطول وأحدث
-- ---------------------------------------------------------------------------
create or replace function public.ai_chat_start(p_prompt text, p_max int default 400)
returns jsonb language plpgsql security definer as $fn$
declare
  b text; k text; m text; models jsonb := '[]'::jsonb; mm text; req bigint; jid uuid; n int; mx int;
  arr text[] := array[
    'meta/muse-ember-1.1:free',
    'deepseek/deepseek-chat-v3-0324:free',
    'google/gemini-2.0-flash-exp:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'mistralai/mistral-small-3.2-24b-instruct:free',
    'qwen/qwen3-8b:free',
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    'google/gemma-4-31b-it:free',
    'liquid/lfm-3-1.7b:free'
  ];
begin
  if length(coalesce(trim(p_prompt), '')) < 1 then
    return jsonb_build_object('error', 'السؤال فاضي');
  end if;

  select count(*) into n from public.ai_jobs where created_at > now() - interval '10 minutes';
  if n > 80 then
    return jsonb_build_object('error', 'الطلبات كتير دلوقتي — المساعد المحلي شغال، جرّب تاني بعد شوية');
  end if;

  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_model';

  -- المفتاح بيتحفظ من لوحة الأدمن وممنوع أي دالة تمسحه
  if coalesce(k, '') = '' then
    return jsonb_build_object('error', 'السيرفر مش محتاج مفتاح: المساعد المحلي شغال. لو عايز ردود أذكى، الأدمن يحفظ ai_key من لوحة التحكم');
  end if;

  b := coalesce(nullif(rtrim(coalesce(b, ''), '/'), ''), 'https://openrouter.ai/api/v1');
  mx := greatest(300, least(coalesce(p_max, 400), 1500));

  m := nullif(trim(coalesce(m, '')), '');
  if m is not null then models := models || to_jsonb(m); end if;
  foreach mm in array arr loop
    if mm is not null and mm <> coalesce(m, '') and not (models @> to_jsonb(mm)) then
      models := models || to_jsonb(mm);
    end if;
  end loop;

  mm := models ->> 0;
  req := public.ai_post(
    b || '/chat/completions',
    jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k,
                       'HTTP-Referer', 'https://egytvpro.ct.ws', 'X-Title', 'LanG-lang'),
    jsonb_build_object('model', mm,
                       'messages', jsonb_build_array(jsonb_build_object('role', 'user', 'content', p_prompt)),
                       'max_tokens', mx, 'temperature', 0.4));

  insert into public.ai_jobs(prompt, max_tokens, models, mi, req_id)
  values (p_prompt, mx, models, 0, req)
  returning id into jid;

  return jsonb_build_object('id', jid, 'model', mm, 'req', req, 'max_tokens', mx);
end $fn$;
grant execute on function public.ai_chat_start(text, int) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) ai_models_chain — قائمة الموديلات اللي بيجرّبها السيرفر (للتشخيص)
-- ---------------------------------------------------------------------------
create or replace function public.ai_models_chain()
returns jsonb language sql security definer as $fn$
  select jsonb_build_array(
    'meta/muse-ember-1.1:free',
    'deepseek/deepseek-chat-v3-0324:free',
    'google/gemini-2.0-flash-exp:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'mistralai/mistral-small-3.2-24b-instruct:free',
    'qwen/qwen3-8b:free'
  )
$fn$;
grant execute on function public.ai_models_chain() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) ai_ready — فحص سريع: هل فيه مفتاح؟ من غير ما يرجّع المفتاح نفسه
-- ---------------------------------------------------------------------------
create or replace function public.ai_ready()
returns jsonb language sql security definer as $fn$
  select jsonb_build_object(
    'has_key', coalesce((select nullif(trim(value), '') is not null from public.app_settings where key = 'ai_key'), false),
    'model', coalesce((select value from public.app_settings where key = 'ai_model'), ''),
    'base', coalesce((select value from public.app_settings where key = 'ai_base'), 'https://openrouter.ai/api/v1'),
    'fallback', 'local'
  )
$fn$;
grant execute on function public.ai_ready() to anon, authenticated;
