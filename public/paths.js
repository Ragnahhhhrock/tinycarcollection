// Every page address: /porsche, /porsche/911, /porsche/911/porsche-911-gt3-rs-turquoise. Used by the app and the worker.
import { make, model, MAKES } from './groups.js';
export const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d)\.(\d)/g, '$1-$2').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SHORT = { 'Film and fantasy': 'film', 'Hot Wheels originals and packs': 'originals' };
export const makePath = (m) => '/' + (SHORT[m] || plain(m));
export const listPath = (m, d) => (m ? makePath(m) + (d ? '/' + plain(d) : '') : '/');
// The same address inside someone's collection, such as /u/sam/porsche. Malcolm's has no prefix.
export const under = (home, p) => (home && p === '/' ? home : home + p);
const base = (c) => `${listPath(make(c), model(c))}/${plain(`${c.name} ${c.colour || c.wiki_colour || ''}`)}`;
const older = (a, b) => (a.added_at || '').localeCompare(b.added_at || '') || a.id.localeCompare(b.id);
// The first car with a given name and colour gets the plain address. Later ones have their id on the end.
export function carPath(c, all) {
  const p = base(c);
  return all.some((x) => x.id !== c.id && x.name === c.name && base(x) === p && older(x, c) < 0) ? `${p}-${c.id.toLowerCase()}` : p;
}
// What an address points to: a car, a make or a model. null if it isn't one of ours.
export function find(path, cars) {
  const [mk, md, title, more] = path.toLowerCase().split('/').filter(Boolean);
  const m = mk && MAKES.find((x) => makePath(x) === '/' + mk);
  if (!m || more) return null;
  const mine = cars.filter((c) => make(c) === m);
  if (!md) return mine.length ? { make: m, model: '' } : null;
  const same = mine.filter((c) => plain(model(c)) === md);
  if (!same.length) return null;
  const car = title && same.find((c) => carPath(c, cars) === `/${mk}/${md}/${title}`);
  return { make: m, model: model(same[0]), ...(car ? { car } : title ? { missing: true } : {}) };
}
// Words for page titles, link previews and posts
export const carTitle = (c) => [c.name, c.colour].filter(Boolean).join(', ');
export const listTitle = (n, m, d) => (m ? `${n} ${[SHORT[m] ? '' : m, d && plain(d) !== plain(m) ? d : ''].filter(Boolean).join(' ') || m} ${n === 1 ? 'car' : 'cars'}` : `${n} cars`);
