// Share buttons. Plain links, so no social network's code or tracking runs on the site.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TO = {
  WhatsApp: (s) => `https://wa.me/?text=${s.both}`,
  Facebook: (s) => `https://www.facebook.com/sharer/sharer.php?u=${s.url}`,
  X: (s) => `https://twitter.com/intent/tweet?text=${s.text}&url=${s.url}`,
  Threads: (s) => `https://www.threads.net/intent/post?text=${s.both}`,
  Reddit: (s) => `https://www.reddit.com/submit?url=${s.url}&title=${s.text}`,
  Pinterest: (s) => `https://www.pinterest.com/pin/create/button/?url=${s.url}&media=${s.image}&description=${s.text}`,
  Email: (s) => `mailto:?subject=${s.text}&body=${s.both}`,
};
export const links = ({ url, text, image }) => {
  const e = encodeURIComponent, s = { url: e(url), text: e(text), both: e(`${text}\n${url}`), image: e(image) };
  return Object.entries(TO).map(([name, f]) => [name, f(s)]);
};
export const shareRow = (s) => `<div class="share" data-url="${esc(s.url)}" data-text="${esc(s.text)}">${navigator.share ? '<button data-do="share" class="main">Share…</button>' : ''}<button data-do="copy"${navigator.share ? '' : ' class="main"'}>Copy link</button>${links(s).map(([n, u]) => `<a href="${esc(u)}"${n === 'Email' ? '' : ' target="_blank"'} rel="noopener">${n}</a>`).join('')}</div>`;
document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('.share button'); if (!b) return;
  const { url, text } = b.parentElement.dataset;
  if (b.dataset.do === 'share') { try { await navigator.share({ title: text, text, url }); } catch { /* closed without sharing */ } return; }
  try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch { prompt('Copy this link', url); }
  setTimeout(() => { b.textContent = 'Copy link'; }, 2000);
});
