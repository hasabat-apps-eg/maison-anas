// أدوات مشتركة: الأرقام، السلة، التواست، الهيدر/الفوتر
import { BRAND } from './config.js?v=1';
import { imageUrl } from './api.js?v=1';

export const money = (n) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(msg, isErr = false) {
  let host = document.getElementById('toast');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toast';
    document.body.appendChild(host);
  }
  host.innerHTML = `<div class="${isErr ? 'err' : ''}">${esc(msg)}</div>`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (host.innerHTML = ''), 2600);
}

/* ---------- السلة ---------- */
// عنصر السلة: { id, size_id (أو ''), qty }
export const CART_KEY = 'maison_cart_v1';

export function getCart() {
  try {
    const c = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(c) ? c.filter((i) => i && i.id) : [];
  } catch {
    return [];
  }
}

export function setCart(items) {
  localStorage.setItem(CART_KEY, JSON.stringify(items.filter((i) => i.qty > 0)));
  paintCartCount();
}

const sameLine = (a, b) => a.id === b.id && String(a.size_id || '') === String(b.size_id || '');

export function addToCart(id, qty = 1, sizeId = '') {
  const c = getCart();
  const found = c.find((i) => sameLine(i, { id, size_id: sizeId }));
  if (found) found.qty = Math.min(20, found.qty + qty);
  else c.push({ id, size_id: sizeId || '', qty: Math.min(20, Math.max(1, qty)) });
  setCart(c);
}

export function paintCartCount() {
  const n = getCart().reduce((a, i) => a + i.qty, 0);
  document.querySelectorAll('[data-cart-count]').forEach((el) => {
    el.textContent = n ? String(n) : '';
    el.classList.toggle('hidden', !n);
  });
}

/* ---------- أرقام التواصل ---------- */
export function waLink(phone, text) {
  const p = String(phone || '').replace(/\D/g, '');
  if (!p) return '';
  const intl = p.startsWith('0') ? '2' + p : p;
  return `https://wa.me/${intl}${text ? '?text=' + encodeURIComponent(text) : ''}`;
}

