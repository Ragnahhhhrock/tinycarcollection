// The "how it works" animation: collectors list their cars, gift buyers check them in the shop. Every frame is
// worked out from the time alone, so the same code plays on the site and is filmed for the video (tools/film_howto.py).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const LENGTH = 41;
// Middle row: the three cars the story uses are at 7, 8 and 9
const WALL = ['gt3', 'rs', 'audi', 'gt3', 'audi', 'audi', 'rs', 'w1', 'gt3rs', 'fordgt', 'fordgt', 'gt3', 'rs', 'audi', 'gt3'];
const STAMP = { 7: ['y', 'Has it'], 8: ['', 'Wants it'], 9: ['', "Hasn't got it"] };
const SVG = '<svg viewBox="0 0 64 28"><path d="M3 20v-6l9-3 9-7h18l10 7 11 3v6h-5M17 20h29M8 20H3"/><circle cx="12.5" cy="20" r="4.5"/><circle cx="50.5" cy="20" r="4.5"/></svg>';
const PX = 176, PY = 262;
// Real carded photos, cut out by tools/howto_cards.py
const card = (k) => `<img class="hc" alt="" src="/howto/${k}.webp">`;

const clamp = (x) => Math.max(0, Math.min(1, x));
const io = (x) => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const out = (x) => 1 - (1 - clamp(x)) ** 4;
const pop = (x) => { x = clamp(x); return x === 0 ? 0 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2; };
const span = (t, a, b) => clamp((t - a) / (b - a));
// Follows a list of [time, value...] with an eased move between each pair
const follow = (t, keys) => { const i = keys.findIndex((k) => k[0] > t); if (i < 0) return keys.at(-1).slice(1); if (!i) return keys[0].slice(1); const a = keys[i - 1], b = keys[i], p = io((t - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, n) => v + (b[n + 1] - v) * p); };

// [from, to, audience, step, heading, line]
const SAY = [
  [0, 3.7, '', '', 'Buying for a<br>Hot Wheels collector?', 'Which ones do they already have?'],
  [3.7, 9.7, 'own', 1, 'Scan your cars', 'Each one joins your collection.'],
  [9.7, 13.9, 'own', 2, 'List the cars<br>you want', ''],
  [13.9, 17.8, 'own', 3, 'Share your link', 'Send it to family and friends.'],
  [17.8, 21, 'buy', 1, 'Open their link<br>in the shop', ''],
  [21, 25, 'buy', 2, 'Photograph the car', ''],
  [25, 29, 'buy', '', 'Yes: they have it', 'Leave this one on the peg.'],
  [29, 32.1, 'buy', '', 'Check another', ''],
  [32.1, 35.9, 'buy', '', 'Wanted: buy it', "It's on their want list."],
  [35.9, 99, '', '', 'Buy a car they want', ''],
];
const ZONE = [['own', 3.7, 17.8, 'For collectors'], ['buy', 17.8, 35.9, 'For gift buyers']];
// When each phone screen is up, when the shutter fires, and where the finger taps
const UP = { mine: [7.3, 9.8], wants: [9.8, 14], share: [14, 17.75], ask: [17.75, 21], wait1: [23.7, 25], yes: [25, 29.2], wait2: [31.1, 32.1], want: [32.1, 99] };
const SHOTS = [6.9, 23.4, 30.8];
const TAPS = [[6.7, 180, 566], [10.9, 252, 326], [15.6, 262, 432], [20.4, 252, 428], [23.2, 180, 566], [28.8, 252, 474], [30.6, 180, 566]];

