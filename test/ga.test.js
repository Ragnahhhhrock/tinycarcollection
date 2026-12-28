import test from 'node:test'; import assert from 'node:assert/strict';
import { gaTag } from '../src/ga.js';
test("Google Analytics is on the site's pages but never a member's", () => {
  for (const p of ['/', '/ford/mustang', '/gift', '/privacy', '/join', '/unknown']) assert.match(gaTag('G-ABC123', p), /G-ABC123/);
  for (const p of ['/u/ann', '/U/Ann/', '/u/ann/wants', '/u/ann/gift', '/%75/ann', '/u%2Fann', '//u/ann', '/%']) assert.equal(gaTag('G-ABC123', p), '');
  for (const id of [undefined, '', 'x', 'G-1"><script>']) assert.equal(gaTag(id, '/'), '');
});
