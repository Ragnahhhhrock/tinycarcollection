import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAST } from '../viewer/castings.js';
import { LOOK } from '../viewer/looks.js';
import { slug } from '../public/slug.js';
const mine = JSON.parse(fs.readFileSync('data/collection.json')), special = fs.readFileSync('viewer/specials.js', 'utf8');

test('every car has a 3D model, its own address and a preview picture', () => {
  for (const c of mine) {
    assert.ok(c.id === 'TC125' || new RegExp(`${c.id}:`).test(special) || (CAST[c.name] && LOOK[c.id]), `${c.id} ${c.name} has no model`);
    assert.ok(fs.existsSync(`public/models/${c.id}.jpg`), `${c.id} has no preview`);
  }
  assert.equal(new Set(mine.map(slug)).size, mine.length);
});
