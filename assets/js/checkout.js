import { db, loadSettings } from './api.js?v=1';
import { BRAND } from './config.js?v=1';
import {
  paintChrome, esc, money, getCart, setCart, imagesOf, sizesOf,
  waLink, toast,
} from './ui.js?v=1';

paintChrome('shop');
loadSettings().then(() => {
  paintChrome('shop');
  paintTransferInfo();
  const sn = document.getElementById('shipNote');
  if (sn) sn.textContent = BRAND.shippingNote;
  const dt = document.getElementById('deliveryTimeNote');
  if (dt && BRAND.deliveryTime) { dt.textContent = `مدة التوصيل: ${BRAND.deliveryTime}`; dt.classList.remove('hidden'); }
  // خانة الكود بتظهر بس لو صاحب المتجر مفعّل كوبون
  const cf = document.querySelector('.coupon-field');
  if (cf) cf.classList.toggle('hidden', !(BRAND.couponEnabled && BRAND.couponCode && BRAND.couponPercent > 0));
});

const summary = document.getElementById('summary');
const form = document.getElementById('form');
const formErr = document.getElementById('formErr');
let items = []; // [{key, id, sizeId, sizeLabel, qty, name, price, img, soldOut, priceNull}]

function paintTransferInfo() {
  const el = document.getElementById('transferInfo');
  if (!el) return;
  const parts = [];
  if (BRAND.instapay) parts.push(`إنستاباي: <b class="ltr">${esc(BRAND.instapay)}</b>`);
  if (BRAND.vodafone) parts.push(`فودافون كاش: <b class="ltr">${esc(BRAND.vodafone)}</b>`);
  el.innerHTML = parts.length
    ? `${parts.join(' · ')}<br>حوّل المبلغ وبعدها ابعت صورة التحويل مع رقم الأوردر.`
    : 'المتجر هيبعتلك رقم التحويل على واتساب بعد ما تأكد الطلب.';
}

async function loadCart() {
  const cart = getCart();
  if (!cart.length) {
    document.getElementById('empty').classList.remove('hidden');
    document.getElementById('checkout').classList.add('hidden');
    return;
  }
  try {
    const ids = [...new Set(cart.map((i) => i.id))].join(',');
    const rows = await db.get(
      `products?select=id,name,price,old_price,is_sold_out,product_images(path,sort_order),product_sizes(id,label,price,old_price,sort_order)&id=in.(${encodeURIComponent(ids)})&is_hidden=eq.false`
    );
    items = cart
      .map((c) => {
        const p = rows.find((r) => r.id === c.id);
        if (!p) return null;
        const imgs = imagesOf(p);
        const sizes = sizesOf(p);
        const size = sizes.find((s) => s.id === c.size_id);
        if (sizes.length && !size) return null; // المقاس اتشال من المنتج
        const price = size ? Number(size.price) : p.price == null ? null : Number(p.price);
        return {
          key: `${p.id}::${c.size_id || ''}`,
          id: p.id,
          sizeId: c.size_id || '',
          sizeLabel: size ? size.label : '',
          qty: c.qty,
          name: p.name,
          price,
          img: imgs[0] ? imgs[0].url : './assets/img/placeholder.png',
          soldOut: p.is_sold_out,
        };
      })
      .filter(Boolean);

    if (!items.length) {
      setCart([]);
      document.getElementById('empty').classList.remove('hidden');
      document.getElementById('checkout').classList.add('hidden');
      return;
    }
    document.getElementById('checkout').classList.remove('hidden');
    renderSummary();
  } catch (e) {
    console.error(e);
    toast('مش عارف أحمل السلة', true);
  }
}

const payable = () => items.filter((i) => i.price != null);
function subtotal() {
  return payable().reduce((a, i) => a + i.price * i.qty, 0);
}
// كود الخصم: بيتحقق هنا للعرض بس، والسيرفر بيراجع تاني وقت تسجيل الطلب
let coupon = { code: '', percent: 0 };
const discountValue = () => (coupon.percent > 0 ? Math.round(subtotal() * coupon.percent) / 100 : 0);
const total = () => Math.max(0, subtotal() - discountValue());

