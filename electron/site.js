'use strict';
/*
 * Veza sa sajtom stasa.rs preko WooCommerce REST API-ja (v3).
 *
 * Sajt dobija samo "ima/nema" (stock_status), nikad tačan broj komada: Magacin 1 ili više = ima, 0 = nema.
 * Sajt se menja samo kad Staša klikne "Ažuriraj sajt", pogleda pregled i klikne "Pošalji".
 * Pre slanja se stanje na sajtu proverava ponovo: proizvod čije se stanje promenilo od pregleda se NE prepisuje.
 *
 * Ključ (consumer key/secret) se čuva šifrovan (safeStorage) u sajt.json i nikad ne ide u ekran.
 */
const { ipcMain, safeStorage, net } = require('electron');
const fs = require('fs');
const path = require('path');

const FIELDS = 'id,name,sku,type,status,manage_stock,stock_quantity,stock_status,price,regular_price,variations,categories';
const VFIELDS = 'id,name,sku,status,manage_stock,stock_quantity,stock_status,price,regular_price,attributes';
const PARALLEL = 4;
let cfgFile = null;

/* ---------- podešavanja ---------- */
function enc(v) {
  return safeStorage.isEncryptionAvailable() ? 'e:' + safeStorage.encryptString(v).toString('base64') : 'p:' + Buffer.from(v).toString('base64');
}
function dec(v) {
  const s = String(v || '');
  if (s.startsWith('e:')) return safeStorage.decryptString(Buffer.from(s.slice(2), 'base64'));
  return Buffer.from(s.slice(2), 'base64').toString();
}
function readCfg() {
  try {
    const c = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
    return { url: c.url, route: c.route || 'wp-json', key: dec(c.key), secret: dec(c.secret) };
  } catch (e) {
    return null;
  }
}
function writeCfg(c) {
  const text = JSON.stringify({ url: c.url, route: c.route, key: enc(c.key), secret: enc(c.secret) });
  fs.writeFileSync(cfgFile, text, { mode: 0o600 });
}
function cleanUrl(u) {
  let s = String(u || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  const x = new URL(s);
  const local = x.hostname === 'localhost' || x.hostname === '127.0.0.1';
  if (x.protocol !== 'https:' && !local) throw new Error('Adresa sajta mora da počinje sa https://');
  return x.origin + x.pathname.replace(/\/+$/, '');
}

/* ---------- pozivi ---------- */
function buildUrl(c, p, q) {
  const params = new URLSearchParams(Object.assign({}, q || {}, { consumer_key: c.key, consumer_secret: c.secret }));
  if (c.route === 'rest_route') { params.set('rest_route', '/wc/v3' + p); return c.url + '/?' + params; }
  return c.url + '/wp-json/wc/v3' + p + '?' + params;
}
function plain(s) { return String(s || '').replace(/<[^>]*>/g, '').trim(); }
function decode(s) {
  return String(s || '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}
async function call(c, method, p, q, body) {
  let res;
  try {
    res = await net.fetch(buildUrl(c, p, q), {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw Object.assign(new Error('Sajt nije dostupan. Proveri internet.'), { net: true });
  }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { /* nije JSON */ }
  if (!res.ok) {
    const code = (data && data.code) || '';
    const msg = plain(data && data.message);
    const why = ' (' + res.status + (code ? ' ' + code : '') + (msg ? ': ' + msg : '') + ')';
    if (method !== 'GET' && /write permission/i.test(msg)) {
      throw Object.assign(new Error('Ključ ima dozvolu samo za čitanje. Na sajtu: WooCommerce → Podešavanja → Napredno → REST API → ključ → Dozvole: Čitanje/Pisanje.' + why), { status: res.status, auth: true });
    }
    if (/cannot_edit|cannot_create|cannot_batch|cannot_update/.test(code)) {
      throw Object.assign(new Error('WordPress korisnik za koga je napravljen ključ nema pravo da menja proizvode. Ključ treba da pripada administratoru.' + why), { status: res.status, auth: true });
    }
    if ((res.status === 401 || res.status === 403) && !data) {
      throw Object.assign(new Error('Server sajta je blokirao zahtev (zaštita na hostingu). Zamoli SkyHosting da dozvoli WooCommerce REST API (/wp-json/wc/v3).' + why), { status: res.status, auth: true });
    }
    if (res.status === 401 || res.status === 403 || /authentication|cannot_view/.test(code)) {
      throw Object.assign(new Error('Sajt je odbio ključ. Proveri da je ključ tačan i da ima dozvolu Čitanje/Pisanje.' + why), { status: res.status, auth: true });
    }
    throw Object.assign(new Error('Sajt je vratio grešku ' + res.status + (data && data.message ? ': ' + plain(data.message) : '')), { status: res.status, html: !data });
  }
  if (data === null) throw Object.assign(new Error('Sajt nije vratio podatke. Da li je WooCommerce REST API uključen?'), { html: true });
  return { data, headers: res.headers };
}
async function pool(items, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
async function allPages(c, p, q, onPage) {
  const first = await call(c, 'GET', p, Object.assign({ per_page: 100, page: 1 }, q));
  const total = +first.headers.get('x-wp-totalpages') || 1;
  const pages = [first.data];
  if (onPage) onPage(1, total);
  const rest = await pool(Array.from({ length: total - 1 }, (_, k) => k + 2), async (pg) => {
    const r = await call(c, 'GET', p, Object.assign({ per_page: 100, page: pg }, q));
    if (onPage) onPage(pg, total);
    return r.data;
  });
  return pages.concat(rest).flat();
}
function num(v) { const n = parseFloat(v); return Number.isFinite(n) ? n : null; }
function row(x, parent, parentName, parentCats) {
  const managed = x.manage_stock === true;   // "parent" = količinu vodi glavni proizvod: tretira se kao bez praćenja
  let name = decode(x.name);
  if (parent && parentName && !name.toLowerCase().startsWith(parentName.toLowerCase())) {
    // Sajt za varijaciju često šalje samo vrednost („16 ml“, „S“): dodaje se ime glavnog proizvoda
    const at = (x.attributes || []).map((a) => decode(a.option)).filter(Boolean).join(', ');
    const tail = at || name;
    name = parentName + (tail ? ' - ' + tail : '');
  } else if (parent && !name) {
    name = parentName || '';
  }
  return {
    wc_id: x.id, parent_id: parent || null, name, sku: String(x.sku || ''), status: x.status || '',
    cats: parentCats !== undefined ? parentCats : (x.categories || []).map((k) => decode(k.name)).filter(Boolean),
    managed, qty: managed && x.stock_quantity !== null && x.stock_quantity !== undefined ? Math.round(+x.stock_quantity) : null,
    stock_status: x.stock_status || '', price: num(x.price), regular_price: num(x.regular_price),
  };
}

/* Ceo spisak sa sajta, upravo sada. Glavni proizvodi sa varijacijama se zamenjuju varijacijama. */
async function pull(c, progress) {
  const prods = await allPages(c, '/products', { status: 'any', _fields: FIELDS }, (pg, total) => progress('Proizvodi, strana ' + pg + ' od ' + total));
  const out = [];
  const variable = [];
  prods.forEach((x) => {
    if (x.type === 'variable' || (Array.isArray(x.variations) && x.variations.length)) variable.push(x);
    else out.push(row(x));
  });
  let done = 0;
  const vars = await pool(variable, async (x) => {
    const list = await allPages(c, '/products/' + x.id + '/variations', { _fields: VFIELDS });
    progress('Varijacije ' + (++done) + ' od ' + variable.length);
    const cats = (x.categories || []).map((k) => decode(k.name)).filter(Boolean);
    return list.map((v) => row(v, x.id, decode(x.name), cats));
  });
  return out.concat(vars.flat());
}

/* Trenutno stanje samo za date proizvode (provera pre slanja). */
async function current(c, items) {
  const now = new Map();
  const simple = items.filter((i) => !i.parent_id).map((i) => i.wc_id);
  const byParent = new Map();
  items.filter((i) => i.parent_id).forEach((i) => { if (!byParent.has(i.parent_id)) byParent.set(i.parent_id, []); byParent.get(i.parent_id).push(i.wc_id); });
  const chunks = [];
  for (let k = 0; k < simple.length; k += 100) chunks.push(['/products', simple.slice(k, k + 100), null]);
  byParent.forEach((ids, pid) => { for (let k = 0; k < ids.length; k += 100) chunks.push(['/products/' + pid + '/variations', ids.slice(k, k + 100), pid]); });
  await pool(chunks, async ([p, ids, pid]) => {
    const r = await call(c, 'GET', p, { include: ids.join(','), per_page: 100, _fields: pid ? VFIELDS : FIELDS });
    r.data.forEach((x) => now.set(x.id, row(x, pid)));
  });
  return now;
}

/* changes: [{wc_id, parent_id, instock, expect:{managed, status}}] */
async function push(c, changes, progress) {
  progress('Proveravam stanje na sajtu…');
  const now = await current(c, changes);
  const ok = [];
  const conflicts = [];
  const errors = [];
  changes.forEach((ch) => {
    const cur = now.get(ch.wc_id);
    if (!cur) { errors.push({ wc_id: ch.wc_id, message: 'Proizvod više ne postoji na sajtu.' }); return; }
    const same = cur.managed === !!ch.expect.managed && cur.stock_status === ch.expect.status;
    if (!same) conflicts.push({ wc_id: ch.wc_id, now: cur });
    else ok.push(ch);
  });
  const groups = new Map();
  ok.forEach((ch) => { const k = ch.parent_id || 0; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(ch); });
  const batches = [];
  groups.forEach((list, pid) => { for (let k = 0; k < list.length; k += 100) batches.push([pid, list.slice(k, k + 100)]); });
  const applied = [];
  let sent = 0;
  for (const [pid, list] of batches) {
    const p = pid ? '/products/' + pid + '/variations/batch' : '/products/batch';
    try {
      // manage_stock:false = sajt ne vodi broj komada, samo ima/nema
      const r = await call(c, 'POST', p, null, { update: list.map((ch) => ({ id: ch.wc_id, manage_stock: false, stock_status: ch.instock ? 'instock' : 'outofstock' })) });
      const res = (r.data && r.data.update) || [];
      list.forEach((ch) => {
        const x = res.find((y) => y && y.id === ch.wc_id);
        if (!x) errors.push({ wc_id: ch.wc_id, message: 'Sajt nije potvrdio promenu.' });
        else if (x.error) errors.push({ wc_id: ch.wc_id, message: plain(x.error.message) || 'Greška na sajtu.' });
        else if (x.stock_status !== (ch.instock ? 'instock' : 'outofstock')) errors.push({ wc_id: ch.wc_id, message: 'Sajt nije prihvatio promenu (možda stanje vodi glavni proizvod).' });
        else applied.push({ wc_id: ch.wc_id, stock_status: x.stock_status });
      });
    } catch (e) {
      list.forEach((ch) => errors.push({ wc_id: ch.wc_id, message: e.message }));
    }
    sent += list.length;
    progress('Poslato ' + sent + ' od ' + ok.length);
  }
  return { applied, conflicts, errors };
}

/* ---------- veza sa ekranom ---------- */
function register(dataDir) {
  cfgFile = path.join(dataDir, 'sajt.json');
  const progressTo = (e) => (msg) => { try { e.sender.send('site:progress', String(msg)); } catch (x) { /* prozor zatvoren */ } };
  const wrap = (fn) => async (e, arg) => {
    try { return Object.assign({ ok: true }, await fn(e, arg)); } catch (err) { return { ok: false, error: String(err.message || err), auth: !!err.auth, net: !!err.net }; }
  };
  ipcMain.handle('site:config', () => { const c = readCfg(); return c ? { url: c.url, connected: true } : { connected: false }; });
  ipcMain.handle('site:connect', wrap(async (_e, a) => {
    const c = { url: cleanUrl(a && a.url), key: String((a && a.key) || '').trim(), secret: String((a && a.secret) || '').trim(), route: 'wp-json' };
    if (!/^ck_/.test(c.key) || !/^cs_/.test(c.secret)) throw new Error('Ključ počinje sa ck_, a tajna sa cs_. Kopiraj ih iz WooCommerce → Podešavanja → Napredno → REST API.');
    try { await call(c, 'GET', '/products', { per_page: 1, _fields: 'id' }); } catch (err) {
      if (!err.html && err.status !== 404) throw err;
      c.route = 'rest_route';   // sajt bez "lepih" linkova: /?rest_route=/wc/v3/...
      await call(c, 'GET', '/products', { per_page: 1, _fields: 'id' });
    }
    writeCfg(c);
    return { url: c.url };
  }));
  ipcMain.handle('site:disconnect', () => { try { fs.unlinkSync(cfgFile); } catch (e) { /* već nema */ } return { ok: true }; });
  ipcMain.handle('site:pull', wrap(async (e) => {
    const c = readCfg(); if (!c) throw new Error('Program nije povezan sa sajtom.');
    return { rows: await pull(c, progressTo(e)), at: Date.now() };
  }));
  ipcMain.handle('site:push', wrap(async (e, changes) => {
    const c = readCfg(); if (!c) throw new Error('Program nije povezan sa sajtom.');
    if (!Array.isArray(changes) || !changes.length) throw new Error('Nema promena za slanje.');
    const clean = changes.map((ch) => ({
      wc_id: +ch.wc_id, parent_id: ch.parent_id ? +ch.parent_id : null, instock: ch.instock === true,
      expect: { managed: !!(ch.expect && ch.expect.managed), status: String((ch.expect && ch.expect.status) || '') },
    })).filter((ch) => Number.isFinite(ch.wc_id) && ch.wc_id > 0);
    return await push(c, clean, progressTo(e));
  }));
}

module.exports = { register };
