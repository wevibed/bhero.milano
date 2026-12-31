// Bhero Milano server: Paynow EcoCash checkout for Cloudflare Pages.
// Upload as part of the site. No build step. Settings needed: DB, PAYNOW_ID, PAYNOW_KEY.
const DELIVERY_FEE = 5; // USD. Keep in step with DELIVERY_FEE in script.js

// Prices come from products.js on the server, never from the shopper's browser.
async function loadCatalogue(request, env) {
  const res = await env.ASSETS.fetch(new URL('/products.js', request.url));
  const text = await res.text();
  const list = JSON.parse(text.slice(text.indexOf('[', text.indexOf('window.PRODUCTS =')), text.lastIndexOf(']') + 1));
  return new Map(list.map((p) => [p.id, p]));
}

let tablesReady = false;
async function ensureTables(db) {
  if (tablesReady) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS orders (ref TEXT PRIMARY KEY, status TEXT NOT NULL, items TEXT NOT NULL, total_cents INTEGER NOT NULL, name TEXT, email TEXT, phone TEXT, address TEXT, pollurl TEXT, created INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS holds (item_id TEXT PRIMARY KEY, ref TEXT NOT NULL, expires INTEGER)'),
  ]);
  tablesReady = true;
}

// Paynow: https://developers.paynow.co.zw  The integration key stays on the server.
const EXPRESS_URL = 'https://www.paynow.co.zw/interface/remotetransaction';

