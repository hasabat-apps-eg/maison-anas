import {
  db, upsert, signIn, currentUser, signOut, changePassword, getSession,
  uploadImage, deleteImage, imageUrl, requestRecovery, setPasswordWithToken, emailFromToken, saveSettings,
} from './api.js?v=1';
import { BRAND, STATUS, PAYMENT, CATEGORIES, catLabel, VAPID_PUBLIC_KEY, PUSH_FN_URL, SIZE_PRESETS } from './config.js?v=1';
import { esc, money, toast, waLink, firstImage, sizesOf } from './ui.js?v=1';

const $ = (id) => document.getElementById(id);
const loginBox = $('login');
const app = $('app');

/* ================= الدخول ================= */
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('loginErr');
  err.classList.add('hidden');
  const btn = $('loginBtn');
  btn.disabled = true;
  btn.textContent = 'بندخل…';
  try {
    await signIn($('email').value.trim(), $('pass').value);
    const ok = await boot();
    if (!ok) {
      err.textContent = 'الحساب ده مش حساب صاحب المتجر.';
      err.classList.remove('hidden');
      signOut();
      loginBox.classList.remove('hidden');
      app.classList.add('hidden');
    }
  } catch (ex) {
    err.textContent = /invalid|grant/i.test(ex.message) ? 'الإيميل أو كلمة السر غلط.' : ex.message;
    err.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'دخول';
  }
});

$('logout').addEventListener('click', () => {
  signOut();
  location.reload();
});

async function boot() {
  const user = await currentUser();
  if (!user) {
    loginBox.classList.remove('hidden');
    app.classList.add('hidden');
    return false;
  }
  // هل المستخدم ده أدمن؟ (السياسة بتسمحله يقرأ صفه بس)
  let admin = [];
  try {
    admin = await db.getAuth(`admins?select=user_id&user_id=eq.${user.id}`);
  } catch {
    admin = [];
  }
  if (!admin.length) {
    loginBox.classList.remove('hidden');
    app.classList.add('hidden');
    return false;
  }
  loginBox.classList.add('hidden');
  app.classList.remove('hidden');
  $('accEmail').textContent = user.email || '';
  await Promise.all([loadOrders(), loadProducts(), loadSettingsForm()]);
  $('topName').textContent = 'لوحة التحكم';
  return true;
}

/* ================= التابات ================= */
document.querySelectorAll('.tabs button').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    ['orders', 'products', 'settings', 'account'].forEach((t) => $('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab));
  })
);

/* ================= الإعدادات ================= */
const SETTING_FIELDS = [
  ['brand_name', 's_name'],
  ['brand_line', 's_line'],
  ['whatsapp', 's_wa'],
  ['phone', 's_ph'],
  ['instapay', 's_ip'],
  ['vodafone_cash', 's_vc'],
  ['facebook_url', 's_fb'],
  ['shipping_note', 's_ship'],
  ['delivery_time', 's_dtime'],
  ['about_text', 's_about'],
  ['brand_image', 's_bimg'],
  ['faq_shipping', 's_faqship'],
  ['faq_time', 's_faqtime'],
  ['faq_returns', 's_faqret'],
  ['faq_longevity', 's_faqlong'],
  ['faq_size', 's_faqsize'],
  ['coupon_code', 's_ccode'],
  ['coupon_percent', 's_cpct'],
];

let catOrder = CATEGORIES.map((c) => c.key);

function renderCatOrder() {
  const box = $('catOrder');
  if (!box) return;
  box.innerHTML = catOrder
    .map(
      (k, i) => `<div class="co-row">
        <span class="co-name">${catLabel(k)}</span>
        <button type="button" class="btn sm ghost" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="طلّع ${catLabel(k)}">↑</button>
        <button type="button" class="btn sm ghost" data-down="${i}" ${i === catOrder.length - 1 ? 'disabled' : ''} aria-label="نزّل ${catLabel(k)}">↓</button>
      </div>`
    )
    .join('');
}

if ($('catOrder')) {
  $('catOrder').addEventListener('click', (e) => {
    const up = e.target.closest('[data-up]');
    const down = e.target.closest('[data-down]');
    if (!up && !down) return;
    const i = Number((up || down).dataset[up ? 'up' : 'down']);
    const j = up ? i - 1 : i + 1;
    if (j < 0 || j >= catOrder.length) return;
    const tmp = catOrder[i];
    catOrder[i] = catOrder[j];
    catOrder[j] = tmp;
    renderCatOrder();
  });
  renderCatOrder();
}

async function loadSettingsForm() {
  const err = $('setErr');
  err.classList.add('hidden');
  try {
    const rows = await db.get('settings?select=key,value');
    const map = {};
    rows.forEach((r) => { map[r.key] = r.value; });
    SETTING_FIELDS.forEach(([key, id]) => { if ($(id)) $(id).value = map[key] || ''; });
    $('s_cen').checked = String(map.coupon_enabled || '') === '1';
    paintCouponState();
    if (map.category_order) {
      const keys = map.category_order.split(',').map((s) => s.trim()).filter(Boolean);
      const known = CATEGORIES.map((c) => c.key);
      catOrder = keys.filter((k) => known.includes(k));
      known.forEach((k) => { if (!catOrder.includes(k)) catOrder.push(k); });
      renderCatOrder();
    }
  } catch (e) {
    err.textContent = 'مش عارف أجيب الإعدادات دلوقتي.';
    err.classList.remove('hidden');
    console.error(e);
  }
}

// حالة الكود بتظهر صريحة في اللوحة
function paintCouponState() {
  const on = $('s_cen').checked;
  const code = $('s_ccode').value.trim();
  const pct = parseInt($('s_cpct').value, 10);
  const el = $('couponState');
  if (!el) return;
  if (!on) {
    el.textContent = 'مقفول — خانة الكود مش بتظهر للعميل والكود مرفوض.';
    el.className = 'small muted';
    return;
  }
  if (!code || !(pct > 0)) {
    el.textContent = 'مفتوح، بس محتاج تكتب الكود والنسبة عشان يشتغل.';
    el.className = 'small err-text';
    return;
  }
  el.textContent = `مفتوح — العميل هيشوف خانة «كود خصم» ويقدر يستخدم «${code}» بخصم ${pct}%.`;
  el.className = 'small ok-text';
}
['s_cen', 's_ccode', 's_cpct'].forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('input', paintCouponState), el.addEventListener('change', paintCouponState);
});

