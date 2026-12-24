import catalogue from '../data/catalogue.json';
import seed from '../data/collection.json';
import { match, nameScore, toRelease } from './match.js';
import { readCards, pickColours } from './claude.js';
import { check } from './check.js';
import { slug, has3d } from '../public/slug.js';
import { find, carPath, makePath, listPath, carTitle, listTitle } from '../public/paths.js';
import { make, model, MAKES } from '../public/groups.js';
import { preview } from './preview.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const COLS = ['id', 'toy', 'name', 'year', 'num', 'total', 'series', 'series_no', 'colour', 'wiki_colour', 'type', 'qty', 'hunt', 'exclusive', 'variant', 'image', 'page', 'designer', 'debut', 'produced', 'wheels', 'decoration', 'base', 'windows', 'interior', 'country', 'check_note', 'photos', 'note', 'added_at', 'bought', 'bought_by', 'gone', 'gone_at'];
const EDIT = ['name', 'year', 'num', 'total', 'series', 'series_no', 'colour', 'type', 'qty', 'hunt', 'check_note', 'note', 'toy', 'image', 'page', 'variant', 'exclusive', 'bought', 'bought_by', 'gone', 'gone_at', 'wiki_colour', 'designer', 'debut', 'produced', 'wheels', 'decoration', 'base', 'windows', 'interior', 'country'];
const NUMS = new Set(['year', 'num', 'total', 'qty', 'bought_by', 'gone']);

