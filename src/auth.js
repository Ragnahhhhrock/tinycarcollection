// Accounts and sign-in. A username and password only: no email is asked for, so a recovery code replaces "forgot password".
// Malcolm's own account has no password here. He signs in with APP_PASSCODE, and is the only admin.
export const ADMIN = 'malcolm';
export const SEEN = ['public', 'link', 'private'];
const enc = new TextEncoder(), DAYS = 180;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const fail = (code, status = 400) => { throw Object.assign(new Error(code), { code, status }); };

export async function same(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
export async function hash(password, salt = random(16)) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return `${salt}:${hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, key, 256))}`; // 100,000 is the most Workers allows
}
// No 0, 1, I or O, so it can be copied off paper. 80 random bits.
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b & 31]).join('').replace(/(.{4})(?!$)/g, '$1-');
const tidyCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z2-9]/g, '');

// "sam" is the example collector in the how-to video
const RESERVED = /^(malcolm.*|mal-?gordon|admin.*|support|staff|moderator|official|owner|root|system|help|mattel|hot-?wheels|tiny-?car.*|null|undefined|sam)$/;
export function username(u) {
  const v = String(u || '').trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,18})[a-z0-9]$/.test(v) || v.includes('--')) fail('username');
  return v;
}
const goodPassword = (p) => (typeof p === 'string' && p.length >= 10 && p.length <= 200 ? p : fail('password_short'));

export const tables = (db) => [
  db.prepare("CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY, name TEXT NOT NULL, pass TEXT NOT NULL DEFAULT '', recovery TEXT NOT NULL DEFAULT '', visibility TEXT NOT NULL DEFAULT 'link', hidden INTEGER NOT NULL DEFAULT 0, joined TEXT NOT NULL)"),
  db.prepare('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, username TEXT NOT NULL, expires INTEGER NOT NULL)'),
  db.prepare(`INSERT OR IGNORE INTO users (username, name, visibility, joined) VALUES ('${ADMIN}', 'Malcolm', 'public', '2026-12-24')`),
];

// Counts a use against a daily limit. False once it's used up.
export async function spend(db, key, max) {
  const day = new Date().toISOString().slice(0, 10);
  const [, r] = await db.batch([
    db.prepare("DELETE FROM meta WHERE k LIKE 'use:%' AND k NOT LIKE ?").bind(`use:${day}:%`),
    db.prepare("INSERT INTO meta VALUES (?, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1 RETURNING v").bind(`use:${day}:${key}`),
  ]);
  return +r.results[0].v <= max;
}
export const refund = (db, keys) => db.batch(keys.map((k) => db.prepare('UPDATE meta SET v = CAST(v AS INTEGER) - 1 WHERE k = ?').bind(`use:${new Date().toISOString().slice(0, 10)}:${k}`)));

