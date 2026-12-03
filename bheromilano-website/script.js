'use strict';

/* ============================================================
   SETTINGS: the WhatsApp number every button uses
   ============================================================ */
const SETTINGS = {
  whatsapp: '263785546067', // country code + number, digits only
  business: 'Bhero Milano',
};

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const A = window.__ASSETS || {}; // the one-file preview supplies embedded assets
const asset = (p) => A[p] || p;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = window.PRODUCTS || [];
const imgGrid = (id) => asset('assets/img/p/' + id + '.jpg');
const imgBig = (id) => A['assets/img/p/' + id + '-lg.jpg'] || A['assets/img/p/' + id + '.jpg'] || 'assets/img/p/' + id + '-lg.jpg';
const byId = Object.fromEntries(P.map((p) => [p.id, p]));
const money = (n) => '$' + n;

function waLink(text) {
  return 'https://wa.me/' + SETTINGS.whatsapp.replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
}
function wireWhatsApp() {
  $$('[data-wa]').forEach((a) => { a.href = waLink(a.dataset.wa); a.target = '_blank'; a.rel = 'noopener'; });
}

/* ---------- header ---------- */
function initHeader() {
  const top = $('#top'), nav = $('#nav'), menu = $('#menu');
  const onScroll = () => top.classList.toggle('solid', window.scrollY > 30 || nav.classList.contains('open'));
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const setMenu = (open) => {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
    onScroll();
  };
  menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  $$('a', nav).forEach((a) => a.addEventListener('click', () => setMenu(false)));
}
function initReveal() {
  const els = $$('.reveal');
  if (!('IntersectionObserver' in window)) return els.forEach((e) => e.classList.add('in'));
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  els.forEach((e) => io.observe(e));
}
function initFloat() {
  const f = $('.wa-float');
  if (!('IntersectionObserver' in window)) return;
  const on = new Set();
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => (e.isIntersecting ? on.add(e.target) : on.delete(e.target)));
    f.style.opacity = on.size ? '0' : '';
    f.style.pointerEvents = on.size ? 'none' : '';
  }, { threshold: 0.4 });
  $$('#hero, .band, #visit').forEach((el) => io.observe(el));
}

/* ---------- hero rail of photos ---------- */
function initRail() {
  const avail = P.filter((p) => !p.sold);
  const pick = avail.filter((_, i) => i % 3 === 0).slice(0, 21);
  const cols = [[], [], []];
  pick.forEach((p, i) => cols[i % 3].push(p));
  $('#rail').innerHTML = cols.map((c) => {
    const html = c.map((p) => '<img src="' + imgGrid(p.id) + '" alt="" loading="eager" decoding="async">').join('');
    return '<div class="rail-col">' + html + html + '</div>';
  }).join('');
  $('#statCount').textContent = avail.length;
}

/* ---------- cards ---------- */
const latestFirst = P.reduce((m, p) => (p.first > m ? p.first : m), '');
function card(p) {
  const fresh = !p.sold && p.first >= latestFirst;
  return '<button type="button" class="card' + (p.sold ? ' sold' : '') + '" data-id="' + p.id + '" aria-label="' + esc(p.name + (p.size ? ', ' + p.size : '') + ', ' + money(p.price) + (p.sold ? ', sold' : '')) + '">' +
    '<span class="ph"><img src="' + imgGrid(p.id) + '" alt="' + esc(p.name) + '" width="600" height="800" loading="lazy" decoding="async">' +
    (p.sold ? '<span class="tag">Sold</span>' : fresh ? '<span class="tag">Fresh</span>' : '') + '</span>' +
    '<h3>' + esc(p.name) + '</h3><span class="meta"><span>' + esc(p.size) + '</span><b>' + money(p.price) + '</b></span></button>';
}

/* ---------- fresh in ---------- */
function initFresh() {
  const avail = P.filter((p) => !p.sold);
  const list = avail.slice(0, 12);
  const d = list.length ? list[0].first : latestFirst;
  $('#freshDate').textContent = new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  $('#freshRow').innerHTML = list.map(card).join('');
  $('#freshRow').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c) openModal(c.dataset.id, list.map((p) => p.id), c); });
}

/* ---------- shop ---------- */
const CATS = [['all', 'All'], ['sneakers', 'Sneakers'], ['derbies', 'Derbies & platforms'], ['boots', 'Boots'], ['loafers', 'Loafers'], ['jeans', 'Jeans']];
const S = { cat: 'all', size: '', avail: true, sort: 'new' };
let shown = [];
const num = (s) => parseFloat(String(s).replace(/[^\d.]/g, ''));

