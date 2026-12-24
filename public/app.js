const $ = (s, r = document) => r.querySelector(s);
const main = $('#main'), sheet = $('#sheet');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } } };
const CAR = '<svg viewBox="0 0 64 28" aria-hidden="true"><path d="M3 20v-6l9-3 9-7h18l10 7 11 3v6h-5M17 20h29M8 20H3"/><circle cx="12.5" cy="20" r="4.5"/><circle cx="50.5" cy="20" r="4.5"/></svg>';
let code = store.get('tcc-pass') || '', cars = [], view = 'cars', offline = false, owner = false;
let q = '', filter = 'all', sort = 'new', shots = [], found = null, stopModel = null;

const MSG = {
  passcode: "That passcode isn't right.", setup: 'No passcode has been set yet. Add APP_PASSCODE in Cloudflare first.', api_key: 'The Claude API key is missing or not accepted. Check ANTHROPIC_API_KEY in Cloudflare.',
  credit: 'Your Claude API account is out of credit.', busy: 'Claude is busy. Try again in a moment.', slow_down: 'Too many tries. Wait a minute, then try again.', bad_photo: "That photo couldn't be read. Try another.",
  offline: "You're offline. Try again when you have signal.", upstream: "The scan didn't finish. Try again.", server: "Something went wrong. Nothing was changed. Try again.",
};
async function api(path, method = 'GET', body) {
  let r;
  try { r = await fetch('/api' + path, { method, headers: { 'x-passcode': code, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); }
  catch { throw new Error('offline'); }
  const j = await r.json().catch(() => ({ error: 'server' }));
  if (!r.ok) throw new Error(j.error || 'server');
  return j;
}
const say = (e) => MSG[e.message] || MSG.server;
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

const thumb = (u, w = 320) => (u ? `${u}/revision/latest/scale-to-width-down/${w}` : '');
const pic = (c, w, extra = '') => `<div class="pic">${CAR}${c.image ? `<img loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(thumb(c.image, w))}">` : ''}${extra}</div>`;
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG' && e.target.closest('.pic')) e.target.remove(); }, true);
const ref = (c) => [c.year || '', c.num ? `${c.num}/${c.total}` : '', c.series].filter(Boolean).join(' · ');
const WORD = { Premium: 'PREM', 'Super Rig': 'RIG', '5-Pack': '5PK', 'Multi-pack': 'PACK', 'Silver Series': 'SILV', Loose: 'LOOSE' };
const plate = (c, big = '') => `<span class="plate ${big}"><small>${c.year || 'Year ?'}</small>${c.num ? `<b>${String(c.num).padStart(3, '0')}</b>` : `<b class="word">${WORD[c.type] || (c.name && c.id ? 'SPCL' : '???')}</b>`}</span>`;
const HUNT = { th: 'Treasure Hunt', sth: 'Super Treasure Hunt' };

async function load() {
  try { const r = await api('/items'); cars = r.items; owner = r.owner; offline = false; store.set('tcc-cars', JSON.stringify(cars)); }
  catch (e) {
    const saved = store.get('tcc-cars');
    if (e.message === 'offline' && saved) { cars = JSON.parse(saved); owner = !!code; offline = true; } else throw e;
  }
}
function tally() { $('#tally').textContent = cars.length ? `${cars.reduce((n, c) => n + c.qty, 0)} cars${offline ? ' (offline copy)' : ''}` : ''; }

function gate(err = '') {
  main.innerHTML = `<form class="panel gate"><span class="plate big" aria-hidden="true"><small>TINY</small><b class="word">CARS</b></span><div><h2>Unlock scanning and editing</h2><p>${err ? esc(err) : 'Enter the passcode you set in Cloudflare. This phone will remember it.'}</p></div><div class="stack" style="width:100%;margin:0"><label>Passcode<input type="password" name="p" autocomplete="current-password" required></label><button class="btn go">Unlock</button></div></form>`;
  $('form').onsubmit = async (e) => { e.preventDefault(); code = e.target.p.value; const b = $('.btn'); b.disabled = true; b.textContent = 'Checking…';
    try { await load(); store.set('tcc-pass', code); tally(); go(view); } catch (x) { code = ''; gate(say(x)); } };
}

const byName = (a, b) => a.name.replace(/^['\d\s]+/, '').localeCompare(b.name.replace(/^['\d\s]+/, ''));
const SORT = { new: (a, b) => (b.added_at || '').localeCompare(a.added_at || '') || b.year - a.year || a.num - b.num, name: byName, year: (a, b) => b.year - a.year || a.num - b.num, old: (a, b) => a.year - b.year || a.num - b.num };
// Forgiving search: ignores accents and punctuation, treats gray and grey alike, any word order
const plain = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/gray/g, 'grey').replace(/['’‘".,()]/g, '').replace(/[-–]/g, ' ');
const squash = (t) => t.replace(/ /g, '');
function shown() {
  const w = plain(q).split(/\s+/).filter(Boolean);
  return cars.filter((c) => {
    if (filter === 'check' && !c.check_note) return false;
    if (filter === 'more' && c.qty < 2) return false;
    if (filter === 'hunt' && !c.hunt) return false;
    if (/^\d{4}$/.test(filter) && c.year !== +filter) return false;
    if (!w.length) return true;
    const t = plain(`${c.name} ${c.year} ${c.num ? `${String(c.num).padStart(3, '0')} ${c.num}/${c.total}` : ''} ${c.series} ${c.colour} ${c.wiki_colour} ${c.decoration} ${c.type} ${c.toy} ${c.designer} ${HUNT[c.hunt] || ''} ${c.note}`);
    return w.every((x) => (/^\d{1,3}$/.test(x) ? new RegExp(`(^|[^0-9])0*${+x}([^0-9]|$)`).test(t) || squash(plain(c.name)).includes(x) : t.includes(x) || squash(t).includes(x)));
  }).sort(SORT[sort]);
}
function list() {
  const l = shown();
  $('#grid').innerHTML = l.map((c) => `<button class="car" data-id="${esc(c.id)}">${plate(c)}<span><h3>${esc(c.name)}</h3><p>${esc(c.colour || c.series)}</p>${c.hunt ? `<span class="tag hunt">${HUNT[c.hunt]}</span> ` : ''}${c.check_note ? '<span class="tag">Check this one</span>' : ''}</span>${pic(c, 320, c.qty > 1 ? `<b>${c.qty} of these</b>` : '')}</button>`).join('') || `<p class="empty">${cars.length ? (q ? 'You don\'t have a car matching that.' : 'No cars here.') : 'No cars yet. Tap Scan a car to add your first.'}</p>`;
  const n = l.reduce((t, c) => t + c.qty, 0); $('#count').textContent = `${n} ${n === 1 ? 'car' : 'cars'}`;
}
function carsView() {
  const years = [...new Set(cars.map((c) => c.year))].filter(Boolean).sort((a, b) => b - a), n = (f) => cars.filter(f).length;
  const nc = n((c) => c.check_note), tabs = [['all', 'All'], ...years.slice(0, 2).map((y) => [String(y), y]), ['more', 'Doubles'], ...(nc ? [['check', `To check (${nc})`]] : []), ...(n((c) => c.hunt) ? [['hunt', 'Treasure Hunts']] : []), ...years.slice(2).map((y) => [String(y), y])];
  main.innerHTML = `<div class="find"><form role="search"><label class="box"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg><input type="search" id="q" enterkeyhint="search" placeholder="Number, name or colour" aria-label="Search your cars" value="${esc(q)}"></label></form>
  <div class="tabs">${tabs.map(([k, t]) => `<button data-f="${k}" aria-pressed="${k === filter}">${t}</button>`).join('')}</div></div>
  <div class="sorter"><span id="count" role="status"></span><label>Sort by <select id="sort"><option value="new">newest added</option><option value="name">name</option><option value="year">latest year</option><option value="old">oldest year</option></select></label></div>
  <div class="list" id="grid"></div>
  <div class="empty credit">Pictures and release details: <a href="https://hotwheels.fandom.com" target="_blank" rel="noopener">Hot Wheels Wiki</a> contributors. A personal project, not connected with Mattel.<button class="btn quiet" id="csv">Download as CSV</button><button class="btn quiet" id="lock">${owner ? 'Lock editing on this phone' : 'Unlock editing'}</button></div>`;
  $('#sort').value = sort; list();
  $('#q').oninput = (e) => { q = e.target.value; list(); };
  $('#sort').onchange = (e) => { sort = e.target.value; list(); };
  $('.find form').onsubmit = (e) => { e.preventDefault(); $('#q').blur(); };
  $('.tabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.f; $('.tabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); list(); };
  $('#grid').onclick = (e) => { const b = e.target.closest('.car'); if (b) open(b.dataset.id); };
  $('#csv').onclick = csv;
  $('#lock').onclick = () => { if (!owner) { gate(); return scrollTo(0, 0); } store.set('tcc-pass', null); store.set('tcc-cars', null); code = ''; start(); };
}
function csv() {
  const f = ['name', 'year', 'num', 'total', 'series', 'series_no', 'colour', 'toy', 'type', 'qty', 'hunt', 'designer', 'wheels', 'note', 'added_at'];
  const cell = (v) => { v = String(v ?? ''); if (/^[=+@-]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [f, ...cars.map((c) => f.map((k) => c[k]))].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = 'tiny-car-collection.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
}

function openSheet(html) { sheet.innerHTML = `<div class="sheet"><button class="close" aria-label="Close">×</button>${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; $('.close', sheet).onclick = () => sheet.close(); }
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

function open(id) {
  const c = cars.find((x) => x.id === id); if (!c) return;
  const rows = [['Card number', c.num ? `${c.num}/${c.total}` : ''], ['Series', [c.series, c.series_no].filter(Boolean).join(', ')], ['Colour', c.wiki_colour || c.colour], ['Decoration', c.decoration], ['Wheels', c.wheels], ['Windows', c.windows], ['Interior', c.interior], ['Base', c.base], ['Designer', c.designer], ['First released in', c.debut], ['Casting made', c.produced], ['Made in', c.country], ['Release code', c.toy], ['Exclusive to', c.exclusive]].filter((r) => r[1]);
  openSheet(`${pic(c, 640)}<div class="body"><div class="id">${plate(c, 'big')}<div><h2>${esc(c.name)}</h2><p>${esc([c.colour, c.type !== 'Mainline' ? c.type : ''].filter(Boolean).join(', '))}</p>${c.hunt ? `<span class="tag hunt">${HUNT[c.hunt]}</span>` : ''}</div></div>
  ${c.check_note ? `<div class="ask">${esc(c.check_note)}${owner ? '<br><button id="ok">It\'s right</button>' : ''}</div>` : ''}
  <div class="qty">${owner ? '<button aria-label="One fewer" id="less">−</button>' : ''}<output>${c.qty}</output>${owner ? '<button aria-label="One more" id="plus">+</button>' : ''}<span>in the collection</span></div>
  <dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl><div id="own"></div>
  ${owner ? `<label>Your note<input id="note" maxlength="300" value="${esc(c.note)}" placeholder="Where you got it, what you paid"></label>` : ''}
  <div class="stack">${/Silverado/.test(c.name) && c.toy === 'JMT29' ? '<button class="btn go" id="see3d">Explore in 3D</button>' : ''}${c.page ? `<a class="btn" target="_blank" rel="noopener" href="https://hotwheels.fandom.com/wiki/${esc(c.page)}">Open wiki page</a>` : ''}${owner ? '<button class="btn" id="edit">Edit details</button><button class="btn bad" id="del">Remove from collection</button>' : ''}</div>
  ${c.image ? '<p class="credit" style="margin-top:12px">Picture and details: Hot Wheels Wiki contributors.</p>' : ''}</div>`);
  if ($('#see3d')) $('#see3d').onclick = () => { sheet.close(); go('model'); };
  if (!owner) return;
  const change = async (b) => { try { Object.assign(c, (await api('/items/' + c.id, 'PATCH', b)).item); store.set('tcc-cars', JSON.stringify(cars)); tally(); if (view === 'cars') list(); return true; } catch (e) { toast(say(e)); return false; } };
  const step = async (d) => { if (c.qty + d < 1) return toast('Use Remove to take it out.'); if (await change({ qty: c.qty + d })) $('output', sheet).textContent = c.qty; };
  $('#less').onclick = () => step(-1); $('#plus').onclick = () => step(1);
  $('#note').onchange = async (e) => { if (await change({ note: e.target.value })) toast('Note saved'); };
  if ($('#ok')) $('#ok').onclick = async () => { if (await change({ check_note: '' })) { $('.ask', sheet).remove(); if (view === 'cars') carsView(); } };
  $('#edit').onclick = () => form(c, async (v) => { if (await change(v)) { open(c.id); toast('Saved'); } });
  let sure = false;
  $('#del').onclick = async (e) => {
    if (!sure) { sure = true; e.target.textContent = `Tap again to remove ${c.qty > 1 ? `all ${c.qty}` : 'it'} for good`; return; }
    try { await api('/items/' + c.id, 'DELETE'); cars = cars.filter((x) => x !== c); store.set('tcc-cars', JSON.stringify(cars)); sheet.close(); tally(); if (view === 'cars') carsView(); toast('Removed'); } catch (x) { toast(say(x)); }
  };
  if (c.has_scan) api('/scans/' + c.id).then((r) => { const o = $('#own'); if (o) o.innerHTML = `<p class="credit">Your photo</p><img alt="Your photo of this car" style="width:100%;border-radius:10px;margin-bottom:14px" src="data:image/jpeg;base64,${r.jpeg}">`; }).catch(() => {});
}
function form(c, done) {
  const f = (k, t, a = '') => `<label>${t}<input name="${k}" value="${esc(c[k] || '')}" ${a}></label>`;
  openSheet(`<form class="body stack"><h2>${c.id ? 'Edit details' : 'Add by hand'}</h2>${f('name', 'Name', 'required maxlength="120"')}<div class="two">${f('num', 'Card number', 'inputmode="numeric" pattern="[0-9]*"')}${f('total', 'Out of', 'inputmode="numeric" pattern="[0-9]*"')}${f('year', 'Year', 'inputmode="numeric" pattern="[0-9]*"')}${f('series_no', 'Series number')}</div>${f('series', 'Series')}${f('colour', 'Colour')}${f('toy', 'Release code')}<button class="btn go">Save</button></form>`);
  $('form', sheet).onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); for (const k of ['num', 'total', 'year']) v[k] = +v[k] || 0; done(v); };
}

/* ---------- scan ---------- */
async function shrink(file, max, quality) {
  const im = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }));
  const s = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas');
  cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', quality);
}
async function addShots(files) {
  for (const f of [...files]) {
    if (shots.length >= 4) { toast('Four photos per scan.'); break; }
    try { shots.push({ big: await shrink(f, 2400, 0.86), small: await shrink(f, 700, 0.75) }); } catch { toast(MSG.bad_photo); }
  }
  scanView();
}
function scanView() {
  if (!owner) return gate();
  if (found) return results();
  main.innerHTML = `<div class="panel"><h2>Scan a car</h2><p>${shots.length ? 'Add another photo, or identify these.' : 'Lay the cards so every name strip shows. One photo can hold a dozen or more.'}</p>
  ${shots.length ? `<div class="shots">${shots.map((s) => `<img alt="Photo to scan" src="${s.small}">`).join('')}</div>` : ''}
  <div class="stack">${shots.length ? '<button class="btn go" id="run">Identify cars</button>' : ''}
  ${shots.length < 4 ? `<label class="btn ${shots.length ? '' : 'go'}">${shots.length ? 'Take another' : 'Take a photo'}<input type="file" accept="image/*" capture="environment" hidden></label><label class="btn">Choose from photos<input type="file" accept="image/*" multiple hidden></label>` : ''}
  ${shots.length ? '<button class="btn quiet" id="clear">Start over</button>' : '<button class="btn quiet" id="hand">Look up a car by name instead</button>'}</div></div>`;
  main.querySelectorAll('input[type=file]').forEach((i) => { i.onchange = () => addShots(i.files); });
  if ($('#run')) $('#run').onclick = run;
  if ($('#clear')) $('#clear').onclick = () => { shots = []; scanView(); };
  if ($('#hand')) $('#hand').onclick = () => lookup('', (r) => save([{ ...r, qty: 1 }]));
}
async function run() {
  main.innerHTML = `<div class="panel wait" role="status"><div class="road">${CAR}</div><h2>Reading the cards</h2><p>Then matching each one to the wiki. Big stacks take longer.</p></div>`;
  try {
    const { cars: c } = await api('/scan', 'POST', { photos: shots.map((s) => s.big.split(',')[1]) });
    found = c.map((x) => ({ ...x, on: x.strong })); if (view === 'scan') results();
  } catch (e) { if (view === 'scan') scanView(); toast(say(e)); }
}
const mine = (o) => o && cars.find((c) => c.toy && c.toy === o.toy && c.year === o.year);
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
  main.insertAdjacentHTML('afterbegin', `<div class="head"><h2>${found.length} ${found.length === 1 ? 'car' : 'cars'} read</h2><p>Untick any that are wrong.</p></div>`);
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
      return { ...b, colour: f.colour, type: { premium: 'Premium', 'multi-pack': 'Multi-pack', loose: 'Loose' }[f.kind] || 'Mainline', qty: 1, check_note: o ? '' : 'No wiki match when scanned.', photo_jpeg: shots[f.photo - 1]?.small.split(',')[1] };
    }));
    if (!ok) count();
  };
}
async function save(items) {
  try {
    const { saved } = await api('/items', 'POST', { items });
    found = null; shots = []; if (sheet.open) sheet.close();
    await load(); tally(); filter = 'all'; q = ''; sort = 'new'; go('cars');
    const dup = saved.filter((s) => s.again).length; toast(`Added ${saved.length} ${saved.length === 1 ? 'car' : 'cars'}.${dup ? ` You already had ${dup} of them.` : ''}`); return true;
  } catch (e) { toast(say(e)); return false; }
}
function lookup(text, done) {
  openSheet(`<div class="body"><h2>Look up a car</h2><div class="stack"><input type="search" id="lq" aria-label="Car name, year or release code" placeholder="Name, year or release code" value="${esc(text)}"></div><div id="hits" style="margin-top:10px"></div><button class="btn quiet" id="byhand">Not listed? Add it by hand</button></div>`);
  let t, last = 0; const hits = $('#hits');
  const look = async () => {
    const n = ++last, v = $('#lq').value.trim(); if (v.length < 2) { hits.innerHTML = ''; return; }
    try {
      const { results: r } = await api('/search?q=' + encodeURIComponent(v)); if (n !== last || !hits.isConnected) return;
      hits.innerHTML = r.map((x, i) => `<button class="hit" data-i="${i}">${plate(x)}<span><h3>${esc(x.name)}</h3><p>${esc(x.series)}</p><p>${esc([x.variant !== '1st' ? x.variant + ' colour' : '', HUNT[x.hunt], x.exclusive && x.exclusive + ' exclusive', x.toy].filter(Boolean).join(', '))}</p></span>${pic(x, 200)}</button>`).join('') || '<p class="empty">Nothing found from 2015 to 2027.</p>';
      hits.onclick = (e) => { const b = e.target.closest('.hit'); if (b) done({ ...r[+b.dataset.i], type: 'Mainline', colour: '' }); };
    } catch (e) { toast(say(e)); }
  };
  $('#lq').oninput = () => { clearTimeout(t); t = setTimeout(look, 250); }; look();
  $('#byhand').onclick = () => form({ name: $('#lq').value }, (v) => done({ ...v, type: 'Mainline', image: '', page: '', variant: '', hunt: '', exclusive: '' }));
}

/* ---------- navigation ---------- */
async function modelView() {
  main.innerHTML = '<div class="stage" id="stage"><p>Loading the model…</p></div>';
  try { const m = await import('/viewer.js'); if (view === 'model') stopModel = m.mount(main); } catch { main.innerHTML = '<p class="empty">The 3D model couldn\'t load. This needs a browser with WebGL.</p>'; }
}
function go(v) {
  if (stopModel) { stopModel(); stopModel = null; }
  view = v; $('#nav').querySelectorAll('button').forEach((b) => (b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  ({ cars: carsView, scan: scanView, model: modelView })[v](); scrollTo(0, 0);
}
$('#nav').onclick = (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.go); };
async function start() {
  try { await load(); }
  catch (e) {
    // A saved passcode that no longer works shouldn't stop anyone looking
    if (code && ['passcode', 'setup'].includes(e.message)) { code = ''; store.set('tcc-pass', null); return start(); }
    main.innerHTML = `<div class="empty"><p>${esc(say(e))}</p><button class="btn" id="retry">Try again</button></div>`; $('#retry').onclick = start; return;
  }
  $('#nav').hidden = false; tally(); go(view);
}
start();
