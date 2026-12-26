import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { candidates, verdict, hopes, decide, spot } from '../src/check.js';
const cat = JSON.parse(fs.readFileSync('data/catalogue.json')), mine = JSON.parse(fs.readFileSync('data/collection.json'));
const card = (m, o = {}) => ({ name: m.name, collector_number: '', series: '', toy_number: '', colour: m.colour, legible: true, ...o });

test('every owned car is compared with itself when only its name is readable', () => {
  const miss = mine.filter((m) => { const c = candidates(cat, mine, card(m)); return !c.exact && !c.list.includes(m); });
  assert.deepEqual(miss.map((m) => `${m.id} ${m.name}`), []);
});
test('an exact match is always the right car', () => {
  for (const m of mine.filter((x) => x.num)) { const { exact } = candidates(cat, mine, card(m, { collector_number: `${m.num}/${m.total}`, series: m.series })); if (exact) assert.equal(exact.name, m.name); }
});
test('a car he has never had is a plain no', () => {
  const car = card({ name: 'Zorblax Hyperwagon' });
  assert.equal(verdict(car, candidates(cat, mine, car)).verdict, 'no');
});
test('same model in a new colour is no, same colour is yes', () => {
  const car = card({ name: 'McLaren F1', colour: 'Orange' }), c = candidates(cat, mine, car);
  assert.equal(verdict(car, c, { option: 0, sure: true }).verdict, 'no');
  assert.equal(verdict(car, c, { option: 1, sure: true }).verdict, 'yes');
});
test('doubt is never reported as no', () => {
  const car = card({ name: 'McLaren F1' }), c = candidates(cat, mine, car);
  assert.equal(verdict(car, c, undefined).verdict, 'unsure');
  assert.equal(verdict(car, c, { option: 0, sure: false }).verdict, 'unsure');
  assert.equal(verdict({ ...car, legible: false }, { list: [], exact: null }).verdict, 'unsure');
});

test('a stamp only goes where a car was seen', () => {
  assert.deepEqual(spot({ x: 25, y: 100 }), { x: 25, y: 100 });
  for (const p of [{}, { x: -1, y: 5 }, { x: 5, y: 640 }, { x: '5', y: 5 }]) assert.equal(spot(p), null);
});

// ---- want list ----
const rel = (name, o = {}) => ({ id: 'W1', toy: 'AAA11', year: 2025, name, image: '', note: '', anyone: 0, ...o });
const run = (car, wants, look, owned = mine) => { const c = candidates(cat, owned, car), w = hopes(cat, wants, car, c.list); return decide(car, c, w, wants, look?.(c, w)); };
test('a wanted release read from its code is wanted', () => {
  assert.equal(run(card({ name: 'Zorblax Hyperwagon' }, { toy_number: 'AAA11' }), [rel('Zorblax Hyperwagon')]).verdict, 'want');
});
test('any version: the name is enough, unless they have that very one', () => {
  const w = [rel('McLaren F1', { anyone: 1 })], car = card({ name: 'McLaren F1', colour: 'Orange' });
  assert.equal(run(car, w, () => ({ option: 0, sure: true })).verdict, 'want');
  assert.equal(run(car, w, () => ({ option: 1, sure: true })).verdict, 'yes');
  const maybe = run(car, w, () => undefined); assert.equal(maybe.verdict, 'unsure'); assert.ok(maybe.want && maybe.match);
});
test('one version only: the picture decides, and doubt is never a promise', () => {
  const w = [rel('Zorblax Hyperwagon')], car = card({ name: 'Zorblax Hyperwagon' });
  assert.equal(run(car, w, () => ({ option: 1, sure: true })).verdict, 'want');
  assert.equal(run(car, w, () => ({ option: 1, sure: false })).verdict, 'unsure');
  const no = run(car, w, () => ({ option: 0, sure: true })); assert.equal(no.verdict, 'no'); assert.equal(no.other.id, 'W1');
});
test('the wanted option is told apart from the owned ones', () => {
  const w = [rel('McLaren F1')], car = card({ name: 'McLaren F1', colour: 'Orange' });
  const r = run(car, w, (c, x) => { assert.equal(x.list.length, 1); return { option: c.list.length + 1, sure: true }; });
  assert.equal(r.verdict, 'want'); assert.equal(r.want.id, 'W1');
});
test('owned and still on the list for another: wanted', () => {
  const m = mine.find((x) => x.toy && x.num), w = [rel(m.name, { toy: m.toy, year: m.year })];
  assert.equal(run(card(m, { toy_number: m.toy }), w).verdict, 'want');
  assert.equal(run(card(m, { toy_number: m.toy }), []).verdict, 'yes');
});
