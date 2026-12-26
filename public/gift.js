import { shrink } from '/photo.js';
const main = document.querySelector('#main');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Malcolm's page is /gift. Anyone else's is /u/<username>/gift, and the server fills in the name.
const { user = 'malcolm', name = 'Malcolm' } = main.dataset, NAME = esc(name), HOME = main.dataset.user ? `/u/${user}` : '/';
const [he, his, has, hasnt, already] = main.dataset.user ? ['They', 'their', 'have', "don't have", 'already have'] : ['He', 'his', 'has', "doesn't have", 'already has'];
const want = main.dataset.user ? 'want' : 'wants', theirList = main.dataset.user ? 'their' : 'his';
const theirs = main.dataset.user ? 'theirs' : 'his';
const CAR = '<svg viewBox="0 0 64 28" aria-hidden="true"><path d="M3 20v-6l9-3 9-7h18l10 7 11 3v6h-5M17 20h29M8 20H3"/><circle cx="12.5" cy="20" r="4.5"/><circle cx="50.5" cy="20" r="4.5"/></svg>';
const MSG = {
  off: `The photo check isn't switched on yet. You can search ${his} cars instead.`,
  limit: `That's all the photo checks for today. You can search ${his} cars instead.`,
  slow_down: 'Too many checks at once. Wait a minute, then try again.',
  bad_photo: "That photo couldn't be read. Try another.",
  offline: 'No signal. Try again when you have some.',
  none: "Couldn't see a car in that photo. Get closer and try again.",
};
const button = (text) => `<label class="btn go">${text}<input type="file" accept="image/*" capture="environment" class="hide"></label><label class="btn">Choose a photo<input type="file" accept="image/*" class="hide"></label>`;
const BROWSE = `<a class="btn" href="${main.dataset.user ? HOME : ''}/wants">See ${his} want list</a><a class="btn quiet" href="${HOME}">See all ${his} cars</a>`;
const wire = () => main.querySelectorAll('input').forEach((i) => { i.onchange = () => i.files[0] && run(i.files[0]); });

function start(err = '') {
  main.innerHTML = `<div class="panel ask1"><h2>Does ${NAME} have this car?</h2><p>Take a photo of the front of the card. You'll see if ${he.toLowerCase()} ${has} it, or ${want} it. More than one car is fine.</p>${err ? `<p class="ask" role="alert">${esc(err)}</p>` : ''}<div class="stack">${button('Take a photo')}${BROWSE}</div><p class="credit">Your photo is only used for this check. It isn't saved here, and ${NAME} won't see it.</p></div>`;
  wire();
}
async function run(file) {
  let photo;
  try { photo = await shrink(file, 1800, 0.84); } catch { return start(MSG.bad_photo); }
  main.innerHTML = `<div class="panel wait"><img class="mine" alt="Your photo" src="${photo}"><div class="road">${CAR}</div><h2>Checking</h2></div>`;
  try {
    const r = await fetch('/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ photo: photo.split(',')[1], of: user }) }).catch(() => { throw new Error('offline'); });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error);
    if (!j.cars.length) throw new Error('none');
    show(j.cars, photo);
  } catch (e) { start(MSG[e.message] || "The check didn't finish. Try again."); }
}
// His own photo of a car, or the wiki picture for cars added later
const pic = (c) => { const u = /^TC\d{3}$/.test(c.id) ? `/cars/${c.id}.webp` : c.image ? `${c.image}/revision/latest/scale-to-width-down/400` : ''; return u ? `<img alt="${NAME}'s ${esc(c.name)}" referrerpolicy="no-referrer" src="${esc(u)}">` : ''; };
// The wanted car, with the collector's own note to whoever is buying
const wish = (w, title) => `<div class="his"><p>${title}</p><div><figure>${pic(w)}<figcaption>${esc([w.name, w.year || ''].filter(Boolean).join(', '))}${w.anyone ? '. Any version is fine.' : ''}</figcaption></figure></div>${w.note ? `<p class="said">${NAME} says: “${esc(w.note)}”</p>` : ''}</div>`;
// The photo they just took, stamped with two answers: in the collection, and on the want list.
// One car gets one big stamp; several get a small stamp on each.
const MARK = {
  yes: '<svg viewBox="0 0 24 24"><path d="M4 13l5.5 6L20 5"/></svg>',
  no: '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  maybe: '<em>?</em>',
};
const facts = (c) => ({
  yes: ['yes', 'no'], no: ['no', 'no'], want: [c.match ? 'yes' : 'no', 'yes'],
  unsure: ['maybe', c.want && c.match ? 'yes' : 'maybe'],
}[c.verdict]);
function stamped(cars, photo) {
  const one = cars.length === 1, words = one ? ['In collection', 'On want list'] : ['Have', 'Want'];
  const stamp = (c) => {
    const at = one ? { x: 50, y: 42 } : c.at; if (!at) return '';
    return `<span class="stamp ${c.verdict}" style="left:clamp(var(--in),${+at.x}%,100% - var(--in));top:clamp(var(--up),${+at.y}%,100% - var(--up))">${facts(c).map((f, i) => `<b>${words[i]}</b>${MARK[f]}`).join('')}</span>`;
  };
  return `<div class="shot${one ? ' one' : ''}"><div><img alt="Your photo" src="${photo}"><div aria-hidden="true">${cars.map(stamp).join('')}</div></div></div>`;
}
function card(c) {
  const [big, line] = {
    want: ['Wanted', c.match ? `${he} ${has} one, but ${want} another. Buy it.` : `It's on ${his} want list. Buy it.`],
    yes: ['Yes', `${he} ${already} this one.`],
    no: ['No', c.other ? `${he} ${hasnt} this one. ${he} ${want} this car, but in the version below.` : c.others.length ? `${he} ${has} this car, but not in this colour. Good gift.` : `${he} ${hasnt} this one. Good gift.`],
    unsure: ['Not sure', c.want ? (c.match ? `This car is on ${his} want list, but ${he.toLowerCase()} may have this version. Is it the same as the first picture?` : `It could be one on ${his} want list. Is it the same as the picture below?`) : c.match ? `Is it the same as ${theirs}, in the picture below?` : "Couldn't read the name. Take a closer photo of the front of the card."],
  }[c.verdict];
  const got = ['no', 'want'].includes(c.verdict) && !c.match ? c.others.slice(0, 3) : c.match ? [c.match] : [];
  return `<section class="verdict ${c.verdict}"><div class="big"><b>${big}</b><p>${line}</p></div><h3>${esc(c.name || 'Unknown car')}</h3><p>${esc(c.colour)}</p>${got.length ? `<div class="his"><p>${got.length > 1 ? `The ones ${he.toLowerCase()} ${has}` : `The one ${he.toLowerCase()} ${has}`}</p><div>${got.map((o) => `<figure>${pic(o)}<figcaption>${esc([o.colour, o.year || ''].filter(Boolean).join(', '))}</figcaption></figure>`).join('')}</div></div>` : ''}${c.want || c.other ? wish(c.want || c.other, `On ${theirList} want list`) : ''}</section>`;
}
function show(cars, photo) {
  main.innerHTML = `${stamped(cars, photo)}${cars.map(card).join('')}<div class="panel"><div class="stack">${button('Check another')}${BROWSE}</div></div>`;
  wire(); scrollTo(0, 0);
}
document.addEventListener('error', (e) => { if (e.target.closest?.('.his')) e.target.remove(); }, true);
start();
