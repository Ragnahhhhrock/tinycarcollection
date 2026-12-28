import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { listing, wantsListing, put, addresses, sitemap } from '../src/listing.js';
const cars = JSON.parse(fs.readFileSync('data/collection.json')), html = fs.readFileSync('public/index.html', 'utf8');
test('pages carry their cars, escaped, and leave out removed ones', () => {
  const l = [{ ...cars[0], name: 'Viper <b>$&', note: 'secret' }, { ...cars[1], name: 'Gone car', qty: 0 }], h = put(html, listing({ cars: l, hit: { make: '', model: '' }, base: '/u/ann', whose: 'Ann <i>' }));
  assert.ok(h.includes('Viper &#60;b&#62;$&#38;')); assert.ok(!/Gone car|secret|<i>|noscript/.test(h)); assert.ok(h.includes('href="/u/ann/dodge/')); assert.ok(h.includes('</main>'));
  const one = listing({ cars, hit: { car: cars[0] }, base: '', whose: 'Malcolm' }); assert.ok(one.includes('/cars/TC001.webp') && one.includes('Paul DeLorean'));
  assert.ok(wantsListing([{ name: '<x>', note: 'n0te' }], 'M').includes('&#60;x&#62;'));
});
test('the sitemap has each address once and skips removed cars', () => {
  const a = addresses([cars[0], { ...cars[1], qty: 0 }], ['x'], ['ann']); assert.equal(new Set(a).size, a.length); assert.ok(a.includes('/3d/x') && a.includes('/u/ann') && !a.some((p) => p.includes('mustang'))); assert.match(sitemap(a), /^<\?xml/);
});