// رفع صورة البراند (قارورة) — بتتحفظ في نفس الـbucket ومسارها بيتكتب في الخانة
$('f_bimg').addEventListener('change', async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  const note = $('bimgNote');
  if (!file) return;
  note.textContent = 'بنرفع الصورة…';
  try {
    const path = await uploadImage(file, 'brand');
    $('s_bimg').value = path;
    note.textContent = 'اترفعت. دوس «حفظ الإعدادات» عشان تظهر في الموقع.';
  } catch (err) {
    note.textContent = 'الرفع فشل: ' + (err.message || 'جرّب تاني');
  }
});

$('setForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('setErr');
  const ok = $('setOk');
  err.classList.add('hidden');
  ok.classList.add('hidden');
  const val = (id) => $(id).value.trim();
  const digits = (v) => v.replace(/\D/g, '');
  if (!val('s_name')) {
    err.textContent = 'اسم البراند فاضي.';
    err.classList.remove('hidden');
    return;
  }
  if ($('s_cen').checked) {
    const pct = parseInt(val('s_cpct'), 10);
    if (!val('s_ccode') || !(pct > 0)) {
      err.textContent = 'كود الخصم مفتوح: اكتب الكود والنسبة (١–٩٠)، أو اقفله.';
      err.classList.remove('hidden');
      return;
    }
  }
  const btn = $('setSave');
  btn.disabled = true;
  btn.textContent = 'بنحفظ…';
  try {
    await saveSettings([
      { key: 'brand_name', value: val('s_name') },
      { key: 'brand_line', value: val('s_line') },
      { key: 'whatsapp', value: digits(val('s_wa')) },
      { key: 'phone', value: digits(val('s_ph')) },
      { key: 'instapay', value: digits(val('s_ip')) },
      { key: 'vodafone_cash', value: digits(val('s_vc')) },
      { key: 'facebook_url', value: val('s_fb') },
      { key: 'shipping_note', value: val('s_ship') },
      { key: 'delivery_time', value: val('s_dtime') },
      { key: 'about_text', value: val('s_about') },
      { key: 'brand_image', value: val('s_bimg') },
      { key: 'faq_shipping', value: val('s_faqship') },
      { key: 'faq_time', value: val('s_faqtime') },
      { key: 'faq_returns', value: val('s_faqret') },
      { key: 'faq_longevity', value: val('s_faqlong') },
      { key: 'faq_size', value: val('s_faqsize') },
      { key: 'coupon_code', value: val('s_ccode').toLowerCase() },
      { key: 'coupon_percent', value: digits(val('s_cpct')) },
      { key: 'coupon_enabled', value: $('s_cen').checked ? '1' : '0' },
      { key: 'category_order', value: catOrder.join(',') },
    ]);
    ok.textContent = 'اتحفظت. اعمل تحديث لصفحة المتجر عشان تشوفها.';
    ok.classList.remove('hidden');
    toast('الإعدادات اتحفظت');
  } catch (ex) {
    err.textContent = 'مش عارف أحفظ: ' + (ex.message || '');
    err.classList.remove('hidden');
    console.error(ex);
  } finally {
    btn.disabled = false;
    btn.textContent = 'حفظ الإعدادات';
  }
});

/* ================= إشعارات الأوردرات ================= */
const b64ToBytes = (s) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

const sameKey = (buf, b64) => {
  if (!buf) return false;
  const a = new Uint8Array(buf);
  const b = b64ToBytes(b64);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

function pushMsg(text, isErr = false) {
  const box = $('pushMsg');
  box.textContent = text;
  box.classList.toggle('err', isErr);
  box.classList.remove('hidden');
}

function showDeniedHelp() {
  const box = $('pushMsg');
  box.innerHTML = `
    <b>الإشعارات مقفولة للموقع ده في المتصفح — مش هيظهرلك سؤال تاني لوحده.</b>
    <ol class="push-steps" style="margin-top:10px">
      <li>اتأكد إنك فاتح الصفحة في <b>كروم</b>.</li>
      <li>دوس على <b>الأيقونة اللي جنب شريط العنوان</b>.</li>
      <li>اختار <b>الأذونات</b> ← <b>الإشعارات</b> ← <b>السماح</b>.</li>
      <li>اعمل <b>تحديث للصفحة</b>، وبعدها دوس <b>«شغّل إشعارات الأوردرات»</b> تاني.</li>
    </ol>`;
  box.classList.remove('err');
  box.classList.remove('hidden');
}

const isInAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter/i.test(navigator.userAgent);

async function pushDiagnostics() {
  const d = {
    swSupported: 'serviceWorker' in navigator,
    pushSupported: 'PushManager' in window,
    notifSupported: 'Notification' in window,
    perm: 'Notification' in window ? Notification.permission : 'unsupported',
    permQuery: null,
    swScope: null,
    swActive: false,
    sub: null,
    keyMatches: null,
    serverCount: null,
    savedOnServer: null,
    error: null,
  };
  try {
    const st = await navigator.permissions.query({ name: 'notifications' });
    d.permQuery = st.state;
  } catch { /* بعض المتصفحات مش بتدعمه */ }

  if (d.swSupported) {
    try {
      const reg = (await navigator.serviceWorker.getRegistration('./')) || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        d.swScope = reg.scope;
        d.swActive = !!reg.active;
        if (d.pushSupported) {
          d.sub = await reg.pushManager.getSubscription();
          if (d.sub) d.keyMatches = sameKey(d.sub.options && d.sub.options.applicationServerKey, VAPID_PUBLIC_KEY);
        }
      }
    } catch (e) { d.error = String(e.message || e); }
  }

  try {
    const rows = await db.getAuth('push_subscriptions?select=id,endpoint');
    d.serverCount = rows.length;
    d.savedOnServer = d.sub ? rows.some((r) => r.endpoint === d.sub.endpoint) : false;
  } catch (e) { d.error = d.error || String(e.message || e); }

  return d;
}