export function howto(box, { link = 'tinycarcollection.malgordon.com' } = {}) {
  const row = (k, name, line, cls = '') => `<div class="hr ${cls}"><i style="background-image:url(/howto/${k}.webp)"></i><div><h3>${name}</h3><p>${line}</p></div></div>`;
  const wait = (k) => `<div class="panel wait"><div class="hf">${card(k)}</div><div class="road">${SVG}</div><h2>Checking</h2></div>`;
  const pic = (id, title, line) => `<div class="his"><p>${title}</p><div><figure><img alt="" src="/cars/${id}.webp"><figcaption>${line}</figcaption></figure></div></div>`;
  const screens = {
    mine: `<div class="hsub"><b>Your cars</b></div>${row('w1', 'McLaren W1', 'Orange, 2025', 'hnew')}${row('audi', "'94 Audi Avant RS2", 'Yellow, 2026')}${row('rs', 'Porsche 911 Carrera RS 2.7', 'Red, 2024')}`,
    wants: `<div class="hsub"><b>Your want list</b></div><div class="panel"><span class="btn go">Add a car you want</span></div>${row('gt3rs', 'Porsche 911 GT3 RS', 'Turquoise, 2027', 'hnew')}${row('gt3', 'Porsche 911 GT3', 'Any version is fine')}`,
    share: `<div class="panel"><h2>Share your collection</h2><p>Family and friends can see the cars you have and the ones you want.</p><div class="hurl">${link}<wbr>/u/sam</div><div class="stack"><span class="btn go hcopy">Copy link</span></div></div>`,
    ask: `<div class="panel ask1"><h2>Does Sam have this car?</h2><p>Take a photo of the front of the card. You'll see if they have it, or want it.</p><div class="stack"><span class="btn go">Take a photo</span><span class="btn">Choose a photo</span></div></div>`,
    wait1: wait('w1'), wait2: wait('gt3rs'),
    yes: `<section class="verdict yes"><div class="big"><b>Yes</b><p>They already have this one.</p></div><h3>McLaren W1</h3><p>Orange</p>${pic('TC004', 'The one they have', 'Orange, 2025')}</section><div class="panel"><div class="stack"><span class="btn go">Check another</span></div></div>`,
    want: `<section class="verdict want"><div class="big"><b>Wanted</b><p>It's on their want list. Buy it.</p></div><h3>Porsche 911 GT3 RS</h3><p>Turquoise</p>${pic('TC180', 'On their want list', 'Porsche 911 GT3 RS, 2027')}</section>`,
  };
  box.classList.add('howto'); box.setAttribute('aria-hidden', 'true');
  box.innerHTML = `<div class="hs"><div class="hw">${WALL.map((k, i) => `<div class="hp" style="left:${(i % 5 - 1) * PX}px;top:${(Math.floor(i / 5) - 1) * PY}px">${card(k)}<b class="peg"></b><em class="q">?</em>${STAMP[i] ? `<em class="st ${STAMP[i][0]}">${STAMP[i][1]}</em>` : ''}</div>`).join('')}</div>
  <div class="hph"><div class="hv"><u></u><u></u><u></u><u></u><s></s></div>${Object.entries(screens).map(([k, h]) => `<div class="hx" data-s="${k}"><div class="hy"><div class="ht">Tiny Car Collection</div>${h}</div></div>`).join('')}<div class="hl"></div></div>
  <div class="tap"></div>
  <div class="hh"><div class="hyel"></div>${ZONE.map((z) => `<div class="hwho ${z[0]}">${z[3]}</div>`).join('')}<div class="hend"><b>${link}</b>Free for collectors.<br>Gift buyers don't need an account.</div>${SAY.map((s) => `<div class="hq ${s[2]} ${s[3] ? 'step' : ''}">${s[3] ? `<span>${s[3]}</span>` : ''}<div><h3>${s[4]}</h3>${s[5] ? `<p>${s[5]}</p>` : ''}</div></div>`).join('')}</div></div>`;
  const $ = (q) => box.querySelector(q), all = (q) => [...box.querySelectorAll(q)];
  const stage = $('.hs'), wall = $('.hw'), pegs = all('.hp'), phone = $('.hph'), view = $('.hv'), flash = $('.hl'), tap = $('.tap'), band = $('.hh'), yellow = $('.hyel'), end = $('.hend'), lines = all('.hq'), whos = all('.hwho'), asks = all('em.q'), tags = all('em.st'), copy = $('.hcopy'), roads = all('.road svg'), sc = {};
  all('.hx').forEach((x) => { sc[x.dataset.s] = x; });
  const yesIn = sc.yes.querySelector('.hy'), fresh = [[sc.mine.querySelector('.hnew'), 7.7], [sc.wants.querySelector('.hnew'), 11.4]];
  const fit = () => { stage.style.transform = `scale(${box.clientWidth / 360})`; };
  new ResizeObserver(fit).observe(box); fit();

  function seek(t) {
    // wall: which card is in the middle, and how close
    const [fx, fy, z, cy] = follow(t, [[0, 1.5 * PX, 14, .8, 402], [3, 1.5 * PX, 14, .86, 402], [3.7, 1.5 * PX, 14, .86, 402], [5.4, PX, 0, 1.22, 378], [28.9, PX, 0, 1.22, 378], [30.2, 2 * PX, 0, 1.22, 378], [35.8, 2 * PX, 0, 1.22, 378], [37, 2 * PX, 8, .67, 470], [41, 2 * PX, 8, .69, 470]]);
    const jx = Math.sin(t * 1.7) * 2.2, jy = Math.sin(t * 2.3 + 1) * 1.8, hand = span(t, 4.5, 5.4) * (1 - span(t, 35.5, 36.5));
    wall.style.transform = `translate(${180 + jx * hand}px,${cy + jy * hand}px) scale(${z}) translate(${-fx}px,${-fy}px)`;
    pegs.forEach((p, i) => { const d = .05 + (i % 5) * .08 + (2 - Math.floor(i / 5)) * .14, k = span(t, d, d + .45), sw = t > d + .3 ? Math.sin((t - d - .3) * 7) * 5 * Math.exp(-(t - d - .3) * 1.9) : 0; p.style.transform = `translateY(${(1 - out(k)) * -520}px) rotate(${sw}deg)`; });
    asks.forEach((e, i) => { const k = span(t, 1.5 + (i * 7 % 15) * .05, 1.85 + (i * 7 % 15) * .05), o = 1 - span(t, 3.7, 4.1); e.style.opacity = k ? o : 0; e.style.transform = `scale(${pop(k)})`; });
    tags.forEach((e, i) => { const k = span(t, 37 + i * .4, 37.4 + i * .4); e.style.opacity = k ? 1 : 0; e.style.transform = `rotate(${[-4, 3, -3][i]}deg) scale(${pop(k)})`; });
    const camera = (t > 3.7 && t < 7.3) || (t >= 21 && t < 23.7) || (t >= 29.2 && t < 31.1);
    phone.style.boxShadow = `0 0 0 1px #33445f,0 18px 40px rgb(7 24 54/.5),0 0 0 900px rgb(11 23 48/${.5 * io(span(t, 4, 4.8)) * (1 - io(span(t, 35.8, 36.6)))})`;
    // The collector's phone leaves to the left as the buyer's comes in from the right
    const up = out(span(t, 4, 4.9)), away = io(span(t, 35.8, 36.7)), swap = t < 17.75 ? -io(span(t, 17.2, 17.75) / 2) * 2 : 1 - out(span(t, 17.75, 18.4));
    phone.style.transform = `translate(${swap * 380}px,${(1 - up) * 520 + away * 520}px)`;
    phone.style.visibility = up && away < 1 ? 'visible' : 'hidden';
    view.style.opacity = camera ? 1 : 0;
    const lock = t < 10 ? io(span(t, 5.6, 6.1)) : t < 26 ? io(span(t, 22, 22.5)) : io(span(t, 30.1, 30.5));
    view.style.setProperty('--in', `${14 - lock * 14}px`); view.style.color = lock > .9 ? '#ffcb05' : '#0b2a5b';
    for (const k in UP) { const [a, b] = UP[k], on = t >= a && t < b, rise = k === 'yes' || k === 'want'; sc[k].style.visibility = on || (k === 'wait1' && t >= 25 && t < 25.45) || (k === 'wait2' && t >= 32.1 && t < 32.55) ? 'visible' : 'hidden'; sc[k].style.transform = `translateY(${rise ? (1 - out(span(t, a, a + .45))) * 460 : 0}px)`; sc[k].style.opacity = k === 'ask' || k === 'yes' ? 1 - span(t, b - .2, b) : 1; }
    fresh.forEach(([e, s]) => { const k = out(span(t, s, s + .5)); e.style.height = `${k * 128}px`; e.style.paddingBlock = `${k * 12}px`; e.style.opacity = k; e.style.overflow = 'hidden'; });
    copy.textContent = t > 15.7 ? 'Link copied' : 'Copy link';
    yesIn.style.transform = `translateY(${-io(span(t, 27.5, 28.3)) * 354}px)`;
    roads.forEach((r) => { r.style.left = `${-24 + ((t * .62) % 1) * 124}%`; });
    flash.style.opacity = Math.max(...SHOTS.map((s) => (t < s ? 0 : 1 - span(t, s, s + .45))));
    // finger
    const tp = TAPS.find(([s]) => t > s - .7 && t < s + .5);
    if (tp) { const [s, x, y] = tp, near = out(span(t, s - .7, s - .15)), press = 1 - .22 * Math.sin(Math.PI * span(t, s - .1, s + .15)); tap.style.opacity = near * (1 - span(t, s + .25, s + .5)); tap.style.transform = `translate(${x + (1 - near) * 46}px,${y + (1 - near) * 70}px) scale(${press})`; tap.style.boxShadow = `0 0 0 ${span(t, s, s + .4) * 26}px rgb(255 203 5/${.55 * (1 - span(t, s, s + .4))})`; } else tap.style.opacity = 0;
    // words: blue band for collectors, yellow for buyers
    lines.forEach((l, i) => { const [a, b] = SAY[i], x = a ? out(span(t, a + .12, a + .5)) : 1, o = io(span(t, b - .12, b + .1)); l.style.opacity = Math.min(x, 1 - o); l.style.transform = `translateY(${(1 - x) * 26 - o * 18}px)`; });
    whos.forEach((w, i) => { const [, a, b] = ZONE[i]; w.style.opacity = Math.min(span(t, a + .1, a + .4), 1 - span(t, b - .1, b + .1)); });
    const wipe = t < 30 ? 1 - io(span(t, 17.4, 18)) : -io(span(t, 35.6, 36.2)); yellow.style.transform = `translateX(${wipe * 100}%)`;
    band.style.height = `${follow(t, [[0, 178], [35.9, 178], [36.9, 296]])[0]}px`;
    const e = out(span(t, 36.7, 37.3)); end.style.opacity = e; end.style.transform = `translateY(${(1 - e) * 24}px)`;
  }
  let raf = 0, at = 0, last = 0;
  const tick = (now) => { at = (at + Math.min(.1, (now - last) / 1000)) % LENGTH; last = now; seek(at); raf = requestAnimationFrame(tick); };
  const it = { seek: (t) => { at = t; seek(t); }, play() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }, pause() { cancelAnimationFrame(raf); raf = 0; }, get playing() { return !!raf; } };
  seek(0); return it;
}