async function makeHash(values, key) {
  const bytes = new TextEncoder().encode(values.join('') + key);
  const digest = await crypto.subtle.digest('SHA-512', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Parse a Paynow reply (form encoded). `valid` is true only if its hash checks out. */
async function readMessage(body, key) {
  const data = {}, values = [];
  let hash = '';
  for (const [name, value] of new URLSearchParams(body)) {
    const k = name.toLowerCase();
    data[k] = value;
    if (k === 'hash') hash = value; else values.push(value);
  }
  return { data, valid: !!hash && hash.toUpperCase() === (await makeHash(values, key)) };
}

async function postFields(url, fields, key) {
  const body = new URLSearchParams(fields);
  body.append('hash', await makeHash(Object.values(fields), key));
  const res = await fetch(url, { method: 'POST', body, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('Paynow HTTP ' + res.status);
  return res.text();
}

function isPaynowUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'paynow.co.zw' || u.hostname.endsWith('.paynow.co.zw'));
  } catch (_) { return false; }
}

// Orders and one-of-one holds, stored in Cloudflare D1 (binding name: DB). Tables: see schema.sql
const HOLD_MINUTES = 15;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const getOrder = (db, ref) => db.prepare('SELECT * FROM orders WHERE ref = ?').bind(ref).first();

async function releaseHolds(db, ref, status) {
  await db.batch([
    db.prepare("UPDATE orders SET status = ? WHERE ref = ? AND status = 'pending'").bind(status, ref),
    db.prepare("DELETE FROM holds WHERE ref = ? AND EXISTS (SELECT 1 FROM orders WHERE ref = ? AND status = ?)").bind(ref, ref, status),
  ]);
}

/** Apply a hash-verified Paynow status to an order. Safe to call more than once. */
async function settle(db, order, data) {
  const status = String(data.status || '').toLowerCase();
  if (data.reference !== order.ref) return order.status;
  if (['paid', 'awaiting delivery', 'delivered'].includes(status)) {
    if (Math.round(Number(data.amount) * 100) !== order.total_cents) return order.status;
    if (order.status === 'paid' || order.status === 'conflict') return order.status;
    const ids = JSON.parse(order.items);
    // Sold for good: expires NULL. INSERT OR IGNORE never takes a pair from another order.
    await db.batch(ids.map((id) => db.prepare('INSERT OR IGNORE INTO holds (item_id, ref, expires) VALUES (?, ?, NULL)').bind(id, order.ref))
      .concat(db.prepare('UPDATE holds SET expires = NULL WHERE ref = ?').bind(order.ref)));
    const mine = await db.prepare('SELECT COUNT(*) AS n FROM holds WHERE ref = ?').bind(order.ref).first();
    // 'conflict' = paid late, after someone else took the pair. The shop must refund this one.
    const next = mine.n === ids.length ? 'paid' : 'conflict';
    await db.prepare('UPDATE orders SET status = ? WHERE ref = ?').bind(next, order.ref).run();
    return next;
  }
  if (['cancelled', 'failed'].includes(status)) {
    await releaseHolds(db, order.ref, 'failed');
    return (await getOrder(db, order.ref)).status;
  }
  return order.status; // created / sent: still waiting. refunded / disputed: handle in Paynow.
}


const fail = (error, status = 400) => json({ error }, status);
const clean = (v, max) => String(v || '').trim().slice(0, max);

async function checkout({ request, env }) {
  if (!env.PAYNOW_ID || !env.PAYNOW_KEY || !env.DB) return fail('Online payment is not set up yet. Please reserve on WhatsApp.', 503);

  const origin = new URL(request.url).origin;
  if ((request.headers.get('origin') || origin) !== origin) return fail('Not allowed.', 403);

  let input;
  try { input = await request.json(); } catch (_) { return fail('Invalid request.'); }
  if (!input || typeof input !== 'object') return fail('Invalid request.');

  const ids = Array.isArray(input.items) ? [...new Set(input.items.map(String))] : [];
  if (!ids.length || ids.length > 10) return fail('Your bag must have 1 to 10 pieces.');
  const catalogue = await loadCatalogue(request, env);
  const products = ids.map((id) => catalogue.get(id));
  if (products.some((p) => !p || p.sold)) return fail('Something in your bag is no longer available.', 409);

  const name = clean(input.name, 80);
  const email = clean(input.email, 120);
  const phone = clean(input.phone, 30).replace(/[\s()-]/g, '').replace(/^\+?263/, '0');
  const delivery = input.fulfilment === 'delivery';
  const address = delivery ? clean(input.address, 300) : '';
  if (!name) return fail('Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address.');
  if (!/^07[78]\d{7}$/.test(phone)) return fail('Enter an EcoCash number, like 077 123 4567.');
  if (delivery && !address) return fail('Enter your delivery address.');

  const totalCents = products.reduce((s, p) => s + Math.round(p.price * 100), 0) + (delivery ? DELIVERY_FEE * 100 : 0);
  const total = (totalCents / 100).toFixed(2);
  const ref = 'BM-' + crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase();
  const now = Date.now();
  const db = env.DB;

  // One unfinished payment per phone number, so one person can't tie up the whole rail.
  const open = await db.prepare("SELECT 1 FROM orders WHERE phone = ? AND status = 'pending' AND created > ?")
    .bind(phone, now - HOLD_MINUTES * 60000).first();
  if (open) return fail('A payment for this number is already waiting. Finish it, or try again in ' + HOLD_MINUTES + ' minutes.', 429);

  // A batch is one transaction: if any pair is already held, nothing is saved.
  try {
    await db.batch([
      db.prepare('DELETE FROM holds WHERE expires IS NOT NULL AND expires < ?').bind(now),
      db.prepare("INSERT INTO orders (ref, status, items, total_cents, name, email, phone, address, created) VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?)")
        .bind(ref, JSON.stringify(ids), totalCents, name, email, phone, address, now),
      ...ids.map((id) => db.prepare('INSERT INTO holds (item_id, ref, expires) VALUES (?, ?, ?)').bind(id, ref, now + HOLD_MINUTES * 60000)),
    ]);
  } catch (e) {
    if (/unique|constraint/i.test(String(e && e.message))) return fail('Someone else is paying for one of these pieces, or it has just sold.', 409);
    throw e;
  }

  let reply;
  try {
    const body = await postFields(EXPRESS_URL, {
      id: env.PAYNOW_ID,
      reference: ref,
      amount: total,
      additionalinfo: 'Bhero Milano order ' + ref,
      returnurl: origin + '/',
      resulturl: origin + '/api/paynow-result',
      // In Paynow test mode this must be the merchant's own login email.
      authemail: env.PAYNOW_AUTH_EMAIL || email,
      phone,
      method: 'ecocash',
      status: 'Message',
    }, env.PAYNOW_KEY);
    reply = await readMessage(body, env.PAYNOW_KEY);
  } catch (e) {
    // No answer: the phone prompt may still arrive, so keep the hold until it expires.
    console.error('Paynow request failed', ref, String(e));
    return fail('Paynow did not answer. If an EcoCash prompt arrives, do not approve it twice; contact us with ref ' + ref + '.', 502);
  }

  const { data, valid } = reply;
  if (String(data.status).toLowerCase() === 'error') {
    console.error('Paynow refused', ref, data.error);
    await releaseHolds(db, ref, 'failed');
    return fail('Paynow: ' + (data.error || 'the payment could not be started.'), 402);
  }
  if (!valid || String(data.status).toLowerCase() !== 'ok' || !isPaynowUrl(data.pollurl)) {
    console.error('Unexpected Paynow reply', ref);
    return fail('We could not confirm the payment request. Contact us with ref ' + ref + ' before trying again.', 502);
  }
  await db.prepare('UPDATE orders SET pollurl = ? WHERE ref = ?').bind(data.pollurl, ref).run();
  return json({ ref, total, instructions: data.instructions || 'Approve the EcoCash prompt on your phone.' });
}


async function orderStatus({ request, env }) {
  const order = env.DB && (await getOrder(env.DB, new URL(request.url).searchParams.get('ref') || ''));
  if (!order) return json({ error: 'Order not found.' }, 404);
  let status = order.status;
  if ((status === 'pending' || status === 'failed') && isPaynowUrl(order.pollurl)) {
    try {
      const res = await fetch(order.pollurl, { method: 'POST', signal: AbortSignal.timeout(15000) });
      const { data, valid } = await readMessage(await res.text(), env.PAYNOW_KEY);
      if (res.ok && valid) status = await settle(env.DB, order, data);
    } catch (e) { console.error('Poll failed', order.ref, String(e)); }
  }
  return json({ status });
}

// Paynow calls this when a payment changes, even if the shopper has closed the page.

async function paynowResult({ request, env }) {
  const { data, valid } = await readMessage(await request.text(), env.PAYNOW_KEY);
  if (!valid) return new Response('bad hash', { status: 400 });
  const order = await getOrder(env.DB, data.reference || '');
  if (order) await settle(env.DB, order, data);
  return new Response('ok');
}


// ---------- SOLD labels: paid pairs are marked before the browser reads products.js ----------
async function productsScript(request, env) {
  const file = await env.ASSETS.fetch(new URL('/products.js', request.url));
  let code = await file.text();
  try {
    await ensureTables(env.DB);
    const { results } = await env.DB.prepare('SELECT item_id FROM holds WHERE expires IS NULL').all();
    const ids = results.map((r) => r.item_id);
    code += '\n;window.PRODUCTS.forEach(function (p) { if (' + JSON.stringify(ids) + '.indexOf(p.id) > -1) p.sold = true; });\n';
  } catch (e) { console.error('Stock check failed', String(e)); } // the shop still loads
  return new Response(code, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } });
}

