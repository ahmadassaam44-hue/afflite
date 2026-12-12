/* ============================================================================
   i18n.js — دعم العربي والإنجليزي (تبديل فوري بدون تحديث الصفحة)
   الاستخدام: عنصر فيه data-i18n="key" بيتغيّر نصه، و data-i18n-ph="key" بيتغيّر placeholder.
   ========================================================================== */
(function () {
  'use strict';
  var KEY = 'ds_lang';
  var D = {
    'topbar.line': ['شحن لكل المحافظات — دفع عند الاستلام — أسعار واضحة وطلب في دقيقة',
                    'Shipping to all governorates · Pay on delivery · Clear prices · Order in a minute'],
    'nav.home': ['الرئيسية', 'Home'],
    'nav.cats': ['الأقسام', 'Categories'],
    'nav.marketer': ['لوحة المسوّق', 'Marketer panel'],
    'nav.admin': ['🛡️ لوحة الأدمن', '🛡️ Admin panel'],
    'nav.products': ['المنتجات', 'Products'],
    'nav.cart': ['السلة', 'Cart'],
    'nav.wish': ['المفضلة', 'Wishlist'],
    'nav.login': ['تسجيل الدخول', 'Sign in'],
    'nav.join': ['سجّل كمسوق', 'Join as marketer'],
    'nav.logout': ['خروج', 'Sign out'],
    'search.ph': ['دوّر على منتج…', 'Search products…'],
    'search.btn': ['بحث', 'Search'],
    'sec.new': ['أحدث المنتجات', 'Newest products'],
    'sec.best': ['الأكثر مبيعًا', 'Best sellers'],
    'sec.views': ['الأكثر مشاهدة', 'Most viewed'],
    'sec.related': ['منتجات مشابهة', 'Similar products'],
    'sec.all': ['كل الأقسام', 'All categories'],
    'btn.order': ['اطلب', 'Order'],
    'btn.orderNow': ['اطلب الآن', 'Order now'],
    'btn.addCart': ['أضف للسلة', 'Add to cart'],
    'btn.wish': ['المفضلة', 'Wishlist'],
    'btn.details': ['التفاصيل', 'Details'],
    'btn.seeAll': ['كل المنتجات', 'All products'],
    'shop.tabs.cart': ['السلة', 'Cart'],
    'shop.tabs.wish': ['المفضلة', 'Wishlist'],
    'shop.whatsapp': ['كلم البائع', 'Contact seller'],
    'shop.empty': ['المتجر لسه فاضي — صاحبه بيضيف منتجاته قريب.', 'This store is empty — the owner is adding products soon.'],
    'shop.faq': ['أسئلة سريعة', 'Quick FAQ'],
    'shop.order.title': ['اطلب', 'Order'],
    'shop.cart.added': ['اتضاف للسلة ✅', 'Added to cart ✅'],
    'foot.about': ['متجرك؟', 'Store'],
    'foot.store': ['المتجر', 'Store'],
    'foot.marketers': ['للمسوّقين', 'For marketers'],
    'foot.help': ['المساعدة', 'Help'],
    'foot.cash': ['استلام الكاش باك', 'Claim cashback'],
    'foot.support': ['الدعم والمساعدة', 'Support'],
    'foot.returns': ['الاستبدال والاسترجاع', 'Returns & exchange'],
    'foot.privacy': ['الخصوصية', 'Privacy'],
    'foot.terms': ['سياسة الاستخدام', 'Terms'],
    'foot.rights': ['© 2026 لانج-lang — كل الحقوق محفوظة', '© 2026 lang-lang — All rights reserved'],
    'cart.title': ['سلة التسوق', 'Shopping cart'],
    'cart.empty': ['السلة فاضية', 'Your cart is empty'],
    'prod.orderTitle': ['اطلب المنتج دلوقتي', 'Order this product now'],
    'prod.stock': ['المتاح', 'In stock'],
    'prod.out': ['نفدت الكمية', 'Out of stock'],
    'bot.title': ['مساعد لانج', 'Lang assistant'],
    'bot.sub': ['اسأل عن منتج، شحن، أو أوردر', 'Ask about a product, shipping or an order'],
    'bot.ph': ['اكتب سؤالك…', 'Type your question…'],
    'bot.send': ['إرسال', 'Send'],
    'bot.fab': ['مساعد المتجر', 'Store assistant'],
    'lang.switch': ['English', 'العربية'],
    'site.brand': ['لانج-lang', 'Lang-lang'],
    'logo.sub': ['متجر منتجات', 'Product store'],
    'pd.media': ['فيديو وتفاصيل المنتج', 'Video & product details'],
    'pd.drive': ['تفاصيل المنتج وفيديوهاته على درايف', 'Product details & videos on Drive'],
    'pd.reviews': ['تقييمات العملاء', 'Customer reviews'],
    'pd.loading': ['بنحمّل…', 'Loading…'],
    'pd.noreviews': ['لسه مفيش تقييمات — كن أول واحد يقيّم المنتج.', 'No reviews yet — be the first to review.'],
    'pd.stock': ['المخزون', 'Stock'],
    'pd.pcs': ['قطعة', 'units'],
    'pd.pay': ['الدفع', 'Payment'],
    'pd.cod': ['عند الاستلام', 'On delivery'],
    'pd.ship': ['التوصيل', 'Delivery'],
    'pd.allgov': ['لكل محافظات مصر', 'To all Egyptian governorates'],
    'pd.updated': ['آخر تحديث', 'Last updated'],
    'pd.material': ['الخامة', 'Material'],
    'pd.warranty': ['الضمان', 'Warranty'],
    'pd.orderNow': ['اطلب دلوقتي', 'Order now'],
    'pd.zero': ['المنتج خلص من المخزن', 'Out of stock'],
    'pd.sizes': ['المقاسات', 'Sizes'],
    'pd.colors': ['الألوان', 'Colors'],
    'pd.details': ['تفاصيل المنتج', 'Product details'],
    'pd.notes': ['ملاحظات', 'Notes'],
    'pd.disc': ['خصم', 'Discount'],
    'pd.discOn': ['على القطعة التانية وكل اللي بعدها', 'on the second unit and beyond'],
    'pd.cashback': ['كاش باك', 'Cashback'],
    'pd.perUnit': ['على القطعة', 'per unit'],
    'pd.qty': ['الكمية', 'Qty'],
    'pd.inWish': ['في المفضلة', 'In wishlist'],
    'pd.specs': ['المواصفات', 'Specifications'],
    'pd.bundle': ['اطلبهم مع بعض (بندل)', 'Buy them together (bundle)'],
    'pd.loadbundle': ['بنحمّل البندل…', 'Loading bundle…'],
    'pd.loadrel': ['بنحمّل منتجات مشابهة…', 'Loading similar products…'],
    'pd.norel': ['مفيش منتجات مشابهة حاليًا.', 'No similar products right now.'],
    'foot.tagline': ['منتجات مختارة · دفع عند الاستلام · شحن لكل المحافظات', 'Selected products · Cash on delivery · Shipping everywhere'],
    'foot.pay': ['الدفع عند الاستلام', 'Cash on delivery'],
    'foot.chipShip': ['شحن لكل المحافظات', 'Shipping to all governorates'],
    'foot.chipReturn': ['استبدال خلال 14 يوم', '14-day exchange'],
    'foot.pitch': ['منتجات مختارة بعناية، أسعار واضحة، وطلب في دقيقة. الدفع عند الاستلام والشحن لكل المحافظات.', 'Carefully picked products, clear prices, order in a minute. Cash on delivery and shipping to all governorates.'],
    'foot.affiliate': ['برنامج المسوّقين', 'Marketers program'],
    'foot.how': ['ازاي أشتغل؟', 'How does it work?'],
    'foot.join': ['افتح حساب مسوّق', 'Create a marketer account'],
  };

  /* --- ترجمة تلقائية للنصوص الثابتة في كل الصفحات (عربي → إنجليزي) --- */
  var PHR = {
    'بنحمّل…': 'Loading…',
    'بنحمّل المنتج…': 'Loading product…',
    'تسجيل الدخول': 'Sign in',
    'دفع عند الاستلام': 'Cash on delivery',
    'شحن لكل المحافظات —': 'Shipping to all governorates —',
    'لانج': 'Lang',
    'بحث': 'Search',
    'الرئيسية': 'Home',
    '— أسعار واضحة وطلب في دقيقة': '— clear prices, order in a minute',
    'سجّل كمسوق': 'Join as marketer',
    'لانج — متجر منتجات': 'Lang — product store',
    'المحافظة': 'Governorate',
    'تصفح المنتجات': 'Browse products',
    'المتجر': 'Store',
    'لوحة المسوّق': 'Marketer panel',
    'سياسة الاستخدام': 'Terms of use',
    'الخصوصية': 'Privacy',
    'المدينة / المنطقة': 'City / area',
    'الاستبدال والاسترجاع': 'Returns & exchange',
    'برنامج المسوّقين': 'Marketers program',
    'المنتجات': 'Products',
    'تأكيد الطلب': 'Confirm order',
    'الإيميل': 'Email',
    'كل الطلبات': 'All orders',
    'المنتج': 'Product',
    'الإجمالي': 'Total',
    'الحالة': 'Status',
    'المسوّق': 'Marketer',
    'صفحات الهبوط': 'Landing pages',
    'اسم المنتج': 'Product name',
    'ظاهر': 'Visible',
    'مخفي': 'Hidden',
    'الكمية': 'Quantity',
    'موبايلك': 'Your mobile',
    'ملاحظات': 'Notes',
    'نظرة عامة': 'Overview',
    'طلباتي': 'My orders',
    'طلبات المنتجات': 'Product requests',
    'تسجيل الخروج': 'Sign out',
    'الطلب': 'Order',
    'العميل': 'Customer',
    'التاريخ': 'Date',
    'البونص': 'Bonus',
    'متجري': 'My store',
    'افتح حساب مسوّق': 'Create marketer account',
    'اختار المحافظة': 'Choose governorate',
    'الأقسام': 'Categories',
    'سلة التسوق': 'Shopping cart',
    'ملاحظات (اختياري)': 'Notes (optional)',
    'تحديث': 'Update',
    'مبيعات': 'Sales',
    'السعر': 'Price',
    'القسم': 'Category',
    'المخزون': 'Stock',
    'الدعم': 'Support',
    'شحن لكل المحافظات': 'Shipping to all governorates',
    'اطلب منتج': 'Request a product',
    'اسمك': 'Your name',
    'يتخصم من قيمة الأوردر': 'deducted from the order total',
    'كلمة السر': 'Password',
    'حاسبة الأرباح': 'Profit calculator',
    'مساعد الشغل': 'Work assistant',
    'الحساب': 'Account',
    'الدعم المباشر': 'Live support',
    '➕ أوردر جديد': '➕ New order',
    'إجمالي المبيعات': 'Total sales',
    'عمولة مؤكدة': 'Confirmed commission',
    'أسعار الشحن': 'Shipping rates',
    'مدة التوصيل': 'Delivery time',
    'انستا باي': 'InstaPay',
    'تحويل بنكي': 'Bank transfer',
    'العمولة': 'Commission',
    'اتسلّم': 'Received',
    'اسم المتجر': 'Store name',
    'الكاش باك': 'Cashback',
    'أسئلة وأجوبة': 'FAQ',
    'سياسة الاستبدال': 'Exchange policy',
    'إمتى بقبض؟': 'When do I get paid?',
    'حفظ المنتج': 'Save product',
    'عندي حساب': 'I have an account',
    'رقم الموبايل': 'Mobile number',
    'تأكيد كلمة السر': 'Confirm password',
    'نسيت كلمة السر': 'Forgot password',
    'تعيين كلمة سر جديدة': 'Set a new password',
    'تسليم': 'Delivery',
    'أسئلة سريعة': 'Quick FAQ',
    'اسمك بالكامل': 'Your full name',
    'المفضلة': 'Wishlist',
    'لوحة الأدمن': 'Admin panel',
    'العملاء': 'Customers',
    'المسوّقين': 'Marketers',
    'إدارة المنتجات': 'Manage products',
    'كاش باك العملاء': 'Customer cashback',
    'الموبايل': 'Mobile',
    'الاسم': 'Name',
    'الصلاحية': 'Validity',
    'مشاهدات': 'Views',
    'منتجات': 'products',
    'الكود': 'Code',
    'السعر (جنيه)': 'Price (EGP)',
    'إيميل الدعم': 'Support email',
    'متجر منتجات': 'Product store',
    'أسئلة شائعة': 'FAQ',
    'الدفع إزاي؟': 'How do I pay?',
    'العنوان بالتفصيل': 'Full address',
    'سعر المنتج': 'Product price',
    'الشحن': 'Shipping',
    'عرض خاص': 'Special offer',
    'إلغاء': 'Cancel',
    'سلة': 'Cart',
    'السلة': 'Cart',
    'اطلب الآن': 'Order now',
    'اطلب': 'Order',
    'دخول': 'Sign in',
    'تذكرني في هذا الجهاز': 'Remember me on this device',
    '👁 إظهار': '👁 Show',
    'تفاصيل العنوان': 'Address details',
    'رقم المحفظة أو انستا باي اللي تستلم عليه': 'Wallet or InstaPay number to receive on',
    'اسم المنتج المطلوب': 'Requested product name',
    'صورة المنتج (لينك صورة)': 'Product image (URL)',
    'السعر التقريبي في السوق (جنيه)': 'Approx. market price (EGP)',
    'تفاصيل المنتج': 'Product details',
    'اطلب المنتج دلوقتي': 'Order this product now',
    'منتجات بأسعار معلنة': 'products with clear prices',
    'توصيل لحد باب البيت': 'Delivered to your door',
    'مفيش دفع أونلاين': 'No online payment',
    'الكاش باك زيادة مننا — اختار تحبه إزاي.': 'Extra cashback from us — choose how you like it.',
    'طلبات': 'orders',
    'أوردر جديد': 'New order',
    'حفظ': 'Save',
    'إغلاق': 'Close',
    'التالي': 'Next',
    'السابق': 'Previous',
    'كل المنتجات': 'All products',
    'معاينة': 'Preview',
    'تعديل': 'Edit',
    'حذف': 'Delete',
    'إضافة': 'Add',
    'منتج جديد': 'New product',
    'الرئيسية |': 'Home |',
    'الكمية المتاحة': 'Available quantity',
    'كلم البائع': 'Contact seller',
    'كلم البائع على واتساب': 'Chat with the seller on WhatsApp',

    'الدفع عند الاستلام': 'Cash on delivery',
    'الاسم اللي المندوب يسأل عليه': 'The name the courier will ask for',
    'الشارع، رقم العمارة، علامة مميزة': 'Street, building number, a landmark',
    'وقت مناسب للتوصيل، مقاس، لون…': 'Preferred delivery time, size, color…',
    'الاسم بالكامل': 'Full name',
    '01xxxxxxxxx — رقمك إنت': '01xxxxxxxxx — your own number',
    'الشارع وعلامة مميزة': 'Street and a landmark',
    'أي تفاصيل تخص الأوردر': 'Any order details',
    'مثال: 01012345678 — محفظة / instapay@bank': 'e.g. 01012345678 — wallet / instapay@bank',
    'مثال: محمد أحمد علي': 'e.g. Mohamed Ahmed Ali',
    'الشارع، رقم العمارة، علامة مميزة ': 'Street, building number, a landmark',
    'أي تفاصيل تساعدنا': 'Any details that help us',
    '01xxxxxxxxx — لو مختلف': '01xxxxxxxxx — if different',
    '6 حروف على الأقل': 'At least 6 characters',
    'اكتبها تاني': 'Type it again',
    '01xxxxxxxxx': '01xxxxxxxxx',
    'دوّر على منتج… فوط، منشر، بروجكتور': 'Search products… towels, drying rack, projector',
    'دوّر على منتج…': 'Search products…',
    'اكتب عنوان الصفحة': 'Page title',
    'اختار المدينة': 'Select city',
    'اختار المحافظة': 'Select governorate',
    'مجاني': 'Free',    'لانج-lang — منتجات مختارة، أسعار واضحة، وطلب في دقيقة.': 'Lang-lang — selected products, clear prices, order in a minute.',
    'لو محتاج مساعدة كلّم البائع من الزرار فوق.': 'Need help? Message the seller using the button above.',
    'الدفع عند الاستلام · شحن لكل المحافظات · استبدال خلال 14 يوم': 'Cash on delivery · Shipping to all governorates · 14-day exchange',
    'اطلب الآن — الدفع عند الاستلام': 'Order now — pay on delivery',
    'تفاصيل العرض': 'Offer details',
    'أكمل بياناتك واطلب': 'Fill in your details and order',
    'الإجمالي المستحق عند الاستلام': 'Total due on delivery',
    'السعر النهائي بنأكده معاك على التليفون قبل الشحن.': 'We confirm the final price with you by phone before shipping.',
    'الدفع عند الاستلام — بتدفع للمندوب لما المنتج يوصلك في إيدك، بعد ما تتأكد منه.': 'Cash on delivery — you pay the courier once the product is in your hands and you\'ve checked it.',
    'الشحن بياخد قد إيه؟': 'How long does shipping take?',
    'من يوم لـ 3 أيام عمل حسب المحافظة، وبنكلمك على رقمك لتأكيد الطلب قبل الشحن.': '1–3 working days depending on your governorate; we call you to confirm before shipping.',
    'لو المنتج مش عاجبني؟': 'What if I don\'t like the product?',
    'تقدر ترجّعه أو تستبدله خلال 14 يوم من الاستلام، طالما بحالته ومعاه كل حاجته.': 'You can return or exchange it within 14 days of delivery, as long as it\'s in its original condition with everything included.',
    'البيانات بتاعتك بتستخدم في إيه؟': 'What do you use my data for?',
    'بس لتوصيل الطلب والتواصل معاك بخصوصه. مش بنشاركها مع أي حد تاني.': 'Only to deliver your order and contact you about it. We never share it with anyone else.',
    'الدفع عند الاستلام — بتدفع للمندوب لما المنتج يوصلك.': 'Cash on delivery — you pay the courier when the product arrives.',
    'الشحن بيتحدد حسب محافظتك ويظهر في ملخص الطلب قبل التأكيد.': 'Shipping depends on your governorate and shows in the order summary before you confirm.',
    'تقدر ترجّعه أو تستبدله خلال 14 يوم من الاستلام طالما بحالته.': 'You can return or exchange it within 14 days of delivery as long as it\'s in good condition.',
    'راجع اللي اخترته، عدّل الكميات، وخصم 7% بيتحسب تلقائي من القطعة التانية.': 'Review your picks, adjust quantities; a 7% discount applies automatically from the second unit.',
    'خصم 7% بيتحسب تلقائي على القطعة التانية وكل اللي بعدها من نفس المنتج.': '7% off applies automatically from the second unit of the same product.',
    'سجّل مرة واحدة، وخد رابط إحالة خاص بيك — كل طلب يجي منه بيتسجل باسمك بعمولته.': 'Sign up once and get your own referral link — every order from it is credited to you with its commission.',
    'سجّل مرة واحدة، خد رابط إحالة خاص بيك، وكل طلب ييجي منه بيتسجل باسمك بعمولته.': 'Sign up once, get your own referral link, and every order from it is credited to you with commission.',
    'برنامج المسوّقين بيمشي إزاي؟': 'How does the marketers program work?',
    'خد رابط الإحالة بتاعك': 'Get your referral link',
    'شارك المنتجات': 'Share products',
    'تابع الطلبات والعمولة': 'Track orders & commission',
    'عمولتك كام؟': 'How much is the commission?',
    'عمولة لكل قطعة': 'Commission per unit',
    'تزوّد عمولتك': 'Boost your commission',
    'دائم': 'Lifetime',
    'التيم والليدر': 'Team & leader',
    'لو انت ليدر: أي مسوّق يسجّل من رابطك بيبقى تحتك في نفس التيم.': 'If you\'re a leader, any marketer who signs up from your link joins your team.',
    'أرقام التيم بتتجمع مع أرقامك في التقارير العامة.': 'Team numbers add up with yours in the general report.',
    'العمولة بتتحسب إمتى؟': 'When is the commission counted?',
    'ازاي اشتغل مسوّق؟': 'How do I work as a marketer?',
    'كل حاجة في صفحة واحدة: الخطوات، العمولة، الكاش باك، البونص، والقبض.': 'Everything on one page: steps, commission, cashback, bonus and payouts.',
    'الخطوات': 'The steps',
    '1) سجّل حساب': '1) Create an account',
    '2) خُد كودك ولينكك': '2) Get your code & link',
    '3) اختار المنتج': '3) Pick the product',
    '4) ابعت اللينك أو سجّل أوردر': '4) Send the link or record an order',
    '5) تابع الطلب': '5) Track the order',
    '6) اقبض': '6) Get paid',
    'من صفحة «سجّل كمسوّق» — دقيقة واحدة، وبعدها بتدخل لوحة المسوّق.': 'From the “Join as marketer” page — one minute, then you\'re inside the marketer panel.',
    'من «نظرة عامة» هتلاقي كود التتبع واللينك القصير بتاع متجرك.': 'In “Overview” you\'ll find your tracking code and your store\'s short link.',
    'من كتالوج المنتجات: سعر المنتج، عمولتك لكل قطعة، والمخزون.': 'From the catalog: product price, your commission per unit, and stock.',
    'لو العميل جه من لينكك بيتحسب لك تلقائي، ولو كلّمك مباشرة سجّل الأوردر بنفسك (وتقدر تضيف أكتر من منتج لنفس العميل).': 'Orders from your link count for you automatically; if a customer contacts you directly, record the order yourself (you can add more than one product per customer).',
    'من «طلباتي»: الحالة، الملاحظات، وتفاصيل كل أوردر في صفحة منفصلة، وتقدر تكلم الإدارة في شات كل أوردر.': 'In “My orders”: status, notes and full details on a separate page, plus a chat with admin on every order.',
    'منتجات بتتباع فعلاً… بسعر واضح وطلب في دقيقة': 'Real products… clear prices, order in a minute',
    'كل المنتجات بأسعارها والمخزون المتاح — ابحث بالاسم أو اختار قسم.': 'All products with prices and available stock — search by name or pick a category.',
    'ادخل على حسابك — الدخول بيفتح لوحة المسوّق وكل صفحاتك.': 'Sign in to your account — it unlocks the marketer panel and all your pages.',
    'انضم كمسوّق واكسب من كل طلب': 'Join as a marketer and earn on every order',
    'افتح حساب جديد': 'Create a new account',
    'دخول': 'Sign in',
    'Forgot password؟': 'Forgot password?',
    '💰 استلام كاش باك الأوردر': '💰 Claim order cashback',
    'اعرض كاش باكي': 'Show my cashback',
    'اكتب رقم الموبايل اللي طلبت بيه من لانج، وهنوريك الكاش باك المتاح واللي بيتاح بعد 14 يوم من التسليم، وتختار تستلمه إزاي.': 'Enter the mobile number you ordered with and we\'ll show your available cashback, what unlocks 14 days after delivery, and how to claim it.',
    'كود خصم على أوردر جديد': 'Discount code for a new order',
    'إزاي بيشتغل الكاش باك؟': 'How does cashback work?',
    'لما تطلب، لو المنتج عليه كاش باك بيظهر في الأوردر.': 'When you order, any cashback on the product shows on the order.',
    'تقدر تستلمه محفظة، انستا باي، تحويل بنكي، أو كود خصم على أوردر جديد.': 'Claim it to a wallet, InstaPay, bank transfer, or as a discount code for a new order.',
    'بعد ما تبعت الطلب من هنا، الإدارة بتراجعه وبتحوّل المبلغ، وبيظهر «مدفوع» في حسابك.': 'After you submit the request here, admin reviews it and transfers the amount; it then shows as “paid” in your account.',
    'اطلب من المتجر': 'Order from the store',
    'الطلبات': 'Orders',
    'الحسابات والأرقام': 'Accounts & numbers',
    'المتاجر': 'Stores',
    'إضافة منتج': 'Add product',
    'المسوّقون': 'Marketers',
    'سحب العمولات': 'Commission withdrawals',
    'الإعدادات': 'Settings',
    'بيانات الموقع': 'Site data',
    'أسئلة وأجوبة الدعم': 'Support FAQ',
    'إعدادات المساعد': 'Assistant settings',
    'إدارة المتجر بالكامل': 'Full store management',
    'حاول تاني': 'Try again',
    'محتاج تسجيل دخول': 'Sign-in required',
    'أدمن': 'Admin',
    'حساب عادي': 'Regular account',
    'حفظ الحساب': 'Save account',
    'تفريغ': 'Clear',
    'آخر دخول': 'Last login',
    'نظرة عامة على الموقع': 'Site overview',
    'تحديث الأرقام': 'Refresh numbers',
    'الطلبات حسب المصدر': 'Orders by source',
    'متاجر المسوّقين': 'Marketer stores',
    'صفحات': 'Pages',
    'اتعمل': 'Created',
    'الصفحة': 'Page',
    'حالة': 'Status',
    'السبب / تعديل': 'Reason / edit',
    'دليل منتجات الموقع': 'Site products index',
    'إضافة/تعديل منتجات من شيت إكسل': 'Add/edit products from an Excel sheet',
    '📤 تحميل منتجاتي في شيت': '📤 Export my products to a sheet',
    '📥 استيراد شيت إكسل': '📥 Import Excel sheet',
    'إضافة منتج جديد': 'Add new product',
    'عادي': 'Normal',
    'مميز': 'Featured',
    'منتج جديد (تفريغ الفورم)': 'New product (clear form)',
    'طلبات المنتجات من المسوّقين': 'Product requests from marketers',
    'أسعار الشحن لكل محافظة': 'Shipping rates per governorate',
    'حفظ الكل': 'Save all',
    'إعدادات الذكاء الاصطناعي': 'AI settings',
    'حفظ الإعدادات': 'Save settings',
    'اختبار الاتصال': 'Test connection',
    'تشخيص متقدم': 'Advanced diagnostics',
    'تحديث الحالة': 'Refresh status',
    'ولّد باندل لكل المنتجات': 'Generate bundles for all products',
    'بيانات الموقع والدعم': 'Site & support data',
    'حفظ البيانات': 'Save data',
    'إضافة قسم': 'Add category',
    'طلبات سحب العمولة': 'Commission withdrawal requests',
    'قيد المراجعة': 'Under review',
    'مقبول': 'Approved',
    'مرفوض': 'Rejected',
    'الرقم': 'Number',
    'اتلغى': 'Cancelled',
    'مرتجع': 'Returned',
    'إجمالي': 'Total',
    'آخر طلب': 'Last order',
    'كود المسوّق': 'Marketer code',
    'مدفوع': 'Paid',
    'كود الخصم': 'Discount code',
    'بياناتي': 'My data',
    'لوحتي': 'Dashboard',
    'المحفظة والعمولات': 'Wallet & commissions',
    'التسويق': 'Marketing',
    'كتالوج المنتجات': 'Products catalog',
    'متجري وصفحاتي': 'My store & pages',
    'ازاي تشتغل': 'How it works',
    'فريقي والإحالات': 'My team & referrals',
    'بياناتي وإعداداتي': 'My data & settings',
    'الرجوع للمتجر': 'Back to store',
    '📦 طلب منتج': '📦 Product request',
    'كود التتبع واللينك القصير': 'Tracking code & short link',
    'مهم جدًا': 'Very important',
    'كود التتبع بتاعك': 'Your tracking code',
    'انسخ اللينك القصير': 'Copy the short link',
    'انسخ الكود': 'Copy the code',
    'التقارير العامة': 'General report',
    'أرقامك لحظة بلحظة': 'Your numbers, live',
    'إجمالي الطلبات من رابطك': 'Total orders from your link',
    'قيمة الطلبات المسجلة': 'Value of recorded orders',
    'عمولة معلّقة': 'Pending commission',
    'بتتأكد بعد التسليم': 'Confirmed after delivery',
    'جاهزة للتحويل': 'Ready to withdraw',
    'طلبات اليوم': 'Today\'s orders',
    'أوردرات النهاردة': 'Orders placed today',
    'طلبات الأسبوع': 'This week\'s orders',
    'آخر 7 أيام': 'Last 7 days',
    'طلبات الشهر': 'This month\'s orders',
    'آخر 30 يوم': 'Last 30 days',
    'إجمالي الطلبات': 'Total orders',
    'أرباح تم سحبها': 'Withdrawn earnings',
    'مدفوعة لك': 'Paid to you',
    'إجمالي الأرباح': 'Total earnings',
    'مؤكدة + مدفوعة': 'Confirmed + paid',
    'نسبة التسليم': 'Delivery rate',
    'من إجمالي الطلبات': 'of all orders',
    'نسبة التأكيد': 'Confirmation rate',
    'مؤكد وما بعده': 'Confirmed and beyond',
    'آخر الطلبات': 'Recent orders',
    'سعر الشحن': 'Shipping price',
    'بتتحسب تلقائي حسب المحافظة': 'Calculated automatically by governorate',
    'طلباتي ومبيعاتي': 'My orders & sales',
    'تصدير CSV': 'Export CSV',
    'معلّقة': 'Pending',
    'طلبات لسه ماتسلّمتش': 'not delivered yet',
    'مؤكدة': 'Confirmed',
    'مستحقة لك': 'owed to you',
    'اتحوّلت قبل كده': 'already transferred',
    'متاح للسحب': 'Available to withdraw',
    'بعد استبعاد الطلبات المعلّقة': 'pending orders excluded',
    'اطلب سحب عمولتك': 'Request a commission withdrawal',
    'أقل مبلغ 50 ج': 'Minimum 50 EGP',
    'محفظة فودافون كاش': 'Vodafone Cash wallet',
    'محفظة أورنج كاش': 'Orange Cash wallet',
    'محفظة وي باي': 'WE Pay wallet',
    'محفظة اتصالات كاش': 'Etisalat Cash wallet',
    'إرسال طلب السحب': 'Send withdrawal request',
    'بونص اليوم': 'Today\'s bonus',
    'بونص الشهر': 'This month\'s bonus',
    'الطلبات المتسلّمة': 'Delivered orders',
    'الفترة': 'Period',
    'طلبات متسلّمة': 'Delivered orders',
    'سجل السحوبات': 'Withdrawals log',
    'المبلغ': 'Amount',
    'الوسيلة': 'Method',
    'ملاحظة الأدمن': 'Admin note',
    'سجل العمولات': 'Commissions log',
    'النوع': 'Type',
    'أعضاء الفريق': 'Team members',
    'مسوّقين تحتك': 'marketers under you',
    'طلبات الفريق': 'Team orders',
    'كل أوردرات التيم': 'all team orders',
    'اتسلّم من الفريق': 'delivered by the team',
    'أوردرات مكتملة': 'completed orders',
    'عمولات الفريق': 'Team commissions',
    'محسوبة على الأعضاء': 'counted on members',
    'المسوّقين اللي جبتهم': 'Marketers you brought',
    'كود الإحالة': 'Referral code',
    'الأوردرات': 'Orders',
    'الفلوس': 'Money',
    'تصفير': 'Reset',
    'أوردرات متسلّمة متوقعة': 'expected delivered orders',
    'عمولتك المتوقعة': 'Your expected commission',
    'مسح المحادثة': 'Clear chat',
    'ابعت': 'Send',
    'منتجات مرشّحة ليك': 'Recommended for you',
    'حدّث الترشيح': 'Refresh recommendations',
    'حلّلها بالـAI': 'Analyze with AI',
    'بنحسب…': 'Calculating…',
    'الأعلى عمولة': 'Highest commission',
    'الأقل سعر': 'Lowest price',
    'الأغلى سعر': 'Highest price',
    'عرض منتجات أكتر': 'Show more products',
    '📦 اطلب منتج جديد': '📦 Request a new product',
    'تغيير كلمة السر': 'Change password',
    'حساب مسوّق جديد': 'New marketer account',
    'اسم المتجر ورقم الدعم والألوان': 'Store name, support number & colors',
    'حفظ بيانات المتجر': 'Save store data',
    'افتح متجري': 'Open my store',
    'صور المتجر والبانر': 'Store & banner images',
    'حفظ الصور والبانر': 'Save images & banner',
    'معاينة المتجر': 'Preview store',
    'منتجاتي': 'My products',
    'من منتجات لانج بس': 'from Lang products only',
    '＋ صفحة عرض جديدة': '＋ New offer page',
    'الشغل بيمشي إزاي؟': 'How does it work?',
    'أهم اللي بيسألوا عليه': 'Most asked',
    'العمولة': 'Commission',
    'البونص': 'Bonus',
    'أحدث المنتجات': 'Newest products',
    'الأكثر مبيعًا': 'Best sellers',
    'الأكثر مشاهدة': 'Most viewed',
    'كل الأقسام': 'All categories',
    'عرض المزيد': 'Show more',
    'بنحمّل السلة…': 'Loading cart…',
    'ملخص الطلب': 'Order summary',
    'إتمام الطلب': 'Checkout',
    'بيانات التوصيل': 'Delivery details',
    'أضف منتجات تانية': 'Add more products',
    'اعرض كاش باكي': 'Show my cashback',
    'فودافون كاش / محفظة موبايل': 'Vodafone Cash / mobile wallet',
    'اطلب استلام الكاش باك': 'Request cashback claim',
    '14 يوم': '14 days',
    'كود من 6 أرقام': '6-digit code',
    'ابعت الكود': 'Send code',
    'رجوع لتسجيل الدخول': 'Back to sign in',
    'ازاي اشتغل': 'How it works',
    'دعم واتساب': 'WhatsApp support',
    'ابدأ محادثة واتساب': 'Start a WhatsApp chat',
    'راسلنا بالإيميل': 'Email us',
    'متابعة الأوردر': 'Track your order',
    'عمولات المسوّقين': 'Marketer commissions',
    'منتج': 'Product',
    'اطلب المنتج': 'Order the product',
    'صفحة العرض': 'Offer page',
    'الدعم والمساعدة': 'Help & support',
    'رجوع للمتجر': 'Back to store',
    'الأسئلة الشائعة': 'FAQ',
    'الخصوصية': 'Privacy',
    'سياسة الاستخدام': 'Terms of use',
    'الاستبدال والاسترجاع': 'Returns & exchange',
    'الدفع بيتم إزاي؟': 'How do I pay?',
    'الشحن بكام؟': 'How much is shipping?',
    'ممكن أرجّع المنتج؟': 'Can I return the product?',
    'الشحن بيوصل في كام يوم؟': 'How many days does shipping take?',
    'إمتى بقبض العمولة؟': 'When do I get the commission?',
    'عمولة المسوّق بتتحسب إزاي؟': 'How is the marketer commission calculated?',
    'المنتج': 'Product',
    'انت': 'You',
    'م': 'E',
    'افتح المتجر': 'Open the store',
    'افتح لوحة المسوّق': 'Open marketer panel',
    'سجّل حساب مسوّق': 'Create a marketer account',
    'سجّل كمسوّق': 'Join as marketer',
    'ادخل من هنا': 'Sign in here',
    'عندي حساب': 'I have an account',
    'افتح الحساب': 'Create account',
    'اختار المحافظة الأول': 'Choose your governorate first',
    '(اختياري)': '(optional)',
    'احفظ كلمة السر': 'Save password',
    'مفيش كود؟ اطلب كود جديد': 'No code? Request a new one',
    'ثانية واحدة…': 'One second…',
    'بنحوّلك للمنتج': 'Taking you to the product',
    'أضف للسلة': 'Add to cart',
    'أضف': 'Add',
    'سعر': 'Price',
    'جنيه': 'EGP'
  };
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };
  function trText(txt) {
    var k = String(txt).replace(/\s+/g, ' ').trim();
    if (!k) return null;
    return PHR[k] || null;
  }
  var SKIPN = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1, OPTION: 0 };
  function trCore(k) { return PHR[k] || null; }
  function trText(txt) {
    var raw = String(txt == null ? '' : txt);
    var k = raw.replace(/\s+/g, ' ').trim();
    if (!k) return null;
    var v = PHR[k];
    if (v) return raw.replace(k, v);
    /* لو فيه إيموجي/رموز حوالين النص: نجرّب النص الصافي وبعدين نرجّع الرموز */
    var m = k.match(/^([^\u0621-\u064A]*)([\u0621-\u064A][\s\S]*?)([^\u0621-\u064A]*)$/);
    if (m) {
      var core = m[2].replace(/\s+/g, ' ').trim();
      if (PHR[core]) return raw.replace(k, m[1] + PHR[core] + m[3]);
    }
    return null;
  }
  function walk(node) {
    var kids = node.childNodes;
    if (!kids) return;
    for (var i = 0; i < kids.length; i++) {
      var n = kids[i];
      if (n.nodeType === 3) {
        if (!/[\u0600-\u06FF]/.test(n.nodeValue)) continue;
        var p = n.parentNode;
        if (!p || SKIPN[p.nodeName]) continue;
        if (p.closest && (p.closest('[data-i18n]') || p.closest('[data-no-i18n]'))) continue;
        var t = trText(n.nodeValue);
        if (t) n.nodeValue = t;
      } else if (n.nodeType === 1) {
        var ph = n.getAttribute && n.getAttribute('placeholder');
        if (ph) { var v1 = trText(ph); if (v1) n.setAttribute('placeholder', v1); }
        var ti = n.getAttribute && n.getAttribute('title');
        if (ti) { var v2 = trText(ti); if (v2) n.setAttribute('title', v2); }
        var al = n.getAttribute && n.getAttribute('aria-label');
        if (al) { var v3 = trText(al); if (v3) n.setAttribute('aria-label', v3); }
        if (SKIPN[n.nodeName]) continue;
        walk(n);
      }
    }
  }
  function trTitle() {
    if (lang !== 'en') return;
    if (!document.title || !/[\u0600-\u06FF]/.test(document.title)) return;
    var parts = document.title.split('|');
    for (var i = 0; i < parts.length; i++) {
      var t = trText(parts[i]);
      if (t) parts[i] = ' ' + t.trim() + ' ';
    }
    document.title = parts.join('|').replace(/\s+/g, ' ').trim();
  }
  function autoPass(root) {
    if (lang !== 'en') return;
    var r = root || document.body;
    if (!r) return;
    try { walk(r); } catch (e) {}
    try { trTitle(); } catch (e2) {}
  }
  function watch() {
    if (lang !== 'en' || typeof MutationObserver === 'undefined' || !document.body) return;
    var pending = null;
    new MutationObserver(function (ms) {
      var has = ms.some(function (m) { return m.addedNodes && m.addedNodes.length; });
      if (!has) return;
      if (pending) clearTimeout(pending);
      pending = setTimeout(function () { autoPass(document.body); }, 120);
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* أسماء الألوان عربي ↔ إنجليزي (بتُستخدم في شيبس الكارت) */
  var COLORS_EN = {
    'اسود':'Black','أسود':'Black','ابيض':'White','أبيض':'White','احمر':'Red','أحمر':'Red',
    'ازرق':'Blue','أزرق':'Blue','اخضر':'Green','أخضر':'Green','اصفر':'Yellow','أصفر':'Yellow',
    'رمادي':'Gray','بني':'Brown','بيج':'Beige','وردي':'Pink','بنفسجي':'Purple','تركواز':'Teal',
    'ذهبي':'Gold','فضي':'Silver','كحلي':'Navy','برتقالي':'Orange','سماوي':'Sky blue',
    'موف':'Mauve','نبيتي':'Burgundy','زيتي':'Olive','لبني':'Light blue','كريمي':'Cream'
  };
  function color(v) {
    var k = String(v == null ? '' : v).trim();
    if (lang !== 'en') return k;
    return COLORS_EN[k] || k;
  }
  function readLang() {
    try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch (e) { return 'ar'; }
  }
  var lang = readLang();

  function t(k) {
    var v = D[k];
    if (!v) return '';
    return v[lang === 'en' ? 1 : 0];
  }
  function apply(root) {
    var r = root || document;
    Array.prototype.forEach.call(r.querySelectorAll('[data-i18n]'), function (el) {
      var k = el.getAttribute('data-i18n');
      var v = D[k];
      if (!v) return;
      if (!el.getAttribute('data-ar')) el.setAttribute('data-ar', el.textContent);
      el.textContent = v[lang === 'en' ? 1 : 0];
    });
    Array.prototype.forEach.call(r.querySelectorAll('[data-i18n-ph]'), function (el) {
      var k = el.getAttribute('data-i18n-ph');
      var v = D[k];
      if (!v) return;
      if (!el.getAttribute('data-ar-ph')) el.setAttribute('data-ar-ph', el.getAttribute('placeholder') || '');
      el.setAttribute('placeholder', v[lang === 'en' ? 1 : 0]);
    });
    Array.prototype.forEach.call(r.querySelectorAll('[data-i18n-aria]'), function (el) {
      var k = el.getAttribute('data-i18n-aria');
      var v = D[k];
      if (v) { el.setAttribute('aria-label', v[lang === 'en' ? 1 : 0]); el.setAttribute('title', v[lang === 'en' ? 1 : 0]); }
    });
    document.documentElement.setAttribute('data-lang', lang);
    document.documentElement.setAttribute('dir', lang === 'en' ? 'ltr' : 'rtl');
    autoPass(root || document.body);
    Array.prototype.forEach.call(document.querySelectorAll('[data-lang-btn]'), function (b) {
      b.textContent = lang === 'en' ? 'العربية' : 'English';
      b.setAttribute('title', lang === 'en' ? 'التبديل للعربي' : 'Switch to English');
    });
  }
  function set(l) {
    lang = (l === 'en') ? 'en' : 'ar';
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    apply();
    try { document.dispatchEvent(new CustomEvent('ds:lang', { detail: { lang: lang } })); } catch (e) {}
    /* إعادة تحميل عشان كل النصوص اللي بتترندر بالجافاسكريبت تتحدّث فورًا */
    setTimeout(function () { try { location.reload(); } catch (e) {} }, 60);
  }
  function toggle() { set(lang === 'en' ? 'ar' : 'en'); }
  function btn() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'lang-btn tb-lang';
    b.setAttribute('data-lang-btn', '1');
    b.textContent = lang === 'en' ? 'العربية' : 'English';
    b.onclick = function (e) { e.preventDefault(); toggle(); };
    return b;
  }
  function mount() {
    /* زرار التبديل في الشريط العلوي */
    var links = document.querySelector('.topbar .tb-links');
    if (links && !links.querySelector('[data-lang-btn]')) links.appendChild(btn());
    /* لو مفيش شريط علوي: زرار في هيدر الصفحة نفسه */
    if (!links) {
      var hin = document.querySelector('.header-in');
      if (hin && !hin.querySelector('[data-lang-btn]')) {
        var bh = btn();
        bh.className = 'lang-btn head-lang';
        hin.appendChild(bh);
      }
    }
    /* وفي هيدر متجر المسوّق */
    var shopTop = document.querySelector('.shop-top');
    if (shopTop && !shopTop.querySelector('[data-lang-btn]')) {
      var b2 = btn();
      b2.className = 'shop-lang';
      shopTop.appendChild(b2);
    }
    apply();
  }
  window.I18N = { t: t, apply: apply, set: set, toggle: toggle, lang: function () { return lang; }, btn: btn, mount: mount, auto: autoPass, watch: watch, color: color };
  function boot() { mount(); watch(); setTimeout(function () { autoPass(document.body); }, 400); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