document.getElementById('applyCoupon')?.addEventListener('click', () => {
  const msg = document.getElementById('couponMsg');
  const input = document.getElementById('coupon');
  const code = String(input.value || '').trim();
  msg.classList.remove('hidden');
  if (!code) {
    coupon = { code: '', percent: 0 };
    msg.textContent = 'اكتب الكود الأول.';
    renderSummary();
    return;
  }
  if (BRAND.couponEnabled && BRAND.couponCode && code.toLowerCase() === String(BRAND.couponCode).toLowerCase()) {
    coupon = { code: code.toLowerCase(), percent: Number(BRAND.couponPercent) || 0 };
    msg.textContent = `اتطبّق خصم ${coupon.percent}%`;
    renderSummary();
  } else {
    coupon = { code: '', percent: 0 };
    msg.textContent = 'الكود مش صح.';
    renderSummary();
  }
});

function renderSummary() {
  const soldOut = items.some((i) => i.soldOut);
  const noPrice = items.some((i) => i.price == null);
  const bar = document.getElementById('barTotal');
  if (bar) bar.textContent = `${money(total())} ج.م`;
  summary.innerHTML = `
    ${items
      .map(
        (i) => `
      <div class="line-item">
        <img class="li-thumb" src="${i.img}" alt="" loading="lazy">
        <div class="li-name">
          ${esc(i.name)}
          <div class="li-meta">
            <span>${i.sizeLabel ? esc(i.sizeLabel) + ' · ' : ''}${i.price == null ? 'السعر عند الطلب' : money(i.price) + ' ج.م'} × ${i.qty}</span>
            <button class="link-x" data-rm="${esc(i.key)}" type="button">شيل</button>
          </div>
        </div>
        <div class="li-price">${i.price == null ? '—' : money(i.price * i.qty) + ' ج.م'}</div>
      </div>`
      )
      .join('')}
    ${discountValue() > 0 ? `<div class="total-row sub"><span>الإجمالي قبل الخصم</span><span>${money(subtotal())} ج.م</span></div>
    <div class="total-row sub"><span>خصم (${coupon.percent}%)</span><span>− ${money(discountValue())} ج.م</span></div>` : ''}
    <div class="total-row"><span>الإجمالي</span><span class="price">${money(total())}<span class="cur">ج.م</span></span></div>
    ${soldOut ? '<div class="notice err">في منتج في السلة خلص من المخزن — شيله عشان تقدر تكمّل.</div>' : ''}
    ${noPrice ? '<div class="notice err">في منتج سعره مش محدد — شيله وكلّم المتجر عليه.</div>' : ''}
    <p class="small muted">سعر التوصيل بيتحدد مع المتجر حسب المحافظة.</p>`;

  summary.querySelectorAll('[data-rm]').forEach((b) =>
    b.addEventListener('click', () => {
      items = items.filter((i) => i.key !== b.dataset.rm);
      setCart(items.map((i) => ({ id: i.id, size_id: i.sizeId, qty: i.qty })));
      if (!items.length) {
        document.getElementById('empty').classList.remove('hidden');
        document.getElementById('checkout').classList.add('hidden');
        summary.innerHTML = '';
      } else renderSummary();
    })
  );
}

document.querySelectorAll('.pay-opt').forEach((o) => {
  o.addEventListener('click', () => {
    document.querySelectorAll('.pay-opt').forEach((x) => x.classList.toggle('on', x === o));
    o.querySelector('input').checked = true;
  });
});

