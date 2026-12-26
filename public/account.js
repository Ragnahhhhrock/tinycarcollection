// Join, sign in, reset password, account settings and the list of collectors
import { shareRow } from '/share.js';
const main = document.querySelector('#main'), $ = (s) => main.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CAR = '<svg viewBox="0 0 64 28" aria-hidden="true"><path d="M3 20v-6l9-3 9-7h18l10 7 11 3v6h-5M17 20h29M8 20H3"/><circle cx="12.5" cy="20" r="4.5"/><circle cx="50.5" cy="20" r="4.5"/></svg>';
const MSG = {
  username: 'Usernames are 3 to 20 letters, numbers or hyphens.', taken: 'That username is taken. Try another.', password_short: 'Use at least 10 characters for your password.',
  login: "That username and password don't match.", recovery: "That username and recovery code don't match.", current: "Your current password isn't right.", name: 'Enter a name.',
  join_full: "That's all the new accounts for today. Try again tomorrow.", slow_down: 'Too many tries. Wait a minute, then try again.', offline: "You're offline. Try again when you have signal.", signin: 'Sign in again to do that.',
};
const say = (e) => MSG[e.message] || "Something went wrong. Nothing was changed. Try again.";
async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) }).catch(() => { throw new Error('offline'); });
  const j = await r.json().catch(() => ({ error: 'server' })); if (!r.ok) throw new Error(j.error || 'server'); return j;
}
// Clears the offline copies, so the next person on this phone doesn't see them
const forget = () => { try { Object.keys(localStorage).filter((k) => k.startsWith('tcc-')).forEach((k) => localStorage.removeItem(k)); } catch { /* private mode */ } };
const field = (name, label, type, auto, hint = '', more = '') => `<label>${label}<input name="${name}" type="${type}" autocomplete="${auto}" required ${more}>${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
const USER = 'autocapitalize="none" spellcheck="false" maxlength="20"', PASS = 'minlength="10" maxlength="200"';

function wire(form, send, then) {
  form.onsubmit = async (e) => {
    e.preventDefault(); const b = form.querySelector('.btn'), was = b.textContent; b.disabled = true; b.textContent = 'One moment…';
    form.querySelector('.bad-news')?.remove();
    try { await then(await send(Object.fromEntries(new FormData(form)))); } catch (x) { b.insertAdjacentHTML('beforebegin', `<p class="bad-news" role="alert">${esc(say(x))}</p>`); }
    b.disabled = false; b.textContent = was;
  };
}
function savedCode(r) {
  main.innerHTML = `<div class="panel"><h2>Save your recovery code</h2><p>This is the only way back in if you forget your password. It won't be shown again. Take a screenshot or write it down.</p><div class="code">${esc(r.recovery)}</div><div class="stack"><button class="btn" id="copy">Copy code</button><a class="btn go" href="${esc(r.me.base)}">I've saved it</a></div></div>`;
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(r.recovery); $('#copy').textContent = 'Copied'; } catch { $('#copy').textContent = 'Press and hold the code to copy it'; } };
  scrollTo(0, 0);
}
const VIEWS = {
  '/join'() {
    main.innerHTML = `<div class="panel"><h2>Start your own collection</h2><p>Free. List the cars you have and the ones you want, then share the link with anyone who buys you gifts.</p><form class="stack">${field('username', 'Username', 'text', 'username', `Shown on your collection and in its address. Don't use your full name.`, `${USER} minlength="3" pattern="[A-Za-z0-9\\-]+"`)}${field('password', 'Password', 'password', 'new-password', 'At least 10 characters.', PASS)}<button class="btn go">Create account</button></form><p class="credit">Only people you give the link to can see your cars, until you change that. Under 13? Ask a parent to set this up. <a href="/privacy">Privacy</a></p><a class="btn quiet" href="/signin">I already have an account</a></div>`;
    wire($('form'), (v) => api('/join', 'POST', v), (r) => { forget(); savedCode(r); });
  },
  '/signin'() {
    main.innerHTML = `<div class="panel"><h2>Sign in</h2><form class="stack">${field('username', 'Username', 'text', 'username', '', USER)}${field('password', 'Password', 'password', 'current-password')}<button class="btn go">Sign in</button></form><div class="stack"><a class="btn quiet" href="/recover">Forgot your password?</a><a class="btn quiet" href="/join">Create an account</a></div></div>`;
    wire($('form'), (v) => api('/login', 'POST', v), (r) => { forget(); location.href = r.me.base || '/'; });
  },
  '/recover'() {
    main.innerHTML = `<div class="panel"><h2>Reset your password</h2><p>You need the recovery code you were given when you joined.</p><form class="stack">${field('username', 'Username', 'text', 'username', '', USER)}${field('code', 'Recovery code', 'text', 'off', '', 'autocapitalize="characters" spellcheck="false" maxlength="30"')}${field('password', 'New password', 'password', 'new-password', 'At least 10 characters.', PASS)}<button class="btn go">Set new password</button></form></div>`;
    wire($('form'), (v) => api('/recover', 'POST', v), (r) => { forget(); savedCode(r); });
  },
  async '/account'() {
    const { me } = await api('/me'); if (!me) return location.replace('/signin');
    const out = '<button class="btn" id="out">Sign out</button>', done = async () => { await api('/logout', 'POST'); forget(); location.href = '/'; };
    if (me.admin) {
      main.innerHTML = `<div class="panel"><h2>Hi ${esc(me.name)}</h2><p>Your collection is the front page. Your password is APP_PASSCODE in Cloudflare. You can hide other people's collections from the Collectors page.</p><div class="stack"><a class="btn go" href="/collectors">See all collectors</a>${out}</div></div>`;
      $('#out').onclick = done; return;
    }
    const opt = (v, t, h) => `<label class="choice"><input type="radio" name="visibility" value="${v}" ${me.visibility === v ? 'checked' : ''}><span>${t}</span><span class="hint">${h}</span></label>`;
    const link = location.origin + me.base;
    main.innerHTML = `${me.hidden ? '<p class="bad-news">Malcolm has hidden this collection, so only you can see it.</p>' : ''}
    <div class="panel"><h2>Your account</h2><form class="stack" id="settings"><label>Name shown on your collection<input name="name" maxlength="30" required value="${esc(me.name)}"></label>
    <fieldset><legend>Who can see your cars</legend>${opt('public', 'Everyone', 'Listed on the Collectors page.')}${opt('link', 'Anyone with the link', 'Not listed anywhere.')}${opt('private', 'Only me', 'Links you have shared stop working.')}</fieldset><button class="btn go">Save</button></form></div>
    ${me.visibility === 'private' || me.hidden ? '' : `<div class="panel"><h3>Share your collection</h3><p>${esc(link.replace('https://', ''))}</p>${shareRow({ url: link, text: `${me.name}'s Tiny Car Collection`, image: location.origin + '/og-image.png' })}<h3>Share your gift check</h3><p>Someone buying you a car can photograph it in the shop and find out if you already have it, or if it's on your want list.</p>${shareRow({ url: link + '/gift', text: `Buying ${me.name} a car? Check here first`, image: location.origin + '/og-image.png' })}</div>`}
    <div class="panel"><h3>Change password</h3><form class="stack" id="pass"><input type="hidden" name="username" autocomplete="username" value="${esc(me.username)}">${field('current', 'Current password', 'password', 'current-password')}${field('password', 'New password', 'password', 'new-password', 'At least 10 characters. Signs out your other devices.', PASS)}<button class="btn">Change password</button></form></div>
    <div class="panel"><div class="stack">${out}</div></div>
    <div class="panel"><h3>Delete account</h3><p>Removes your account, cars and photos. This can't be undone. To keep a copy, download the CSV from your cars page first.</p><form class="stack" id="del">${field('password', 'Password', 'password', 'current-password')}<button class="btn bad">Delete my account</button></form><p class="credit"><a href="/privacy">Privacy</a></p></div>`;
    $('#out').onclick = done;
    const tell = (id, t) => { const f = $(id); f.querySelector('.ok')?.remove(); f.insertAdjacentHTML('beforeend', `<p class="ok" role="status">${t}</p>`); };
    wire($('#settings'), (v) => api('/me', 'PATCH', v), async () => { await VIEWS['/account'](); tell('#settings', 'Saved.'); });
    wire($('#pass'), (v) => api('/password', 'POST', v), () => { $('#pass').reset(); tell('#pass', 'Password changed.'); });
    wire($('#del'), async (v) => { if (!confirm('Delete your account and all your cars? This can\'t be undone.')) return null; return api('/me', 'DELETE', v); }, (r) => { if (r) { forget(); location.href = '/'; } });
  },
  async '/collectors'() {
    const { collectors: l, me } = await api('/collectors');
    main.innerHTML = `<div class="head"><h2>Collectors</h2><p>Collections people have chosen to share.</p></div>${l.map((c) => `<div class="who"><a href="${esc(c.base)}"><div class="pic">${CAR}${c.image ? `<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(c.image)}/revision/latest/scale-to-width-down/320">` : ''}</div><div><h3>${esc(c.name)}</h3><p>${c.cars} ${c.cars === 1 ? 'car' : 'cars'}${c.hidden ? ', hidden' : me?.admin && c.visibility === 'link' ? ', link only' : ''}</p></div></a>${me?.admin && c.username !== me.username ? `<button class="btn" data-hide="${esc(c.username)}" data-now="${c.hidden}">${c.hidden ? 'Show' : 'Hide'}</button>` : ''}</div>`).join('')}${me ? '' : '<div class="panel"><h3>Add yours</h3><div class="stack"><a class="btn go" href="/join">Start your own collection</a></div></div>'}${me?.admin ? '' : '<div class="panel"><h3>Like the site?</h3><div class="stack"><a class="btn" target="_blank" rel="noopener" href="https://donate.stripe.com/28E28jdyxc0lfZC0UcaAw0v">Buy Malcolm a Hot Wheels, $5</a></div></div>'}`;
    main.querySelectorAll('[data-hide]').forEach((b) => { b.onclick = async () => { b.disabled = true; try { await api('/hide', 'POST', { username: b.dataset.hide, hidden: b.dataset.now !== '1' }); VIEWS['/collectors'](); } catch (e) { b.disabled = false; alert(say(e)); } }; });
  },
};
document.addEventListener('error', (e) => { if (e.target.closest?.('.pic')) e.target.remove(); }, true);
async function start() {
  const view = VIEWS[location.pathname.toLowerCase().replace(/\/+$/, '')] || VIEWS['/account'];
  try { await view(); if (view !== VIEWS['/account']) api('/me').then(({ me }) => { if (!me) Object.assign(document.querySelector('#side'), { href: '/signin', textContent: 'Sign in' }); }).catch(() => {}); }
  catch (e) { main.innerHTML = `<div class="empty"><p>${esc(say(e))}</p><button class="btn" id="retry">Try again</button></div>`; $('#retry').onclick = start; }
}
start();
