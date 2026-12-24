// Puts the right title, description and picture in a page, so shared links preview properly
const SITE = 'https://tinycarcollection.malgordon.com';
const esc = (s) => String(s).replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`);
export function preview(html, { title, desc, path, image, alt }) {
  const set = (h, attr, v) => h.replace(new RegExp(`(<meta ${attr} content=")[^"]*`), (_, a) => a + esc(v));
  let h = html.replace(/<title>[^<]*/, () => `<title>${esc(title)}`).replace(/(<link rel="canonical" href=")[^"]*/, (_, a) => a + esc(SITE + path));
  for (const [k, v] of [['name="description"', desc], ['property="og:title"', title], ['property="og:description"', desc], ['property="og:url"', SITE + path], ['name="twitter:title"', title], ['name="twitter:description"', desc]]) h = set(h, k, v);
  if (path !== '/') h = h.replace(/<script type="application\/ld\+json">.*?<\/script>\n?/s, '');
  if (image) {
    // Drop the site's second, square picture so the car's own is the only choice
    h = h.replace(/(<meta property="og:image" content="[^"]*og-square[\s\S]*?og:image:alt"[^>]*>\n)/, '');
    for (const [k, v] of [['property="og:image"', SITE + image], ['property="og:image:type"', 'image/jpeg'], ['property="og:image:alt"', alt], ['name="twitter:image"', SITE + image], ['name="twitter:image:alt"', alt]]) h = set(h, k, v);
  }
  return h;
}
