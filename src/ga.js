// Which pages get Google Analytics. Members' pages never do, whatever the address looks like.
export const gaTag = (id, path) => {
  let p; try { p = decodeURIComponent(path); } catch { return ''; }
  return /^G-[A-Z0-9]+$/.test(id || '') && !/^\/+u(\/|$)/i.test(p) ? `<meta name="ga-id" content="${id}"><script type="module" src="/ga.js"></script>` : '';
};
