// بيانات المتجر والاتصال بـ Supabase
// المفتاح ده «publishable» — آمن إنه يبان في المتصفح، والحماية كلها في قواعد RLS على قاعدة البيانات.

export const SUPABASE_URL = 'https://qdckpxjpfcfmneafyads.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_oy-y3u_dxKHb31uoiaescg_PHZuG6rQ';

// كل جداول المتجر في schema مستقل اسمه maison جوه نفس مشروع حساباتك —
// مفيش أي لمس لجداول التطبيق التاني (public).
export const SCHEMA = 'maison';
export const BUCKET = 'maison-images';

// مفتاح VAPID العام — مفتاح عام بطبيعته، بيستخدمه المتصفح عشان يسجّل الجهاز للإشعارات.
// المفتاح الخاص مكانه أسرار المشروع في Supabase، مش هنا.
export const VAPID_PUBLIC_KEY = 'BCxzr0EYYlKkJYSwvZSFqyeP-2x2CLOtR7Q1fArZlou03dc1qsM68xGD_j4BPI9fkJxN4nZrJTKG8PMYCpNKhpY';
export const PUSH_FN_URL = 'https://qdckpxjpfcfmneafyads.supabase.co/functions/v1/maison-push';

// القيم دي بتتغيّر من لوحة التحكم (تاب الإعدادات) — اللي هنا مجرد بداية لو الإعدادات مش موجودة.
export const BRAND = {
  name: 'Maison ANAS',
  line: 'عطور',
  whatsapp: '',
  whatsappLocal: '',
  phone: '',
  phoneLocal: '',
  instapay: '',
  vodafone: '',
  shippingNote: 'التوصيل لكل محافظات مصر',
  facebook: '',
  social2: '',
  social2Label: '',
  deliveryTime: '',
  aboutText: '',
  couponCode: '',
  couponPercent: 0,
  couponEnabled: false,
};

// نصوص الأسئلة الشائعة — بتتعدل من اللوحة، واللي فاضي منها مش بيظهر للزائر
export const FAQ = {
  shipping: '',
  time: '',
  returns: '',
  longevity: 'الثبات مكتوب في صفحة كل عطر في خانة «الثبات»، وبيختلف حسب نوع العطر وطريقة الاستخدام.',
  size: 'كل عطر فيه مقاساته وأسعاره. مقاس ٥ مل للتجربة قبل ما تشتري الحجم الكبير.',
};

export function applySettings(map) {
  if (!map) return;
  const digits = (v) => String(v == null ? '' : v).replace(/\D/g, '');
  const set = (v) => String(v == null ? '' : v).trim();
  if (set(map.brand_name)) BRAND.name = set(map.brand_name);
  if (set(map.brand_line)) BRAND.line = set(map.brand_line);
  if (digits(map.whatsapp)) {
    BRAND.whatsappLocal = digits(map.whatsapp);
    BRAND.whatsapp = digits(map.whatsapp);
  }
  if (digits(map.phone)) {
    BRAND.phoneLocal = digits(map.phone);
    BRAND.phone = digits(map.phone);
  }
  if (digits(map.instapay)) BRAND.instapay = digits(map.instapay);
  if (digits(map.vodafone_cash)) BRAND.vodafone = digits(map.vodafone_cash);
  if (set(map.shipping_note)) BRAND.shippingNote = set(map.shipping_note);
  if (set(map.facebook_url)) BRAND.facebook = set(map.facebook_url);
  if (set(map.social2_url)) BRAND.social2 = set(map.social2_url);
  if (set(map.social2_label)) BRAND.social2Label = set(map.social2_label);
  if (set(map.delivery_time)) BRAND.deliveryTime = set(map.delivery_time);
  if (set(map.about_text)) BRAND.aboutText = set(map.about_text);
  if (set(map.coupon_code)) BRAND.couponCode = set(map.coupon_code);
  if (set(map.coupon_percent)) BRAND.couponPercent = Number(set(map.coupon_percent)) || 0;
  BRAND.couponEnabled = String(map.coupon_enabled || '') === '1';
  if (set(map.faq_shipping)) FAQ.shipping = set(map.faq_shipping);
  if (set(map.faq_time)) FAQ.time = set(map.faq_time);
  if (set(map.faq_returns)) FAQ.returns = set(map.faq_returns);
  if (set(map.faq_longevity)) FAQ.longevity = set(map.faq_longevity);
  if (set(map.faq_size)) FAQ.size = set(map.faq_size);
  if (set(map.category_order)) applyCategoryOrder(map.category_order);
}

// الأقسام: الترتيب هنا هو الترتيب الافتراضي، وصاحب المتجر بيغيّره من اللوحة
export const CATEGORIES = [
  { key: 'men', label: 'رجالي' },
  { key: 'women', label: 'حريمي' },
  { key: 'unisex', label: 'يونيسكس' },
  { key: 'oud', label: 'عود' },
  { key: 'room', label: 'معطرات جو' },
];

export const catLabel = (key) => (CATEGORIES.find((c) => c.key === key) || {}).label || '';

// ترتيب الأقسام بييجي من اللوحة (settings.category_order = men,women,...)
// أي قسم مش مذكور بيفضل في آخره، وأي قسم جديد في الكود مش بيتوه.
export function applyCategoryOrder(orderStr) {
  const keys = String(orderStr || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!keys.length) return;
  const current = CATEGORIES.slice();
  const ordered = keys.map((k) => current.find((c) => c.key === k)).filter(Boolean);
  current.forEach((c) => { if (!keys.includes(c.key)) ordered.push(c); });
  CATEGORIES.length = 0;
  CATEGORIES.push(...ordered);
}

export const STATUS = {
  new: { label: 'جديد', cls: 'st-new' },
  confirmed: { label: 'تم التأكيد', cls: 'st-confirmed' },
  shipped: { label: 'في الشحن', cls: 'st-shipped' },
  delivered: { label: 'اتسلّم', cls: 'st-delivered' },
  cancelled: { label: 'ملغي', cls: 'st-cancelled' },
};

export const PAYMENT = {
  cod: 'الدفع عند الاستلام',
  transfer: 'تحويل إنستاباي / فودافون كاش',
};

// مقاسات جاهزة بتظهر كأزرار سريعة في محرر المنتج
export const SIZE_PRESETS = ['٥ مل', '٥٠ مل', '١٠٠ مل', '٢٠٠ مل'];
