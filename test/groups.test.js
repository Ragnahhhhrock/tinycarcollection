import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { VIEWS, totals, model, popularMakes, popularModels } from '../public/groups.js';
const cars = JSON.parse(fs.readFileSync(new URL('../data/collection.json', import.meta.url))), all = cars.reduce((n, c) => n + c.qty, 0);
for (const k of Object.keys(VIEWS)) test(`totals by ${k} add up`, () => {
  const g = totals(cars, k); assert.equal(g.reduce((n, x) => n + x.n, 0), all);
  for (const x of g) assert.equal(x.parts.reduce((n, p) => n + p.n, 0), x.n);
  if (process.env.SHOW) for (const x of g) console.log(k, x.name, x.n, x.parts.map((p) => p.name + ' ' + p.n).join(', ').slice(0, 260));
});
test('make and model menus', () => {
  const n = (l, k) => l.find((x) => x.name === k)?.n, mk = popularMakes(cars);
  assert.ok(n(mk, 'Porsche') > 5); assert.ok(!mk.some((x) => /originals|fantasy/.test(x.name)));
  for (const m of mk) assert.equal(popularModels(cars, m.name).reduce((t, x) => t + x.n, 0), m.n);
  assert.equal(model({ name: "'96 Porsche Carrera" }), '911'); assert.equal(model({ name: '2016 Ford GT Race' }), 'Ford GT'); assert.equal(model({ name: 'Ford GT40' }), 'GT40');
  if (process.env.SHOW) { const s = (l) => l.map((x) => `${x.name} ${x.n}`).join(', '); console.log(s(mk)); console.log('ALL:', s(popularModels(cars))); for (const m of mk) console.log(m.name, '>', s(popularModels(cars, m.name))); }
});
