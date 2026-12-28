// Accounts and privacy, end to end. Start `npm run dev` with APP_PASSCODE=test-passcode in .dev.vars, then `npm run e2e`.
import assert from 'node:assert/strict';
const B = process.env.BASE || 'http://localhost:8787', id = Date.now().toString(36).slice(-6);
let ip = 1;
const call = async (path, { as, method = 'GET', body, headers = {} } = {}) => {
  const r = await fetch(B + path, { method, redirect: 'manual', headers: { ...(as ? { cookie: as } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = null; }
  return { s: r.status, j, t, to: r.headers.get('location'), c: r.headers.get('set-cookie')?.split(';')[0], raw: r.headers.get('set-cookie'), robots: r.headers.get('x-robots-tag') };
};
const ok = (n) => console.log('ok', n);
const car = { toy: 'JBB15', year: 2025, num: 214, total: 250, name: '2013 SRT Viper', series: 'Then and Now', colour: 'White', note: 'secret note', bought: '2026-12-01', photo_jpeg: 'aGVsbG8=', owner: 'malcolm', id: 'TC001' };

const first = await call('/api/items'); assert.equal(first.s, 200); assert.equal(first.j.items.length, 208); assert.equal(first.j.owner, false); assert.equal(first.j.who.name, 'Malcolm'); ok("Malcolm's 208 entries are still public");
const A = 'ann-' + id, C = 'bob-' + id, pw = 'long enough 1';
let a = await call('/api/join', { method: 'POST', body: { username: A.toUpperCase(), password: pw } }); assert.equal(a.s, 200, a.t); assert.match(a.raw, /HttpOnly; Secure; SameSite=Lax/);
const b = await call('/api/join', { method: 'POST', body: { username: C, password: pw } }); assert.equal(b.s, 200);
assert.equal((await call('/api/join', { method: 'POST', body: { username: A, password: pw } })).j.error, 'taken');
for (const username of ['malcolm', 'sam']) assert.equal((await call('/api/join', { method: 'POST', body: { username, password: pw } })).j.error, 'taken');
assert.equal((await call('/api/join', { method: 'POST', body: { username: 'zed-' + id, password: 'short' } })).j.error, 'password_short'); ok('join');
const add = await call('/api/items', { as: a.c, method: 'POST', body: { items: [car] } }); assert.equal(add.s, 200, add.t); const it = add.j.saved[0].id; assert.notEqual(it, 'TC001');
assert.equal((await call('/api/items')).j.items.length, 208); assert.equal((await call('/api/items')).j.items.find((x) => x.id === 'TC001').qty, first.j.items.find((x) => x.id === 'TC001').qty); ok("adding a car Malcolm also has doesn't touch his");
const pub = await call('/api/items?of=' + A); assert.equal(pub.j.items[0].note, ''); assert.ok(!('owner' in pub.j.items[0]) && !('has_scan' in pub.j.items[0])); assert.equal(pub.j.items[0].twin, 'TC001'); assert.ok(!pub.t.includes('pass'));
assert.equal((await call('/api/items?of=' + A, { as: a.c })).j.items[0].note, 'secret note'); ok('notes are for the owner only, and the 3D model is found');
for (const as of [undefined, b.c]) {
  const want = as ? 404 : 401;
  assert.equal((await call('/api/items/' + it, { as, method: 'PATCH', body: { name: 'x' } })).s, want); assert.equal((await call('/api/items/' + it, { as, method: 'DELETE' })).s, want); assert.equal((await call('/api/scans/' + it, { as })).s, want);
  assert.equal((await call('/api/items/TC001', { as, method: 'DELETE' })).s, want);
}
assert.equal((await call('/api/scans/' + it, { as: a.c })).j.jpeg, 'aGVsbG8='); ok("nobody can change, delete or see photos of another person's cars");
assert.equal((await call('/api/items/' + it, { as: a.c, method: 'PATCH', body: { owner: 'malcolm', name: 'Mine' } })).s, 200); assert.equal((await call('/api/items?of=' + A)).j.items[0].name, 'Mine');
assert.equal((await call('/api/items/' + it, { as: a.c, method: 'PATCH', body: { name: 'x' }, headers: { origin: 'https://evil.example' } })).s, 403); ok('no changes from other sites');
assert.ok(!(await call('/api/collectors')).t.includes(A)); await call('/api/me', { as: a.c, method: 'PATCH', body: { visibility: 'public', name: 'Ann <b>"' } }); assert.ok((await call('/api/collectors')).t.includes(A));
const page = await call('/u/' + A); assert.equal(page.s, 200); assert.ok(page.t.includes('Ann &#60;b&#62;') && !page.t.includes('Ann <b>'));
const gift = await call(`/u/${A}/gift`); assert.ok(gift.t.includes(`data-user="${A}"`) && !gift.t.includes('Ann <b>') && !/Malcolm have/.test(gift.t));
assert.equal((await call('/u/malcolm/porsche')).to, '/porsche'); assert.equal((await call('/me', { as: a.c })).to, '/u/' + A); assert.equal((await call('/me')).to, '/'); ok('pages, names escaped');
// Search engines: public pages only
const hidden = async (p, as) => { const r = await call(p, { as }); assert.equal(r.s, 200, p); assert.ok(!/name="robots"/.test(r.t), p); return r.robots === 'noindex'; };
for (const p of ['/', '/porsche', '/wants', '/gift', '/3d/83-chevy-silverado', '/join', '/collectors', '/privacy', `/u/${A}`, `/u/${A}/gift`, `/u/${A}/wants`]) assert.equal(await hidden(p), false, p);
for (const p of ['/signin', '/recover', '/account', `/u/${C}`, `/u/${C}/gift`, `/u/${C}/wants`]) assert.equal(await hidden(p), true, p);
const map = (await call('/sitemap.xml')).t; assert.ok(map.includes(`/u/${A}<`) && !map.includes(C) && map.includes('/3d/83-chevy-silverado<'));
const locs = [...map.matchAll(/<loc>https:\/\/[^/]+([^<]*)/g)].map((m) => m[1] || '/'); assert.ok(locs.length > 400, locs.length);
for (const p of locs) assert.equal(await hidden(p), false, p);
const plainPage = (await call('/')).t; for (const m of plainPage.matchAll(/<li><a href="([^"]+)"/g)) assert.ok(locs.includes(m[1]), m[1]);
assert.equal([...plainPage.matchAll(/<li><a /g)].length, locs.filter((p) => p.split('/').length === 4 && !p.startsWith('/u/')).length);
assert.ok((await call('/u/' + A)).t.includes('<li><a href="/u/' + A) && !(await call('/u/' + A)).t.includes('secret note'));
assert.equal((await call('/api/items')).robots, 'noindex'); ok('search engines get public pages only, and every address in the sitemap works');
// Want list
const wish = { toy: 'ZZZ99', year: 2026, name: 'Wanted <i>Car', num: 5, total: 250, note: ' any   shop ', anyone: false, owner: 'malcolm', id: 'W1', image: 'https://evil.example/x.jpg' };
for (const [as, s] of [[undefined, 401], [a.c, 200]]) assert.equal((await call('/api/wants', { as, method: 'POST', body: wish })).s, s);
assert.ok((await call('/api/wants', { as: a.c, method: 'POST', body: wish })).j.again);
await call('/api/wants', { as: a.c, method: 'POST', body: { name: 'By hand', anyone: true } });
let ws = (await call('/api/items?of=' + A)).j.wants; assert.equal(ws.length, 2); const w1 = ws.find((w) => w.toy === 'ZZZ99'); assert.equal(w1.note, 'any shop'); assert.equal(w1.image, ''); assert.notEqual(w1.id, 'W1'); assert.ok(!('owner' in w1)); assert.equal((await call('/api/items')).j.wants.length, 0);
for (const method of ['PATCH', 'DELETE']) { assert.equal((await call('/api/wants/' + w1.id, { method, body: {} })).s, 401); assert.equal((await call('/api/wants/' + w1.id, { as: b.c, method, body: {} })).s, 404); }
assert.equal((await call('/api/wants/' + w1.id, { as: a.c, method: 'PATCH', body: { note: 'x'.repeat(300), anyone: true } })).j.wants.find((w) => w.id === w1.id).note.length, 140);
const wp = await call(`/u/${A}/wants`); assert.equal(wp.s, 200); assert.ok(wp.t.includes('&#62;&#34;\'s want list') || /want list<\/title>/.test(wp.t)); assert.equal((await call('/wants')).s, 200);
const bought = await call('/api/items', { as: a.c, method: 'POST', body: { items: [{ ...wish, qty: 1 }] } }); assert.equal(bought.j.got, 1); ws = (await call('/api/items?of=' + A)).j.wants; assert.deepEqual(ws.map((w) => w.name), ['By hand']); ok('want list: shared, only the owner can change it, and a car that arrives comes off it');
await call('/api/me', { as: a.c, method: 'PATCH', body: { visibility: 'private' } }); assert.equal((await call(`/u/${A}/wants`)).s, 404);
assert.equal((await call('/api/items?of=' + A)).s, 404); assert.equal((await call('/api/items?of=' + A, { as: b.c })).s, 404); assert.equal((await call('/u/' + A)).s, 404); assert.equal((await call('/u/' + A, { as: a.c })).s, 200);
assert.equal((await call(`/u/${A}/gift`)).s, 404); assert.ok(!(await call('/api/collectors')).t.includes(A)); ok('private means private');
await call('/api/me', { as: a.c, method: 'PATCH', body: { visibility: 'public' } });
const m = await call('/api/login', { method: 'POST', body: { username: 'malcolm', password: 'test-passcode' } }); assert.equal(m.s, 200, m.t); assert.ok((await call('/api/items', { as: m.c })).j.owner);
assert.equal((await call('/api/login', { method: 'POST', body: { username: 'malcolm', password: '' } })).s, 401);
assert.equal((await call('/api/hide', { as: b.c, method: 'POST', body: { username: A, hidden: true } })).s, 404); assert.equal((await call('/api/hide', { as: m.c, method: 'POST', body: { username: A, hidden: true } })).s, 200); assert.equal((await call('/u/' + A)).s, 404); ok('only Malcolm can hide a collection');
assert.equal((await call('/api/login', { method: 'POST', body: { username: A, password: 'wrong wrong 1' } })).s, 401);
const rec = await call('/api/recover', { method: 'POST', body: { username: A, code: a.j.recovery.toLowerCase(), password: 'another long 2' } }); assert.equal(rec.s, 200, rec.t); assert.notEqual(rec.j.recovery, a.j.recovery);
assert.equal((await call('/api/me', { as: a.c })).j.me, null); assert.equal((await call('/api/recover', { method: 'POST', body: { username: A, code: a.j.recovery, password: 'another long 3' } })).s, 401); ok('recovery works once and signs out old devices');
assert.equal((await call('/api/me', { as: rec.c, method: 'DELETE', body: { password: 'nope' } })).s, 403); assert.equal((await call('/api/me', { as: rec.c, method: 'DELETE', body: { password: 'another long 2' } })).s, 200);
assert.equal((await call('/api/items?of=' + A)).s, 404); assert.equal((await call('/api/items')).j.items.length, 208);
await call('/api/me', { as: b.c, method: 'DELETE', body: { password: pw } }); ok('deleting an account removes only that account');
for (const [p, s] of [['/', 200], ['/porsche', 200], ['/gift', 200], ['/3d/83-chevy-silverado', 200], ['/join', 200], ['/signin', 200], ['/account', 200], ['/collectors', 200], ['/privacy', 200], ['/nope', 404], ['/u/nobody-here', 404]]) assert.equal((await call(p)).s, s, p); ok('every page loads');