// The strip visitors see above a collection: a small version that plays by itself, and a big one when tapped.
// The front page also speaks to collectors; anyone else's page is only about buying for them.
export function howStrip({ name, base, wants }) {
  const N = esc(name), front = !base;
  const el = document.createElement('section'); el.className = 'gift how'; el.setAttribute('aria-label', 'How it works');
  el.innerHTML = `<button class="film" aria-label="Watch how it works"><span></span></button><div><h2>${front ? 'Buying for a collector?' : `Buying ${N} a car?`}</h2><p>Photograph it in the shop to see if they have it, or want it.</p><div class="stack"><a class="btn go" href="${esc(base)}/gift">Check a car${front ? ` for ${N}` : ''}</a>${wants ? `<a class="btn" href="${esc(base)}/wants">See ${N}'s want list</a>` : ''}${front ? '<a class="btn" href="/join">Collectors: start yours</a>' : ''}</div><button class="link">See how it works</button></div>`;
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches, small = howto(el.querySelector('.film span'));
  small.seek(still ? 34 : 0);
  let seen = false; const go = () => (seen && !still && !document.querySelector('.howbig[open]') && !document.hidden ? small.play() : small.pause());
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(el);
  document.addEventListener('visibilitychange', go);
  const big = () => {
    const d = document.createElement('dialog'); d.className = 'howbig'; d.setAttribute('aria-label', 'How it works');
    d.innerHTML = `<div class="stagebox"></div><p class="sr">Collectors photograph their cars, list the ones they want and share a link. Gift buyers open the link in the shop and photograph a car. Yes means the collector has it. Wanted means it is on their want list. No means they don't have it.</p><div class="howbar"><button class="btn" data-a="play">Pause</button><button class="btn" data-a="close">Close</button></div>`;
    document.body.append(d); d.showModal(); small.pause();
    const a = howto(d.querySelector('.stagebox')), b = d.querySelector('[data-a=play]'); a.play();
    const flip = () => { a.playing ? a.pause() : a.play(); b.textContent = a.playing ? 'Pause' : 'Play'; };
    b.onclick = flip; d.querySelector('.stagebox').onclick = flip; d.querySelector('[data-a=close]').onclick = () => d.close();
    d.addEventListener('close', () => { a.pause(); d.remove(); go(); });
  };
  el.querySelectorAll('button').forEach((b) => { b.onclick = big; });
  return el;
}
