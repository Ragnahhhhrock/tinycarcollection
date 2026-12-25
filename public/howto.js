// The "how the photo check works" animation. Every frame is worked out from the time alone, so the
// same code plays on the home page and is filmed for the video (tools/film_howto.py).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const LENGTH = 32;
const CARS = { lime: ["'70 Dodge Power Wagon", '41'], red: ["'70 Dodge Power Wagon", 'red'], f40: ['Ferrari F40 Competizione', '126'], gulf: ['Aston Martin Vantage GTE', '91'], bmw: ['BMW 2002', '116'], vette: ['Greenwood Corvette', '121'], f1: ['McLaren F1', '181'] };
const WALL = ['vette', 'f1', 'bmw', 'f40', 'gulf', 'bmw', 'f40', 'lime', 'red', 'f1', 'gulf', 'f40', 'vette', 'bmw', 'gulf'];
const SVG = '<svg viewBox="0 0 64 28"><path d="M3 20v-6l9-3 9-7h18l10 7 11 3v6h-5M17 20h29M8 20H3"/><circle cx="12.5" cy="20" r="4.5"/><circle cx="50.5" cy="20" r="4.5"/></svg>';
const PX = 176, PY = 252;
const card = (k, more = '') => `<div class="hc"><i></i><h4>${CARS[k][0]}</h4><div class="hb"><img alt="" src="/howto/${CARS[k][1]}.webp"></div>${more}</div>`;

const clamp = (x) => Math.max(0, Math.min(1, x));
const io = (x) => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const out = (x) => 1 - (1 - clamp(x)) ** 4;
const pop = (x) => { x = clamp(x); return x === 0 ? 0 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2; };
const span = (t, a, b) => clamp((t - a) / (b - a));
// Follows a list of [time, value...] with an eased move between each pair
const follow = (t, keys) => { let i = keys.findIndex((k) => k[0] > t); if (i < 0) return keys.at(-1).slice(1); if (!i) return keys[0].slice(1); const a = keys[i - 1], b = keys[i], p = io((t - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, n) => v + (b[n + 1] - v) * p); };