const yes = (v) => (v ? 'أيوه ✓' : 'لأ ✗');

function renderPushState(d) {
  const state = $('pushState');
  const enable = $('pushEnable');
  const off = $('pushOff');
  const check = $('pushCheck');
  const reload = $('pushReload');
  [enable, off, check, reload].forEach((b) => b && b.classList.add('hidden'));

  const permText =
    d.permQuery === 'granted' || d.perm === 'granted'
      ? 'مسموح ✓'
      : d.permQuery === 'denied' || d.perm === 'denied'
        ? 'مقفول ✗'
        : 'لسه ما اتسألش';
  const permChanged = d.permQuery === 'granted' && d.perm !== 'granted';

  state.innerHTML = `
    <span style="display:block">إذن الإشعارات في المتصفح: <b>${permText}</b></span>
    <span style="display:block">الجهاز ده متسجل للإشعارات: <b>${yes(!!d.sub)}</b></span>
    <span style="display:block">أجهزة مسجلة على السيرفر: <b>${d.serverCount === null ? '؟' : d.serverCount}</b></span>
    <span style="display:block">خدمة الإشعارات في الصفحة: <b>${d.swActive ? 'شغالة ✓' : d.swScope ? 'مسجلة بس مش شغالة' : 'مش مسجلة ✗'}</b></span>`;

  if (!d.swSupported || !d.pushSupported || !d.notifSupported) {
    state.insertAdjacentHTML('beforeend', '<span class="small muted" style="display:block;margin-top:6px">المتصفح ده مش بيدعم الإشعارات. جرّب كروم على أندرويد، أو على الآيفون ضيف الموقع للشاشة الرئيسية الأول.</span>');
    return;
  }
  if (permChanged) {
    state.insertAdjacentHTML('beforeend', '<span class="small" style="display:block;margin-top:6px">الإذن اتغيّر في المتصفح بعد ما الصفحة اتفتحت. اعمل تحديث للصفحة عشان نقراه من جديد.</span>');
    if (reload) reload.classList.remove('hidden');
    return;
  }
  if (d.perm === 'denied' || d.permQuery === 'denied') {
    if (check) check.classList.remove('hidden');
    if (reload) reload.classList.remove('hidden');
    showDeniedHelp();
    return;
  }
  if (isInAppBrowser()) {
    state.insertAdjacentHTML('beforeend', '<span class="small" style="display:block;margin-top:6px">إنت فاتح الصفحة من جوّه تطبيق (فيسبوك أو إنستجرام). الإشعارات مش بتشتغل من هناك — افتح اللوحة في كروم.</span>');
    return;
  }
  if (d.sub && d.perm === 'granted') {
    if (!d.savedOnServer) {
      state.insertAdjacentHTML('beforeend', '<span class="small" style="display:block;margin-top:6px">الجهاز متسجل في المتصفح بس مش محفوظ على السيرفر — بنسجّله تاني.</span>');
      saveSub(d.sub).then(() => refreshPushState()).catch((e) => pushMsg('مش عارف أسجّل الجهاز: ' + e.message, true));
      return;
    }
    if (d.keyMatches === false) {
      state.insertAdjacentHTML('beforeend', '<span class="small" style="display:block;margin-top:6px">تسجيل الجهاز قديم بمفتاح تاني — بنجدّده.</span>');
      if (enable) { enable.classList.remove('hidden'); enable.textContent = 'جدّد تسجيل الجهاز'; }
      return;
    }
    if (off) off.classList.remove('hidden');
    pushMsg('الإشعارات شغالة على الجهاز ده ✓');
    return;
  }
  if (enable) {
    enable.classList.remove('hidden');
    enable.textContent = d.perm === 'granted' ? 'سجّل الجهاز ده للإشعارات' : 'شغّل إشعارات الأوردرات';
  }
}

async function refreshPushState() {
  try {
    const d = await pushDiagnostics();
    renderPushState(d);
  } catch (e) {
    $('pushState').textContent = 'مش عارف أقرا حالة الإشعارات: ' + (e.message || e);
  }
}

async function saveSub(sub) {
  const j = sub.toJSON();
  await upsert('push_subscriptions', {
    endpoint: j.endpoint,
    p256dh: j.keys.p256dh,
    auth: j.keys.auth,
    ua: navigator.userAgent.slice(0, 180),
  }, 'endpoint');
}

async function enablePush() {
  const btn = $('pushEnable');
  const d = await pushDiagnostics().catch(() => null);
  if (d && (d.perm === 'denied' || d.permQuery === 'denied')) {
    showDeniedHelp();
    await refreshPushState();
    return;
  }
  if (isInAppBrowser()) {
    pushMsg('افتح اللوحة في كروم. المتصفح الداخلي لفيسبوك وإنستجرام مش بيدعم الإشعارات.', true);
    return;
  }
  if (d && d.permQuery === 'granted' && d.perm !== 'granted') {
    pushMsg('الإذن اتغيّر في المتصفح — اعمل تحديث للصفحة الأول.', true);
    return;
  }
  btn.disabled = true;
  btn.textContent = 'بنجهّز…';
  try {
    if (!(d && d.perm === 'granted')) {
      const perm = await Notification.requestPermission();
      if (perm === 'denied') {
        showDeniedHelp();
        await refreshPushState();
        return;
      }
      if (perm !== 'granted') throw new Error('لازم توافق على الإشعارات من رسالة المتصفح');
    }
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    await navigator.serviceWorker.ready;

    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub.options && sub.options.applicationServerKey, VAPID_PUBLIC_KEY)) {
      await sub.unsubscribe().catch(() => {});
      sub = null;
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY),
      });
    }
    await saveSub(sub);
    pushMsg('تمام — الإشعارات شغالة على الجهاز ده.');
    await refreshPushState();
  } catch (e) {
    const msg = String(e.message || e);
    if (/permission denied|not allowed|Registration failed/i.test(msg)) {
      pushMsg('المتصفح رفض تسجيل الإشعارات للجهاز ده.', true);
      showDeniedHelp();
      await refreshPushState();
      return;
    }
    pushMsg(/duplicate|conflict/i.test(msg) ? 'الجهاز ده متسجل بالفعل.' : 'مش عارف أفعّل الإشعارات: ' + msg, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'شغّل إشعارات الأوردرات';
  }
}

