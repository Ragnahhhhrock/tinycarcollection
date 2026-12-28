import { VIEWS, totals, family, make, model, popularMakes, popularModels, day } from '/groups.js';
import { shrink } from '/photo.js';
import { slug, has3d, modelOf } from '/slug.js';
import { find, under, carPath, listPath, carTitle, listTitle } from '/paths.js';
import { shareRow } from '/share.js';
import { howStrip } from '/howto.js';
const $ = (s, r = document) => r.querySelector(s);
const main = $('#main'), sheet = $('#sheet');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } } };
const CAR = '<svg viewBox="0 0 64 28" aria-hidden="true"><path d="M3 20v-6l9-3 9-7h18l10 7 11 3v6h-5M17 20h29M8 20H3"/><circle cx="12.5" cy="20" r="4.5"/><circle cx="50.5" cy="20" r="4.5"/></svg>';
// Whose collection this is: /u/<username>, or Malcolm's everywhere else
const USER = /^\/u\/([a-z0-9-]+)/.exec(location.pathname)?.[1] || 'malcolm', BASE = USER === 'malcolm' ? '' : `/u/${USER}`, SAVED = `tcc-cars${BASE}`;
let who = { username: USER, name: USER === 'malcolm' ? 'Malcolm' : USER, base: BASE }, me = null, scans = 5;
let cars = [], wants = [], view = 'cars', offline = false, owner = false;
let q = '', filter = 'all', sort = 'bought', group = null, mk = '', md = '', pruning = false, tview = 'category', scanDay = '', shots = [], found = null, stopModel = null, strip = null;

const MSG = {
  signin: "You've been signed out. Sign in again to make changes.", no_collection: 'This collection is private, or has been removed.', full: 'Your collection is full.', wants_full: 'Your want list is full.',
  scan_limit: "That's all your scans for today. You can still look cars up by name.", scan_full: 'Scanning has reached its limit for today. You can still look cars up by name.',
  api_key: "Scanning isn't working right now. You can still look cars up by name.", credit: "Scanning isn't working right now. You can still look cars up by name.", busy: 'Claude is busy. Try again in a moment.', slow_down: 'Too many tries. Wait a minute, then try again.', bad_photo: "That photo couldn't be read. Try another.",
  offline: "You're offline. Try again when you have signal.", upstream: "The scan didn't finish. Try again.", server: "Something went wrong. Nothing was changed. Try again.",
};
async function api(path, method = 'GET', body) {
  let r;
  try { r = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
  catch { throw new Error('offline'); }
  const j = await r.json().catch(() => ({ error: 'server' }));
  if (!r.ok) throw new Error(j.error || 'server');
  return j;
}
const own = () => cars.filter((c) => c.qty > 0);
const many = (n) => `${n} ${n === 1 ? 'car' : 'cars'}`;
const sum = (l) => l.reduce((n, c) => n + c.qty, 0);
const when = (c) => (c.bought ? `${c.bought_by ? 'Owned by' : 'Bought'} ${day(c.bought)}` : '');
const keep = () => store.set(SAVED, JSON.stringify({ cars, wants, owner, who, me }));
const site = () => `${who.name}'s Tiny Car Collection`;
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const say = (e) => MSG[e.message] || MSG.server;
const toastEl = $('#toast');
let tt; function toast(m, undo) { const t = toastEl; t.textContent = m; if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { t.classList.remove('on'); undo(); }; t.append(b); }
  if (sheet.open) sheet.append(t); else document.body.append(t); /* an open sheet covers everything outside it */ t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), undo ? 7000 : 3200); }

const thumb = (u, w = 320) => (u ? `${u}/revision/latest/scale-to-width-down/${w}` : '');
const pic = (c, w, extra = '') => `<div class="pic">${CAR}${c.image ? `<img loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(thumb(c.image, w))}">` : ''}${extra}</div>`;
document.addEventListener('error', (e) => { if (e.target.tagName !== 'IMG') return; if (e.target.closest('.pic')) e.target.remove(); else e.target.closest('.own')?.remove(); }, true);
// The starting 208 cars each have a photo in public/cars, cropped to that car. Later scans keep theirs in the database.
const OWN = /^TC\d{3}$/;
const ref = (c) => [c.year || '', c.num ? `${c.num}/${c.total}` : '', c.series].filter(Boolean).join(' · ');
const WORD = { Premium: 'PREM', 'Super Rig': 'RIG', '5-Pack': '5PK', 'Multi-pack': 'PACK', 'Silver Series': 'SILV', Loose: 'LOOSE' };
const plate = (c, big = '') => `<span class="plate ${big}"><small>${c.year || 'Year ?'}</small>${c.num ? `<b>${String(c.num).padStart(3, '0')}</b>` : `<b class="word">${WORD[c.type] || (c.name && c.id ? 'SPCL' : '???')}</b>`}</span>`;
const HUNT = { th: 'Treasure Hunt', sth: 'Super Treasure Hunt' };

async function load() {
  try { const r = await api('/items?of=' + USER); cars = r.items; wants = r.wants || []; ({ owner, who, me, scans } = r); offline = false; keep(); }
  catch (e) {
    let saved = null; try { saved = JSON.parse(store.get(SAVED)); } catch { /* unreadable copy */ }
    if (e.message === 'offline' && saved?.cars) { ({ cars, wants = [], owner, who, me } = saved); offline = true; } else throw e;
  }
  $('#whose').hidden = false;
  $('#whose').innerHTML = `<b>${owner ? 'Your collection' : `${esc(who.name)}'s collection`}${owner && who.visibility === 'private' ? ' (private)' : ''}</b><span><a href="/collectors">Collectors</a>${owner ? '<a href="/account">Account</a>' : me ? `<a href="${me.base || '/'}">My cars</a>` : '<a href="/join">Start yours</a>'}</span>`;
}
function tally() { $('#sharetop').hidden = !(cars.length + wants.length) || (owner && (who.visibility === 'private' || who.hidden)); $('#tally').textContent = cars.length ? `${many(sum(own()))}${offline ? ' (offline copy)' : ''}` : ''; }