function filtered(ignoreSize) {
  let r = P.filter((p) => (S.cat === 'all' || p.cat === S.cat) && (!S.avail || !p.sold) && (ignoreSize || !S.size || p.size === S.size));
  if (S.sort === 'low') r = r.slice().sort((a, b) => a.price - b.price);
  if (S.sort === 'high') r = r.slice().sort((a, b) => b.price - a.price);
  return r;
}
function renderCats() {
  $('#cats').innerHTML = CATS.map(([k, l]) => '<button type="button" class="tab" role="tab" aria-selected="' + (S.cat === k) + '" data-cat="' + k + '">' + l + '</button>').join('');
}
function renderSizes() {
  const base = filtered(true).filter((p) => (S.cat === 'jeans' ? p.cat === 'jeans' : p.cat !== 'jeans') && !/^EU/.test(p.size) && p.size);
  const counts = {};
  base.forEach((p) => { counts[p.size] = (counts[p.size] || 0) + 1; });
  const sizes = Object.keys(counts).sort((a, b) => num(a) - num(b));
  $('#sizes').innerHTML = (S.cat === 'jeans' ? '' : '') + sizes.map((s) => '<button type="button" class="size" aria-pressed="' + (S.size === s) + '" data-size="' + esc(s) + '">' + esc(s.replace(/^UK |^W/, '')) + '<small>' + (S.cat === 'jeans' ? 'waist · ' : 'UK · ') + counts[s] + '</small></button>').join('');
}
function renderShop() {
  shown = filtered(false);
  $('#grid').innerHTML = shown.map(card).join('');
  $('#empty').hidden = shown.length > 0;
  const n = shown.length;
  const sz = S.size ? ' in ' + S.size.replace(/^W/, 'waist ') : '';
  $('#count').textContent = n + (n === 1 ? ' piece' : ' pieces') + sz;
}
function initShop() {
  renderCats(); renderSizes(); renderShop();
  $('#cats').addEventListener('click', (e) => {
    const b = e.target.closest('.tab'); if (!b) return;
    S.cat = b.dataset.cat; S.size = '';
    renderCats(); renderSizes(); renderShop();
  });
  $('#sizes').addEventListener('click', (e) => {
    const b = e.target.closest('.size'); if (!b) return;
    S.size = S.size === b.dataset.size ? '' : b.dataset.size;
    renderSizes(); renderShop();
  });
  $('#onlyAvail').addEventListener('change', (e) => { S.avail = e.target.checked; renderSizes(); renderShop(); });
  $('#sort').addEventListener('change', (e) => { S.sort = e.target.value; renderShop(); });
  $('#grid').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c) openModal(c.dataset.id, shown.map((p) => p.id), c); });
}

/* ---------- product viewer ---------- */
const M = { el: null, ids: [], i: 0, opener: null, x: null };
function showModal() {
  const p = byId[M.ids[M.i]];
  $('#mImg').innerHTML = '<img src="' + imgBig(p.id) + '" alt="' + esc(p.name) + '">';
  $('#mCat').textContent = (CATS.find((c) => c[0] === p.cat) || [0, ''])[1] + (p.sold ? ' · Sold' : '');
  $('#mName').textContent = p.name;
  $('#mSize').textContent = p.size;
  $('#mPrice').textContent = money(p.price);
  $('#mNote').textContent = p.note || '';
  const reserve = $('#mReserve'), ask = $('#mAsk');
  if (p.sold) {
    reserve.textContent = 'Ask for something similar';
    reserve.href = waLink('Hi ' + SETTINGS.business + ', I saw "' + p.name + '" is sold. Do you have something similar' + (p.size ? ' in ' + p.size : '') + '?');
  } else {
    reserve.textContent = 'Reserve on WhatsApp';
    reserve.href = waLink('Hi ' + SETTINGS.business + ", I'd like to reserve: " + p.name + (p.size ? ', ' + p.size : '') + ', ' + money(p.price) + '. Is it still available?');
  }
  ask.href = waLink('Hi ' + SETTINGS.business + ', I have a question about the ' + p.name + (p.size ? ' (' + p.size + ')' : '') + '.');
  [reserve, ask].forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
  const many = M.ids.length > 1;
  $('#mPrev').hidden = $('#mNext').hidden = !many;
}
function openModal(id, ids, opener) {
  M.ids = ids; M.i = Math.max(0, ids.indexOf(id)); M.opener = opener || null;
  M.el.hidden = false;
  document.body.style.overflow = 'hidden';
  showModal();
  $('#mClose').focus();
}
function closeModal() {
  M.el.hidden = true;
  document.body.style.overflow = '';
  if (M.opener) M.opener.focus({ preventScroll: true });
}
function stepModal(d) { M.i = (M.i + d + M.ids.length) % M.ids.length; showModal(); }
function initModal() {
  M.el = $('#modal');
  $('#mClose').addEventListener('click', closeModal);
  $('#mPrev').addEventListener('click', () => stepModal(-1));
  $('#mNext').addEventListener('click', () => stepModal(1));
  M.el.addEventListener('click', (e) => { if (e.target === M.el) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (M.el.hidden) return;
    if (e.key === 'Escape') closeModal();
    if (e.key === 'ArrowLeft') stepModal(-1);
    if (e.key === 'ArrowRight') stepModal(1);
  });
  M.el.addEventListener('touchstart', (e) => { M.x = e.touches[0].clientX; }, { passive: true });
  M.el.addEventListener('touchend', (e) => {
    if (M.x == null) return;
    const dx = e.changedTouches[0].clientX - M.x; M.x = null;
    if (Math.abs(dx) > 70 && M.ids.length > 1) stepModal(dx < 0 ? 1 : -1);
  }, { passive: true });
}

document.addEventListener('DOMContentLoaded', () => {
  initHeader(); initRail(); initFresh(); initShop(); initModal(); initReveal(); initFloat(); wireWhatsApp();
});
