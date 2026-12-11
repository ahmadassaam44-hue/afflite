-- ============================================================================
-- 20261214 — إصلاح الذكاء الاصطناعي (رد فعلي + تشخيص الأخطاء + موديلات بديلة)
-- السبب: الدالة القديمة كانت بتستنى الرد جوّه الطلب الواحد (pg_net poll) ولو
-- الموديل بطيء أو الـstatement_timeout قصير بترجع '' من غير أي رسالة.
-- الحل: طلب غير متزامن (start/poll) + قراءة رسالة الخطأ من المزوّد + موديلات بديلة.
-- كل حاجة إضافية فقط: مفيش حذف لبيانات موجودة.
-- ============================================================================

create table if not exists public.ai_jobs (
  id         uuid primary key default gen_random_uuid(),
  prompt     text not null,
  max_tokens int  not null default 400,
  models     jsonb not null default '[]'::jsonb,
  mi         int  not null default 0,
  req_id     bigint,
  status     text not null default 'pending',
  answer     text,
  error      text,
  created_at timestamptz not null default now(),
  done_at    timestamptz
);
alter table public.ai_jobs enable row level security;   -- مفيش policy: الدوال بس اللي توصلها

create index if not exists ai_jobs_created_idx on public.ai_jobs (created_at desc);

-- إرسال الطلب لـpg_net من غير انتظار
create or replace function public.ai_post(p_url text, p_headers jsonb, p_body jsonb)
returns bigint language plpgsql security definer as $fn$
declare req bigint; sch text;
begin
  foreach sch in array array['net', ''] loop
    begin
      if sch = '' then
        execute 'select http_post(url := $1, headers := $2, body := $3)' into req
          using p_url, p_headers, p_body;
      else
        execute format('select %I.http_post(url := $1, headers := $2, body := $3)', sch) into req
          using p_url, p_headers, p_body;
      end if;
      exit;
    exception when others then req := null;
    end;
  end loop;
  return req;
end $fn$;
revoke all on function public.ai_post(text, jsonb, jsonb) from anon, authenticated;

-- قراءة الرد (null = لسه في الطريق)
create or replace function public.ai_resp(p_req bigint)
returns jsonb language plpgsql security definer as $fn$
declare code int; content text; sch text; got boolean := false;
begin
  if p_req is null then return null; end if;
  foreach sch in array array['net', ''] loop
    begin
      if sch = '' then
        execute 'select status_code, content from _http_response where id = $1' into code, content using p_req;
      else
        execute format('select status_code, content from %I._http_response where id = $1', sch) into code, content using p_req;
      end if;
      if code is not null then got := true; exit; end if;
    exception when others then code := null; content := null;
    end;
  end loop;
  if not got then return null; end if;
  return jsonb_build_object('code', code, 'content', coalesce(content, ''));
end $fn$;
revoke all on function public.ai_resp(bigint) from anon, authenticated;

-- --------------------------- بدء محاولة ---------------------------
create or replace function public.ai_chat_start(p_prompt text, p_max int default 400)
returns jsonb language plpgsql security definer as $fn$
declare
  b text; k text; m text; models jsonb := '[]'::jsonb; mm text; req bigint; jid uuid; n int;
  arr text[] := array[
    'meta-llama/llama-3.3-70b-instruct:free',
    'google/gemini-2.0-flash-exp:free',
    'qwen/qwen-2.5-72b-instruct:free',
    'deepseek/deepseek-chat-v3-0324:free',
    'microsoft/phi-4-reasoning:free'
  ];
begin
  if length(coalesce(trim(p_prompt), '')) < 1 then
    return jsonb_build_object('error', 'السؤال فاضي');
  end if;
  select count(*) into n from public.ai_jobs where created_at > now() - interval '10 minutes';
  if n > 60 then
    return jsonb_build_object('error', 'الطلبات كتير دلوقتي — استنى دقيقة وجرّب تاني');
  end if;

  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_model';
  if coalesce(k, '') = '' then
    return jsonb_build_object('error', 'مفتاح الذكاء الاصطناعي مش محفوظ — الأدمن يحفظه من لوحة التحكم');
  end if;
  b := coalesce(nullif(rtrim(coalesce(b, ''), '/'), ''), 'https://openrouter.ai/api/v1');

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
                       'max_tokens', greatest(32, least(coalesce(p_max, 400), 1200)),
                       'temperature', 0.4));

  insert into public.ai_jobs(prompt, max_tokens, models, mi, req_id)
  values (p_prompt, greatest(32, least(coalesce(p_max, 400), 1200)), models, 0, req)
  returning id into jid;

  return jsonb_build_object('id', jid, 'model', mm, 'req', req);
end $fn$;
grant execute on function public.ai_chat_start(text, int) to anon, authenticated;

-- --------------------------- متابعة النتيجة ---------------------------
create or replace function public.ai_chat_poll(p_id uuid)
returns jsonb language plpgsql security definer as $fn$
declare
  j public.ai_jobs%rowtype; b text; k text; r jsonb; code int; content text; body jsonb;
  txt text; err text; mm text; req bigint; next_mi int; models jsonb;