async function disablePush() {
  const d = await pushDiagnostics().catch(() => null);
  const sub = d && d.sub;
  if (sub) {
    await db.remove(`push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  pushMsg('اتقفلت الإشعارات على الجهاز ده.');
  await refreshPushState();
}

async function sendTestPush() {
  const btn = $('pushTest');
  btn.disabled = true;
  btn.textContent = 'بنبعت…';
  try {
    const s = getSession();
    const r = await fetch(PUSH_FN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s ? s.access_token : '') },
      body: JSON.stringify({ test: true }),
    });
    const d = await r.json().catch(() => ({}));
    if (d.skipped === 'vapid_not_configured') pushMsg('الإشعارات لسه مش متظبطة على السيرفر (مفاتيح VAPID).', true);
    else if (d.ok && d.sent > 0) pushMsg(`اتبعت إشعار تجريبي على ${d.sent} جهاز${d.failed ? ` — ${d.failed} فشل` : ''}.`);
    else if (d.ok) pushMsg('مفيش أجهزة مسجلة للإشعارات لسه — دوس «شغّل إشعارات الأوردرات» الأول.', true);
    else pushMsg('الإشعار فشل: ' + (d.error || 'خطأ غير معروف'), true);
  } catch (e) {
    pushMsg('مش عارف أبعت الإشعار: ' + (e.message || e), true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'ابعت إشعار تجريبي';
  }
}

if ($('pushEnable')) {
  $('pushEnable').addEventListener('click', enablePush);
  $('pushTest').addEventListener('click', sendTestPush);
  $('pushOff').addEventListener('click', disablePush);
  $('pushCheck').addEventListener('click', refreshPushState);
  $('pushReload').addEventListener('click', () => location.reload());
  refreshPushState();
}

/* ================= الطلبات ================= */
let orders = [];

async function loadOrders() {
  const list = $('ordersList');
  list.innerHTML = '<div class="panel muted small">بنجيب الطلبات…</div>';
  try {
    orders = await db.getAuth('orders?select=*,order_items(*)&order=created_at.desc&limit=300');
    renderOrders();
  } catch (e) {
    list.innerHTML = `<div class="notice err">مش عارف أجيب الطلبات: ${esc(e.message)}</div>`;
  }
}

function renderOrders() {
  const filter = $('statusFilter').value;
  const rows = orders.filter((o) => !filter || o.status === filter);
  const unread = orders.filter((o) => !o.opened_at).length;
  $('ordersCount').textContent = unread ? `(${unread} جديد)` : '';
  $('ordersDot').classList.toggle('hidden', !unread);
  $('ordersMeta').textContent = `${rows.length} طلب`;
  const list = $('ordersList');

  if (!rows.length) {
    list.innerHTML = '<div class="panel muted">مفيش طلبات هنا لسه.</div>';
    return;
  }

  list.innerHTML = rows
    .map((o) => {
      const st = STATUS[o.status] || STATUS.new;
      const items = (o.order_items || [])
        .map((i) => `<li><span>${esc(i.product_name)}${i.size_label ? ` <span class="muted">(${esc(i.size_label)})</span>` : ''} × ${i.qty}</span><b>${money(i.price * i.qty)} ج.م</b></li>`)
        .join('');
      const waMsg = `أهلاً ${o.customer_name}، بخصوص أوردر ${BRAND.name} رقم ${o.code} …`;
      const when = new Date(o.created_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
      return `
      <article class="order-card${o.opened_at ? '' : ' unread'}" data-id="${o.id}" data-opened="${o.opened_at ? '1' : ''}">
        <div class="order-head">
          <span class="code">${esc(o.code)}</span>
          <span class="when">${esc(when)}</span>
          <span class="st ${st.cls}">${st.label}</span>
          <div class="right">
            <select class="status-sel auto" data-status="${o.id}">
              ${Object.entries(STATUS)
                .map(([k, v]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${v.label}</option>`)
                .join('')}
            </select>
            <a class="btn sm wa" href="${waLink(o.phone, waMsg)}" target="_blank" rel="noopener">واتساب</a>
          </div>
        </div>
        <div class="order-body">
          <div>
            <div class="kv"><b>الاسم</b><span>${esc(o.customer_name)}</span></div>
            <div class="kv"><b>الموبايل</b><a href="tel:${esc(o.phone)}" class="ltr">${esc(o.phone)}</a></div>
            <div class="kv"><b>العنوان</b><span>${esc(o.address)}</span></div>
            ${o.note ? `<div class="kv"><b>ملاحظة</b><span>${esc(o.note)}</span></div>` : ''}
            <div class="kv"><b>الدفع</b><span>${esc(PAYMENT[o.payment_method] || o.payment_method)}</span></div>
            ${Number(o.discount) > 0 ? `<div class="kv"><b>خصم</b><span>${money(o.discount)} ج.م${o.coupon ? ` — كود ${esc(o.coupon)}` : ''}</span></div>` : ''}
          </div>
          <div>
            <ul class="items-list">${items}</ul>
            <div class="total-row"><span>الإجمالي</span><span class="price">${money(o.total)} ج.م</span></div>
          </div>
        </div>
      </article>`;
    })
    .join('');

  list.querySelectorAll('.order-card').forEach((card) =>
    card.addEventListener('click', async (ev) => {
      if (ev.target.closest('a,select,option,button')) return;
      if (card.dataset.opened === '1') return;
      const id = card.dataset.id;
      card.dataset.opened = '1';
      card.classList.remove('unread');
      const o = orders.find((x) => x.id === id);
      if (o) o.opened_at = new Date().toISOString();
      const unread = orders.filter((x) => !x.opened_at).length;
      $('ordersCount').textContent = unread ? `(${unread} جديد)` : '';
      $('ordersDot').classList.toggle('hidden', !unread);
      await db.update(`orders?id=eq.${id}`, { opened_at: new Date().toISOString() }).catch(() => {});
    })
  );

  list.querySelectorAll('[data-status]').forEach((sel) =>
    sel.addEventListener('change', async () => {
      const id = sel.dataset.status;
      const val = sel.value;
      sel.disabled = true;
      try {
        await db.update(`orders?id=eq.${id}`, { status: val, updated_at: new Date().toISOString() });
        const o = orders.find((x) => x.id === id);
        if (o) o.status = val;
        renderOrders();
        toast('اتحدّثت حالة الطلب');
      } catch (e) {
        toast('مش عارف أحدّث الحالة: ' + e.message, true);
        sel.disabled = false;
      }
    })
  );
}

$('statusFilter').addEventListener('change', renderOrders);
$('refreshOrders').addEventListener('click', loadOrders);

/* ================= المنتجات ================= */
let products = [];

async function loadProducts() {
  const box = $('productsList');
  try {
    products = await db.getAuth('products?select=*,product_images(id,path,sort_order),product_sizes(id,label,price,old_price,sort_order)&order=sort_order.asc,created_at.desc');
    $('productsMeta').textContent = `${products.length} منتج`;
    renderProducts();
  } catch (e) {
    box.innerHTML = `<div class="notice err">مش عارف أجيب المنتجات: ${esc(e.message)}</div>`;
  }
}

function priceText(p) {
  const sizes = sizesOf(p);
  if (sizes.length) {
    const lo = Math.min(...sizes.map((s) => Number(s.price)));
    return `${money(lo)} ج.م${sizes.length > 1 ? '+' : ''}`;
  }
  return p.price == null ? 'بدون سعر' : `${money(p.price)} ج.م`;
}

function renderProducts() {
  const box = $('productsList');
  if (!products.length) {
    box.innerHTML = '<p class="muted">مفيش منتجات. اضغط «+ منتج جديد».</p>';
    return;
  }
  box.innerHTML = products
    .map((p, idx) => {
      const badges = [
        p.is_hidden ? '<span class="st st-cancelled">مخفي</span>' : '<span class="st st-confirmed">معروض</span>',
        p.is_sold_out ? '<span class="st st-shipped">خلص</span>' : '',
      ].join(' ');
      const sizes = sizesOf(p);
      return `
      <div class="prod-row" data-id="${p.id}">
        <img src="${firstImage(p)}" alt="">
        <div class="g">
          <div class="nm">${esc(p.name)}</div>
          <div class="mt">${esc(catLabel(p.category))} · ${priceText(p)}${sizes.length ? ` · ${sizes.length} مقاس` : ''} · ${(p.product_images || []).length} صورة</div>
          <div class="badges">${badges}</div>
        </div>
        <div class="acts">
          <button class="btn sm ghost" data-up="${idx}" type="button" ${idx === 0 ? 'disabled' : ''} aria-label="طلّع">↑</button>
          <button class="btn sm ghost" data-down="${idx}" type="button" ${idx === products.length - 1 ? 'disabled' : ''} aria-label="نزّل">↓</button>
          <button class="btn sm ghost" data-edit="${p.id}" type="button">تعديل</button>
          <button class="btn sm danger" data-del="${p.id}" type="button">حذف</button>
        </div>
      </div>`;
    })
    .join('');

  box.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => openEditor(products.find((p) => p.id === b.dataset.edit)))
  );
  box.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', async () => {
      const p = products.find((x) => x.id === b.dataset.del);
      if (!confirm(`حذف «${p.name}» نهائي؟ الصور بتاعته هتتشال كمان.`)) return;
      b.disabled = true;
      try {
        for (const im of p.product_images || []) await deleteImage(im.path);
        await db.remove(`products?id=eq.${p.id}`);
        toast('اتحذف');
        await loadProducts();
      } catch (e) {
        toast('مش عارف أحذف: ' + e.message, true);
        b.disabled = false;
      }
    })
  );

  // ترتيب المنتجات: بتبديل sort_order بين المنتج واللي جنبه
  const swap = async (i, j) => {
    const a = products[i], b = products[j];
    const av = a.sort_order, bv = b.sort_order;
    const nv = av === bv ? av + 1 : bv;
    try {
      await db.update(`products?id=eq.${a.id}`, { sort_order: nv });
      await db.update(`products?id=eq.${b.id}`, { sort_order: av });
      await loadProducts();
    } catch (e) {
      toast('مش عارف أرتّب: ' + e.message, true);
    }
  };
  box.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.up); if (i > 0) swap(i, i - 1);
  }));
  box.querySelectorAll('[data-down]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.down); if (i < products.length - 1) swap(i, i + 1);
  }));
}

