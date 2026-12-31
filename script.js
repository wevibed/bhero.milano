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

/* ---------- hero counter (the 3D ring lives in motion.js) ---------- */
function initRail() { $('#statCount').textContent = P.filter((p) => !p.sold).length; }

/* ---------- cards ---------- */
const latestFirst = P.reduce((m, p) => (p.first > m ? p.first : m), '');
function card(p) {
  const fresh = !p.sold && p.first >= latestFirst;
  return '<button type="button" class="card' + (p.sold ? ' sold' : '') + '" data-id="' + p.id + '" aria-label="' + esc(p.name + (p.size ? ', ' + p.size : '') + ', ' + money(p.price) + (p.sold ? ', sold' : '')) + '">' +
    '<span class="ph"><img src="' + imgGrid(p.id) + '" alt="' + esc(p.name) + '" width="600" height="800" loading="lazy" decoding="async">' +
    (p.sold ? '<span class="stamp">Sold</span>' : fresh ? '<span class="tag">Fresh</span>' : '') + '<i class="glint"></i></span>' +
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
  $('#mImg').innerHTML = '<div class="slab-wrap"><div class="slab" id="slab"><img src="' + imgBig(p.id) + '" alt="' + esc(p.name) + '" draggable="false"><i class="glare"></i></div><p class="slab-hint">Drag to turn</p></div>';
  $('#mCat').textContent = (CATS.find((c) => c[0] === p.cat) || [0, ''])[1] + (p.sold ? ' · Sold' : '');
  $('#mName').textContent = p.name;
  $('#mSize').textContent = p.size;
  $('#mPrice').textContent = money(p.price);
  $('#mNote').textContent = p.note || '';
  const reserve = $('#mReserve'), ask = $('#mAsk'), addBag = $('#mAddBag');
  addBag.hidden = !!p.sold;
  addBag.textContent = cart.some((item) => item.id === p.id) ? 'Already in bag' : 'Add to bag';
  addBag.disabled = cart.some((item) => item.id === p.id);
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


/* ============================================================
   COMMERCE: bag stored in this browser; payment goes through /api/checkout
   (see functions/), which holds the Paynow key and sets the prices.
   ============================================================ */
const DELIVERY_FEE = 5;
const DEMO_CART_KEY = 'bheroMilanoDemoCart';
let cart = loadDemoCart();
let commerceReturnFocus = null;

function loadDemoCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(DEMO_CART_KEY) || '[]');
    return Array.isArray(saved)
      ? saved.filter((row) => row && byId[row.id] && !byId[row.id].sold).map((row) => ({ id: row.id }))
      : [];
  } catch (_) { return []; }
}
function saveDemoCart() {
  try { localStorage.setItem(DEMO_CART_KEY, JSON.stringify(cart)); } catch (_) {}
}
function cartProducts() { return cart.map((row) => byId[row.id]).filter(Boolean); }
function cartSubtotal() { return cartProducts().reduce((sum, p) => sum + Number(p.price || 0), 0); }
function fulfilmentChoice() {
  const selected = $('input[name="fulfilment"]:checked');
  return selected ? selected.value : 'collection';
}
function deliveryCost() { return fulfilmentChoice() === 'delivery' ? DELIVERY_FEE : 0; }
function renderBag() {
  const products = cartProducts();
  $('#bagCount').textContent = String(products.length);
  $('#bagLines').innerHTML = products.map((p) => `
    <article class="bag-line">
      <img src="${esc(imgGrid(p.id))}" alt="${esc(p.name)}">
      <div><h3>${esc(p.name)}</h3><p>${esc(p.size)} · One of one</p><p>Genuine pre-owned</p></div>
      <div class="bag-line-price"><strong>${money(p.price)}</strong><button class="remove-line" type="button" data-remove="${esc(p.id)}">Remove</button></div>
    </article>`).join('');
  $('#bagEmpty').hidden = products.length > 0;
  $('#bagFoot').hidden = products.length === 0;
  $('#bagSubtotal').textContent = money(cartSubtotal().toFixed(2));
  $('#continueCheckout').disabled = products.length === 0;
  $('#continueCheckout').style.opacity = products.length ? '1' : '.5';
  renderCheckoutSummary();
}
function renderCheckoutSummary() {
  const products = cartProducts();
  $('#checkoutSummaryLines').innerHTML = products.map((p) =>
    `<div class="summary-line"><span>${esc(p.name)}</span><strong>${money(Number(p.price).toFixed(2))}</strong></div>`
  ).join('');
  const subtotal = cartSubtotal();
  const delivery = deliveryCost();
  $('#checkoutSubtotal').textContent = money(subtotal.toFixed(2));
  $('#checkoutDelivery').textContent = money(delivery.toFixed(2));
  $('#checkoutTotal').textContent = money((subtotal + delivery).toFixed(2));
}
function openCommerce() {
  commerceReturnFocus = document.activeElement;
  $('#commerceModal').hidden = false;
  $('#bagView').hidden = false;
  $('#checkoutView').hidden = true;
  $('#demoSuccessView').hidden = true;
  $('#commerceTitle').innerHTML = 'Your <em>bag.</em>';
  $('#demoFeedback').textContent = '';
  renderBag();
  document.body.style.overflow = 'hidden';
  $('#commerceClose').focus();
}
function closeCommerce() {
  $('#commerceModal').hidden = true;
  document.body.style.overflow = '';
  if (commerceReturnFocus && commerceReturnFocus.focus) commerceReturnFocus.focus({ preventScroll: true });
}
function addProductToBag(id) {
  const product = byId[id];
  if (!product || product.sold) return;
  if (cart.some((item) => item.id === id)) {
    $('#mAddBag').textContent = 'Already in bag';
    $('#mAddBag').disabled = true;
    return;
  }
  cart.push({ id });
  saveDemoCart();
  renderBag();
  $('#mAddBag').textContent = 'Added to bag';
  $('#mAddBag').disabled = true;
}
function openCheckout() {
  if (!cart.length) return;
  $('#bagView').hidden = true;
  $('#checkoutView').hidden = false;
  $('#demoSuccessView').hidden = true;
  $('#commerceTitle').innerHTML = 'Secure your <em>pair.</em>';
  $('#demoFeedback').textContent = '';
  renderCheckoutSummary();
}
let paying = false;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function api(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error((data && data.error) || 'Online payment is unavailable. Please reserve on WhatsApp.');
  return data;
}
async function payWithEcoCash() {
  if (paying || !$('#demoCheckoutForm').reportValidity()) return;
  if (!cart.length) { $('#demoFeedback').textContent = 'Your bag is empty. Add a pair before checkout.'; return; }
  const button = $('#payNow'), say = (t) => { $('#demoFeedback').textContent = t; };
  const order = {
    items: cart.map((row) => row.id),
    name: $('#demoName').value.trim(),
    email: $('#demoEmail').value.trim(),
    phone: $('#demoPhone').value.trim(),
    fulfilment: fulfilmentChoice(),
    address: $('#demoAddress').value.trim(),
  };
  const lines = cartProducts().map((p) => p.name + (p.size ? ', ' + p.size : ''));
  paying = true;
  button.disabled = true;
  say('Contacting Paynow…');
  try {
    const started = await api('/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(order) });
    say(started.instructions + ' Waiting for your approval…');
    let status = 'pending';
    for (let i = 0; i < 45 && status === 'pending'; i++) { // about 3 minutes
      await wait(4000);
      try { status = (await api('/api/status?ref=' + started.ref)).status; } catch (_) { /* weak signal: try again */ }
    }
    if (status === 'failed') { say('The payment was cancelled or declined. You can try again.'); return; }
    if (status === 'conflict') { say('You paid, but the piece had just sold. WhatsApp us for a refund, ref ' + started.ref + '.'); return; }
    if (status !== 'paid') { say('We have not had confirmation yet. Do not pay again; WhatsApp us with ref ' + started.ref + '.'); return; }
    showPaid(started, order, lines);
  } catch (error) {
    say(error instanceof TypeError ? 'Connection problem. Check your phone for an EcoCash prompt before trying again.' : error.message);
  } finally {
    paying = false;
    button.disabled = false;
  }
}
function showPaid(started, order, lines) {
  const how = order.fulfilment === 'delivery' ? 'Delivery to ' + order.address : 'Store collection';
  $('#demoOrderRef').textContent = started.ref;
  $('#demoSuccessText').textContent = 'Thank you, ' + order.name + '. We received $' + started.total + '. ' + how + '.';
  $('#sendOrder').href = waLink('Hi ' + SETTINGS.business + ', I paid $' + started.total + ' (ref ' + started.ref + ') for: ' + lines.join('; ') + '. ' + how + '. Name: ' + order.name + '.');
  $('#commerceModal').hidden = false;
  $('#bagView').hidden = true;
  $('#checkoutView').hidden = true;
  $('#demoSuccessView').hidden = false;
  $('#commerceTitle').innerHTML = 'Thank <em>you.</em>';
  cart = cart.filter((row) => !order.items.includes(row.id));
  order.items.forEach((id) => { if (byId[id]) byId[id].sold = true; });
  renderShop();
  saveDemoCart();
  renderBag();
}
function initDemoCommerce() {
  $('#bagOpen').addEventListener('click', openCommerce);
  $('#commerceClose').addEventListener('click', closeCommerce);
  $('#commerceModal').addEventListener('click', (event) => {
    if (event.target === $('#commerceModal')) closeCommerce();
  });
  $('#backToShop').addEventListener('click', closeCommerce);
  $('#continueCheckout').addEventListener('click', openCheckout);
  $('#backToBag').addEventListener('click', () => {
    $('#checkoutView').hidden = true;
    $('#bagView').hidden = false;
    $('#commerceTitle').innerHTML = 'Your <em>bag.</em>';
  });
  $('#bagLines').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    cart = cart.filter((item) => item.id !== button.dataset.remove);
    saveDemoCart();
    renderBag();
  });
  $('#mAddBag').addEventListener('click', () => addProductToBag(M.ids[M.i]));
  $('#demoCheckoutForm').addEventListener('submit', (event) => { event.preventDefault(); payWithEcoCash(); });
  $$('input[name="fulfilment"]').forEach((input) => input.addEventListener('change', () => {
    $('#demoAddressWrap').hidden = fulfilmentChoice() !== 'delivery';
    $('#demoAddress').required = fulfilmentChoice() === 'delivery';
    renderCheckoutSummary();
  }));
  $('#finishDemo').addEventListener('click', closeCommerce);
  document.addEventListener('keydown', (event) => {
    if (!$('#commerceModal').hidden && event.key === 'Escape') closeCommerce();
  });
  renderBag();
}

document.addEventListener('DOMContentLoaded', () => {
  initHeader(); initRail(); initFresh(); initShop(); initModal(); initDemoCommerce(); initReveal(); initFloat(); wireWhatsApp();
});
