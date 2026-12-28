// Google Analytics. The Worker adds this to pages when GA_ID is set, but never to a member's collection (/u/...):
// Google's script reports the page's real address by itself, which would give away usernames.
// Google counts the first page. This adds the moves inside the app.
const id = document.querySelector('meta[name="ga-id"]').content, layer = window.dataLayer ||= [];
function gtag() { layer.push(arguments); } // Google's script needs the arguments object itself
let last = location.pathname;
const moved = () => {
  if (location.pathname === last || /^\/u\//i.test(location.pathname)) return;
  const from = location.origin + last; last = location.pathname;
  const at = { page_location: location.origin + last, page_title: document.title, page_referrer: from };
  gtag('set', at); gtag('event', 'page_view', at);
};
gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
gtag('js', new Date());
gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
for (const k of ['pushState', 'replaceState']) { const was = history[k]; history[k] = function (...a) { was.apply(this, a); setTimeout(moved); }; }
addEventListener('popstate', () => setTimeout(moved));
document.head.append(Object.assign(document.createElement('script'), { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${id}` }));