$('newProduct').addEventListener('click', () => openEditor(null));

/* ---------- محرر المنتج ---------- */
let editing = null; // {product, removed:[], keep:[]}

function sizeRowHTML(s = { label: '', price: '', old_price: '' }) {
  return `<div class="size-row">
    <input class="s-label" placeholder="المقاس (٥٠ مل)" maxlength="20" value="${esc(s.label || '')}">
    <input class="s-price" type="number" min="0" step="1" inputmode="decimal" placeholder="السعر" value="${s.price ?? ''}">
    <input class="s-old" type="number" min="0" step="1" inputmode="decimal" placeholder="قبل الخصم" value="${s.old_price ?? ''}">
    <button type="button" class="btn sm ghost s-rm" aria-label="شيل المقاس">✕</button>
  </div>`;
}

function openEditor(p) {
  editing = {
    product: p,
    removed: [],
    keep: (p?.product_images || []).slice().sort((a, b) => a.sort_order - b.sort_order),
  };
  const isNew = !p;
  const sizes = sizesOf(p || {});
  // منتج جديد بيبدأ بمقاسين جاهزين (٥٠ و١٠٠ مل) وصاحب المتجر يغيّرهم أو يشيلهم أو يضيف غيرهم
  const sizeInit = sizes.length ? sizes : (isNew ? [{ label: '٥٠ مل', price: '' }, { label: '١٠٠ مل', price: '' }] : []);
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `
  <div class="modal-card">
    <div class="modal-head">
      <h3>${isNew ? 'منتج جديد' : 'تعديل المنتج'}</h3>
      <button type="button" data-close aria-label="إغلاق">✕</button>
    </div>
    <form id="pform" novalidate>
      <div class="field">
        <label>صور المنتج <span class="hint">— من كاميرا أو ألبوم الموبايل</span></label>
        <div class="thumb-grid" id="thumbs"></div>
        <label class="btn ghost photo-btn" for="f_files">📷 ضيف صور من الموبايل</label>
        <input id="f_files" type="file" accept="image/*" multiple capture="environment" class="hidden">
        <div class="small muted" id="filesNote">مفيش صور مختارة</div>
      </div>

      <div class="field">
        <label for="f_name">اسم المنتج</label>
        <input id="f_name" type="text" maxlength="120" value="${esc(p?.name || '')}" placeholder="مثلاً: عود الليل" required>
      </div>

      <div class="field">
        <label>القسم</label>
        <div class="chip-select" id="f_cat">
          ${CATEGORIES.map((c) => `<button type="button" class="sel-chip${(p?.category || CATEGORIES[0].key) === c.key ? ' on' : ''}" data-cat="${c.key}">${c.label}</button>`).join('')}
        </div>
      </div>

      <div class="row-2">
        <div class="field">
          <label for="f_price">السعر (ج.م) <span class="hint">— لو مفيش مقاسات</span></label>
          <input id="f_price" type="number" min="0" step="1" inputmode="decimal" value="${p && p.price != null ? p.price : ''}">
        </div>
        <div class="field">
          <label for="f_old">السعر قبل الخصم <span class="hint">— اختياري</span></label>
          <input id="f_old" type="number" min="0" step="1" inputmode="decimal" value="${p?.old_price ?? ''}">
        </div>
      </div>

      <div class="discount-box">
        <label for="f_pct">خصم بالنسبة المئوية</label>
        <div class="row-inline">
          <input id="f_pct" type="number" min="1" max="90" step="1" inputmode="numeric" placeholder="%">
          <button class="btn sm ghost" type="button" id="applyPct">طبّق الخصم</button>
          <button class="btn sm ghost" type="button" id="clearPct">شيل الخصم</button>
        </div>
        <p class="small muted">بيحسب السعر بعد الخصم والسعر القديم اللي هيظهر مشطوب.</p>
      </div>

      <div class="field">
        <label>المقاسات <span class="hint">— اللي تضيفه هنا هو اللي يظهر للعميل، بأي مقاس وبأي سعر</span></label>
        <div class="preset-row" id="presets" aria-label="إضافة سريعة">
          ${SIZE_PRESETS.map((s) => `<button type="button" class="sel-chip" data-preset="${esc(s)}">+ ${esc(s)}</button>`).join('')}
        </div>
        <div id="sizeRows">${sizeInit.map((s) => sizeRowHTML(s)).join('')}</div>
        <button type="button" class="btn sm ghost" id="addSize">+ مقاس</button>
      </div>

      <div class="field">
        <label for="f_tag">سطر قصير تحت الاسم <span class="hint">— بيظهر في الكارت</span></label>
        <input id="f_tag" type="text" maxlength="120" value="${esc(p?.tagline || '')}" placeholder="مثلاً: ١٠٠ مل">
      </div>

      <div class="field">
        <label for="f_desc">الوصف</label>
        <textarea id="f_desc" maxlength="2000" placeholder="وصف قصير للمنتج">${esc(p?.description || '')}</textarea>
      </div>

      <details class="details-box" ${(p && (p.notes_top || p.notes_heart || p.notes_base || p.longevity || p.sillage)) ? 'open' : ''}>
        <summary>تفاصيل الريحة (اختياري)</summary>
        <div class="field">
          <label for="f_top">المقدمة</label>
          <input id="f_top" maxlength="120" value="${esc(p?.notes_top || '')}">
        </div>
        <div class="field">
          <label for="f_heart">القلب</label>
          <input id="f_heart" maxlength="120" value="${esc(p?.notes_heart || '')}">
        </div>
        <div class="field">
          <label for="f_base">القاعدة</label>
          <input id="f_base" maxlength="120" value="${esc(p?.notes_base || '')}">
        </div>
        <div class="row-2">
          <div class="field">
            <label for="f_long">الثبات</label>
            <input id="f_long" maxlength="60" value="${esc(p?.longevity || '')}" placeholder="مثلاً: ٦–٨ ساعات">
          </div>
          <div class="field">
            <label for="f_sill">الفوحان</label>
            <input id="f_sill" maxlength="60" value="${esc(p?.sillage || '')}" placeholder="مثلاً: متوسط">
          </div>
        </div>
      </details>

      <div class="field">
        <label for="f_sort">ترتيب الظهور <span class="hint">— الأصغر يظهر الأول</span></label>
        <input id="f_sort" type="number" step="1" inputmode="numeric" value="${p?.sort_order ?? 0}">
      </div>

      <div class="switch"><input type="checkbox" id="f_hidden" ${p?.is_hidden ? 'checked' : ''}><label for="f_hidden">مخفي (مش بيظهر في المتجر)</label></div>
      <div class="switch"><input type="checkbox" id="f_sold" ${p?.is_sold_out ? 'checked' : ''}><label for="f_sold">خلص من المخزن (بيظهر بس مينفعش يتطلب)</label></div>

      <div id="pErr" class="notice err hidden"></div>
      <div class="modal-actions">
        <button class="btn solid wide" type="submit" id="pSave">حفظ ونشر</button>
        <button class="btn ghost wide" type="button" data-close>إلغاء</button>
      </div>
    </form>
  </div>`;
  document.body.appendChild(modal);
  modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => modal.remove()));
  paintThumbs(modal);

  // القسم
  modal.querySelector('#f_cat').addEventListener('click', (e) => {
    const b = e.target.closest('.sel-chip');
    if (!b) return;
    modal.querySelectorAll('#f_cat .sel-chip').forEach((x) => x.classList.toggle('on', x === b));
  });

  // المقاسات
  const rowsBox = modal.querySelector('#sizeRows');
  const addRow = (s) => {
    rowsBox.insertAdjacentHTML('beforeend', sizeRowHTML(s || {}));
    rowsBox.lastElementChild.querySelector('.s-rm').addEventListener('click', (ev) => ev.target.closest('.size-row').remove());
  };
  rowsBox.querySelectorAll('.s-rm').forEach((b) => b.addEventListener('click', (ev) => ev.target.closest('.size-row').remove()));
  modal.querySelector('#addSize').addEventListener('click', () => addRow({}));
  modal.querySelector('#presets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    addRow({ label: b.dataset.preset });
  });

  // الخصم بالنسبة
  modal.querySelector('#applyPct').addEventListener('click', () => {
    const pct = parseFloat(modal.querySelector('#f_pct').value);
    const priceEl = modal.querySelector('#f_price');
    const oldEl = modal.querySelector('#f_old');
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) return showErr(modal.querySelector('#pErr'), 'اكتب نسبة خصم بين ١ و٩٩');
    const old = parseFloat(oldEl.value);
    const base = Number.isFinite(old) && old > 0 ? old : parseFloat(priceEl.value);
    if (!Number.isFinite(base) || base <= 0) return showErr(modal.querySelector('#pErr'), 'اكتب السعر الأول');
    oldEl.value = String(base);
    priceEl.value = String(Math.round(base * (1 - pct / 100)));
    toast(`السعر بعد الخصم: ${Math.round(base * (1 - pct / 100))} ج.م`);
  });
  modal.querySelector('#clearPct').addEventListener('click', () => {
    const priceEl = modal.querySelector('#f_price');
    const oldEl = modal.querySelector('#f_old');
    const old = parseFloat(oldEl.value);
    if (Number.isFinite(old) && old > 0) priceEl.value = String(old);
    oldEl.value = '';
    modal.querySelector('#f_pct').value = '';
    toast('اتشال الخصم');
  });

  modal.querySelector('#f_files').addEventListener('change', () => paintThumbs(modal));
  modal.querySelector('#pform').addEventListener('submit', (e) => saveProduct(e, modal));
}

