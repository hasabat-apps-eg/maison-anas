import { db, loadSettings } from './api.js?v=1';
import { BRAND, catLabel } from './config.js?v=1';
import {
  paintChrome, esc, money, imagesOf, sizesOf, productQuery,
  addToCart, waLink, toast, discountPct,
} from './ui.js?v=1';

paintChrome('shop');
loadSettings().then(() => paintChrome('shop'));

const params = new URLSearchParams(location.search);
const id = params.get('id');

const view = document.getElementById('view');
const loading = document.getElementById('loading');
const errBox = document.getElementById('err');

if (!id) {
  loading.classList.add('hidden');
  errBox.classList.remove('hidden');
  errBox.textContent = 'مفيش منتج محدد. ارجع لكل المنتجات.';
} else {
  load();
}

async function load() {
  try {
    const rows = await db.get(
      productQuery(`&id=eq.${encodeURIComponent(id)}&is_hidden=eq.false&limit=1`)
    );
    loading.classList.add('hidden');
    if (!rows.length) {
      errBox.classList.remove('hidden');
      errBox.textContent = 'المنتج ده مش متاح دلوقتي أو اتشال.';
      return;
    }
    render(rows[0]);
  } catch (e) {
    loading.classList.add('hidden');
    errBox.classList.remove('hidden');
    errBox.textContent = 'مش عارف أحمل المنتج. جرب تحدّث الصفحة.';
    console.error(e);
  }
}