let ready;
async function setup(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS items (${COLS.map((c) => `${c} ${c === 'id' ? 'TEXT PRIMARY KEY' : NUMS.has(c) ? 'INTEGER NOT NULL DEFAULT 0' : "TEXT NOT NULL DEFAULT ''"}`).join(', ')})`),
    db.prepare('CREATE TABLE IF NOT EXISTS scans (item_id TEXT PRIMARY KEY, jpeg TEXT NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)'),
  ]);
  // Older databases: add the newer columns, then fill purchase dates once from the photo dates
  const has = new Set((await db.prepare('PRAGMA table_info(items)').all()).results.map((r) => r.name));
  for (const c of COLS) if (!has.has(c)) await db.prepare(`ALTER TABLE items ADD COLUMN ${c} ${NUMS.has(c) ? 'INTEGER NOT NULL DEFAULT 0' : "TEXT NOT NULL DEFAULT ''"}`).run();
  if (!(await db.prepare("SELECT 1 FROM meta WHERE k='dated'").first())) await db.batch([
    ...seed.map((s) => db.prepare("UPDATE items SET bought = ?, bought_by = ?, photos = ? WHERE id = ? AND bought = ''").bind(s.bought, s.bought_by, s.photos, s.id)),
    db.prepare("INSERT OR IGNORE INTO meta VALUES ('dated','1')"),
  ]);
  // First run only: load the 2015-2027 collection. The marker stops deleted cars coming back.
  if (await db.prepare("SELECT 1 FROM meta WHERE k='seeded'").first()) return;
  const stmts = seed.map((s) => insert(db, { ...s, added_at: s.new ? '2026-12-24' : '2026-10-25' }));
  await db.batch([...stmts, db.prepare("INSERT OR IGNORE INTO meta VALUES ('seeded','1')")]);
}
function insert(db, it) {
  return db.prepare(`INSERT OR IGNORE INTO items (${COLS.join(',')}) VALUES (${COLS.map(() => '?').join(',')})`)
    .bind(...COLS.map((c) => (NUMS.has(c) ? Math.trunc(+it[c]) || 0 : String(it[c] ?? '').slice(0, 600))));
}

async function same(a, b) {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

const safeDate = (d) => (/^20\d\d-[01]\d-[0-3]\d$/.test(d || '') ? d : '');
const safeImage = (u) => (/^https:\/\/static\.wikia\.nocookie\.net\/hotwheels\/images\/[^\s"'<>]+$/.test(u || '') ? u : '');

async function scan(req, env) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'api_key' }, 503);
  const { photos } = await req.json();
  if (!Array.isArray(photos) || !photos.length || photos.length > 4 || photos.some((p) => typeof p !== 'string' || p.length > 6e6 || !/^[A-Za-z0-9+/=]+$/.test(p))) return json({ error: 'bad_photo' }, 400);
  const read = await readCards(env, photos);
  const cars = read.slice(0, 40).map((c) => {
    const m = match(catalogue, c);
    return { ...c, strong: m.strong && c.legible, options: m.groups[0]?.options || [], others: m.groups.slice(1).map((g) => g.options[0]), choice: 0, colour_checked: m.groups[0]?.options.length === 1 };
  });
  try { await pickColours(env, photos, cars); } catch (e) { console.log('colour check skipped', e.message); }
  return json({ cars });
}

// Open to anyone, so it is capped per person per minute and in total per day to protect the API credit
async function giftCheck(req, env, db) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'off' }, 503);
  if (env.CHECKS && !(await env.CHECKS.limit({ key: req.headers.get('cf-connecting-ip') || 'x' })).success) return json({ error: 'slow_down' }, 429);
  const { photo } = await req.json().catch(() => ({}));
  if (typeof photo !== 'string' || photo.length > 3e6 || !/^\/9j\/[A-Za-z0-9+/=]+$/.test(photo)) return json({ error: 'bad_photo' }, 400);
  const key = 'checks:' + new Date().toISOString().slice(0, 10);
  const [, used] = await db.batch([
    db.prepare("DELETE FROM meta WHERE k LIKE 'checks:%' AND k <> ?").bind(key),
    db.prepare("INSERT INTO meta VALUES (?, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1 RETURNING v").bind(key),
  ]);
  if (+used.results[0].v > (+env.CHECKS_PER_DAY || 100)) return json({ error: 'limit' }, 429);
  const { results } = await db.prepare('SELECT id, toy, name, year, colour, wiki_colour, image FROM items WHERE qty > 0').all();
  return json({ cars: await check(env, catalogue, results, photo) });
}

async function api(req, env, url) {
  const path = url.pathname.slice(4), db = env.DB;
  // Before the passcode check, so the collection is in place as soon as the app is deployed
  ready ||= setup(db).catch((e) => { ready = null; throw e; });
  await ready;
  const given = req.headers.get('x-passcode') || '';
  // Anyone can look at the cars. Notes and the owner's own photos stay behind the passcode, as do scanning and editing.
  if (!given && path === '/items' && req.method === 'GET') {
    const { results } = await db.prepare('SELECT * FROM items').all();
    return json({ items: results.map((r) => ({ ...r, note: '' })), owner: false });
  }
  if (path === '/check' && req.method === 'POST') return giftCheck(req, env, db);
  if (!env.APP_PASSCODE) return json({ error: 'setup' }, 503);
  if (!(await same(given, env.APP_PASSCODE))) {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: 'login:' + req.headers.get('cf-connecting-ip') })).success) return json({ error: 'slow_down' }, 429);
    return json({ error: 'passcode' }, 401);
  }

  if (path === '/items' && req.method === 'GET') {
    const { results } = await db.prepare('SELECT items.*, scans.item_id IS NOT NULL AS has_scan FROM items LEFT JOIN scans ON scans.item_id = items.id').all();
    return json({ items: results, owner: true });
  }
  if (path === '/scan' && req.method === 'POST') {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: 'scan' })).success) return json({ error: 'slow_down' }, 429);
    return scan(req, env);
  }
  if (path === '/search') {
    const q = (url.searchParams.get('q') || '').trim();
    if (q.length < 2) return json({ results: [] });
    const lq = q.toLowerCase(), y = /\b(20[12]\d)\b/.exec(q)?.[1], text = lq.replace(/\b20[12]\d\b/, '').trim();
    const res = catalogue.filter((r) => (!y || r[0] === +y) && (r[1].toLowerCase() === text || r[3].toLowerCase().includes(text) || (text.length > 4 && nameScore(text, r[3]) > 0.6)))
      .sort((a, b) => b[0] - a[0]).slice(0, 60).map(toRelease);
    return json({ results: res });
  }
  // Add cars. The same release bumps the quantity instead of making a second entry.
  if (path === '/items' && req.method === 'POST') {
    const { items } = await req.json();
    if (!Array.isArray(items) || !items.length || items.length > 40) return json({ error: 'bad_items' }, 400);
    const saved = [];
    for (const raw of items) {
      const it = { ...raw, image: safeImage(raw.image), qty: Math.min(99, Math.max(1, +raw.qty || 1)), bought: safeDate(raw.bought), bought_by: 0, gone: 0, gone_at: '' };
      if (!String(it.name || '').trim()) continue;
      const have = it.toy && it.year ? await db.prepare('SELECT id, qty FROM items WHERE toy = ? AND year = ?').bind(it.toy, +it.year).first() : null;
      if (have) { await db.prepare('UPDATE items SET qty = qty + ? WHERE id = ?').bind(it.qty, have.id).run(); if (!have.qty) await db.prepare('UPDATE items SET bought = ?, bought_by = 0, added_at = ? WHERE id = ?').bind(it.bought, new Date().toISOString(), have.id).run(); // bought again after giving it away
        saved.push({ id: have.id, again: have.qty > 0 }); continue; }
      it.id = 'TC' + crypto.randomUUID().slice(0, 8); it.added_at = new Date().toISOString();
      await insert(db, it).run();
      if (typeof raw.photo_jpeg === 'string' && raw.photo_jpeg.length < 4e5 && /^[A-Za-z0-9+/=]+$/.test(raw.photo_jpeg)) await db.prepare('INSERT OR REPLACE INTO scans VALUES (?,?)').bind(it.id, raw.photo_jpeg).run();
      saved.push({ id: it.id });
    }
    return json({ saved });
  }
  const id = /^\/items\/([\w-]+)$/.exec(path)?.[1];
  if (id && req.method === 'PATCH') {
    const b = await req.json(), keys = EDIT.filter((k) => k in b);
    if ('image' in b) b.image = safeImage(b.image);
    if ('qty' in b) b.qty = Math.min(99, Math.max(0, Math.trunc(+b.qty) || 0));
    if ('bought' in b) b.bought = safeDate(b.bought);
    if (keys.length) await db.prepare(`UPDATE items SET ${keys.map((k) => k + ' = ?').join(', ')} WHERE id = ?`).bind(...keys.map((k) => (NUMS.has(k) ? Math.trunc(+b[k]) || 0 : String(b[k] ?? '').slice(0, 600))), id).run();
    return json({ item: await db.prepare('SELECT * FROM items WHERE id = ?').bind(id).first() });
  }
  if (id && req.method === 'DELETE') {
    await db.batch([db.prepare('DELETE FROM items WHERE id = ?').bind(id), db.prepare('DELETE FROM scans WHERE item_id = ?').bind(id)]);
    return json({ ok: true });
  }
  const sid = /^\/scans\/([\w-]+)$/.exec(path)?.[1];
  if (sid) { const r = await db.prepare('SELECT jpeg FROM scans WHERE item_id = ?').bind(sid).first(); return r ? json(r) : json({ error: 'not_found' }, 404); }
  return json({ error: 'not_found' }, 404);
}

// The app at '/', or at the address of a make, model or car. Returns null for anything else.
async function page(req, env, url) {
  const path = url.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (!['GET', 'HEAD'].includes(req.method) || path.includes('.') || (path !== '/' && !MAKES.some((m) => path.split('/')[1] === makePath(m).slice(1)))) return null;
  let cars = seed;
  try { ready ||= setup(env.DB).catch((e) => { ready = null; throw e; }); await ready; cars = (await env.DB.prepare('SELECT id, name, year, num, total, series, colour, wiki_colour, type, qty, bought, added_at FROM items').all()).results; } catch (e) { console.log('page', e.message); }
  let hit = path === '/' ? { make: '', model: '' } : find(path, cars);
  if (!hit || hit.missing) {
    // An older address for a car that has since been renamed goes to its new one
    const was = find(path, seed)?.car, now = was && cars.find((c) => c.id === was.id);
    if (now) hit = { car: now }; else if (!hit) return null;
  }
  const to = hit.car ? carPath(hit.car, cars) : listPath(hit.make, hit.model);
  if (to !== url.pathname) return new Response(null, { status: 302, headers: { location: to + url.search } });
  const have = cars.filter((c) => c.qty > 0 && (!hit.make || make(c) === hit.make) && (!hit.model || model(c) === hit.model)), n = have.reduce((t, c) => t + c.qty, 0);
  const c = hit.car, face = c || (hit.make && have.filter(has3d).sort((a, b) => b.bought.localeCompare(a.bought))[0]);
  const about = c ? { title: carTitle(c), desc: `${[c.year, c.type === 'Mainline' ? '' : c.type, c.num ? `card ${c.num}/${c.total}` : '', c.series].filter(Boolean).join(', ')}. ${c.qty ? 'In' : 'Once in'} Malcolm's Tiny Car Collection.` }
    : hit.make ? { title: `${listTitle(n, hit.make, hit.model)} in Malcolm's Tiny Car Collection`, desc: 'See each one, with its photo, release details and 3D model.' }
      : { title: "Malcolm's Tiny Car Collection", desc: `${n} Hot Wheels cars. Browse by make and model, or check if he already has one.` };
  const html = await (await env.ASSETS.fetch(new Request(new URL('/', url)))).text();
  return new Response(preview(html, { ...about, path: to, image: face && has3d(face) ? `/models/${face.id}.jpg` : '', alt: face ? `${carTitle(face)}, shown as a 3D model` : '' }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url); } catch (e) { console.log('error', e.stack || e); return json({ error: e.code || 'server' }, e.code ? 502 : 500); }
    }
    // Shareable 3D page for one car, with its name in the link preview
    const want = /^\/3d\/([a-z0-9-]+)\/?$/.exec(url.pathname)?.[1];
    const car = want && seed.find((c) => slug(c) === want);
    const shell = await page(req, env, url);
    const asset = shell || await env.ASSETS.fetch(car ? new Request(new URL('/3d', url)) : /^\/3d\/?$/.test(url.pathname) ? new Request(new URL('/not-found', url)) : req);
    const res = car ? new Response((await asset.text()).replace(/{{(name|slug|id|car)}}/g, (_, k) => ({ name: car.name, slug: want, id: car.id, car: JSON.stringify(car) })[k].replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`)), { headers: { 'content-type': 'text/html; charset=utf-8' } }) : new Response(asset.body, asset);
    const h = res.headers;
    h.set('content-security-policy', "default-src 'self'; img-src 'self' data: blob: https://static.wikia.nocookie.net; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    h.set('x-content-type-options', 'nosniff'); h.set('referrer-policy', 'no-referrer'); h.set('x-robots-tag', 'noindex');
    h.set('strict-transport-security', 'max-age=31536000'); h.set('permissions-policy', 'camera=(self), microphone=(), geolocation=()');
    return res;
  },
};