async function change(c, b) { try { Object.assign(c, (await api('/items/' + c.id, 'PATCH', b)).item); keep(); tally(); return true; } catch (e) { toast(say(e)); return false; } }
function refresh() { if (view === 'cars') { const y = scrollY; carsView(); scrollTo(0, y); } if (view === 'totals') totalsView(); if (view === 'wants') wantsView(); }
async function removeOne(c) {
  const was = { qty: c.qty, gone: c.gone, gone_at: c.gone_at };
  if (c.qty < 1 || !(await change(c, { qty: c.qty - 1, gone: c.gone + 1, gone_at: today() }))) return;
  if (sheet.open && !c.qty) sheet.close(); else if (sheet.open) open(c.id);
  refresh(); toast(c.qty ? `Removed one ${c.name}. ${c.qty} left.` : `Removed ${c.name}.`, async () => { if (await change(c, was)) { if (sheet.open) open(c.id); refresh(); } });
}
async function putBack(c) { if (await change(c, { qty: c.qty + 1, gone: c.gone - 1 })) { if (sheet.open) sheet.close(); refresh(); toast(`${c.name} is back in your collection.`); } }

const byName = (a, b) => a.name.replace(/^['\d\s]+/, '').localeCompare(b.name.replace(/^['\d\s]+/, ''));
const SORT = { bought: (a, b) => (b.bought || '').localeCompare(a.bought || '') || b.year - a.year || a.num - b.num, first: (a, b) => (a.bought || '9').localeCompare(b.bought || '9') || a.num - b.num, new: (a, b) => (b.added_at || '').localeCompare(a.added_at || '') || b.year - a.year || a.num - b.num, name: byName, year: (a, b) => b.year - a.year || a.num - b.num, old: (a, b) => a.year - b.year || a.num - b.num };
// Forgiving search: ignores accents and punctuation, treats gray and grey alike, any word order
const plain = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/gray/g, 'grey').replace(/['’‘".,()]/g, '').replace(/[-–]/g, ' ');
const squash = (t) => t.replace(/ /g, '');
function shown(menus = false) {
  const w = menus ? [] : plain(q).split(/\s+/).filter(Boolean);
  return cars.filter((c) => {
    if (filter === 'gone' ? !c.gone : c.qty < 1) return false;
    if (group && !group.test(c)) return false;
    if (!menus && ((mk && make(c) !== mk) || (md && model(c) !== md))) return false;
    if (filter === 'check' && !c.check_note) return false;
    if (filter === 'more' && c.qty < 2) return false;
    if (filter === 'hunt' && !c.hunt) return false;
    if (/^\d{4}$/.test(filter) && c.year !== +filter) return false;
    if (!w.length) return true;
    const t = plain(`${c.name} ${c.year} ${c.num ? `${String(c.num).padStart(3, '0')} ${c.num}/${c.total}` : ''} ${c.series} ${c.colour} ${c.wiki_colour} ${c.decoration} ${c.type} ${c.toy} ${c.designer} ${HUNT[c.hunt] || ''} ${c.note} ${c.bought} ${day(c.bought)}`);
    return w.every((x) => (/^\d{1,3}$/.test(x) ? new RegExp(`(^|[^0-9])0*${+x}([^0-9]|$)`).test(t) || squash(plain(c.name)).includes(x) : t.includes(x) || squash(t).includes(x)));
  }).sort(SORT[sort]);
}
function list() {
  const l = shown();
  const gone = filter === 'gone';
  $('#grid').innerHTML = l.map((c) => {
    const act = !owner ? '' : gone ? `<button class="act back" data-back="${esc(c.id)}" aria-label="Put back ${esc(c.name)}">Put back</button>` : pruning ? `<button class="act" data-gone="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">Remove${c.qty > 1 ? `<small>1 of ${c.qty}</small>` : ''}</button>` : '';
    return `<div class="line">${act}<button class="car ${act ? 'has' : ''}" data-id="${esc(c.id)}">${act ? '' : plate(c)}<span><h3>${esc(c.name)}</h3><p>${esc([act && c.num ? `${c.year} ${String(c.num).padStart(3, '0')}` : '', c.colour || c.series].filter(Boolean).join(', '))}</p><p>${gone ? `Removed ${day(c.gone_at)}` : when(c)}</p>${c.hunt ? `<span class="tag hunt">${HUNT[c.hunt]}</span> ` : ''}${c.check_note && !gone ? '<span class="tag">Check this one</span>' : ''}</span>${pic(c, 320, !gone && c.qty > 1 ? `<b>${c.qty} of these</b>` : '')}</button></div>`;
  }).join('') || `<p class="empty">${cars.length ? (q ? 'No car matching that.' : 'No cars here.') : 'No cars yet. Tap Scan a car to add your first.'}</p>`;
  const n = l.reduce((t, c) => t + (gone ? c.gone : c.qty), 0); $('#count').textContent = `${n} ${n === 1 ? 'car' : 'cars'}`;
}
// Tap menus for makes and models. The counts follow whichever tab is open.
function menus() {
  if (filter === 'gone') { mk = md = ''; return ''; }
  const pool = shown(true); if (!mk && !md && !popularMakes(pool).length && !popularModels(pool).length) return '';
  const keepOn = (key, l, on) => (on && !l.some((x) => x.name === on) ? [{ name: on, n: sum(pool.filter((c) => (key === 'make' ? make(c) : model(c)) === on)) }, ...l] : l);
  const row = (key, all, l, on) => `<div class="menu" data-menu="${key}" role="group" aria-label="${all}"><button data-pick="" aria-pressed="${!on}">${all}</button>${keepOn(key, l, on).map((x) => `<button data-pick="${esc(x.name)}" aria-pressed="${x.name === on}">${esc(x.name)} <b>${x.n}</b></button>`).join('')}</div>`;
  return `<div class="menus">${row('make', 'All makes', popularMakes(pool), mk)}${row('model', mk ? `All ${esc(mk)}` : 'All models', popularModels(pool, mk), md)}</div>`;
}
function pickMenu(e) {
  const b = e.target.closest('button'); if (!b) return;
  const key = b.closest('.menu').dataset.menu, v = b.dataset.pick, x = [...main.querySelectorAll('.menu')].map((m) => m.scrollLeft), y = scrollY;
  if (key === 'make') { mk = mk === v ? '' : v; md = ''; x[1] = 0; } else md = md === v ? '' : v;
  carsView(); sync(); main.querySelectorAll('.menu').forEach((m, i) => { m.scrollLeft = x[i]; }); scrollTo(0, y);
  [...main.querySelectorAll(`[data-menu=${key}] button`)].find((n) => n.dataset.pick === v)?.focus({ preventScroll: true });
}
function carsView() {
  const have = own(), years = [...new Set(have.map((c) => c.year))].filter(Boolean).sort((a, b) => b - a), n = (f) => have.filter(f).length, ng = cars.reduce((t, c) => t + c.gone, 0);
  if (filter === 'gone' && !ng) filter = 'all';
  if (!cars.length) {
    main.innerHTML = owner ? `<div class="panel"><h2>Add your first car</h2><p>Photograph the cards and each one is matched to its exact release. Or look a car up by name.</p><div class="stack"><button class="btn go" id="first">Scan a car</button><button class="btn" id="hand">Look up a car by name</button></div></div>` : `<p class="empty">${esc(who.name)} hasn't added any cars yet.</p>`;
    if (owner) { $('#first').onclick = () => go('scan'); $('#hand').onclick = byHand; }
    return;
  }
  const nc = n((c) => c.check_note), tabs = [['all', 'All'], ...years.slice(0, 2).map((y) => [String(y), y]), ['more', 'Doubles'], ...(nc ? [['check', `To check (${nc})`]] : []), ...(n((c) => c.hunt) ? [['hunt', 'Treasure Hunts']] : []), ...(ng ? [['gone', `Removed (${ng})`]] : []), ...years.slice(2).map((y) => [String(y), y])];
  main.innerHTML = `${owner ? '' : '<i id="how"></i>'}<div class="find"><form role="search"><label class="box"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg><input type="search" id="q" enterkeyhint="search" placeholder="Number, name or colour" aria-label="Search your cars" value="${esc(q)}"></label></form>
  <div class="tabs">${tabs.map(([k, t]) => `<button data-f="${k}" aria-pressed="${k === filter}">${t}</button>`).join('')}</div></div>
  ${menus()}
  ${group ? `<div class="only"><span>Showing <strong>${esc(group.label)}</strong></span><button id="ungroup">Show all</button></div>` : q || mk || md || filter !== 'all' ? '' : `<div class="count"><button data-total class="grand"><b>${sum(have)}</b><span>${sum(have) === 1 ? 'car' : 'cars'} in total</span></button>${totals(have, 'category').map((g) => `<button data-fam="${esc(g.name)}"><b>${g.n}</b><span>${esc(g.name)}</span></button>`).join('')}</div>`}
  <div class="sorter"><span id="count" role="status"></span><select id="sort" aria-label="Sort by"><option value="bought">Latest bought</option><option value="first">First bought</option><option value="name">Name</option><option value="year">Latest release</option><option value="old">Oldest release</option><option value="new">Just added</option></select>${filter === 'gone' || !owner ? '' : `<button id="prune" class="${pruning ? 'on' : ''}">${pruning ? 'Done' : 'Remove cars'}</button>`}</div>
  <div class="list" id="grid"></div>
  <div class="empty credit">Pictures and release details: <a href="https://hotwheels.fandom.com" target="_blank" rel="noopener">Hot Wheels Wiki</a> contributors. A personal project, not connected with Mattel.${owner && !BASE ? '' : `<a class="btn donate" target="_blank" rel="noopener" href="https://donate.stripe.com/28E28jdyxc0lfZC0UcaAw0v">Buy ${BASE ? 'Malcolm' : 'me'} a Hot Wheels, $5</a>`}<button class="btn quiet" id="csv">Download as CSV</button>${me ? '' : '<a class="btn quiet" href="/signin">Sign in</a>'}<a class="btn quiet" href="/privacy">Privacy</a>${BASE ? '' : `<p><a href="https://30products30days.com/?ref=badge" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:6px 20px 6px 8px;background:#FFD21F;color:#0F1B3D;border:3px solid #0F1B3D;border-radius:999px;box-shadow:4px 4px 0 0 #0F1B3D;font:700 15px/1.2 'DM Sans',Arial,sans-serif;text-decoration:none"><img src="https://30products30days.com/brand/logos/launch-badge.svg" alt="" width="32" height="32" style="display:block"><span>Part of 30 Products 30 Days</span></a></p>`}</div>`;
  if ($('#how')) $('#how').replaceWith(strip ??= howStrip({ name: who.name, base: BASE, wants: wants.length }));
  $('#sort').value = sort; list();
  $('#q').oninput = (e) => { q = e.target.value; list(); };
  $('#sort').onchange = (e) => { sort = e.target.value; list(); };
  $('.find form').onsubmit = (e) => { e.preventDefault(); $('#q').blur(); };
  $('.tabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.f; group = null; const x = $('.tabs').scrollLeft; carsView(); $('.tabs').scrollLeft = x; };
  if ($('.menus')) $('.menus').onclick = pickMenu;
  $('#grid').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const id = b.dataset.gone || b.dataset.back || b.dataset.id, c = cars.find((x) => x.id === id);
    if (b.dataset.id) return open(id);
    b.disabled = true; (b.dataset.gone ? removeOne(c) : putBack(c)).finally(() => { b.disabled = false; });
  };
  if ($('#prune')) $('#prune').onclick = () => { pruning = !pruning; carsView(); };
  if ($('#ungroup')) $('#ungroup').onclick = () => { group = null; carsView(); };
  if ($('.count')) $('.count').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if ('total' in b.dataset) return go('totals'); const f = b.dataset.fam; group = { label: f, test: (c) => family(c) === f }; carsView(); };
  $('#csv').onclick = csv;
}
function totalsView() {
  const have = own(), g = totals(have, tview), all = sum(have), yr = String(new Date().getFullYear()), box = (n, t) => `<div><b>${n}</b><span>${t}</span></div>`;
  main.innerHTML = `<section class="grandtotal"><b>${all}</b><p>${all === 1 ? 'car' : 'cars'} in ${owner ? 'your' : `${esc(who.name)}'s`} collection</p></section>
  <div class="facts">${box(have.length, 'different releases')}${box(all - have.length, 'spares of the same car')}${box(sum(have.filter((c) => c.bought?.startsWith(yr) && !c.bought_by)), `bought in ${yr}`)}</div>
  <div class="by" role="group" aria-label="Count by">${Object.entries(VIEWS).map(([k, v]) => `<button data-v="${k}" aria-pressed="${k === tview}">${v.label}</button>`).join('')}</div>
  ${g.map((x, i) => `<section class="group"><button class="sub" data-g="${i}"><h2>${esc(x.name)}</h2><b>${x.n}</b></button><div class="tiles">${x.parts.map((p, k) => `<button data-g="${i}" data-p="${k}"><b>${p.n}</b><span>${esc(p.name)}</span></button>`).join('')}</div></section>`).join('')}
  <section class="grandtotal end"><p>Grand total</p><b>${g.reduce((n, x) => n + x.n, 0)}</b></section>
  <p class="empty credit">Tap any number to see those cars. A boxed set or a truck with its car counts as one.</p>`;
  $('.by').onclick = (e) => { const b = e.target.closest('button'); if (b) { tview = b.dataset.v; const y = scrollY; totalsView(); scrollTo(0, y); } };
  main.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => {
    const v = VIEWS[tview], x = g[+b.dataset.g], p = x.parts[b.dataset.p];
    group = { label: p ? (tview === 'make' ? p.name : `${p.name}, ${x.name}`) : x.name, test: (c) => v.big(c) === x.name && (!p || v.small(c) === p.name) };
    filter = 'all'; q = mk = md = ''; go('cars');
  }; });
}
function csv() {
  const f = ['name', 'year', 'num', 'total', 'series', 'series_no', 'colour', 'toy', 'type', 'qty', 'bought', 'bought_by', 'gone', 'gone_at', 'hunt', 'designer', 'wheels', 'note', 'added_at'];
  const cell = (v) => { v = String(v ?? ''); if (/^[=+@-]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [f, ...cars.map((c) => f.map((k) => c[k]))].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = 'tiny-car-collection.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
}

function openSheet(html) { if (sheet.contains(toastEl)) document.body.append(toastEl); sheet.innerHTML = `<div class="sheet"><button class="close" aria-label="Close">×</button>${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; $('.close', sheet).onclick = () => sheet.close(); }
sheet.addEventListener('close', () => { document.body.append(toastEl); openId = ''; if (history.state?.car) { skip = true; history.back(); } else sync(); });

/* ---------- addresses and sharing ---------- */
// The address bar follows what's on screen, so it can always be copied. Opening a car adds a step, so Back closes it.
let openId = '', skip = false;
const carOf = (id) => cars.find((c) => c.id === id);
const makeOf = () => mk || (md ? make(cars.find((c) => model(c) === md) || {}) : '');
const listed = () => own().filter((c) => (!mk || make(c) === mk) && (!md || model(c) === md));
function here() { const c = sheet.open && carOf(openId); if (!c && view === 'wants') return BASE + '/wants'; return under(BASE, c ? carPath(c, cars) : view === 'cars' ? listPath(makeOf(), md) : '/'); }
function sync(push = false) {
  const p = here(), c = sheet.open && carOf(openId);
  document.title = c ? `${carTitle(c)} | Tiny Car Collection` : view === 'cars' && (mk || md) ? `${[mk, md].filter(Boolean).join(' ')} | Tiny Car Collection` : view === 'wants' ? `${who.name}'s want list` : site();
  if (push) history.pushState({ car: true }, '', p); else if (p !== location.pathname) history.replaceState(history.state?.car && c ? { car: true } : null, '', p);
}
function route() {
  const hit = find(location.pathname.slice(BASE.length), cars), car = hit?.car;
  if (!car) { mk = hit?.make || ''; md = hit?.model || ''; group = null; filter = 'all'; q = ''; }
  if (sheet.open && !car) { openId = ''; sheet.close(); }
  if (location.pathname === BASE + '/wants') return go('wants');
  if (car) openId = car.id;
  const path = location.pathname, state = history.state;
  go('cars'); if (car) { history.replaceState(state, '', path); open(car.id, false); }
}
addEventListener('popstate', () => { if (skip) { skip = false; return sync(); } if (cars.length + wants.length) route(); });
const shareCar = (c) => ({ url: location.origin + under(BASE, carPath(c, cars)), text: `${carTitle(c)}, in ${site()}`, image: `${location.origin}${has3d(c) ? `/models/${modelOf(c)}.jpg` : '/og-image.png'}` });
function shareList() {
  if (view === 'wants') return { url: `${location.origin}${BASE}/wants`, text: `${who.name}'s want list: ${many(wants.length)}`, image: `${location.origin}/og-image.png` };
  const m = view === 'cars' ? makeOf() : '', d = view === 'cars' ? md : '', l = m ? listed() : own(), face = m && [...l].sort(SORT.bought).find(has3d);
  return { url: location.origin + under(BASE, listPath(m, d)), text: `${m ? `${listTitle(sum(l), m, d)} in ` : ''}${site()}${m ? '' : `: ${sum(l)} ${sum(l) === 1 ? 'car' : 'cars'}`}`, image: `${location.origin}${face ? `/models/${modelOf(face)}.jpg` : '/og-image.png'}` };
}
function shareSheet(s) { openSheet(`<div class="body"><h2>Share</h2><p class="what">${esc(s.text)}<br><span>${esc(s.url.replace('https://', ''))}</span></p>${shareRow(s)}</div>`); }
$('#sharetop').onclick = () => shareSheet(shareList());
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

function open(id, step = true) {
  const c = cars.find((x) => x.id === id); if (!c) return;
  const again = sheet.open && openId === id; openId = id;
  const rows = [[c.bought_by ? 'Owned by' : 'Bought', day(c.bought)], ['Removed', c.gone ? `${c.gone}, ${day(c.gone_at)}` : ''], ['Card number', c.num ? `${c.num}/${c.total}` : ''], ['Series', [c.series, c.series_no].filter(Boolean).join(', ')], ['Colour', c.wiki_colour || c.colour], ['Decoration', c.decoration], ['Wheels', c.wheels], ['Windows', c.windows], ['Interior', c.interior], ['Base', c.base], ['Designer', c.designer], ['First released in', c.debut], ['Casting made', c.produced], ['Made in', c.country], ['Release code', c.toy], ['Exclusive to', c.exclusive]].filter((r) => r[1]);
  openSheet(`${pic(c, 640)}<div class="body"><div class="id">${plate(c, 'big')}<div><h2>${esc(c.name)}</h2><p>${esc([c.colour, c.type !== 'Mainline' ? c.type : ''].filter(Boolean).join(', '))}</p>${c.hunt ? `<span class="tag hunt">${HUNT[c.hunt]}</span>` : ''}</div></div>
  ${OWN.test(c.id) ? `<figure class="own"><img alt="Malcolm's photo of ${esc(c.name)}" src="/cars/${c.id}.webp"><figcaption class="credit">Malcolm's photo</figcaption></figure>` : ''}
  ${c.check_note ? `<div class="ask">${esc(c.check_note)}${owner ? '<br><button id="ok">It\'s right</button>' : ''}</div>` : ''}
  ${!owner ? (c.qty > 1 ? `<p><b>${c.qty}</b> in the collection</p>` : '') : c.qty ? `<div class="qty"><button aria-label="Remove one" id="less">−</button><output>${c.qty}</output><button aria-label="One more" id="plus">+</button><span>in the collection</span></div>
  <div class="two"><button class="btn bad" id="del">${c.qty > 1 ? 'Remove one' : 'Remove from collection'}</button><button class="btn" id="edit">Edit details</button></div>` : `<div class="stack"><button class="btn go" id="back">Put back in collection</button><button class="btn quiet bad" id="wipe">Delete for good</button></div>`}
  ${owner && who.visibility === 'private' ? '' : `<h3 class="sharehead">Share this car</h3>${shareRow(shareCar(c))}`}
  <dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl><div id="own"></div>
  ${owner ? `<label>Your note<input id="note" maxlength="300" value="${esc(c.note)}" placeholder="Where you got it, what you paid"></label>` : ''}
  <div class="stack">${has3d(c) ? '<button class="btn go" id="see3d">Explore in 3D</button>' : ''}${c.page ? `<a class="btn" target="_blank" rel="noopener" href="https://hotwheels.fandom.com/wiki/${esc(c.page)}">Open wiki page</a>` : ''}</div>
  ${c.image ? '<p class="credit" style="margin-top:12px">Picture and details: Hot Wheels Wiki contributors.</p>' : ''}</div>`);
  sync(step && !again);
  if ($('#see3d')) $('#see3d').onclick = () => { modelId = c.id; openId = ''; go('model'); sheet.close(); };
  const on = (sel, fn) => { const e = $(sel, sheet); if (e) e.onclick = fn; };
  on('#less', () => removeOne(c)); on('#del', () => removeOne(c)); on('#back', () => putBack(c));
  on('#plus', async () => { if (await change(c, { qty: c.qty + 1 })) { open(c.id); refresh(); } });
  on('#edit', () => form(c, async (v) => { if (await change(c, v)) { open(c.id); refresh(); toast('Saved'); } }));
  on('#ok', async () => { if (await change(c, { check_note: '' })) { open(c.id); refresh(); } });
  let sure = false;
  on('#wipe', async () => {
    if (!sure) { sure = true; $('#wipe').textContent = 'Tap again to delete. This can\'t be undone.'; return; }
    try { await api('/items/' + c.id, 'DELETE'); cars = cars.filter((x) => x !== c); keep(); sheet.close(); tally(); refresh(); toast('Deleted'); } catch (x) { toast(say(x)); }
  });
  if (!owner) return;
  $('#note').onchange = async (e) => { if (await change(c, { note: e.target.value })) toast('Note saved'); };
  if (c.has_scan) api('/scans/' + c.id).then((r) => { const o = $('#own'); if (o) o.innerHTML = `<p class="credit">Your photo</p><img alt="Your photo of this car" style="width:100%;border-radius:10px;margin-bottom:14px" src="data:image/jpeg;base64,${r.jpeg}">`; }).catch(() => {});
}
function form(c, done) {
  const f = (k, t, a = '') => `<label>${t}<input name="${k}" value="${esc(c[k] || '')}" ${a}></label>`;
  const types = ['Mainline', 'Premium', '5-Pack', 'Multi-pack', 'Super Rig', 'Silver Series', 'Themed', 'Loose'];
  openSheet(`<form class="body stack"><h2>${c.id ? 'Edit details' : 'Add by hand'}</h2>${c.id ? '<button type="button" class="btn" id="swap">Wrong car? Pick another release</button>' : ''}${f('name', 'Name', 'required maxlength="120"')}<div class="two"><label>Date bought<input type="date" name="bought" value="${esc(c.bought ?? today())}" max="${today()}"></label>${c.id ? `<label>How many<input name="qty" type="number" min="1" max="99" required value="${c.qty}"></label>` : ''}${f('num', 'Card number', 'inputmode="numeric" pattern="[0-9]*"')}${f('total', 'Out of', 'inputmode="numeric" pattern="[0-9]*"')}${f('year', 'Release year', 'inputmode="numeric" pattern="[0-9]*"')}${f('series_no', 'Series number')}</div>${f('series', 'Series')}${f('colour', 'Colour')}<div class="two"><label>Type<select name="type">${types.map((t) => `<option ${t === (c.type || 'Mainline') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${f('toy', 'Release code')}</div><button class="btn go">Save</button></form>`);
  if ($('#swap')) $('#swap').onclick = () => lookup(c.name, async (r) => {
    // A different release: take its details and clear the old wiki ones
    const v = { ...Object.fromEntries(['wiki_colour', 'designer', 'debut', 'produced', 'wheels', 'decoration', 'base', 'windows', 'interior', 'country', 'check_note'].map((k) => [k, ''])) };
    for (const k of ['name', 'year', 'num', 'total', 'series', 'series_no', 'toy', 'image', 'page', 'variant', 'hunt', 'exclusive']) v[k] = r[k] ?? '';
    if (await change(c, v)) { open(c.id); refresh(); toast(`Changed to ${c.name}`); }
  });
  $('form', sheet).onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); for (const k of ['num', 'total', 'year']) v[k] = +v[k] || 0; if (v.bought !== c.bought) v.bought_by = 0; done(v); };
}

/* ---------- scan ---------- */
// The day a photo was taken, from its own data. Falls back to the file's date.
async function takenOn(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (v.getUint16(0) === 0xffd8) for (let p = 2; p < v.byteLength - 12;) {
      const m = v.getUint16(p), len = v.getUint16(p + 2);
      if (m === 0xffe1 && v.getUint32(p + 4) === 0x45786966) {
        const t = p + 10, le = v.getUint16(t) === 0x4949, u16 = (o) => v.getUint16(t + o, le), u32 = (o) => v.getUint32(t + o, le);
        const find = (dir, tag) => { for (let i = 0, n = u16(dir); i < n; i++) if (u16(dir + 2 + i * 12) === tag) return u32(dir + 10 + i * 12); return 0; };
        const sub = find(u32(4), 0x8769), at = sub && find(sub, 0x9003);
        if (at) { const s = Array.from({ length: 10 }, (_, i) => String.fromCharCode(v.getUint8(t + at + i))).join(''); if (/^20\d\d:\d\d:\d\d$/.test(s)) return s.replace(/:/g, '-'); }
      }
      if ((m & 0xff00) !== 0xff00 || m === 0xffda) break;
      p += 2 + len;
    }
  } catch { /* no readable date */ }
  const d = new Date(file.lastModified || Date.now()); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
}
async function addShots(files) {
  for (const f of [...files]) {
    if (shots.length >= 4) { toast('Four photos per scan.'); break; }
    try { shots.push({ day: await takenOn(f), big: await shrink(f, 2400, 0.86), small: await shrink(f, 700, 0.75) }); } catch { toast(MSG.bad_photo); }
  }
  scanView();
}
function scanView() {
  if (!owner) {
    main.innerHTML = me ? `<div class="panel"><h2>Scan a car</h2><p>Cars you scan go into your own collection.</p><div class="stack"><a class="btn go" href="${me.base || '/'}#scan">Go to my collection</a></div></div>`
      : `<div class="panel"><h2>Start your own collection</h2><p>Photograph your cars and each one is matched to its exact release. It's free, and you choose who can see it.</p><div class="stack"><a class="btn go" href="/join">Create an account</a><a class="btn" href="/signin">Sign in</a></div></div>`;
    return;
  }
  if (found) return results();
  main.innerHTML = `<div class="panel"><h2>Scan a car</h2><p>${shots.length ? 'Add another photo, or identify these.' : 'Lay the cards so every name strip shows. One photo can hold a dozen or more.'}${BASE && !shots.length ? ` You get ${scans} scans a day. Looking cars up by name has no limit.` : ''}</p>
  ${shots.length ? `<div class="shots">${shots.map((s) => `<img alt="Photo to scan" src="${s.small}">`).join('')}</div>` : ''}
  <div class="stack">${shots.length ? '<button class="btn go" id="run">Identify cars</button>' : ''}
  ${shots.length < 4 ? `<label class="btn ${shots.length ? '' : 'go'}">${shots.length ? 'Take another' : 'Take a photo'}<input type="file" accept="image/*" capture="environment" hidden></label><label class="btn">Choose from photos<input type="file" accept="image/*" multiple hidden></label>` : ''}
  ${shots.length ? '<button class="btn quiet" id="clear">Start over</button>' : '<button class="btn quiet" id="hand">Look up a car by name instead</button>'}</div></div>`;
  main.querySelectorAll('input[type=file]').forEach((i) => { i.onchange = () => addShots(i.files); });
  if ($('#run')) $('#run').onclick = run;
  if ($('#clear')) $('#clear').onclick = () => { shots = []; scanView(); };
  if ($('#hand')) $('#hand').onclick = byHand;
}
const byHand = () => lookup('', (r) => save([{ bought: today(), ...r, qty: 1 }]));
async function run() {
  main.innerHTML = `<div class="panel wait" role="status"><div class="road">${CAR}</div><h2>Reading the cards</h2><p>Then matching each one to the wiki. Big stacks take longer.</p></div>`;
  try {
    const { cars: c } = await api('/scan', 'POST', { photos: shots.map((s) => s.big.split(',')[1]) });
    found = c.map((x) => ({ ...x, on: x.strong })); scanDay = shots.map((s) => s.day).sort()[0] || today(); if (view === 'scan') results();
  } catch (e) { if (view === 'scan') scanView(); toast(say(e)); }
}
const mine = (o) => o && cars.find((c) => c.qty > 0 && c.toy && c.toy === o.toy && c.year === o.year);
function results() {
  if (!found.length) { found = null; shots = []; scanView(); return toast('No cars found in that photo.'); }
  main.innerHTML = found.map((f, i) => {
    const o = f.options[f.choice], have = mine(o), c = o || { name: f.name, year: f.year, series: f.series };
    const others = f.strong ? [] : f.others;
    return `<section class="found ${f.on ? '' : 'off'}" data-i="${i}"><div class="row">${plate(o || { name: f.name, year: f.year })}<div><h3>${esc(c.name)}</h3><p>${esc(o ? [o.series, o.series_no.replace('/', ' of ')].filter(Boolean).join(', ') : f.collector_number || 'Number not readable')}</p><p>${esc(f.colour)}</p></div><label><input type="checkbox" aria-label="Add ${esc(c.name)}" ${f.on ? 'checked' : ''}></label></div>
    ${o?.hunt ? `<p class="own">${HUNT[o.hunt]}. A rare one.</p>` : ''}${have ? `<p class="own">You already have ${have.qty}. This makes ${have.qty + 1}.</p>` : ''}${f.note ? `<p class="odd">${esc(f.note)}</p>` : ''}
    ${!o ? '<p class="say">Not found on the wiki. Look it up, or tick it to add it as read.</p>' : !f.strong ? '<p class="say">Not certain. Is it this one?</p>' : f.options.length > 1 ? `<p class="say">${f.colour_checked ? 'Sold in more than one colour. Yours looks like this one:' : 'Tap the colour that matches yours:'}</p>` : ''}
    ${o && (f.options.length > 1 || !f.strong) ? `<div class="opts">${f.options.map((x, k) => `<button data-k="${k}" aria-pressed="${f.strong && k === f.choice}">${pic(x, 260)}${x.hunt === 'sth' ? 'Super Treasure Hunt' : x.exclusive ? esc(x.exclusive.split('/')[0]) + ' only' : x.variant + ' colour'}</button>`).join('')}</div>` : ''}
    ${others.length ? `<p class="say">Or one of these:</p><div class="opts">${others.map((x, k) => `<button data-o="${k}">${pic(x, 260)}${esc(x.name)}, ${x.year}</button>`).join('')}</div>` : ''}
    <button class="${f.strong ? 'link' : 'btn'}" data-look>${f.strong ? 'Wrong car?' : 'Look it up instead'}</button></section>`;
  }).join('') + `<div class="sticky"><button class="btn go" id="add"></button></div><div class="empty"><button class="btn quiet" id="again">Discard and scan again</button></div>`;
  main.insertAdjacentHTML('afterbegin', `<div class="head"><h2>${found.length} ${found.length === 1 ? 'car' : 'cars'} read</h2><p>Untick any that are wrong.</p></div><div class="dated"><label>Date bought<input type="date" id="day" value="${esc(scanDay)}" max="${today()}"></label><p>Taken from the photo.</p></div>`);
  $('#day').onchange = (e) => { scanDay = e.target.value; };
  const count = () => { const n = found.filter((f) => f.on).length; $('#add').textContent = n ? `Add ${n} ${n === 1 ? 'car' : 'cars'}` : 'Tick the cars to add'; $('#add').disabled = !n; };
  count();
  main.querySelectorAll('.found').forEach((el) => {
    const f = found[+el.dataset.i], redraw = () => { const y = scrollY; results(); scrollTo(0, y); };
    $('input', el).onchange = (e) => { f.on = e.target.checked; el.classList.toggle('off', !f.on); count(); };
    el.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { f.choice = +b.dataset.k; f.strong = f.colour_checked = f.on = true; redraw(); }; });
    el.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { const x = f.others.splice(+b.dataset.o, 1)[0]; f.options = [x]; f.choice = 0; f.strong = f.on = f.colour_checked = true; redraw(); }; });
    $('[data-look]', el).onclick = () => lookup(f.name, (r) => { f.options = [r]; f.choice = 0; f.strong = f.on = f.colour_checked = true; sheet.close(); redraw(); });
  });
  $('#again').onclick = () => { found = null; shots = []; scanView(); };
  $('#add').onclick = async () => {
    const pick = found.filter((f) => f.on); $('#add').disabled = true; $('#add').textContent = 'Adding…';
    const ok = await save(pick.map((f) => {
      const o = f.options[f.choice], m = /(\d+)\s*\/\s*(\d+)/.exec(f.collector_number) || [];
      const b = o || { name: f.name, year: f.year, num: +m[1] || 0, total: +m[2] || 0, series: f.series, series_no: f.series_number, toy: f.toy_number };
      return { ...b, colour: f.colour, type: { premium: 'Premium', 'multi-pack': 'Multi-pack', loose: 'Loose' }[f.kind] || 'Mainline', qty: 1, bought: scanDay, check_note: o ? '' : 'No wiki match when scanned.', photo_jpeg: shots[f.photo - 1]?.small.split(',')[1] };
    }));
    if (!ok) count();
  };
}
async function save(items) {
  try {
    const { saved, got } = await api('/items', 'POST', { items });
    found = null; shots = []; if (sheet.open) sheet.close();
    await load(); tally(); filter = 'all'; q = mk = md = ''; group = null; sort = 'new'; go('cars');
    const dup = saved.filter((s) => s.again).length; toast(`Added ${saved.length} ${saved.length === 1 ? 'car' : 'cars'}.${dup ? ` You already had ${dup} of them.` : ''}${got ? ` ${got} came off your want list.` : ''}`); return true;
  } catch (e) { toast(say(e)); return false; }
}
function lookup(text, done, hand) {
  openSheet(`<div class="body"><h2>Look up a car</h2><div class="stack"><input type="search" id="lq" aria-label="Car name, year or release code" placeholder="Name, year or release code" value="${esc(text)}"></div><div id="hits" style="margin-top:10px"></div><button class="btn quiet" id="byhand">Not listed? Add it by hand</button></div>`);
  let t, last = 0; const hits = $('#hits');
  const look = async () => {
    if (!hits.isConnected) return; const n = ++last, v = $('#lq').value.trim(); if (v.length < 2) { hits.innerHTML = ''; return; }
    try {
      const { results: r } = await api('/search?q=' + encodeURIComponent(v)); if (n !== last || !hits.isConnected) return;
      hits.innerHTML = r.map((x, i) => `<button class="hit" data-i="${i}">${plate(x)}<span><h3>${esc(x.name)}</h3><p>${esc(x.series)}</p><p>${esc([x.variant !== '1st' ? x.variant + ' colour' : '', HUNT[x.hunt], x.exclusive && x.exclusive + ' exclusive', x.toy].filter(Boolean).join(', '))}</p></span>${pic(x, 200)}</button>`).join('') || '<p class="empty">Nothing found from 2015 to 2027.</p>';
      hits.onclick = (e) => { const b = e.target.closest('.hit'); if (b) done({ ...r[+b.dataset.i], type: 'Mainline', colour: '' }); };
    } catch (e) { toast(say(e)); }
  };
  $('#lq').oninput = () => { clearTimeout(t); t = setTimeout(look, 250); }; look();
  $('#byhand').onclick = () => hand ? hand($('#lq').value) : form({ name: $('#lq').value }, (v) => done({ ...v, image: '', page: '', variant: '', hunt: '', exclusive: '' }));
}

