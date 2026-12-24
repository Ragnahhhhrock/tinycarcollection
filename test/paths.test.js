import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { carPath, find, listPath } from '../public/paths.js'; import { make, model } from '../public/groups.js'; import { preview } from '../src/preview.js';
const cars = JSON.parse(fs.readFileSync('data/collection.json')), html = fs.readFileSync('public/index.html', 'utf8');
test('every car, make and model has its own working address', () => {
  const p = cars.map((c) => carPath(c, cars)); assert.equal(new Set(p).size, cars.length);
  cars.forEach((c, i) => { assert.match(p[i], /^(\/[a-z0-9-]+){3}$/); assert.equal(find(p[i], cars).car, c); const l = find(listPath(make(c), model(c)), cars); assert.equal(l.make, make(c)); assert.equal(l.model, model(c)); });
  const top = new Set(fs.readdirSync('public').map((f) => f.replace(/\.html$/, ''))); for (const x of p) assert.ok(!top.has(x.split('/')[1]) && x.split('/')[1] !== 'api');
  assert.equal(find('/nothing', cars), null); assert.equal(find('/porsche/zzz', cars), null); assert.ok(find('/porsche/911/zzz', cars).missing);
  if (process.env.SHOW) console.log(p.join('\n'));
});
test('link previews name the car and escape it', () => {
  const h = preview(html, { title: 'A "B" $& <c>', desc: 'd', path: '/x', image: '/models/TC001.jpg', alt: 'e' });
  assert.ok(h.includes('og:title" content="A &#34;B&#34; $&#38; &#60;c&#62;"')); assert.ok(!h.includes('og-square')); assert.equal(h.match(/models\/TC001\.jpg/g).length, 2); assert.ok(!h.includes('ld+json'));
});