const COOKIE = '__Host-tcc';
const token = (req) => new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(req.headers.get('cookie') || '')?.[1];
const cookie = (t, age) => `${COOKIE}=${t}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
export async function signedIn(req, db) {
  const t = token(req); if (!t) return null;
  return db.prepare('SELECT users.* FROM sessions JOIN users ON users.username = sessions.username WHERE token = ? AND expires > ?').bind(await sha(t), Date.now()).first();
}
async function begin(db, u) {
  const t = random(32);
  await db.batch([db.prepare('DELETE FROM sessions WHERE expires < ?').bind(Date.now()), db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(await sha(t), u, Date.now() + DAYS * 864e5)]);
  return cookie(t, DAYS * 86400);
}
export const home = (u) => (u === ADMIN ? '' : `/u/${u}`);
export const show = (u) => u && { username: u.username, name: u.name, visibility: u.visibility, hidden: !!u.hidden, base: home(u.username), admin: u.username === ADMIN };
const find = (db, u) => db.prepare('SELECT * FROM users WHERE username = ?').bind(u).first();
// Private and missing look the same, so nobody can tell which it is
export async function visible(db, name, me) {
  const u = await find(db, name);
  return u && (u.username === me?.username || (u.visibility !== 'private' && !u.hidden)) ? u : null;
}
async function check(env, u, password) {
  if (typeof password !== 'string' || password.length > 200) return false;
  if (u?.username === ADMIN) return !!env.APP_PASSCODE && same(password, env.APP_PASSCODE);
  const stored = u?.pass || '00:00'; // unknown names take as long as known ones
  return same(await hash(password, stored.split(':')[0]), stored);
}

// Account requests. Returns [body, cookie] or null if the path isn't one of these.
export async function account(req, env, db, path, me) {
  const m = req.method, ip = req.headers.get('cf-connecting-ip') || 'x';
  const slow = async (key) => { if (env.LIMITER && !(await env.LIMITER.limit({ key })).success) fail('slow_down', 429); };
  const body = async () => { const b = await req.json().catch(() => null); return b && typeof b === 'object' ? b : fail('bad_request'); };
  const need = () => me || fail('signin', 401);

  if (path === '/me' && m === 'GET') return [{ me: show(me) }];
  if (path === '/join' && m === 'POST') {
    await slow('login:' + ip);
    const b = await body(), u = username(b.username); goodPassword(b.password);
    if (RESERVED.test(u) || await find(db, u)) fail('taken', 409);
    if (!(await spend(db, 'join', +(env.JOINS_PER_DAY ?? 100)))) fail('join_full', 429);
    const code = newCode(), name = String(b.username).trim();
    const r = await db.prepare('INSERT OR IGNORE INTO users (username, name, pass, recovery, joined) VALUES (?,?,?,?,?)').bind(u, name, await hash(b.password), await sha(tidyCode(code)), new Date().toISOString()).run();
    if (!r.meta.changes) fail('taken', 409);
    return [{ me: show(await find(db, u)), recovery: code }, await begin(db, u)];
  }
  if (path === '/login' && m === 'POST') {
    const b = await body(), name = String(b.username || '').trim().toLowerCase().slice(0, 40);
    await slow('login:' + ip); await slow('user:' + name);
    const u = await find(db, name);
    if (!(await check(env, u, b.password))) fail('login', 401);
    return [{ me: show(u) }, await begin(db, u.username)];
  }
  if (path === '/recover' && m === 'POST') {
    const b = await body(), name = String(b.username || '').trim().toLowerCase().slice(0, 40);
    await slow('login:' + ip); await slow('user:' + name); goodPassword(b.password);
    const u = await find(db, name), given = tidyCode(b.code);
    if (!u?.recovery || given.length !== 16 || !(await same(await sha(given), u.recovery))) fail('recovery', 401);
    const code = newCode();
    await db.batch([db.prepare('UPDATE users SET pass = ?, recovery = ? WHERE username = ?').bind(await hash(b.password), await sha(tidyCode(code)), u.username), db.prepare('DELETE FROM sessions WHERE username = ?').bind(u.username)]);
    return [{ me: show(u), recovery: code }, await begin(db, u.username)];
  }
  if (path === '/logout' && m === 'POST') {
    const t = token(req); if (t) await db.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha(t)).run();
    return [{ ok: true }, cookie('', 0)];
  }
  if (path === '/me' && m === 'PATCH') {
    const u = need(), b = await body();
    if (u.username === ADMIN) fail('bad_request'); // his collection is the front page, so it stays public
    const name = 'name' in b ? String(b.name ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 30) : u.name;
    if (!name) fail('name');
    const seen = SEEN.includes(b.visibility) ? b.visibility : u.visibility;
    await db.prepare('UPDATE users SET name = ?, visibility = ? WHERE username = ?').bind(name, seen, u.username).run();
    return [{ me: show(await find(db, u.username)) }];
  }
  if (path === '/password' && m === 'POST') {
    const u = need(), b = await body(); if (u.username === ADMIN) fail('bad_request');
    await slow('user:' + u.username); goodPassword(b.password);
    if (!(await check(env, u, b.current))) fail('current', 403);
    await db.batch([db.prepare('UPDATE users SET pass = ? WHERE username = ?').bind(await hash(b.password), u.username), db.prepare('DELETE FROM sessions WHERE username = ?').bind(u.username)]);
    return [{ ok: true }, await begin(db, u.username)];
  }
  if (path === '/me' && m === 'DELETE') {
    const u = need(), b = await body(); if (u.username === ADMIN) fail('bad_request');
    await slow('user:' + u.username);
    if (!(await check(env, u, b.password))) fail('current', 403);
    await db.batch([
      db.prepare('DELETE FROM scans WHERE item_id IN (SELECT id FROM items WHERE owner = ?)').bind(u.username),
      db.prepare('DELETE FROM items WHERE owner = ?').bind(u.username),
      db.prepare('DELETE FROM wants WHERE owner = ?').bind(u.username),
      db.prepare('DELETE FROM sessions WHERE username = ?').bind(u.username),
      db.prepare('DELETE FROM users WHERE username = ?').bind(u.username),
    ]);
    return [{ ok: true }, cookie('', 0)];
  }
  if (path === '/collectors' && m === 'GET') {
    const admin = me?.username === ADMIN;
    const { results } = await db.prepare(`SELECT users.username, users.name, visibility, hidden, SUM(qty) AS cars,
      (SELECT image FROM items i WHERE i.owner = users.username AND i.qty > 0 AND i.image <> '' ORDER BY i.added_at DESC, i.bought DESC LIMIT 1) AS image
      FROM users JOIN items ON items.owner = users.username AND items.qty > 0
      WHERE ${admin ? "visibility <> 'private'" : "visibility = 'public' AND hidden = 0"} GROUP BY users.username ORDER BY cars DESC LIMIT 200`).all();
    return [{ collectors: results.map((r) => ({ ...r, base: home(r.username) || '/' })), me: show(me) }];
  }
  if (path === '/hide' && m === 'POST') {
    if (need().username !== ADMIN) fail('not_found', 404);
    const b = await body();
    await db.prepare('UPDATE users SET hidden = ? WHERE username = ? AND username <> ?').bind(b.hidden ? 1 : 0, String(b.username || ''), ADMIN).run();
    return [{ ok: true }];
  }
  return null;
}