/* ---------- want list ---------- */
const about = (w) => [w.year || '', w.num ? `card ${w.num}/${w.total}` : '', w.series, HUNT[w.hunt]].filter(Boolean).join(', ');
function wantsView() {
  const n = wants.length, name = esc(who.name), shared = !owner || (who.visibility !== 'private' && !who.hidden);
  main.innerHTML = `<div class="head"><h2>${owner ? 'Your want list' : `${name}'s want list`}</h2><p>${owner ? 'The cars you hope to get. Anyone buying you a gift is told when they photograph one.' : n ? 'Buying a gift? Any of these is a good choice.' : `${name} hasn't listed any cars yet.`}</p></div>
  <div class="panel"><div class="stack">${owner ? `<button class="btn go" id="want">Add a car you want</button>${shared ? '<button class="btn" id="sharewants">Share your want list</button>' : '<p class="credit">Your collection is private, so nobody can see this list. <a href="/account">Change that</a></p>'}` : `<a class="btn go" href="${BASE}/gift">Check a car in the shop</a>`}</div></div>
  <div class="list">${wants.map((w) => `<div class="wish">${pic(w, 320)}<div><h3>${esc(w.name)}</h3><p>${esc(about(w))}</p><span class="tag ${w.anyone ? 'hunt' : ''}">${w.anyone ? 'Any version is fine' : 'This one only'}</span>${w.note ? `<p class="say">“${esc(w.note)}”</p>` : ''}</div>${owner ? `<div class="two"><button class="btn" data-got="${esc(w.id)}">Got it</button><button class="btn" data-fix="${esc(w.id)}">Edit</button></div>` : ''}</div>`).join('')}</div>
  ${owner && !n ? '<p class="empty">Nothing here yet. Add the cars you are looking for.</p>' : ''}`;
  if (!owner) return;
  const by = (id) => wants.find((w) => w.id === id);
  $('#want').onclick = () => lookup('', wish, (name) => wish({ name }));
  if ($('#sharewants')) $('#sharewants').onclick = () => shareSheet(shareList());
  main.querySelectorAll('[data-fix]').forEach((b) => { b.onclick = () => wish(by(b.dataset.fix)); });
  main.querySelectorAll('[data-got]').forEach((b) => { b.onclick = async () => {
    const { id, note, anyone, added_at, ...car } = by(b.dataset.got); b.disabled = true;
    try { await api('/items', 'POST', { items: [{ ...car, qty: 1, bought: today() }] }); if (!car.toy || !car.year) await api('/wants/' + id, 'DELETE'); await load(); tally(); wantsView(); toast(`${car.name} is now in your collection.`); } catch (e) { b.disabled = false; toast(say(e)); }
  }; });
}
// Add a wanted car, or change one already on the list
function wish(w) {
  const have = !w.id && own().filter((c) => c.name === w.name);
  openSheet(`${w.image ? pic(w, 640) : ''}<form class="body stack"><h2>${w.name && (w.id || w.toy) ? esc(w.name) : 'Add a car you want'}</h2>${w.id || w.toy ? `<p class="credit">${esc(about(w))}</p>` : `<label>Name, as printed on the card<input name="name" required maxlength="120" value="${esc(w.name)}"></label>`}
  ${have?.length ? `<div class="ask">You already have ${sum(have) === 1 ? 'one' : sum(have)}: ${esc(have.map((c) => c.colour || c.year).join(', '))}.</div>` : ''}
  <fieldset><legend>What should people buy?</legend><label class="choice"><input type="radio" name="anyone" value="" ${w.anyone ? '' : 'checked'}><span>This one only</span><span class="hint">The same colour and release${w.image ? ' as the picture' : ''}.</span></label><label class="choice"><input type="radio" name="anyone" value="1" ${w.anyone ? 'checked' : ''}><span>Any version</span><span class="hint">Any colour or year you don't already have.</span></label></fieldset>
  <label>Note for gift buyers<input name="note" maxlength="140" value="${esc(w.note)}" placeholder="Optional. Anyone who can see your cars can read it."></label>
  <button class="btn go">${w.id ? 'Save' : 'Add to want list'}</button>${w.id ? '<button type="button" class="btn quiet bad" id="unwant">Remove from want list</button>' : ''}</form>`);
  const send = async (path, method, body, done) => { try { const r = await api(path, method, body); wants = r.wants; keep(); tally(); sheet.close(); go('wants'); toast(r.again ? 'That one is already on your list.' : done); } catch (e) { toast(say(e)); } };
  $('form', sheet).onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); w.id ? send('/wants/' + w.id, 'PATCH', { note: v.note, anyone: !!v.anyone }, 'Saved') : send('/wants', 'POST', { ...w, ...v, anyone: !!v.anyone }, 'Added to your want list.'); };
  if (w.id) $('#unwant').onclick = () => send('/wants/' + w.id, 'DELETE', undefined, 'Removed from your want list.');
}