// بيركّب أو بيعدّل ميتا تاج (title/description/og) عشان اللينك لما يتشارك يبان فيه المنتج
function setMeta(sel, attr, value) {
  let el = document.querySelector(sel);
  if (!el) {
    el = document.createElement('meta');
    const m = sel.match(/\[([a-z]+)="([^"]+)"\]/i);
    if (m) el.setAttribute(m[1], m[2]);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

function notesHTML(p) {
  const rows = [
    ['مقدمة', p.notes_top],
    ['قلب', p.notes_heart],
    ['قاعدة', p.notes_base],
  ].filter(([, v]) => String(v || '').trim());
  const extra = [
    ['الثبات', p.longevity],
    ['الفوحان', p.sillage],
  ].filter(([, v]) => String(v || '').trim());
  if (!rows.length && !extra.length) return '';
  return `
  <div class="notes">
    ${rows.length ? `<h3 class="notes-h">الريحة</h3>
    <dl class="notes-list">
      ${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}
    </dl>` : ''}
    ${extra.length ? `<dl class="notes-meta">
      ${extra.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}
    </dl>` : ''}
  </div>`;
}

function render(p) {
  const imgs = imagesOf(p);
  const sizes = sizesOf(p);
  // SEO ومشاركة: العنوان والوصف والصورة كلهم من المنتج نفسه
  const from = Math.min(...sizes.map((s) => Number(s.price)).concat(p.price == null ? [] : [Number(p.price)]));
  const priceBit = Number.isFinite(from) ? `${sizes.length > 1 ? 'من ' : ''}${money(from)} ج.م` : '';
  const shareTitle = `${p.name}${priceBit ? ' — ' + priceBit : ''} | ${BRAND.name}`;
  const desc = [p.tagline, priceBit].filter(Boolean).join(' · ').slice(0, 160)
    || (p.description || '').replace(/\s+/g, ' ').trim().slice(0, 160) || shareTitle;
  document.title = shareTitle;
  setMeta('meta[property="og:title"]', 'content', shareTitle);
  setMeta('meta[name="description"]', 'content', desc);
  setMeta('meta[property="og:description"]', 'content', desc);
  setMeta('meta[property="og:url"]', 'content', location.href);
  setMeta('meta[property="og:site_name"]', 'content', BRAND.name);
  setMeta('meta[property="og:type"]', 'content', 'product');
  setMeta('meta[name="twitter:title"]', 'content', shareTitle);
  setMeta('meta[name="twitter:description"]', 'content', desc);
  if (imgs.length) {
    // لازم لينك مطلق عشان الصورة تبان لما اللينك يتشارك بره الموقع
    const abs = new URL(imgs[0].url, location.href).href;
    setMeta('meta[property="og:image"]', 'content', abs);
    setMeta('meta[name="twitter:image"]', 'content', abs);
  }

  // السعر المعروض بيمشي مع المقاس المختار
  const current = () => {
    if (!sizes.length) return { price: p.price, old: p.old_price, label: '' };
    const sel = document.querySelector('.size-chip.on');
    const s = sizes.find((x) => x.id === (sel ? sel.dataset.size : '')) || sizes[0];
    return { price: s.price, old: s.old_price, label: s.label, sizeId: s.id };
  };

  view.classList.remove('hidden');
  view.innerHTML = `
  <div class="product-layout">
    <div>
      <div class="gallery">
        <div class="gallery-main"><img id="mainImg" src="${imgs[0] ? imgs[0].url : './assets/img/placeholder.png'}" alt="${esc(p.name)}" width="800" height="800"></div>
        ${imgs.length > 1 ? `<div class="thumbs" id="thumbs">${imgs
          .map((im, i) => `<button type="button" data-url="${im.url}" class="${i === 0 ? 'on' : ''}" aria-label="صورة ${i + 1}"><img src="${im.url}" alt="" loading="lazy"></button>`)
          .join('')}</div>` : ''}
      </div>
    </div>
    <div class="product-info">
      <a class="cat" href="./index.html?cat=${esc(p.category)}">${esc(catLabel(p.category))}</a>
      <h1 class="p-title">${esc(p.name)}</h1>
      ${p.tagline ? `<p class="muted tagline">${esc(p.tagline)}</p>` : ''}

      <div class="p-price" id="priceRow"></div>

      ${sizes.length ? `<div class="size-block">
        <span class="size-label">اختار المقاس</span>
        <div class="size-chips" id="sizes">
          ${sizes.map((s, i) => `<button type="button" class="size-chip${i === 0 ? ' on' : ''}" data-size="${s.id}">
            <b>${esc(s.label)}</b><span>${money(s.price)} ج.م</span>
          </button>`).join('')}
        </div>
      </div>` : ''}

      ${p.is_sold_out
        ? `<div class="notice err">المنتج ده خلص من المخزن دلوقتي.</div>`
        : `<div class="buy-row">
             <div class="qty">
               <button type="button" id="minus" aria-label="أقل">−</button>
               <input id="qty" type="number" value="1" min="1" max="20" inputmode="numeric" aria-label="الكمية">
               <button type="button" id="plus" aria-label="أكتر">+</button>
             </div>
             <button class="btn solid" id="order" type="button">اطلب</button>
           </div>`}

      <ul class="specs">
        <li><b>الدفع</b><span>كاش عند الاستلام أو تحويل إنستاباي / فودافون كاش</span></li>
        <li><b>التوصيل</b><span>${esc(BRAND.shippingNote)}${BRAND.deliveryTime ? ' — ' + esc(BRAND.deliveryTime) : ''}</span></li>
        ${BRAND.whatsapp ? `<li><b>استفسار</b><a href="${waLink(BRAND.whatsapp, 'أهلاً، عايز أسأل عن ' + p.name)}" target="_blank" rel="noopener">واتساب ${esc(BRAND.whatsappLocal)}</a></li>` : ''}
      </ul>

      <div class="share-row">
        <a class="btn ghost sm" id="shareWa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareTitle + ' ' + location.href)}">شارك على واتساب</a>
        <button class="btn ghost sm" id="shareCopy" type="button">انسخ اللينك</button>
      </div>

      ${p.description ? `<h3 class="sub-h">الوصف</h3><div class="prose">${esc(p.description)}</div>` : ''}
      ${notesHTML(p)}
    </div>
  </div>`;

  paintPrice();
  const sizesBox = document.getElementById('sizes');
  if (sizesBox) {
    sizesBox.addEventListener('click', (e) => {
      const b = e.target.closest('.size-chip');
      if (!b) return;
      sizesBox.querySelectorAll('.size-chip').forEach((x) => x.classList.toggle('on', x === b));
      paintPrice();
    });
  }

  document.getElementById('shareCopy')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast('اتنسخ اللينك');
    } catch {
      toast(location.href);
    }
  });

  const thumbs = document.getElementById('thumbs');
  if (thumbs) {
    thumbs.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      document.getElementById('mainImg').src = b.dataset.url;
      thumbs.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    });
  }

  const qty = document.getElementById('qty');
  const clamp = () => {
    let v = parseInt(qty.value, 10);
    if (!Number.isFinite(v) || v < 1) v = 1;
    if (v > 20) v = 20;
    qty.value = v;
    return v;
  };
  document.getElementById('minus')?.addEventListener('click', () => { qty.value = Math.max(1, clamp() - 1); });
  document.getElementById('plus')?.addEventListener('click', () => { qty.value = Math.min(20, clamp() + 1); });
  qty?.addEventListener('blur', clamp);

  document.getElementById('order')?.addEventListener('click', () => {
    const c = current();
    if (c.price == null) {
      toast('السعر مش محدد للمنتج ده — كلّم المتجر', true);
      return;
    }
    addToCart(p.id, clamp(), c.sizeId || '');
    toast('اتضاف للسلة');
    location.href = './checkout.html';
  });

  function paintPrice() {
    const c = current();
    const row = document.getElementById('priceRow');
    if (!row) return;
    if (c.price == null) {
      row.innerHTML = '<span class="price">السعر عند الطلب</span>';
      return;
    }
    const off = discountPct(c.price, c.old);
    row.innerHTML = `
      <span class="price">${money(c.price)}<span class="cur">ج.م</span></span>
      ${c.old && Number(c.old) > Number(c.price) ? `<span class="old-price">${money(c.old)} ج.م</span>` : ''}
      ${off ? `<span class="badge off static">خصم <span dir="ltr">${off}%</span></span>` : ''}
      ${c.label ? `<span class="muted small">${esc(c.label)}</span>` : ''}`;
  }
}
