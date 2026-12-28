import catalogue from '../data/catalogue.json';
import seed from '../data/collection.json';
import { match, nameScore, toRelease } from './match.js';
import { readCards, pickColours } from './claude.js';
import { check } from './check.js';
import { slug, has3d, modelOf } from '../public/slug.js';
import { find, under, carPath, makePath, listPath, carTitle, listTitle } from '../public/paths.js';
import { make, model, MAKES } from '../public/groups.js';
import { preview } from './preview.js';
import { listing, wantsListing, put, addresses, sitemap } from './listing.js';
import { gaTag } from './ga.js';
import { ADMIN, account, tables, signedIn, visible, show, home, spend, refund } from './auth.js';

const json = (o, status = 200, cookie) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...(cookie ? { 'set-cookie': cookie } : {}) } });
const COLS = ['id', 'toy', 'name', 'year', 'num', 'total', 'series', 'series_no', 'colour', 'wiki_colour', 'type', 'qty', 'hunt', 'exclusive', 'variant', 'image', 'page', 'designer', 'debut', 'produced', 'wheels', 'decoration', 'base', 'windows', 'interior', 'country', 'check_note', 'photos', 'note', 'added_at', 'bought', 'bought_by', 'gone', 'gone_at', 'owner'];
const EDIT = ['name', 'year', 'num', 'total', 'series', 'series_no', 'colour', 'type', 'qty', 'hunt', 'check_note', 'note', 'toy', 'image', 'page', 'variant', 'exclusive', 'bought', 'bought_by', 'gone', 'gone_at', 'wiki_colour', 'designer', 'debut', 'produced', 'wheels', 'decoration', 'base', 'windows', 'interior', 'country'];
const NUMS = new Set(['year', 'num', 'total', 'qty', 'bought_by', 'gone']);
// Cars from before there were accounts are all Malcolm's
const kind = (c) => (NUMS.has(c) ? 'INTEGER NOT NULL DEFAULT 0' : `TEXT NOT NULL DEFAULT '${c === 'owner' ? ADMIN : ''}'`);
const clean = (c, v) => (NUMS.has(c) ? Math.min(99999, Math.max(0, Math.trunc(+v) || 0)) : c === 'hunt' ? (['th', 'sth'].includes(v) ? v : '') : String(v ?? '').slice(0, 600));
// Limits for everyone but Malcolm
const MAX_CARS = 5000, MAX_PHOTOS = 300, MAX_WANTS = 500;
// The want list: releases a collector is hoping for. `anyone` = 1 means any colour or year of that car will do.
const WANT = ['id', 'owner', 'toy', 'name', 'year', 'num', 'total', 'series', 'series_no', 'type', 'variant', 'hunt', 'exclusive', 'image', 'page', 'colour', 'note', 'anyone', 'added_at'];
const wantOf = (b) => ({ note: String(b.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 140), anyone: b.anyone ? 1 : 0 });
const wantsOf = async (db, u) => (await db.prepare(`SELECT ${WANT.filter((c) => c !== 'owner').join(', ')} FROM wants WHERE owner = ? ORDER BY added_at DESC, id`).bind(u).all()).results;

