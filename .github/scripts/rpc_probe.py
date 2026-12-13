#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""فحص دوال الحفظ: بينفّذ كل دالة على السيرفر باسم مستخدم حقيقي،
وبيرجع كل تغيير (raise exception = rollback) فمفيش أي بيانات بتتغير.
"""
import json, os, time, urllib.request, urllib.error

REF = 'hbhuxhphlpgwqynstytw'
TOKEN = (os.environ.get('SB_TOKEN') or '').strip()
API = 'https://api.supabase.com/v1/projects/%s/database/query' % REF

out = {'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}


def q(sql, label):
    req = urllib.request.Request(
        API, data=json.dumps({'query': sql}).encode(),
        headers={'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'application/json'},
        method='POST')
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            rows = json.loads(r.read().decode())
            out[label] = rows
            return rows
    except urllib.error.HTTPError as e:
        out[label] = {'error': e.read().decode()[:2000]}
        return None
    except Exception as e:  # noqa: BLE001
        out[label] = {'error': str(e)[:500]}
        return None


ADMIN = 'e991ec8f-93fb-4ecb-85b7-f57c6708dc60'   # admin@lang.com (owner + marketer)
MARK = 'c52348f8-2cc7-433a-b4ee-c33e11c48c6d'    # asd@gmail.com (marketer)
CUST = '7d919272-bb3d-460f-9643-0377853d4025'    # ahmadassaam44@gmail.com (customer)


def probe(uid, email, calls):
    body = []
    for name, call in calls:
        body.append(
            "\n  begin perform %s; raise exception 'PROBE_OK'; "
            "exception when others then m := SQLERRM; end;\n"
            "  insert into public._rpc_diag values ('%s', m='PROBE_OK', m); m:=null;" % (call, name))
    sql = (
        "drop table if exists public._rpc_diag;\n"
        "create table public._rpc_diag(fn text, ok boolean, msg text);\n"
        "do $do$\n"
        "declare m text; u text; oid_ bigint; lid bigint; cid bigint; gov_ text;\n"
        "  faq uuid; pr uuid; pid bigint;\n"
        "begin\n"
        "  u := (select uid from public.products limit 1);\n"
        "  oid_ := (select max(id) from public.orders);\n"
        "  lid := (select max(id) from public.landing_pages);\n"
        "  cid := (select max(id) from public.customers);\n"
        "  gov_ := (select gov from public.shipping_rates limit 1);\n"
        "  faq := (select id from public.bot_faq limit 1);\n"
        "  pr := (select id from public.product_requests limit 1);\n"
        "  pid := (select max(id) from public.marketer_products);\n"
        "  perform set_config('role','authenticated',true);\n"
        "  perform set_config('request.jwt.claims','{\"sub\":\"%s\",\"email\":\"%s\","
        "\"role\":\"authenticated\",\"aud\":\"authenticated\"}',true);\n"
        "  perform set_config('request.jwt.claim.sub','%s',true);\n"
        "  perform set_config('request.jwt.claim.email','%s',true);%s\n"
        "end $do$;\n"
        "select fn, ok, msg from public._rpc_diag order by ok, fn;\n"
    ) % (uid, email, uid, email, ''.join(body))
    return sql


ADMIN_CALLS = [
    ('admin_set_discount', "public.admin_set_discount(u, 100, 120)"),
    ('admin_set_qty_offers', "public.admin_set_qty_offers(u,'[{\"qty\":2,\"price\":100}]'::jsonb)"),
    ('admin_update_product', "public.admin_update_product(u, p_price=>100)"),
    ('admin_product_save', "public.admin_product_save(u,'{\"price\":100}'::jsonb)"),
    ('admin_product_delete', "public.admin_product_delete(u)"),
    ('admin_add_product', "public.admin_add_product('probe', 100, '', 'acc', null)"),
    ('admin_products_import', "public.admin_products_import('[]'::jsonb)"),
    ('admin_set_order_status', "public.admin_set_order_status(oid_, 'تم الشحن', null)"),
    ('admin_set_payout', "public.admin_set_payout((select id from public.payouts limit 1), 'مقبول', null)"),
    ('admin_save_shipping', "public.admin_save_shipping(gov_, 60, '2-3 يوم')"),
    ('admin_add_category', "public.admin_add_category('قسم تجربة')"),
    ('admin_rename_category', "public.admin_rename_category('acc','إكسسوارات')"),
    ('admin_save_site', "public.admin_save_site('site_name','لانج')"),
    ('admin_save_faq', "public.admin_save_faq('س','ج','ك',1,null,true)"),
    ('admin_toggle_faq', "public.admin_toggle_faq(faq, true)"),
    ('admin_cust_set', "public.admin_cust_set('cust', cid, 'تم', null)"),
    ('admin_mark_cb_paid', "public.admin_mark_cb_paid(cid, true)"),
    ('admin_reply_request', "public.admin_reply_request(pr,'تم','رد')"),
    ('admin_user_save', "public.admin_user_save('probe@x.com','010','اسم','123456',false)"),
    ('admin_user_delete', "public.admin_user_delete('nobody@x.com')"),
    ('admin_marketer_delete', "public.admin_marketer_delete('asd@gmail.com')"),
    ('admin_order_delete', "public.admin_order_delete(oid_)"),
    ('admin_products', "public.admin_products()"),
    ('admin_overview', "public.admin_overview()"),
    ('admin_users_list', "public.admin_users_list(null)"),
    ('admin_orders_full', "public.admin_orders_full()"),
    ('admin_stores', "public.admin_stores()"),
    ('admin_landings', "public.admin_landings()"),
    ('admin_payouts', "public.admin_payouts()"),
    ('owner_grant_admin', "public.owner_grant_admin('asd@gmail.com')"),
    ('owner_revoke_admin', "public.owner_revoke_admin('asd@gmail.com')"),
    ('is_owner', "public.is_owner()"),
    ('admin_cust_queue', "public.admin_cust_queue()"),
    ('admin_customer_cashback', "public.admin_customer_cashback(null)"),
    ('admin_faq_list', "public.admin_faq_list()"),
    ('admin_unread_msgs', "public.admin_unread_msgs()"),
    ('admin_product_requests', "public.admin_product_requests()"),
    ('admin_product', "public.admin_product(u)"),
    ('admin_orders', "public.admin_orders(null)"),
    ('admin_categories_admin', "public.categories_all()"),
]

MARK_CALLS = [
    ('my_product_save_new', "public.my_product_save(p_name=>'منتج تجربة', p_price=>100, p_active=>true)"),
    ('my_product_save_edit', "public.my_product_save(p_id=>pid, p_name=>'اسم')"),
    ('my_product_place', "public.my_product_place(pid,'latest')"),
    ('my_landing_save', "public.my_landing_save(p_title=>'لاندنج تجربة', p_price=>100, p_active=>true)"),
    ('my_landing_pixels', "public.my_landing_pixels(lid,'{}'::jsonb)"),
    ('my_landing_delete', "public.my_landing_delete(lid)"),
    ('my_store_save', "public.my_store_save(p_name=>'متجر تجربة', p_tagline=>'وصف', "
                      "p_support_phone=>'010', p_support_wa=>'010', p_theme=>'dark')"),
    ('my_store_extras', "public.my_store_extras('{}'::jsonb,'{}'::jsonb)"),
    ('my_store_media', "public.my_store_media('[]'::jsonb,'[]'::jsonb)"),
    ('my_save_profile', "public.my_save_profile('اسم','01012345678','01012345678','القاهرة','مدينة نصر')"),
    ('my_save_payment', "public.my_save_payment('w','i','b','bn','h')"),
    ('my_customer_save', "public.my_customer_save('01000000000','اسم',null)"),
    ('my_customers', "public.my_customers()"),
    ('my_wallet', "public.my_wallet()"),
    ('my_bonus', "public.my_bonus()"),
    ('my_store', "public.my_store()"),
    ('my_store_stats', "public.my_store_stats()"),
    ('my_ensure_marketer', "public.my_ensure_marketer()"),
    ('request_payout', "public.request_payout(60,'w','acc','name')"),
    ('request_product', "public.request_product('منتج','http://x',null,null)"),
    ('marketer_confirm_order', "public.marketer_confirm_order(oid_)"),
    ('order_message_send', "public.order_message_send(oid_,'تجربة')"),
    ('my_product_requests', "public.my_product_requests()"),
    ('my_payouts', "public.my_payouts()"),
    ('my_ship_charges', "public.my_ship_charges()"),
    ('my_product_requests2', "public.my_product_requests()"),
    ('bot_faq_all', "public.bot_faq_all()"),
    ('categories_all', "public.categories_all()"),
    ('bonus_tiers_list', "public.bonus_tiers_list()"),
    ('my_calc', "public.my_calc()"),
]

CUST_CALLS = [
    ('cust_me', "public.cust_me()"),
    ('cust_profile_save', "public.cust_profile_save('اسم','01012345678')"),
    ('cust_withdraw', "public.cust_withdraw(60,'w','acc')"),
    ('cust_request', "public.cust_request('طلب','ملاحظة','http://x')"),
    ('cust_use_balance', "public.cust_use_balance(oid_, 10)"),
    ('cust_cb_lookup', "public.cust_cb_lookup('010')"),
    ('cust_cb_claim', "public.cust_cb_claim('010','w','info')"),
    ('cust_me_check', "public.cust_me()"),
]


def probe_rest():
    """اختبار الإدخال المباشر (REST) من غير تسجيل دخول وبحساب عميل — زي التقييمات."""
    return """
