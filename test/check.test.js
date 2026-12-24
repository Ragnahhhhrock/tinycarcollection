import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { candidates, verdict } from '../src/check.js';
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