let ready;
async function setup(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS items (${COLS.map((c) => `${c} ${c === 'id' ? 'TEXT PRIMARY KEY' : kind(c)}`).join(', ')})`),
    db.prepare('CREATE TABLE IF NOT EXISTS scans (item_id TEXT PRIMARY KEY, jpeg TEXT NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS wants (${WANT.map((c) => `${c} ${c === 'id' ? 'TEXT PRIMARY KEY' : ['year', 'num', 'total', 'anyone'].includes(c) ? 'INTEGER NOT NULL DEFAULT 0' : "TEXT NOT NULL DEFAULT ''"}`).join(', ')})`),
    db.prepare('CREATE INDEX IF NOT EXISTS wants_owner ON wants (owner)'),
  ]);
  // Older databases: add the newer columns, then fill purchase dates once from the photo dates
  const has = new Set((await db.prepare('PRAGMA table_info(items)').all()).results.map((r) => r.name));
  for (const c of COLS) if (!has.has(c)) await db.prepare(`ALTER TABLE items ADD COLUMN ${c} ${kind(c)}`).run();
  await db.batch([db.prepare('CREATE INDEX IF NOT EXISTS items_owner ON items (owner)'), ...tables(db)]);
  if (!(await db.prepare("SELECT 1 FROM meta WHERE k='dated'").first())) await db.batch([
    ...seed.map((s) => db.prepare("UPDATE items SET bought = ?, bought_by = ?, photos = ? WHERE id = ? AND bought = ''").bind(s.bought, s.bought_by, s.photos, s.id)),
    db.prepare("INSERT OR IGNORE INTO meta VALUES ('dated','1')"),
  ]);
  // First run only: load the 2015-2027 collection. The marker stops deleted cars coming back.
  if (await db.prepare("SELECT 1 FROM meta WHERE k='seeded'").first()) return;
  const stmts = seed.map((s) => insert(db, { ...s, owner: ADMIN, added_at: s.new ? '2026-12-24' : '2026-10-25' }));
  await db.batch([...stmts, db.prepare("INSERT OR IGNORE INTO meta VALUES ('seeded','1')")]);
}
function insert(db, it) {
  return db.prepare(`INSERT OR IGNORE INTO items (${COLS.join(',')}) VALUES (${COLS.map(() => '?').join(',')})`)
    .bind(...COLS.map((c) => clean(c, it[c])));
}

const safeDate = (d) => (/^20\d\d-[01]\d-[0-3]\d$/.test(d || '') ? d : '');
const safeImage = (u) => (/^https:\/\/static\.wikia\.nocookie\.net\/hotwheels\/images\/[^\s"'<>]+$/.test(u || '') ? u : '');

// A release that has a 3D model in Malcolm's collection has one in everyone's
const TWIN = new Map(seed.filter((s) => s.toy && has3d(s)).map((s) => [`${s.toy}|${s.year}`, s]));
const twin = ({ owner, ...c }) => {
  const s = !has3d({ id: c.id }) && c.toy && TWIN.get(`${c.toy}|${c.year}`); if (!s) return { ...c, twin: '' };
  return { ...c, twin: s.id, model3d: Object.fromEntries(['id', 'name', 'year', 'num', 'total', 'series', 'colour', 'wheels', 'decoration', 'windows', 'base', 'designer', 'debut'].map((k) => [k, s[k]])) };
};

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
async function giftCheck(req, env, db, me) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'off' }, 503);
  if (env.CHECKS && !(await env.CHECKS.limit({ key: req.headers.get('cf-connecting-ip') || 'x' })).success) return json({ error: 'slow_down' }, 429);
  const { photo, of } = await req.json().catch(() => ({}));
  if (typeof photo !== 'string' || photo.length > 3e6 || !/^\/9j\/[A-Za-z0-9+/=]+$/.test(photo)) return json({ error: 'bad_photo' }, 400);
  const who = await visible(db, String(of || ADMIN), me);
  if (!who) return json({ error: 'no_collection' }, 404);
  const u = who.username;
  if (u === ADMIN ? !(await spend(db, 'checks', +(env.CHECKS_PER_DAY ?? 100))) : !(await spend(db, 'check:' + u, +(env.MEMBER_CHECKS_PER_DAY ?? 10))) || !(await spend(db, 'member-checks', +(env.ALL_MEMBER_CHECKS_PER_DAY ?? 50)))) return json({ error: 'limit' }, 429);
  const { results } = await db.prepare('SELECT id, toy, name, year, colour, wiki_colour, image FROM items WHERE qty > 0 AND owner = ?').bind(u).all();
  return json({ cars: await check(env, catalogue, results, await wantsOf(db, u), photo) });
}

