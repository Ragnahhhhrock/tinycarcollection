// Matches what was read off a card to releases in the wiki catalogue.
// Row: [year, toy, number, name, variant, series, seriesNo, image, page, hunt, exclusive]
export const IMG = 'https://static.wikia.nocookie.net/hotwheels/images/';

const words = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’'"().,:/-]/g, ' ').split(/\s+/).filter(Boolean);

export function nameScore(a, b) {
  const x = new Set(words(a)), y = new Set(words(b));
  if (!x.size || !y.size) return 0;
  let hit = 0;
  for (const w of x) if (y.has(w)) hit++;
  if (words(a).join('') === words(b).join('')) return 1;
  return (2 * hit) / (x.size + y.size);
}

const first = (s) => { const m = /(\d+)\s*\/\s*(\d+)/.exec(s || ''); return m ? [+m[1], +m[2]] : [0, 0]; };

export function toRelease(r) {
  return {
    year: r[0], toy: r[1], num: r[2], total: r[2] ? (r[0] === 2017 || r[0] === 2018 ? 365 : 250) : 0,
    name: r[3], variant: r[4], series: r[5], series_no: r[6], image: r[7] ? IMG + r[7] : '', page: r[8], hunt: r[9], exclusive: r[10],
  };
}

export function match(cat, car) {
  const [num, total] = first(car.collector_number);
  const toy = (car.toy_number || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const groups = new Map();
  for (const r of cat) {
    const n = nameScore(car.name, r[3]);
    const byToy = toy.length === 5 && r[1] === toy;
    if (n < 0.45 && !byToy) continue;
    let s = n * 50;
    if (byToy) s += 60;
    if (num && r[2]) s += num === r[2] ? 35 : -20;
    if (total && r[2]) s += (r[0] === 2017 || r[0] === 2018) === (total === 365) ? 5 : -25;
    if (car.series) s += nameScore(car.series.replace(/^hw\b/i, ''), r[5].replace(/^hw\b/i, '')) * 14;
    if (car.series_number && r[6]) s += first(car.series_number).join() === first(r[6]).join() ? 12 : -8;
    if (car.year) s += car.year === r[0] ? 18 : -18;
    const key = `${r[0]}|${r[2]}|${words(r[3]).join('')}`;
    const g = groups.get(key) || { score: -99, options: [] };
    g.score = Math.max(g.score, s);
    g.options.push(toRelease(r));
    groups.set(key, g);
  }
  // Equal scores: newest release first, since scans are mostly new purchases
  const out = [...groups.values()].sort((a, b) => b.score - a.score || b.options[0].year - a.options[0].year).slice(0, 5);
  const [a, b] = out;
  const strong = !!a && a.score >= 75 && (!b || a.score - b.score >= 10);
  // Super Treasure Hunts and store exclusives go last: they are the rarer versions
  for (const g of out) g.options.sort((x, y) => (x.hunt === 'sth') - (y.hunt === 'sth') || !!x.exclusive - !!y.exclusive);
  return { strong, groups: out };
}
