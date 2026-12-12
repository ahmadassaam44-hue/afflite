-- ---------------------------------------------------------------------------
-- 20270119 — إزالة النسخة القديمة من my_landing_save (كانت 12 باراميتر)
-- عشان مفيش overload مكرر يخلي استدعاء الدالة ambiguous.
-- ---------------------------------------------------------------------------
drop function if exists public.my_landing_save(bigint, bigint, text, text, text, numeric, numeric, text, jsonb, text, numeric, boolean);

-- النسخة الحالية (13 باراميتر) بتشمل p_wa_phone
grant execute on function public.my_landing_save(bigint, bigint, text, text, text, numeric, numeric, text, jsonb, text, numeric, boolean, text) to authenticated;

select 'ok: landing save unique' as done;