export function howto(box, { name = 'Malcolm', they = false, link = 'tinycarcollection.malgordon.com/gift' } = {}) {
  const N = esc(name), he = they ? 'they' : 'he', He = they ? 'They' : 'He', has = they ? 'have' : 'has', hasnt = they ? "don't have" : "doesn't have";
  const his = `<div class="his"><p>The one ${he} ${has}</p><div><figure><div class="hf">${card('lime')}</div><figcaption>Lime/white #218, 2025</figcaption></figure></div></div>`;
  const again = '<div class="panel"><div class="stack"><span class="btn go">Check another</span></div></div>';
  const wait = (k) => `<div class="panel wait"><div class="hf">${card(k)}</div><div class="road">${SVG}</div><h2>Checking</h2></div>`;
  const screens = {
    ask: `<div class="panel ask1"><h2>Does ${N} have this car?</h2><p>Take a photo of the front of the card. More than one car is fine.</p><div class="stack"><span class="btn go">Take a photo</span><span class="btn">Choose a photo</span></div></div>`,
    wait1: wait('lime'), wait2: wait('red'),
    yes: `<section class="verdict yes"><div class="big"><b>Yes</b><p>${He} already ${has} this one.</p></div><h3>'70 Dodge Power Wagon</h3><p>Lime/white</p>${his}</section>${again}`,
    no: `<section class="verdict no"><div class="big"><b>No</b><p>${He} ${has} this car, but not in this colour. Good gift.</p></div><h3>'70 Dodge Power Wagon</h3><p>Red</p>${his}</section>`,
  };
  const say = [
    [0, 3.3, '', `Buying ${N}<br>a toy car?`, `Find out if ${he} already ${has} it.`],
    [3.3, 7.6, 1, 'Open this page', link.replace('/', '<wbr>/')],
    [7.6, 11.3, 2, 'Photograph the front of the card', ''],
    [11.3, 14, 3, 'Wait a few seconds', ''],
    [14, 18.2, '', `Yes: ${he} ${has} it`, 'Leave this one on the peg.'],
    [18.2, 23.2, '', 'Now try another', 'Same car, different colour.'],
    [23.2, 27, '', 'No: buy it', `${He} ${hasnt} this colour.`],
    [27, 99, '', 'Check before<br>you buy', ''],
  ];
  box.classList.add('howto'); box.setAttribute('aria-hidden', 'true');
  box.innerHTML = `<div class="hs"><div class="hw">${WALL.map((k, i) => `<div class="hp" style="left:${(i % 5 - 1) * PX}px;top:${(Math.floor(i / 5) - 1) * PY}px">${card(k, i === 7 ? '<em class="y">Yes</em>' : i === 8 ? '<em class="n">No</em>' : '')}</div>`).join('')}</div>
  <div class="hph"><div class="hv"><u></u><u></u><u></u><u></u><s></s></div>${Object.entries(screens).map(([k, h]) => `<div class="hx" data-s="${k}"><div class="hy"><div class="ht">Tiny Car Collection</div>${h}</div></div>`).join('')}<div class="hl"></div></div>
  <div class="tap"></div>
  <div class="hh"><div class="hend"><b>${link.replace('/', '<br>/')}</b><p>No account needed.</p></div>${say.map((s) => `<div class="hq ${s[2] ? 'step' : ''}">${s[2] ? `<span>${s[2]}</span>` : ''}<div><h3>${s[3]}</h3>${s[4] ? `<p>${s[4]}</p>` : ''}</div></div>`).join('')}</div></div>`;
  const $ = (q) => box.querySelector(q), all = (q) => [...box.querySelectorAll(q)];
  const stage = $('.hs'), wall = $('.hw'), pegs = all('.hp'), phone = $('.hph'), view = $('.hv'), flash = $('.hl'), tap = $('.tap'), band = $('.hh'), end = $('.hend'), lines = all('.hq'), tags = all('em'), sc = {};
  all('.hx').forEach((x) => { sc[x.dataset.s] = x; });
  const roads = all('.road svg'), yesIn = sc.yes.querySelector('.hy');
  const fit = () => { stage.style.transform = `scale(${box.clientWidth / 360})`; };
  new ResizeObserver(fit).observe(box); fit();

  // when each phone screen is up: [from, to]
  const UP = { ask: [0, 7.7], wait1: [11, 14], yes: [14, 19], wait2: [21.5, 23.2], no: [23.2, 99] };
  const TAPS = [[6.9, 252, 440], [10.6, 180, 566], [18.6, 252, 474], [21.1, 180, 566]];
  function seek(t) {
    // wall: which card is in the middle, and how close
    const [fx, fy, z] = follow(t, [[0, 1.5 * PX, 14, .8], [2.6, 1.5 * PX, 14, .86], [3.6, 1.5 * PX, 14, .86], [4.4, PX, 0, .92], [7.5, PX, 0, .92], [9.2, PX, 0, 1.28], [18.8, PX, 0, 1.28], [20.2, 2 * PX, 0, 1.28], [26.9, 2 * PX, 0, 1.28], [28.1, 1.5 * PX, -6, .96], [32, 1.5 * PX, -6, .99]]);
    const cy = follow(t, [[0, 402], [7.5, 402], [9.2, 378], [26.9, 378], [28.1, 470]])[0];
    const hand = span(t, 8, 9) * (1 - span(t, 26.5, 27.5)), jx = hand * Math.sin(t * 1.7) * 2.2, jy = hand * Math.sin(t * 2.3 + 1) * 1.8;
    wall.style.transform = `translate(${180 + jx}px,${cy + jy}px) scale(${z}) translate(${-fx}px,${-fy}px)`;
    pegs.forEach((p, i) => { const d = .1 + (i % 5) * .09 + (2 - Math.floor(i / 5)) * .16, k = span(t, d, d + .5), sw = t > d + .3 ? Math.sin((t - d - .3) * 7) * 5 * Math.exp(-(t - d - .3) * 1.9) : 0; p.style.transform = `translateY(${(1 - out(k)) * -520}px) rotate(${sw}deg)`; });
    // last scene: the two answers stamped on the two cards
    tags.forEach((e, i) => { const k = span(t, 28.1 + i * .35, 28.5 + i * .35); e.style.opacity = k ? 1 : 0; e.style.transform = `rotate(${i ? 5 : -5}deg) scale(${pop(k)})`; });
    const camera = (t > 7.7 && t < 11) || (t >= 19 && t < 21.5);
    phone.style.setProperty('--dim', .5 * io(span(t, 3.4, 4.2)) * (1 - io(span(t, 26.8, 27.6))));
    // phone comes up, stays, leaves
    const up = out(span(t, 3.5, 4.4)), away = io(span(t, 26.8, 27.7));
    phone.style.transform = `translateY(${(1 - up) * 520 + away * 520}px)`;
    phone.style.visibility = up && away < 1 ? 'visible' : 'hidden';
    view.style.opacity = camera ? 1 : 0;
    const lock = Math.max(io(span(t, 9.2, 9.8)) * (t < 12), io(span(t, 20.2, 20.7)) * (t > 12));
    view.style.setProperty('--in', `${14 - lock * 14}px`); view.style.color = lock > .9 ? '#ffcb05' : '#0b2a5b';
    for (const k in UP) { const [a, b] = UP[k], on = t >= a && t < b; sc[k].style.visibility = on ? 'visible' : 'hidden'; if (on) { const slide = k === 'yes' || k === 'no' ? out(span(t, a, a + .45)) : 1; sc[k].style.transform = `translateY(${(1 - slide) * 460}px)`; sc[k].style.opacity = b < 99 && k !== 'wait1' && k !== 'wait2' ? 1 - span(t, b - .25, b) : 1; } }
    // his screen stays under the answer while it slides up
    if (t >= 14 && t < 14.45) { sc.wait1.style.visibility = 'visible'; } if (t >= 23.2 && t < 23.65) { sc.wait2.style.visibility = 'visible'; }
    yesIn.style.transform = `translateY(${-io(span(t, 17.2, 18.1)) * 292}px)`;
    roads.forEach((r) => { r.style.left = `${-24 + ((t * .62) % 1) * 124}%`; });
    flash.style.opacity = Math.max(...[10.75, 21.25].map((s) => (t < s ? 0 : 1 - span(t, s, s + .45))));
    // finger
    const tp = TAPS.find(([s]) => t > s - .7 && t < s + .5);
    if (tp) { const [s, x, y] = tp, near = out(span(t, s - .7, s - .15)), press = 1 - .22 * Math.sin(Math.PI * span(t, s - .1, s + .15)); tap.style.opacity = near * (1 - span(t, s + .25, s + .5)); tap.style.transform = `translate(${x + (1 - near) * 46}px,${y + (1 - near) * 70}px) scale(${press})`; tap.style.boxShadow = `0 0 0 ${span(t, s, s + .4) * 26}px rgb(255 203 5/${.55 * (1 - span(t, s, s + .4))})`; } else tap.style.opacity = 0;
    // words
    lines.forEach((l, i) => { const [a, b] = say[i], x = a ? out(span(t, a + .12, a + .5)) : 1, o = io(span(t, b - .12, b + .1)); l.style.opacity = Math.min(x, 1 - o); l.style.transform = `translateY(${(1 - x) * 26 - o * 18}px)`; });
    band.style.height = `${follow(t, [[0, 178], [26.9, 178], [27.9, 318]])[0]}px`;
    const e = out(span(t, 27.7, 28.3)); end.style.opacity = e; end.style.transform = `translateY(${(1 - e) * 24}px)`;
  }
  let raf = 0, at = 0, last = 0;
  const tick = (now) => { at = (at + Math.min(.1, (now - last) / 1000)) % LENGTH; last = now; seek(at); raf = requestAnimationFrame(tick); };
  const it = { seek: (t) => { at = t; seek(t); }, play() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }, pause() { cancelAnimationFrame(raf); raf = 0; }, get playing() { return !!raf; } };
  seek(0); return it;
}