drop table if exists public._rpc_diag;
create table public._rpc_diag(fn text, ok boolean, msg text);
do $do$
declare m text; uid2 text;
begin
  uid2 := (select uid from public.products limit 1);
  perform set_config('role','anon',true);
  begin
    insert into public.reviews (product_uid, user_name, rating, comment)
    values (uid2, 'زائر', 5, 'تجربة');
    raise exception 'PROBE_OK';
  exception when others then m := SQLERRM; end;
  insert into public._rpc_diag values ('reviews_insert_anon', m='PROBE_OK', m); m:=null;

  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims','{"sub":"%s","email":"ahmadassaam44@gmail.com",'
                     '"role":"authenticated","aud":"authenticated"}',true);
  begin
    insert into public.reviews (product_uid, user_name, rating, comment)
    values (uid2, 'عميل', 5, 'تجربة');
    raise exception 'PROBE_OK';
  exception when others then m := SQLERRM; end;
  insert into public._rpc_diag values ('reviews_insert_user', m='PROBE_OK', m); m:=null;

  begin
    insert into public.orders (pname, customer_name, customer_phone, city, total, status)
    values ('تجربة', 'زائر', '01012345678', 'القاهرة', 100, 'جديد');
    raise exception 'PROBE_OK';
  exception when others then m := SQLERRM; end;
  insert into public._rpc_diag values ('orders_insert_user', m='PROBE_OK', m); m:=null;
end $do$;
select fn, ok, msg from public._rpc_diag order by ok, fn;
""" % CUST


def main():
    q(probe(ADMIN, 'admin@lang.com', ADMIN_CALLS), 'probe_admin')
    q(probe(MARK, 'asd@gmail.com', MARK_CALLS), 'probe_marketer')
    q(probe(CUST, 'ahmadassaam44@gmail.com', CUST_CALLS), 'probe_customer')
    q(probe_rest(), 'probe_rest')
    q("drop table if exists public._rpc_diag;", 'cleanup')
    path = os.path.join(os.path.dirname(__file__), '..', '..', 'data', '_rpc_probe.json')
    with open(os.path.normpath(path), 'w', encoding='utf-8') as f:
        f.write(json.dumps(out, ensure_ascii=False, indent=1))
    for k in ('probe_admin', 'probe_marketer', 'probe_customer', 'probe_rest'):
        v = out.get(k)
        if isinstance(v, dict):
            print(k, 'ERROR', json.dumps(v, ensure_ascii=False)[:800])
            continue
        for r in (v or []):
            print('OK  ' if r['ok'] else 'FAIL', r['fn'], '|', (r['msg'] or '')[:140])


if __name__ == '__main__':
    main()