async function api(req, env, url) {
  const path = url.pathname.slice(4), db = env.DB;
  // Before the passcode check, so the collection is in place as soon as the app is deployed
  ready ||= setup(db).catch((e) => { ready = null; throw e; });
  await ready;
  // Changes only from our own pages
  const from = req.headers.get('origin');
  if (req.method !== 'GET' && from && from !== url.origin) return json({ error: 'bad_request' }, 403);
  const me = await signedIn(req, db);
  const done = await account(req, env, db, path, me);
  if (done) return json(done[0], 200, done[1]);
  // One collection, if it is shared. Notes and the owner's own scan photos are only for the owner.
  if (path === '/items' && req.method === 'GET') {
    const who = await visible(db, (url.searchParams.get('of') || ADMIN).toLowerCase(), me);
    if (!who) return json({ error: 'no_collection' }, 404);
    const owner = who.username === me?.username;
    const { results } = await (owner ? db.prepare('SELECT items.*, scans.item_id IS NOT NULL AS has_scan FROM items LEFT JOIN scans ON scans.item_id = items.id WHERE owner = ?') : db.prepare('SELECT * FROM items WHERE owner = ?')).bind(who.username).all();
    return json({ items: results.map(twin).map((r) => (owner ? r : { ...r, note: '' })), wants: await wantsOf(db, who.username), owner, me: show(me), who: { username: who.username, name: who.name, base: home(who.username), ...(owner ? { visibility: who.visibility, hidden: !!who.hidden } : {}) }, scans: +(env.MEMBER_SCANS_PER_DAY ?? 5) });
  }
  if (path === '/check' && req.method === 'POST') return giftCheck(req, env, db, me);
  // Everything below needs an account, and only ever touches that account's own cars
  if (!me) return json({ error: 'signin' }, 401);
  const mine = me.username, admin = mine === ADMIN;

  if (path === '/scan' && req.method === 'POST') {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: 'scan:' + mine })).success) return json({ error: 'slow_down' }, 429);
    if (admin) return scan(req, env);
    // Members' scans are paid for by the site's API key, so they are capped each day
    const keys = ['scan:' + mine];
    if (!(await spend(db, keys[0], +(env.MEMBER_SCANS_PER_DAY ?? 5)))) return json({ error: 'scan_limit' }, 429);
    keys.push('member-scans');
    if (!(await spend(db, keys[1], +(env.ALL_MEMBER_SCANS_PER_DAY ?? 40)))) { await refund(db, keys); return json({ error: 'scan_full' }, 429); }
    try { const r = await scan(req, env); if (!r.ok) await refund(db, keys); return r; } catch (e) { await refund(db, keys); throw e; }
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
    const now = await db.prepare('SELECT COUNT(*) AS cars, (SELECT COUNT(*) FROM scans JOIN items i ON i.id = scans.item_id WHERE i.owner = ?1) AS photos FROM items WHERE owner = ?1').bind(mine).first();
    if (!admin && now.cars + items.length > MAX_CARS) return json({ error: 'full' }, 400);
    let room = admin ? Infinity : MAX_PHOTOS - now.photos;
    const saved = []; let got = 0;
    for (const raw of items) {
      const it = { ...raw, image: safeImage(raw.image), qty: Math.min(99, Math.max(1, +raw.qty || 1)), bought: safeDate(raw.bought), bought_by: 0, gone: 0, gone_at: '', owner: mine };
      if (!String(it.name || '').trim()) continue;
      // It's theirs now, so nobody needs to buy it
      if (it.toy && it.year) got += (await db.prepare('DELETE FROM wants WHERE owner = ? AND toy = ? AND year = ?').bind(mine, String(it.toy), +it.year || 0).run()).meta.changes;
      const have = it.toy && it.year ? await db.prepare('SELECT id, qty FROM items WHERE toy = ? AND year = ? AND owner = ?').bind(String(it.toy), +it.year || 0, mine).first() : null;
      if (have) { await db.prepare('UPDATE items SET qty = qty + ? WHERE id = ?').bind(it.qty, have.id).run(); if (!have.qty) await db.prepare('UPDATE items SET bought = ?, bought_by = 0, added_at = ? WHERE id = ?').bind(it.bought, new Date().toISOString(), have.id).run(); // bought again after giving it away
        saved.push({ id: have.id, again: have.qty > 0 }); continue; }
      it.id = 'TC' + crypto.randomUUID().slice(0, 8); it.added_at = new Date().toISOString();
      await insert(db, it).run();
      if (room > 0 && typeof raw.photo_jpeg === 'string' && raw.photo_jpeg.length < 4e5 && /^[A-Za-z0-9+/=]+$/.test(raw.photo_jpeg)) await db.prepare('INSERT OR REPLACE INTO scans VALUES (?,?)').bind(it.id, raw.photo_jpeg).run().then(() => { room--; });
      saved.push({ id: it.id });
    }
    return json({ saved, got });
  }
  if (path === '/wants' && req.method === 'POST') {
    const b = await req.json().catch(() => null), name = String(b?.name || '').trim();
    if (!name) return json({ error: 'bad_items' }, 400);
    const toy = String(b.toy || '').slice(0, 20), year = clean('year', b.year);
    const same = toy ? await db.prepare('SELECT id FROM wants WHERE owner = ? AND toy = ? AND year = ?').bind(mine, toy, year).first() : null;
    if (same) return json({ wants: await wantsOf(db, mine), again: true });
    if ((await db.prepare('SELECT COUNT(*) AS n FROM wants WHERE owner = ?').bind(mine).first()).n >= MAX_WANTS) return json({ error: 'wants_full' }, 400);
    const w = { ...b, ...wantOf(b), name, toy, year, image: safeImage(b.image), id: 'W' + crypto.randomUUID().slice(0, 12), owner: mine, added_at: new Date().toISOString() };
    await db.prepare(`INSERT INTO wants (${WANT.join(',')}) VALUES (${WANT.map(() => '?').join(',')})`).bind(...WANT.map((c) => (c === 'anyone' ? w.anyone : clean(c, w[c])))).run();
    return json({ wants: await wantsOf(db, mine) });
  }
  const wid = /^\/wants\/([\w-]+)$/.exec(path)?.[1];
  if (wid && ['PATCH', 'DELETE'].includes(req.method)) {
    const w = wantOf(req.method === 'PATCH' ? await req.json() : {});
    const r = await (req.method === 'PATCH' ? db.prepare('UPDATE wants SET note = ?, anyone = ? WHERE id = ? AND owner = ?').bind(w.note, w.anyone, wid, mine) : db.prepare('DELETE FROM wants WHERE id = ? AND owner = ?').bind(wid, mine)).run();
    return r.meta.changes ? json({ wants: await wantsOf(db, mine) }) : json({ error: 'not_found' }, 404);
  }
  const id = /^\/items\/([\w-]+)$/.exec(path)?.[1];
  if (id && !(await db.prepare('SELECT 1 FROM items WHERE id = ? AND owner = ?').bind(id, mine).first())) return json({ error: 'not_found' }, 404);
  if (id && req.method === 'PATCH') {
    const b = await req.json(), keys = EDIT.filter((k) => k in b);
    if ('image' in b) b.image = safeImage(b.image);
    if ('qty' in b) b.qty = Math.min(99, Math.max(0, Math.trunc(+b.qty) || 0));
    if ('bought' in b) b.bought = safeDate(b.bought);
    if (keys.length) await db.prepare(`UPDATE items SET ${keys.map((k) => k + ' = ?').join(', ')} WHERE id = ? AND owner = ?`).bind(...keys.map((k) => clean(k, b[k])), id, mine).run();
    return json({ item: twin(await db.prepare('SELECT * FROM items WHERE id = ?').bind(id).first()) });
  }
  if (id && req.method === 'DELETE') {
    await db.batch([db.prepare('DELETE FROM items WHERE id = ?').bind(id), db.prepare('DELETE FROM scans WHERE item_id = ?').bind(id)]);
    return json({ ok: true });
  }
  const sid = /^\/scans\/([\w-]+)$/.exec(path)?.[1];
  if (sid) { const r = await db.prepare('SELECT jpeg FROM scans JOIN items ON items.id = scans.item_id WHERE item_id = ? AND owner = ?').bind(sid, mine).first(); return r ? json(r) : json({ error: 'not_found' }, 404); }
  return json({ error: 'not_found' }, 404);
}