begin
  select * into j from public.ai_jobs where id = p_id;
  if not found then return jsonb_build_object('error', 'الطلب مش موجود'); end if;
  if j.status = 'done' then return jsonb_build_object('status', 'done', 'text', coalesce(j.answer, ''), 'model', j.models ->> j.mi); end if;
  if j.status = 'error' then return jsonb_build_object('status', 'error', 'text', coalesce(j.error, 'خطأ غير معروف')); end if;

  r := public.ai_resp(j.req_id);
  if r is null then
    if now() - j.created_at > interval '75 seconds' then
      update public.ai_jobs set status = 'error', error = coalesce(error, 'الموديل ماردّش في الوقت المناسب'), done_at = now() where id = p_id;
      return jsonb_build_object('status', 'error', 'text', 'الموديل ماردّش في الوقت المناسب — جرّب تاني');
    end if;
    return jsonb_build_object('status', 'pending', 'model', j.models ->> j.mi);
  end if;

  code := (r ->> 'code')::int;
  content := coalesce(r ->> 'content', '');
  txt := null; err := null;
  begin
    body := content::jsonb;
    txt := body -> 'choices' -> 0 -> 'message' ->> 'content';
    if txt is null or trim(txt) = '' then
      err := coalesce(body -> 'error' ->> 'message',
                      body ->> 'message',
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

  -- نجرّب الموديل اللي بعده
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
    update public.ai_jobs set mi = next_mi, req_id = req, error = left(coalesce(err, ''), 300),
                              status = 'pending', created_at = now() where id = p_id;
    return jsonb_build_object('status', 'pending', 'model', mm, 'note', left(coalesce(err, ''), 200));
  end if;

  update public.ai_jobs set status = 'error', error = left(coalesce(err, 'مفيش رد'), 400), done_at = now() where id = p_id;
  return jsonb_build_object('status', 'error', 'text', left(coalesce(err, 'مفيش رد'), 300));
end $fn$;
grant execute on function public.ai_chat_poll(uuid) to anon, authenticated;

-- --------------------------- النسخة المتزامنة (متوافقة مع الكود القديم) ---------------------------
create or replace function public.ai_chat(p_prompt text, p_max int default 400)
returns text language plpgsql security definer as $fn$
declare st jsonb; jid uuid; i int; res jsonb;
begin
  st := public.ai_chat_start(p_prompt, p_max);
  if st ? 'error' then return '⚠️ ' || (st ->> 'error'); end if;
  jid := (st ->> 'id')::uuid;
  for i in 1 .. 6 loop
    perform pg_sleep(1);
    res := public.ai_chat_poll(jid);
    if (res ->> 'status') = 'done' then return res ->> 'text'; end if;
    if (res ->> 'status') = 'error' then return '⚠️ ' || (res ->> 'text'); end if;
  end loop;
  return '';
end $fn$;
grant execute on function public.ai_chat(text, int) to anon, authenticated;

-- --------------------------- تشخيص للأدمن ---------------------------
create or replace function public.ai_diag()
returns jsonb language plpgsql security definer as $fn$
declare
  me text; b text; k text; m text; raw text; jid uuid; st jsonb; res jsonb; i int;
begin
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if auth.jwt() is not null and not exists (select 1 from public.app_admins where lower(email) = me) then
    raise exception 'not admin';
  end if;
  select value into b from public.app_settings where key = 'ai_base';
  select value into k from public.app_settings where key = 'ai_key';
  select value into m from public.app_settings where key = 'ai_model';
  st := public.ai_chat_start('اكتب كلمة واحدة: تمام', 32);
  if st ? 'error' then
    return jsonb_build_object('ok', false, 'base', coalesce(b, ''), 'model', coalesce(m, ''),
                              'has_key', coalesce(k, '') <> '', 'key_tail', right(coalesce(k, ''), 4),
                              'error', st ->> 'error');
  end if;
  jid := (st ->> 'id')::uuid;
  for i in 1 .. 40 loop
    perform pg_sleep(1);
    res := public.ai_chat_poll(jid);
    if (res ->> 'status') <> 'pending' then exit; end if;
  end loop;
  return jsonb_build_object('ok', coalesce(res ->> 'status', '') = 'done',
                            'base', coalesce(b, ''), 'model', coalesce(m, ''),
                            'used_model', coalesce(res ->> 'model', ''),
                            'fallback', coalesce((res ->> 'fallback')::boolean, false),
                            'has_key', coalesce(k, '') <> '', 'key_tail', right(coalesce(k, ''), 4),
                            'status', coalesce(res ->> 'status', 'timeout'),
                            'text', left(coalesce(res ->> 'text', ''), 300));
end $fn$;
grant execute on function public.ai_diag() to authenticated;

-- --------------------------- إعدادات افتراضية (من غير ما نلمس المحفوظ) ---------------------------
insert into public.app_settings(key, value)
values ('ai_base', 'https://openrouter.ai/api/v1')
on conflict (key) do nothing;

insert into public.app_settings(key, value)
values ('ai_model', 'meta/muse-ember-1.1:free')
on conflict (key) do nothing;

-- تنظيف الوظائف القديمة (أقدم من 3 أيام) — مش بيانات مستخدمين
delete from public.ai_jobs where created_at < now() - interval '3 days';