function paintThumbs(modal) {
  const box = modal.querySelector('#thumbs');
  const files = Array.from(modal.querySelector('#f_files').files || []);
  const note = modal.querySelector('#filesNote');
  if (note) {
    const kept = editing.keep.length, fresh = files.length;
    note.textContent = kept + fresh === 0
      ? 'أضف صورة واحدة على الأقل'
      : fresh
        ? `${fresh} صورة جديدة للرفع${kept ? ` + ${kept} محفوظة` : ''}`
        : `${kept} صورة محفوظة`;
  }
  box.innerHTML =
    editing.keep
      .map((im) => `<div class="t"><img src="${imageUrl(im.path)}" alt=""><button type="button" data-rm="${im.id}" data-path="${esc(im.path)}" aria-label="شيل">✕</button></div>`)
      .join('') +
    files.map((f) => `<div class="t"><img src="${URL.createObjectURL(f)}" alt=""><span class="new-tag">جديد</span></div>`).join('');

  box.querySelectorAll('[data-rm]').forEach((b) =>
    b.addEventListener('click', () => {
      editing.removed.push({ id: b.dataset.rm, path: b.dataset.path });
      editing.keep = editing.keep.filter((x) => x.id !== b.dataset.rm);
      paintThumbs(modal);
    })
  );
}