const phoneDigits = (s) => String(s || '').replace(/\D/g, '');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  formErr.classList.add('hidden');
  if (!items.length) return toast('السلة فاضية', true);

  const name = form.name.value.trim();
  const phone = form.phone.value.trim();
  const address = form.address.value.trim();
  const note = form.note.value.trim();
  const pay = form.querySelector('input[name="pay"]:checked').value;

  const problems = [];
  if (name.length < 2) problems.push('اكتب اسمك');
  if (phoneDigits(phone).length < 8) problems.push('رقم الموبايل ناقص');
  if (address.length < 5) problems.push('اكتب العنوان بالتفصيل');
  if (items.some((i) => i.soldOut)) problems.push('في منتج خلص من المخزن');
  if (items.some((i) => i.price == null)) problems.push('في منتج سعره مش محدد');
  if (problems.length) {
    formErr.textContent = problems.join(' · ');
    formErr.classList.remove('hidden');
    formErr.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }

  const btn = document.getElementById('submit');
  btn.disabled = true;
  btn.textContent = 'بنسجّل الطلب…';
  try {
    const res = await db.rpc('place_order', {
      p_name: name,
      p_phone: phone,
      p_address: address,
      p_note: note,
      p_payment: pay,
      p_items: items.map((i) => ({ id: i.id, qty: i.qty, size_id: i.sizeId || '' })),
      p_coupon: coupon.code || null,
    });
    const code = res && res.code ? res.code : '';
    const sum = res && res.total != null ? Number(res.total) : total();

    setCart([]);
    document.getElementById('checkout').classList.add('hidden');
    document.getElementById('empty').classList.add('hidden');
    document.getElementById('done').classList.remove('hidden');
    document.getElementById('orderCode').textContent = code;

    const payNote = document.getElementById('payNote');
    if (pay === 'transfer') {
      const nums = [];
      if (BRAND.instapay) nums.push(`إنستاباي <b class="ltr">${esc(BRAND.instapay)}</b>`);
      if (BRAND.vodafone) nums.push(`فودافون كاش <b class="ltr">${esc(BRAND.vodafone)}</b>`);
      payNote.innerHTML = nums.length
        ? `حوّل <b>${money(sum)} ج.م</b> على ${nums.join(' أو ')}، وابعت صورة التحويل مع رقم الأوردر <b class="ltr">${esc(code)}</b>.`
        : `المتجر هيبعتلك رقم التحويل على واتساب مع رقم الأوردر <b class="ltr">${esc(code)}</b>.`;
    } else {
      payNote.innerHTML = `هتدفع <b>${money(sum)} ج.م</b> كاش للمندوب عند الاستلام.`;
    }

    const waBtn = document.getElementById('waSend');
    if (BRAND.whatsapp) {
      const msg =
        `أوردر ${BRAND.name}\n` +
        `رقم الأوردر: ${code}\n` +
        `الاسم: ${name}\n` +
        `الموبايل: ${phone}\n` +
        `العنوان: ${address}\n` +
        (note ? `ملاحظة: ${note}\n` : '') +
        `الدفع: ${pay === 'transfer' ? 'تحويل إنستاباي / فودافون كاش' : 'عند الاستلام'}\n` +
        `المنتجات: ${items.map((i) => `${i.name}${i.sizeLabel ? ' (' + i.sizeLabel + ')' : ''} × ${i.qty}`).join('، ')}\n` +
        `الإجمالي: ${money(sum)} ج.م`;
      waBtn.href = waLink(BRAND.whatsapp, msg);
      waBtn.classList.remove('hidden');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    const msg = String(err.message || '');
    formErr.textContent =
      msg.includes('product_unavailable') || msg.includes('size_unavailable')
        ? 'في منتج في السلة خلص من المخزن أو اتغيّر. شيله وجرب تاني.'
        : msg.includes('price_on_request')
        ? 'في منتج سعره مش محدد دلوقتي — شيله وكلّم المتجر.'
        : msg.includes('bad_phone')
        ? 'رقم الموبايل مش واضح.'
        : 'مش عارف أسجّل الطلب دلوقتي. اتأكد من النت وجرب تاني.';
    formErr.classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'تأكيد الطلب';
  }
});

loadCart();