/* ---------- navigation ---------- */
// 3D: one model at a time, with a list to jump to any other car
let modelId = 'TC125';
async function modelView() {
  const all = own().filter(has3d).sort(byName), c = cars.find((x) => x.id === modelId && has3d(x)) || all[0];
  if (!c) { main.innerHTML = `<p class="empty">${owner ? 'None of your cars has a 3D model yet. There are about 200, and they appear here when you add a car that has one.' : 'No 3D models here yet.'}</p>`; return; }
  const list = all.includes(c) ? all : [c, ...all], step = (n) => list[(list.indexOf(c) + n + list.length) % list.length].id, show = (id) => { modelId = id; go('model'); };
  main.innerHTML = `<div class="pick"><button id="prev" aria-label="Previous car">‹</button><select id="which" aria-label="Choose a car">${list.map((x) => `<option value="${esc(x.id)}" ${x === c ? 'selected' : ''}>${esc(x.name)}, ${esc(x.colour)}</option>`).join('')}</select><button id="next" aria-label="Next car">›</button></div><div id="host"><div class="stage"><p>Loading the model…</p></div></div><div class="panel"><button class="btn" id="share">Share this model</button><button class="btn quiet" id="details">Car details</button></div>`;
  $('#which').onchange = (e) => show(e.target.value); $('#prev').onclick = () => show(step(-1)); $('#next').onclick = () => show(step(1)); $('#details').onclick = () => open(c.id);
  $('#share').onclick = () => shareSheet({ url: `${location.origin}/3d/${slug(c)}`, text: `${carTitle(c)} in 3D`, image: `${location.origin}/models/${modelOf(c)}.jpg` });
  const host = $('#host');
  try { const m = await import('/viewer.js'); if (host.isConnected) stopModel = m.mount(host, c.twin ? c.model3d : c); } catch (e) { console.error(e); if (host.isConnected) host.innerHTML = '<p class="empty">The 3D model couldn\'t load. This needs a browser with WebGL.</p>'; }
}
function go(v) {
  if (v !== 'cars') pruning = false;
  if (stopModel) { stopModel(); stopModel = null; }
  view = v; $('#nav').querySelectorAll('button').forEach((b) => (b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  ({ cars: carsView, totals: totalsView, wants: wantsView, scan: scanView, model: modelView })[v](); scrollTo(0, 0); sync();
}
$('#nav').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.go === 'cars') { group = null; mk = md = ''; pruning = false; } go(b.dataset.go); };
async function start() {
  // Malcolm's phone used to remember a passcode. Swap it for a normal sign-in, once.
  const old = store.get('tcc-pass');
  if (old) try { await api('/login', 'POST', { username: 'malcolm', password: old }); store.set('tcc-pass', null); } catch (e) { if (e.message === 'login') store.set('tcc-pass', null); }
  try { await load(); }
  catch (e) {
    if (e.message === 'no_collection') store.set(SAVED, null);
    // Keep the plain list the page came with, if there is one
    main.innerHTML = `<div class="empty"><p>${esc(say(e))}</p><button class="btn" id="retry">Try again</button></div>${e.message !== 'no_collection' && $('.listing', main)?.outerHTML || ''}`; $('#retry').onclick = start; return;
  }
  const scanNow = location.hash === '#scan'; if (scanNow) { history.replaceState(null, '', location.pathname); view = 'scan'; }
  $('#nav').hidden = false; tally(); if (view === 'cars') route(); else go(view);
  // Back from a donation
  if (new URLSearchParams(location.search).has('thanks')) { history.replaceState(null, '', location.pathname); toast('Thank you! That goes towards the next car.'); }
}
start();
