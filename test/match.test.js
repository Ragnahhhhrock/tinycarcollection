import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { match } from '../src/match.js';
const cat = JSON.parse(fs.readFileSync('data/catalogue.json')), mine = JSON.parse(fs.readFileSync('data/collection.json'));
const main = mine.filter((m) => m.num);
const card = (m, o = {}) => ({ name: m.name, collector_number: `${m.num}/${m.total}`, series: m.series, series_number: m.series_no, toy_number: '', year: 0, ...o });

test('full card finds the right release for every car in the collection', () => {
  const miss = main.filter((m) => !match(cat, card(m)).groups[0]?.options.some((o) => o.toy === m.toy && o.year === m.year));
  assert.deepEqual(miss.map((m) => `${m.year} ${m.name}`), []);
});
test('stacked card (name and series strip only) usually finds it, and is top 5 otherwise', () => {
  let top = 0, five = 0;
  for (const m of main) {
    const r = match(cat, card(m, { collector_number: '', series_number: '' }));
    const i = r.groups.findIndex((g) => g.options.some((o) => o.toy === m.toy && o.year === m.year));
    top += i === 0; five += i >= 0;
  }
  console.log(`stacked: top match ${top}/${main.length}, in top five ${five}/${main.length}`);
  assert.ok(five / main.length > 0.97);
});
test('one misread digit does not produce a confident wrong answer', () => {
  const r = match(cat, { name: "'67 Camaro", collector_number: '58/250', series: 'HW Dream Garage', series_number: '3/5', year: 0 });
  assert.equal(r.groups[0].options[0].toy, 'JJJ26');
});
test('unknown car returns no confident match', () => assert.equal(match(cat, { name: 'Zorblax Hyperwagon', collector_number: '', series: '', year: 0 }).strong, false));
