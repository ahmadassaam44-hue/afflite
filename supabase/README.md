# إعداد الحسابات على Supabase

الحسابات بتتسجل في Supabase Auth، وبيانات الحساب (الدور، الرصيد، الموبايل ...) في جدول `public.profiles`.

## 1) الجدول
شغّل `migrations/20261010_profiles.sql` من Supabase Dashboard → SQL Editor.

## 2) مفتاح الخدمة على الاستضافة
في `secrets.php` (مستبعد من Git، ومحجوب من المتصفح):

```php
define('SB_SERVICE', '...service_role key...');   // مفتاح service_role من Project Settings → API
```

ماتحطوش المفتاح ده في الشات ولا في الكود، ولا في أي ملف ممكن يتعمله commit.

## 3) قفل التسجيل العام
من Supabase Dashboard → Authentication → Sign In / Providers → Email:
- **Allow new users to sign up: OFF**

ده بيمنع أي حد يعمل حساب Auth من غير ما يمر على الموقع (الموقع بيعمل الحسابات بمفتاح الخدمة).

## 4) تشغيل الإيميلات
رسائل استعادة كلمة السر بتتبعت من دالة `send-mail` (انظر `functions/send-mail/README.md`).

---

## السكيما اللي المتجر شغال عليها (القديمة)

المتجر بيستخدم نفس سكيما `supabase_schema.sql` اللي في جذر الريبو — مش سكيما جديدة.
الترتيب عند التهيئة (بيتعمل تلقائيًا من وركفلو `supabase-seed`):

1. `supabase_schema.sql` — الجداول القديمة: `products`, `orders`, `marketers`, `commissions`,
   `payouts`, `events`, `likes`, `carts`, `cart_items`, `daily_stats`, `fraud_alerts`, `audit_logs`
   + الدالة `track_event_rpc`.
2. `supabase/migrations/20261211_old_schema_extension.sql` — إضافات بس:
   - جدول `services` (الخدمات الرقمية/السوشيال وعددها 1,027).
   - أعمدة ناقصة في `products`: `image_url`, `description`, `hot`, `manual`.
   - **RLS** على كل الجداول (القديمة كانت مفتوحة بالكامل لأي حد معاه الـ anon key).
   - `my_ref_code()` و`my_marketer_email()` لربط حساب الدخول (auth email) بصف المسوّق القديم.
   - view `marketer_stats` بـ `security_invoker`.
   - تريجر بيزوّد `marketers.orders_count` مع كل أوردر جديد.

### ربط الحساب بالمسوّق
المسوّق في السكيما القديمة صفّ في `marketers` بمفتاح `ref_code` وإيميل. لما حد يسجّل دخول
بـ Supabase Auth بنفس الإيميل، سياسات الـ RLS بتخليه يشوف صفّه هو وطلباته وعمولاته بس.

### ملاحظات
- مفيش جدول إشعارات في السكيما القديمة، فقسم الإشعارات في لوحة المسوّق بيقول كده صريح.
- الأوردرات بتتسجل بـ `status = 'جديد'` وبتتعامل بالعربي زي القديم بالظبط.
- `products` بقت بتتملا يدوي أو من شيت إكسل (`data/products_template.xlsx` + وركفلو
  `products-import`)، مش من ملفات الستوك.