export const telLink = (phone) => `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;

const brandName = () => BRAND.name || 'المتجر';

export function headerHTML(active = '') {
  const wa = waLink(BRAND.whatsapp, 'أهلاً، عايز أسأل عن ' + brandName());
  return `
  <header class="site-header">
    <div class="wrap">
      <a class="logo" href="./index.html" aria-label="${esc(brandName())}">
        <img src="./assets/img/logo.webp" alt="${esc(brandName())}" width="132" height="110">
      </a>
      <nav>
        <a href="./index.html#products" class="${active === 'shop' ? 'on' : ''}">المتجر</a>
        <a href="./index.html#about" class="hide-sm">البراند</a>
        <a href="./index.html#contact" class="hide-sm">تواصل</a>
        ${wa ? `<a class="wa-pill" href="${wa}" target="_blank" rel="noopener">واتساب</a>` : ''}
      </nav>
    </div>
  </header>`;
}

export function footerHTML() {
  const wa = waLink(BRAND.whatsapp, 'أهلاً، عايز أسأل عن ' + brandName());
  const pay = [];
  if (BRAND.instapay) pay.push(`<span>إنستاباي <span class="num">${esc(BRAND.instapay)}</span></span>`);
  if (BRAND.vodafone) pay.push(`<span>فودافون كاش <span class="num">${esc(BRAND.vodafone)}</span></span>`);
  pay.push('<span>أو كاش عند الاستلام</span>');
  const touch = [];
  if (wa) touch.push(`<a href="${wa}" target="_blank" rel="noopener">واتساب <span class="num">${esc(BRAND.whatsappLocal)}</span></a>`);
  if (BRAND.phone) touch.push(`<a href="${telLink(BRAND.phone)}">تليفون <span class="num">${esc(BRAND.phoneLocal)}</span></a>`);
  if (BRAND.facebook) touch.push(`<a href="${esc(BRAND.facebook)}" target="_blank" rel="noopener">فيسبوك</a>`);
  if (BRAND.social2) touch.push(`<a href="${esc(BRAND.social2)}" target="_blank" rel="noopener">${esc(BRAND.social2Label || 'لينك تاني')}</a>`);
  return `
  <footer class="site-footer" id="contact">
    <div class="wrap">
      <div class="footer-grid">
        <div>
          <img class="foot-logo" src="./assets/img/logo.webp" alt="${esc(brandName())}" width="120" height="100">
          <p class="small foot-line">${esc(BRAND.line)}</p>
        </div>
        <div>
          <h4>الدفع</h4>
          <div class="footer-links">${pay.join('')}</div>
        </div>
        <div>
          <h4>تواصل</h4>
          <div class="footer-links">
            ${touch.join('')}
            <span>${esc(BRAND.shippingNote)}</span>
          </div>
        </div>
        <div>
          <h4>الطلب</h4>
          <div class="footer-links">
            <span>من غير حساب — اسم ورقم وعنوان وخلاص</span>
            <a href="./admin.html">دخول صاحب المتجر</a>
          </div>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© ${new Date().getFullYear()} ${esc(brandName())}</span>
        <span class="ltr">Maison ANAS</span>
      </div>
    </div>
  </footer>`;
}

// بترسم الهيدر والفوتر. بتتنادى تاني بعد ما الإعدادات توصل عشان الاسم والأرقام يتحدّثوا.
export function paintChrome(active = '') {
  const h = document.getElementById('head');
  const f = document.getElementById('foot');
  if (h) h.innerHTML = headerHTML(active);
  if (f) f.innerHTML = footerHTML();
  paintCartCount();
}

/* ---------- المنتجات ---------- */
export function productQuery(extra = '') {
  return `products?select=id,name,category,price,old_price,tagline,description,notes_top,notes_heart,notes_base,longevity,sillage,is_hidden,is_sold_out,sort_order,created_at,product_images(id,path,sort_order),product_sizes(id,label,price,old_price,sort_order)${extra}`;
}

export function imagesOf(p) {
  const imgs = (p.product_images || []).slice().sort((a, b) => a.sort_order - b.sort_order);
  return imgs.map((i) => ({ ...i, url: imageUrl(i.path) }));
}

export function firstImage(p) {
  const imgs = imagesOf(p);
  return imgs.length ? imgs[0].url : './assets/img/placeholder.png';
}

export function sizesOf(p) {
  return (p.product_sizes || []).slice().sort((a, b) => a.sort_order - b.sort_order);
}

// أقل سعر بيظهر في الكارت: من المقاسات لو موجودة، وإلا سعر المنتج
export function minPrice(p) {
  const sizes = sizesOf(p);
  if (sizes.length) return Math.min(...sizes.map((s) => Number(s.price)));
  return p.price == null ? null : Number(p.price);
}

export function maxPrice(p) {
  const sizes = sizesOf(p);
  if (sizes.length) return Math.max(...sizes.map((s) => Number(s.price)));
  return p.price == null ? null : Number(p.price);
}

// نص السعر في الكارت: «من ٥٥٠» لو فيه أكتر من مقاس، وإلا السعر نفسه
export function priceLabel(p) {
  const lo = minPrice(p);
  const hi = maxPrice(p);
  if (lo == null) return 'السعر عند الطلب';
  if (hi != null && hi > lo) return `من ${money(lo)}`;
  return money(lo);
}

export function oldPriceLabel(p) {
  const sizes = sizesOf(p);
  if (sizes.length === 1 && Number(sizes[0].old_price || 0) > Number(sizes[0].price)) {
    return money(sizes[0].old_price);
  }
  return p.old_price && Number(p.old_price) > Number(p.price || 0) ? money(p.old_price) : '';
}

export function discountPct(price, oldPrice) {
  if (!oldPrice || !price || Number(oldPrice) <= Number(price)) return 0;
  return Math.round((1 - Number(price) / Number(oldPrice)) * 100);
}
