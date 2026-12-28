// What a page shows before the app starts: its cars as plain links and words. This is what search engines read.
// The app replaces it once it has loaded. Notes are never included.
import { make, model, MAKES } from '../public/groups.js';
import { under, carPath, makePath, listPath, listTitle, plain } from '../public/paths.js';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`);
const MOST = 1000; // cars on one page, so a huge collection stays quick
const HUNT = { th: 'Treasure Hunt', sth: 'Super Treasure Hunt' };
const OWN = /^TC\d{3}$/; // these have a photo in public/cars
const ref = (c) => [c.year, c.num ? `card ${c.num}/${c.total}` : '', c.series, c.colour].filter(Boolean).join(', ');
const row = (c, href) => `<li>${href ? `<a href="${esc(href)}">${esc(c.name)}</a>` : `<b>${esc(c.name)}</b>`} <span>${esc(ref(c))}</span></li>`;
const wrap = (h, p, rest) => `<div class="listing"><div class="head"><h2>${esc(h)}</h2><p>${esc(p)}</p></div>${rest}</div>`;
const byName = (a, b) => a.name.localeCompare(b.name);
const count = (l) => l.reduce((t, c) => t + c.qty, 0);
const links = (l) => (l.length ? `<p class="crumbs">${l.map(([href, t]) => `<a href="${esc(href)}">${esc(t)}</a>`).join(' ')}</p>` : '');
export const put = (html, body) => html.replace(/(<main id="main">)[\s\S]*?(?=<\/main>)/, (_, a) => a + body);

export function listing({ cars, hit, base, whose }) {
  const have = cars.filter((c) => c.qty > 0), at = (p) => under(base, p), to = (c) => at(carPath(c, cars)), c = hit.car;
  if (c) {
    const mk = make(c), md = model(c), like = have.filter((x) => x.id !== c.id && make(x) === mk && model(x) === md).sort(byName).slice(0, 60);
    const facts = [['Year', c.year], ['Card number', c.num ? `${c.num}/${c.total}` : ''], ['Series', [c.series, c.series_no].filter(Boolean).join(' ')], ['Colour', c.colour || c.wiki_colour], ['Type', c.type], ['Hunt', HUNT[c.hunt]], ['Toy number', c.toy], ['Designer', c.designer], ['Wheels', c.wheels], ['Decoration', c.decoration], ['Base', c.base], ['Windows', c.windows], ['Interior', c.interior], ['Made in', c.country]].filter(([, v]) => v);
    return wrap(c.name, `${c.qty ? 'In' : 'Once in'} ${whose}'s collection`, links([[at('/'), 'All cars'], [at(makePath(mk)), mk], ...(plain(md) === plain(mk) ? [] : [[at(listPath(mk, md)), md]])])
      + (OWN.test(c.id) ? `<img src="/cars/${c.id}.webp" alt="${esc([c.name, c.colour].filter(Boolean).join(', '))}">` : '')
      + `<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${like.length ? `<h3>More like this</h3><ul>${like.map((x) => row(x, to(x))).join('')}</ul>` : ''}`);
  }
  const l = have.filter((x) => (!hit.make || make(x) === hit.make) && (!hit.model || model(x) === hit.model)).sort(byName), n = count(l);
  const more = !hit.make ? MAKES.map((m) => [at(makePath(m)), m, count(have.filter((x) => make(x) === m))]).filter((x) => x[2]).map(([p, m, k]) => [p, `${m} (${k})`])
    : [[at('/'), 'All cars'], ...(hit.model ? [[at(makePath(hit.make)), hit.make]] : [...new Set(l.map(model))].sort().map((m) => [at(listPath(hit.make, m)), m]))];
  return wrap(hit.make ? listTitle(n, hit.make, hit.model) : `${whose}'s Hot Wheels collection`, hit.make ? `In ${whose}'s collection` : listTitle(n), links(more) + `<ul>${l.slice(0, MOST).map((x) => row(x, to(x))).join('')}</ul>`);
}
export const wantsListing = (wants, whose) => wrap(`${whose}'s want list`, wants.length ? 'Buying a gift? Any of these is a good choice.' : 'Nothing on the list yet.', `<ul>${wants.map((w) => row(w)).join('')}</ul>`);

// Every public address: the main pages, Malcolm's makes, models, cars and 3D pages, and the front page of each public collection
export function addresses(cars, threeD, others) {
  const have = cars.filter((c) => c.qty > 0);
  return [...new Set(['/', '/wants', '/gift', '/collectors', '/join', '/privacy', ...have.flatMap((c) => [makePath(make(c)), listPath(make(c), model(c)), carPath(c, cars)]), ...threeD.map((s) => `/3d/${s}`), ...others.map((u) => `/u/${u}`)])];
}
export const sitemap = (list) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map((p) => `<url><loc>https://tinycarcollection.malgordon.com${esc(p)}</loc></url>`).join('\n')}\n</urlset>\n`;
