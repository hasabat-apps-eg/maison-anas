import { db, loadSettings } from './api.js?v=1';
import { BRAND, CATEGORIES, catLabel, FAQ } from './config.js?v=1';
import {
  paintChrome, esc, money, firstImage, priceLabel, oldPriceLabel, productQuery,
  waLink, telLink, toast,
} from './ui.js?v=1';

paintChrome('shop');
paintTexts();

const grid = document.getElementById('grid');
const chips = document.getElementById('chips');
const catsEl = document.getElementById('cats');
let all = [];
let current = '';

// الاسم والسطر التعريفي بييجوا من الإعدادات، وبيرجعوا يتحدّثوا بعد ما توصل
function paintTexts() {
  const bl = document.getElementById('brandline');
  if (bl) bl.textContent = BRAND.line;
  const ab = document.getElementById('aboutLine');
  if (ab) ab.textContent = `${BRAND.name} — ${BRAND.line}.`;
  const at = document.getElementById('aboutText');
  if (at && BRAND.aboutText) at.textContent = BRAND.aboutText;
  paintFaq();
  const bi = BRAND.brandImage || '';
  ['heroBottle','aboutBottle'].forEach((id) => {
    const img = document.getElementById(id);
    if (!img) return;
    const wrap = document.getElementById(id + 'Wrap');
    if (!bi) { if (wrap) wrap.remove(); return; }
    img.src = bi;
  });
  const sb = document.getElementById('shipBadge');
  if (sb) sb.textContent = BRAND.shippingNote;
  if (BRAND.name) document.title = `${BRAND.name} — ${BRAND.line}`;
}

function paintContacts() {
  const box = document.getElementById('contacts');
  if (!box) return;
  const cards = [];
  if (BRAND.whatsapp) {
    cards.push(`<a class="contact-card" href="${waLink(BRAND.whatsapp, 'أهلاً، عايز أسأل عن ' + BRAND.name)}" target="_blank" rel="noopener">
      <b>واتساب</b><span class="num">${esc(BRAND.whatsappLocal)}</span></a>`);
  }
  if (BRAND.phone) {
    cards.push(`<a class="contact-card" href="${telLink(BRAND.phone)}">
      <b>تليفون</b><span class="num">${esc(BRAND.phoneLocal)}</span></a>`);
  }
  if (BRAND.facebook) {
    cards.push(`<a class="contact-card" href="${esc(BRAND.facebook)}" target="_blank" rel="noopener">
      <b>فيسبوك</b><span>صفحة البراند</span></a>`);
  }
  box.innerHTML = cards.join('') || '<p class="muted small">أرقام التواصل بتتظبط من لوحة التحكم.</p>';
}

// الأسئلة الشائعة: اللي ليه إجابة بس هو اللي بيظهر
function paintFaq() {
  const box = document.getElementById('faq');
  if (!box) return;
  const items = [
    ['الشحن', FAQ.shipping],
    ['مدة التوصيل', FAQ.time],
    ['الاستبدال', FAQ.returns],
    ['إزاي تعرف الثبات', FAQ.longevity],
    ['إزاي تختار مقاسك', FAQ.size],
  ].filter(([, a]) => String(a || '').trim());
  if (!items.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<h3 class="faq-h">أسئلة شائعة</h3>` + items
    .map(([q, a]) => `<details class="faq-item"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`)
    .join('');
}

loadSettings().then(() => {
  paintChrome('shop');
  paintTexts();
  paintContacts();
  renderChips();
});

// الأقسام اللي فيها منتجات ظاهرة بس — القسم الفاضي مش بيظهر للزوار
function availableCats() {
  const have = new Set(all.map((p) => p.category));
  return CATEGORIES.filter((c) => have.has(c.key));
}

function renderChips() {
  const cats = availableCats();
  chips.innerHTML =
    `<button class="chip${current === '' ? ' on' : ''}" type="button" data-cat="">الكل</button>` +
    cats
      .map((c) => `<button class="chip${current === c.key ? ' on' : ''}" type="button" data-cat="${esc(c.key)}">${esc(c.label)}</button>`)
      .join('');
  if (catsEl) {
    catsEl.innerHTML = cats
      .map((c) => `<a href="#products" data-jump="${esc(c.key)}">${esc(c.label)}</a>`)
      .join('');
  }
}

function cardHTML(p) {
  const old = oldPriceLabel(p);
  const label = priceLabel(p);
  return `
  <a class="card" href="./product.html?id=${encodeURIComponent(p.id)}">
    <div class="thumb">
      <img src="${firstImage(p)}" alt="${esc(p.name)}" loading="lazy" decoding="async" width="400" height="400">
      ${p.is_sold_out ? '<span class="badge sold">خلص</span>' : ''}
    </div>
    <div class="body">
      <span class="cat">${esc(catLabel(p.category))}</span>
      <h3 class="name">${esc(p.name)}</h3>
      <p class="line">${esc(p.tagline || '')}</p>
      <div class="prices">
        <span class="price">${esc(label)}${/^\d/.test(label) ? '<span class="cur">ج.م</span>' : ''}</span>
        ${old ? `<span class="old-price">${old}</span>` : ''}
      </div>
    </div>
  </a>`;
}

function render() {
  if (current && !all.some((p) => p.category === current)) current = '';
  const rows = current ? all.filter((p) => p.category === current) : all;
  if (!rows.length) {
    grid.innerHTML = `<div class="notice">مفيش حاجة في القسم ده دلوقتي. <a href="#" data-reset>شوف كل حاجة</a></div>`;
    const a = grid.querySelector('[data-reset]');
    if (a) a.addEventListener('click', (e) => { e.preventDefault(); select(''); });
  } else {
    grid.innerHTML = rows.map(cardHTML).join('');
  }
  document.getElementById('count').textContent = `${rows.length} ${rows.length === 1 ? 'منتج' : 'منتجات'}`;
  renderChips();
}

function select(cat) {
  current = cat;
  render();
}

chips.addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  select(b.dataset.cat || '');
});

if (catsEl) {
  catsEl.addEventListener('click', (e) => {
    const a = e.target.closest('[data-jump]');
    if (!a) return;
    e.preventDefault();
    select(a.dataset.jump);
    document.getElementById('products').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

const fromUrl = new URLSearchParams(location.search).get('cat');
if (fromUrl) current = fromUrl;

async function load() {
  try {
    all = await db.get(productQuery('&is_hidden=eq.false&order=sort_order.asc,created_at.desc'));
    if (!all.length) {
      grid.innerHTML = '<div class="notice">مفيش منتجات معروضة دلوقتي.</div>';
      document.getElementById('count').textContent = '';
      return;
    }
    render();
  } catch (e) {
    grid.innerHTML = '';
    const box = document.getElementById('err');
    box.classList.remove('hidden');
    box.textContent = 'مش عارف أحمل المنتجات دلوقتي. اتأكد من النت وجرب تحدّث الصفحة.';
    console.error(e);
    toast('مشكلة في تحميل المنتجات', true);
  }
}

load();