async function saveProduct(e, modal) {
  e.preventDefault();
  const err = modal.querySelector('#pErr');
  err.classList.add('hidden');
  const name = modal.querySelector('#f_name').value.trim();
  if (name.length < 2) return showErr(err, 'اكتب اسم المنتج');

  const num = (v) => {
    const n = parseFloat(String(v).trim());
    return Number.isFinite(n) ? n : null;
  };
  const price = num(modal.querySelector('#f_price').value);
  const oldPrice = num(modal.querySelector('#f_old').value);
  if (price != null && price < 0) return showErr(err, 'السعر مش صح');
  if (price != null && oldPrice != null && oldPrice <= price) return showErr(err, 'السعر القديم لازم يكون أكبر من السعر الحالي');

  // المقاسات
  const sizeRows = [...modal.querySelectorAll('#sizeRows .size-row')].map((r) => ({
    label: r.querySelector('.s-label').value.trim(),
    price: num(r.querySelector('.s-price').value),
    old_price: num(r.querySelector('.s-old').value),
  })).filter((s) => s.label || s.price != null);
  for (const s of sizeRows) {
    if (!s.label) return showErr(err, 'كل مقاس لازم يكون له اسم (٥٠ مل)');
    if (s.price == null || s.price < 0) return showErr(err, `سعر المقاس «${s.label}» ناقص`);
    if (s.old_price != null && s.old_price <= s.price) return showErr(err, `السعر القديم للمقاس «${s.label}» لازم يكون أكبر من سعره`);
  }
  if (!sizeRows.length && price == null) return showErr(err, 'حط سعر للمنتج أو ضيف مقاس بسعره');

  const catBtn = modal.querySelector('#f_cat .sel-chip.on');
  const payload = {
    name,
    category: catBtn ? catBtn.dataset.cat : CATEGORIES[0].key,
    price,
    old_price: oldPrice,
    tagline: modal.querySelector('#f_tag').value.trim(),
    description: modal.querySelector('#f_desc').value.trim(),
    notes_top: modal.querySelector('#f_top').value.trim(),
    notes_heart: modal.querySelector('#f_heart').value.trim(),
    notes_base: modal.querySelector('#f_base').value.trim(),
    longevity: modal.querySelector('#f_long').value.trim(),
    sillage: modal.querySelector('#f_sill').value.trim(),
    sort_order: parseInt(modal.querySelector('#f_sort').value, 10) || 0,
    is_hidden: modal.querySelector('#f_hidden').checked,
    is_sold_out: modal.querySelector('#f_sold').checked,
    updated_at: new Date().toISOString(),
  };

  const btn = modal.querySelector('#pSave');
  btn.disabled = true;
  btn.textContent = 'بيتحفظ…';
  try {
    let productId = editing.product?.id;
    if (productId) {
      await db.update(`products?id=eq.${productId}`, payload);
    } else {
      const created = await db.insert('products', payload);
      productId = created[0].id;
    }

    // المقاسات: بنمسح القديم ونكتب الجديد (أبسط وأضمن من المقارنة)
    await db.remove(`product_sizes?product_id=eq.${productId}`);
    if (sizeRows.length) {
      await db.insert('product_sizes', sizeRows.map((s, i) => ({
        product_id: productId, label: s.label, price: s.price, old_price: s.old_price, sort_order: i + 1,
      })));
    }

    for (const r of editing.removed) {
      await deleteImage(r.path);
      await db.remove(`product_images?id=eq.${r.id}`);
    }

    const files = Array.from(modal.querySelector('#f_files').files || []);
    let order = editing.keep.length;
    for (const f of files) {
      btn.textContent = `برفع الصور… (${order + 1}/${editing.keep.length + files.length})`;
      const path = await uploadImage(f, productId);
      await db.insert('product_images', { product_id: productId, path, sort_order: order++ });
    }

    toast('اتحفظ');
    modal.remove();
    await loadProducts();
  } catch (ex) {
    console.error(ex);
    showErr(err, 'مش عارف أحفظ: ' + ex.message);
    btn.disabled = false;
    btn.textContent = 'حفظ ونشر';
  }
}