const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' };
// Kept out of search engines: sign-in pages, and collections that are link only, private or hidden
const UNLISTED = { ...HTML, 'x-robots-tag': 'noindex' }, QUIET = new Set(['/signin', '/recover', '/account']);
const goTo = (to) => new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store' } });
const ACCOUNT = { '/join': ['Start your own collection', 'Free. Photograph your cars or look them up, then share the list.'], '/signin': ['Sign in', 'Sign in to your Tiny Car Collection.'], '/recover': ['Reset your password', 'Use your recovery code to set a new password.'], '/account': ['Your account', 'Your collection settings.'], '/collectors': ['Collectors', 'Browse the collections people have shared.'] };

// The app: Malcolm's collection at '/', anyone else's at '/u/<username>', and the makes, models and cars under each.
// Returns null for anything else.
async function page(req, env, url) {
  const full = url.pathname.toLowerCase().replace(/\/+$/, '') || '/', db = env.DB;
  if (!['GET', 'HEAD'].includes(req.method) || full.includes('.')) return null;
  const open = () => { ready ||= setup(db).catch((e) => { ready = null; throw e; }); return ready; };
  const asset = async (p) => (await env.ASSETS.fetch(new Request(new URL(p, url)))).text();
  if (ACCOUNT[full]) return new Response(preview(await asset('/account'), { title: `${ACCOUNT[full][0]} | Tiny Car Collection`, desc: ACCOUNT[full][1], path: full }), { headers: QUIET.has(full) ? UNLISTED : HTML });
  // Where the home screen icon opens: your own collection if you have one
  if (full === '/me') { await open(); const me = await signedIn(req, db); return goTo(me ? home(me.username) || '/' : '/'); }
  const [, name, rest] = /^\/u\/([a-z0-9-]+)(\/.*)?$/.exec(full) || [];
  const path = name ? rest || '/' : full, base = name ? home(name) : '';
  if (name === ADMIN) return goTo(path + url.search);
  if (!name && path !== '/' && path !== '/wants' && !MAKES.some((m) => path.split('/')[1] === makePath(m).slice(1))) return null;
  let cars = name ? [] : seed, whose = 'Malcolm', headers = HTML;
  try {
    await open();
    if (name) { const who = await visible(db, name, await signedIn(req, db)); if (!who) return null; whose = who.name; if (who.visibility !== 'public' || who.hidden) headers = UNLISTED; }
    if (path !== '/gift') cars = (await db.prepare('SELECT id, toy, name, year, num, total, series, series_no, colour, wiki_colour, type, qty, hunt, designer, wheels, decoration, base, windows, interior, country, bought, added_at FROM items WHERE owner = ?').bind(name || ADMIN).all()).results.map(twin);
  } catch (e) { console.log('page', e.message); if (name) throw e; }
  if (path === '/gift') {
    const html = preview(await asset('/gift'), { title: `Does ${whose} have this car?`, desc: 'In a shop? Take a photo of the car and get a yes or no.', path: base + path });
    return new Response(html.replace('<main id="main"', () => `<main id="main" data-user="${name}" data-name="${whose.replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`)}"`), { headers });
  }
  if (path === '/wants') {
    if (url.pathname !== base + path) return goTo(base + path + url.search);
    const wants = await wantsOf(db, name || ADMIN).catch((e) => { console.log('wants', e.message); return []; });
    return new Response(preview(put(await asset('/'), wantsListing(wants, whose)), { title: `${whose}'s want list`, desc: `The cars ${whose} is hoping for. Buying a gift? Pick one of these.`, path: base + path }), { headers });
  }
  let hit = path === '/' ? { make: '', model: '' } : find(path, cars);
  if (!hit || hit.missing) {
    // An older address for a car that has since been renamed goes to its new one
    const was = !name && find(path, seed)?.car, now = was && cars.find((c) => c.id === was.id);
    if (now) hit = { car: now }; else if (!hit) return null;
  }
  const to = under(base, hit.car ? carPath(hit.car, cars) : listPath(hit.make, hit.model));
  if (to !== url.pathname) return goTo(to + url.search);
  const have = cars.filter((c) => c.qty > 0 && (!hit.make || make(c) === hit.make) && (!hit.model || model(c) === hit.model)), n = have.reduce((t, c) => t + c.qty, 0);
  const c = hit.car, face = c || (hit.make && have.filter(has3d).sort((a, b) => b.bought.localeCompare(a.bought))[0]), site = `${whose}'s Tiny Car Collection`;
  const about = c ? { title: carTitle(c), desc: `${[c.year, c.type === 'Mainline' ? '' : c.type, c.num ? `card ${c.num}/${c.total}` : '', c.series].filter(Boolean).join(', ')}. ${c.qty ? 'In' : 'Once in'} ${site}.` }
    : hit.make ? { title: `${listTitle(n, hit.make, hit.model)} in ${site}`, desc: 'See each one, with its photo, release details and 3D model.' }
      : { title: site, desc: `${n} Hot Wheels ${n === 1 ? 'car' : 'cars'}. Browse by make and model, or check if ${name ? 'they already have' : 'he already has'} one.` };
  return new Response(preview(put(await asset('/'), listing({ cars, hit, base, whose })), { ...about, path: to, image: face && has3d(face) ? `/models/${modelOf(face)}.jpg` : '', alt: face ? `${carTitle(face)}, shown as a 3D model` : '' }), { headers });
}