// ---------- private orders page (orders.html) ----------
const MAX_WRONG = 8, WRONG_WINDOW = 15 * 60000;
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([a, b].map((v) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  const p = new Uint8Array(x), q = new Uint8Array(y);
  return p.reduce((diff, byte, i) => diff | (byte ^ q[i]), 0) === 0;
}
async function listOrders(request, env) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 10) return json({ error: 'Set an ADMIN_PASSWORD secret of at least 10 characters in Cloudflare.' }, 503);
  const db = env.DB, now = Date.now(), ip = request.headers.get('cf-connecting-ip') || 'unknown';
  await db.prepare('CREATE TABLE IF NOT EXISTS wrong_logins (ip TEXT, at INTEGER)').run();
  const tries = await db.prepare('SELECT COUNT(*) AS n FROM wrong_logins WHERE ip = ? AND at > ?').bind(ip, now - WRONG_WINDOW).first();
  if (tries.n >= MAX_WRONG) return json({ error: 'Too many wrong passwords. Try again in 15 minutes.' }, 429);
  let password = '';
  try { password = String((await request.json()).password || ''); } catch (_) {}
  if (!(await sameSecret(password, env.ADMIN_PASSWORD))) {
    await db.prepare('INSERT INTO wrong_logins (ip, at) VALUES (?, ?)').bind(ip, now).run();
    return json({ error: 'Wrong password.' }, 401);
  }
  const { results } = await db.prepare("SELECT ref, status, items, total_cents, name, email, phone, address, created FROM orders WHERE status IN ('paid', 'conflict') ORDER BY created DESC LIMIT 100").all();
  const catalogue = await loadCatalogue(request, env);
  return json({ orders: results.map((o) => ({ ...o, items: JSON.parse(o.items).map((id) => {
    const p = catalogue.get(id);
    return p ? { name: p.name, size: p.size, id } : { name: 'Removed item', size: '', id };
  }) })) });
}

// Open /api/health on your phone to see what is still missing. It never shows any values.
async function health(env, request) {
  let database = false, catalogue = false;
  try { await ensureTables(env.DB); database = true; } catch (_) {}
  try { catalogue = (await loadCatalogue(request, env)).size > 0; } catch (_) {}
  const checks = { database, catalogue, PAYNOW_ID: !!env.PAYNOW_ID, PAYNOW_KEY: !!env.PAYNOW_KEY };
  return json({ ready: Object.values(checks).every(Boolean), ...checks, testEmailSet: !!env.PAYNOW_AUTH_EMAIL });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/products.js') return productsScript(request, env);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      if (pathname === '/api/health') return await health(env, request);
      if (!env.DB || !env.PAYNOW_ID || !env.PAYNOW_KEY) return json({ error: 'Online payment is not set up yet. Please reserve on WhatsApp.' }, 503);
      await ensureTables(env.DB);
      if (pathname === '/api/orders' && request.method === 'POST') return await listOrders(request, env);
      if (pathname === '/api/checkout' && request.method === 'POST') return await checkout({ request, env });
      if (pathname === '/api/status' && request.method === 'GET') return await orderStatus({ request, env });
      if (pathname === '/api/paynow-result' && request.method === 'POST') return await paynowResult({ request, env });
      return json({ error: 'Not found.' }, 404);
    } catch (e) {
      console.error(pathname, String(e));
      return json({ error: 'Something went wrong. Please reserve on WhatsApp.' }, 500);
    }
  },
};
