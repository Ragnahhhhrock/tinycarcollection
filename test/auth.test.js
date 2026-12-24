import test from 'node:test'; import assert from 'node:assert/strict';
import { hash, same, username, newCode, show } from '../src/auth.js';
test('passwords check out against their own hash only', async () => {
  const h = await hash('correct horse'); assert.equal(await hash('correct horse', h.split(':')[0]), h);
  assert.notEqual(await hash('correct horsf', h.split(':')[0]), h); assert.notEqual(await hash('correct horse'), h);
  assert.ok(await same('a', 'a')); assert.ok(!(await same('a', 'b')));
});
test('usernames', () => {
  assert.equal(username(' Sam-K '), 'sam-k');
  for (const u of ['ab', '-sam', 'sam-', 'a--b', 'sam k', 'sam/x', '<b>', 'x'.repeat(21), null]) assert.throws(() => username(u), /username/);
});
test('recovery codes are readable and never repeat', () => { const s = new Set(Array.from({ length: 500 }, newCode)); assert.equal(s.size, 500); for (const c of s) assert.match(c, /^([A-HJ-NP-Z2-9]{4}-){3}[A-HJ-NP-Z2-9]{4}$/); });
test('nothing secret is sent to the browser', () => assert.deepEqual(Object.keys(show({ username: 'x', name: 'X', pass: 'p', recovery: 'r', visibility: 'link', hidden: 0 })), ['username', 'name', 'visibility', 'hidden', 'base', 'admin']));