function showErr(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/* ================= الحساب ================= */
$('passForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('passErr');
  err.classList.add('hidden');
  const a = $('np1').value;
  const b = $('np2').value;
  if (a.length < 6) return showErr(err, 'كلمة السر لازم ٦ حروف على الأقل');
  if (a !== b) return showErr(err, 'كلمتين السر مش زي بعض');
  try {
    await changePassword(a);
    $('np1').value = '';
    $('np2').value = '';
    toast('اتغيرت كلمة السر');
  } catch (ex) {
    showErr(err, ex.message);
  }
});

/* ================= بدء ================= */
boot();

/* ================= استعادة كلمة السر ================= */
const forgotForm = $('forgotForm');
const resetForm = $('resetForm');
const loginForm = $('loginForm');

$('forgotBtn').addEventListener('click', () => {
  loginForm.classList.add('hidden');
  forgotForm.classList.remove('hidden');
  $('femail').focus();
});

$('backToLogin').addEventListener('click', () => {
  forgotForm.classList.add('hidden');
  resetForm.classList.add('hidden');
  loginForm.classList.remove('hidden');
});

forgotForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('forgotMsg');
  const btn = $('forgotSubmit');
  const email = $('femail').value.trim();
  msg.className = 'notice hidden';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    msg.textContent = 'اكتب إيميل صح';
    msg.className = 'notice err';
    return;
  }
  btn.disabled = true;
  btn.textContent = 'بنبعت…';
  try {
    await requestRecovery(email, location.origin + location.pathname);
    msg.textContent = 'لو الإيميل ده عليه حساب، وصلك لينك فيه كلمة سر جديدة. بص في الوارد والسبام كمان.';
    msg.className = 'notice ok';
  } catch (ex) {
    msg.textContent = ex.message;
    msg.className = 'notice err';
  } finally {
    btn.disabled = false;
    btn.textContent = 'ابعت اللينك';
  }
});

function recoveryTokenFromHash() {
  const h = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  const p = new URLSearchParams(h);
  if (p.get('type') !== 'recovery') return '';
  return p.get('access_token') || '';
}

const recoveryToken = recoveryTokenFromHash();

if (recoveryToken) {
  loginBox.classList.remove('hidden');
  app.classList.add('hidden');
  loginForm.classList.add('hidden');
  forgotForm.classList.add('hidden');
  resetForm.classList.remove('hidden');
  history.replaceState(null, '', location.pathname + location.search);

  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('resetMsg');
    msg.className = 'notice hidden';
    const a = $('rp1').value;
    const b = $('rp2').value;
    if (a.length < 6) {
      msg.textContent = 'كلمة السر لازم ٦ حروف على الأقل';
      msg.className = 'notice err';
      return;
    }
    if (a !== b) {
      msg.textContent = 'كلمتين السر مش زي بعض';
      msg.className = 'notice err';
      return;
    }
    const btn = $('resetSubmit');
    btn.disabled = true;
    btn.textContent = 'بنحفظ…';
    try {
      await setPasswordWithToken(recoveryToken, a);
      const email = emailFromToken(recoveryToken);
      msg.textContent = 'اتغيرت كلمة السر. بندخّلك…';
      msg.className = 'notice ok';
      if (email) {
        try {
          await signIn(email, a);
          location.replace(location.pathname);
          return;
        } catch {}
      }
      resetForm.classList.add('hidden');
      loginForm.classList.remove('hidden');
      $('email').value = email;
      $('loginErr').textContent = 'كلمة السر اتغيرت — ادخل بيها.';
      $('loginErr').className = 'notice ok';
    } catch (ex) {
      msg.textContent = ex.message;
      msg.className = 'notice err';
      btn.disabled = false;
      btn.textContent = 'حفظ كلمة السر والدخول';
    }
  });
}