// The home page strip: a small version that plays by itself, and a big one when tapped
export function howStrip({ name, they, href }) {
  const N = esc(name), he = they ? 'they' : 'he', has = they ? 'have' : 'has', link = `tinycarcollection.malgordon.com${href}`;
  const el = document.createElement('section'); el.className = 'gift how'; el.setAttribute('aria-label', 'Photo check');
  el.innerHTML = `<button class="film" aria-label="Watch how the photo check works"><span></span></button><div><h2>Buying ${N} a car?</h2><p>Photograph it to find out if ${he} already ${has} it.</p><a class="btn go" href="${esc(href)}">Check a car</a><button class="link">See how it works</button></div>`;
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches, small = howto(el.querySelector('.film span'), { name, they, link });
  small.seek(still ? 16 : 0);
  let seen = false; const go = () => (seen && !still && !document.querySelector('.howbig[open]') && !document.hidden ? small.play() : small.pause());
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(el);
  document.addEventListener('visibilitychange', go);
  const big = () => {
    const d = document.createElement('dialog'); d.className = 'howbig'; d.setAttribute('aria-label', 'How the photo check works');
    d.innerHTML = `<div class="stagebox"></div><p class="sr">Open ${esc(link)}, take a photo of the front of the card and wait a few seconds. Yes means ${he} already ${has} the car. No means it is a good gift.</p><div class="howbar"><button class="btn" data-a="play">Pause</button><button class="btn" data-a="close">Close</button></div>`;
    document.body.append(d); d.showModal(); small.pause();
    const a = howto(d.querySelector('.stagebox'), { name, they, link }), b = d.querySelector('[data-a=play]'); a.play();
    const flip = () => { a.playing ? a.pause() : a.play(); b.textContent = a.playing ? 'Pause' : 'Play'; };
    b.onclick = flip; d.querySelector('.stagebox').onclick = flip; d.querySelector('[data-a=close]').onclick = () => d.close();
    d.addEventListener('close', () => { a.pause(); d.remove(); go(); });
  };
  el.querySelectorAll('button').forEach((b) => { b.onclick = big; });
  return el;
}