// Lists every public page for search engines. Only collections their owners made public are in it.
async function siteMap(db) {
  ready ||= setup(db).catch((e) => { ready = null; throw e; }); await ready;
  const [cars, others] = await db.batch([
    db.prepare('SELECT id, toy, name, colour, wiki_colour, qty, added_at FROM items WHERE owner = ?').bind(ADMIN),
    db.prepare("SELECT username FROM users WHERE visibility = 'public' AND hidden = 0 AND username <> ? AND EXISTS (SELECT 1 FROM items WHERE owner = users.username AND qty > 0) ORDER BY username LIMIT 5000").bind(ADMIN),
  ]);
  return new Response(sitemap(addresses(cars.results, seed.filter(has3d).map(slug), others.results.map((u) => u.username))), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url); } catch (e) { console.log('error', e.stack || e); return json({ error: e.code || 'server' }, e.status || (e.code ? 502 : 500)); }
    }
    if (url.pathname === '/sitemap.xml') { try { return await siteMap(env.DB); } catch (e) { console.log('sitemap', e.stack || e); return new Response('Try again later', { status: 503 }); } }
    // Shareable 3D page for one car, with its name in the link preview
    const want = /^\/3d\/([a-z0-9-]+)\/?$/.exec(url.pathname)?.[1];
    const car = want && seed.find((c) => slug(c) === want);
    const shell = await page(req, env, url);
    const asset = shell || await env.ASSETS.fetch(car ? new Request(new URL('/3d', url)) : /^\/3d\/?$/.test(url.pathname) ? new Request(new URL('/not-found', url)) : req);
    const res = car ? new Response((await asset.text()).replace(/{{(name|slug|id|car)}}/g, (_, k) => ({ name: car.name, slug: want, id: car.id, car: JSON.stringify(car) })[k].replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`)), { headers: { 'content-type': 'text/html; charset=utf-8' } }) : new Response(asset.body, asset);
    const h = res.headers;
    h.set('content-security-policy', "default-src 'self'; script-src 'self' https://www.googletagmanager.com; img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com https://static.wikia.nocookie.net https://30products30days.com https://sea.marcusholmes.me; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; frame-ancestors 'none'; base-uri 'none'");
    h.set('x-content-type-options', 'nosniff'); h.set('referrer-policy', 'no-referrer');
    h.set('strict-transport-security', 'max-age=31536000'); h.set('permissions-policy', 'camera=(self), microphone=(), geolocation=()');
    const tag = h.get('content-type')?.startsWith('text/html') && gaTag(env.GA_ID, url.pathname);
    return tag ? new HTMLRewriter().on('head', { element(e) { e.append(tag, { html: true }); } }).transform(res) : res;
  },
};
