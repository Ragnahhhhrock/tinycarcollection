// Builds a car from a short description: a body profile seen from the side, a cabin, wheels and a livery.
// Units: 1 = 10 mm of real toy, x forward, y up. Profile x runs from -1 (tail) to 1 (nose).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const std = (o) => new THREE.MeshStandardMaterial(o);
export const phys = (o) => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.1, roughness: 0.38, metalness: 0.25, side: THREE.DoubleSide, ...o });
export const chrome = () => std({ color: 0xe9edf0, metalness: 1, roughness: 0.14 });
export const dark = () => std({ color: 0x17191b, roughness: 0.75, side: THREE.DoubleSide });
export const glass = () => phys({ color: 0x141a1f, metalness: 0.1, roughness: 0.07 });
export const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
export const box = (g, mat, w, h, d, x, y, z, r = 0.04) => add(g, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat, x, y, z);
export const poly = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
export const slab = (pts, depth, bevel = 0.04) => { const g = new THREE.ExtrudeGeometry(pts instanceof THREE.Shape ? pts : poly(pts), { depth: Math.max(0.01, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 24 }); g.translate(0, 0, -depth / 2 + bevel); return g; };
export const flat = (pts, depth, bevel = 0.03) => { const g = slab(pts, depth, bevel); g.rotateX(-Math.PI / 2); return g; }; // pts are [x, -z]
export const cyl = (g, mat, r1, r2, len, x, y, z, axis = 'y', n = 28) => { const m = add(g, new THREE.CylinderGeometry(r1, r2, len, n), mat, x, y, z); if (axis === 'z') m.rotation.x = Math.PI / 2; if (axis === 'x') m.rotation.z = -Math.PI / 2; return m; };
export const ball = (g, mat, rx, ry, rz, x, y, z) => { const m = add(g, new THREE.SphereGeometry(1, 36, 22), mat, x, y, z); m.scale.set(rx, ry, rz); return m; };
export const group = () => { const parts = Object.fromEntries(['body', 'base', 'wheels'].map((k) => [k, new THREE.Group()])), root = new THREE.Group(); Object.values(parts).forEach((g) => root.add(g)); return { root, parts }; };

/* ---------- wheels ---------- */
const TINT = { gold: 0xc99432, bronze: 0x8d6238, orange: 0xe8641b, red: 0xc3201f, blue: 0x2f7fd0, yellow: 0xf0c419, pink: 0xe667a8, white: 0xf1f3f4, black: 0x111315, grey: 0x5d6469, chrome: 0xe9edf0 };
// Reads the wiki's wheel note, such as "Chrome rim, black MC5"
export function wheelStyle(t = '') {
  const s = t.toLowerCase().replace(/gray/g, 'grey').replace(/(chrome )(?=gold|orange|red|blue)/g, '');
  const rimBit = /([a-z]+)[ -](?:lip|rim)/.exec(s)?.[1], rest = s.replace(/([a-z]+)[ -](?:lip|rim)s?/g, '').replace(/ [&/] .*/, '');
  const col = (x) => Object.keys(TINT).find((k) => x.includes(k));
  const code = (/\b(?:ge|we|be|cb|cr|gb|bp|g|w|b|e|m)?(10sp|5sp|pr5|rsw|mc5|aerodisc|dd8|or6sp|baja5|lw|y5|j5|l4|oh5|fc3|trap5|ra6|rra|s5|lor|r5|wim)\b/.exec(s) || [])[1] || 'pr5';
  const pre = /\b(ge|we|be|cb|gb|g|w|b)(?:10sp|5sp|pr5|lw|rsw|e10sp)\b/.exec(s)?.[1]?.[0];
  const face = col(rest) || { g: 'grey', w: 'white', b: 'black' }[pre] || (/cb/.test(s) ? 'black' : 'chrome');
  const kind = { '10sp': 'ten', lw: 'lace', aerodisc: 'disc', l4: 'disc', wim: 'lace', dd8: 'eight', or6sp: 'off', baja5: 'off', lor: 'off', y5: 'y', trap5: 'trap', rra: 'eight', ra6: 'six', fc3: 'three' }[code] || 'five';
  return { kind, face, lip: col(rimBit || '') || face, tyre: /tan tire/.test(s) ? 0xc9a673 : 0x151617 };
}
export function wheel(st, R, width = 0.42) {
  const g = new THREE.Group(), w = width / 2, off = st.kind === 'off', rr = R * (off ? 0.62 : 0.78);
  const m = (k) => std({ color: TINT[k], metalness: k === 'white' ? 0.1 : k === 'black' ? 0.3 : 0.75, roughness: k === 'chrome' ? 0.16 : 0.36 }), face = m(st.face), lip = m(st.lip), rubber = std({ color: st.tyre, roughness: 0.65 }), hole = std({ color: 0x0b0c0d, roughness: 0.8 });
  const prof = [[rr, -w], [R * 0.93, -w], [R, -w * 0.75], [R, w * 0.75], [R * 0.93, w], [rr, w]].map(([x, y]) => new THREE.Vector2(x, y));
  add(g, new THREE.LatheGeometry(prof, 48), rubber).rotation.x = Math.PI / 2;
  if (off) for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, k = add(g, new THREE.BoxGeometry(R * 0.13, R * 0.12, width * 0.98), rubber, Math.cos(a) * R, Math.sin(a) * R, 0); k.rotation.z = a; }
  cyl(g, hole, rr, rr, w * 1.1, 0, 0, 0, 'z', 40);
  add(g, new THREE.TorusGeometry(rr, R * 0.055, 12, 52), lip, 0, 0, w * 0.94);
  const n = { ten: 10, lace: 18, eight: 8, five: 5, y: 5, trap: 5, six: 6, three: 3, off: 6 }[st.kind], z = w * 0.72;
  if (st.kind === 'disc') { cyl(g, face, rr * 0.97, rr * 0.97, 0.06, 0, 0, z, 'z', 44); add(g, new THREE.TorusGeometry(rr * 0.56, R * 0.035, 10, 40), hole, 0, 0, z + 0.03); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; cyl(g, hole, R * 0.045, R * 0.045, 0.02, Math.cos(a) * rr * 0.76, Math.sin(a) * rr * 0.76, z + 0.025, 'z', 10); } } else for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.31, fat = { lace: 0.028, ten: 0.05, eight: 0.07, five: 0.11, six: 0.1, off: 0.12, y: 0.07, trap: 0.08, three: 0.2 }[st.kind] * R;
    const arm = (t, x0, x1) => { const s = add(g, slab([[x0 - fat, 0.02], [x0 + fat, 0.02], [x1 + fat * (st.kind === 'five' ? 1.5 : 1), rr * 0.99], [x1 - fat * (st.kind === 'five' ? 1.5 : 1), rr * 0.99]], 0.08, 0.012), face, 0, 0, z - 0.03); s.rotation.z = t; };
    if (st.kind === 'y' || st.kind === 'trap') { arm(a, 0, rr * 0.2); arm(a, 0, -rr * 0.2); } else arm(a, 0, 0);
  }
  cyl(g, face, R * 0.17, R * 0.19, 0.1, 0, 0, z + 0.01, 'z', 20); ball(g, chrome(), R * 0.07, R * 0.07, R * 0.05, 0, 0, z + 0.07);
  return g;
}
export function axles(parts, st, xs, hw, radii, width) {
  xs.forEach((x, i) => { const R = radii[i] ?? radii[0]; cyl(parts.wheels, chrome(), 0.045, 0.045, hw * 2 - 0.1, x, R, 0, 'z', 12); for (const s of [1, -1]) { const w = wheel(st, R, width); w.position.set(x, R, s * (hw - (width || 0.42) / 2)); if (s < 0) w.rotation.y = Math.PI; parts.wheels.add(w); } });
}

/* ---------- livery ---------- */
const css = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c);
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const font = (px) => `800 ${px}px "Saira Condensed","Arial Narrow",sans-serif`;
function badge(c, x, y, r, text, bg, fg, square) {
  if (bg !== '-') { c.fillStyle = bg; c.beginPath(); if (square) c.rect(x - r, y - r, r * 2, r * 2); else c.arc(x, y, r, 0, 7); c.fill(); }
  if (!text) return; c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(r * 1.7); c.fillText(text, x, y + r * 0.08, r * 1.7);
}

/* ---------- body ---------- */
export function car(spec, look) {
  const o = { h: 3.6, W: 2.86, r: 0.52, a: [-0.6, 0.62], gy: 0.2, sm: 0.05, n: 0.16, m: 0.1, f: 0, fl: 0.03, rc: 0.16, lean: 0.2, gs: 0.06, crown: 0.05, ...spec };
  const { h, W } = o, out = group(), { body: B, base: U } = out.parts, R = [].concat(o.r), ax = o.a.map((x) => x * h), AR = R.map((r) => r + 0.11), rad = (i) => AR[i] ?? AR[0], wy = (i) => R[i] ?? R[0];
  const lerp = (p, x) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const [a, b] = [p[i - 1], p[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); } return p[p.length - 1][1]; };
  const soft = (p, k) => (x) => { if (!k) return lerp(p, x); let s = 0; for (let i = -4; i <= 4; i++) s += lerp(p, x + (i * k) / 4); return s / 9; };
  const mid = soft(o.b, o.sm), near = (x, i, k = 1.35) => Math.max(0, 1 - ((x * h - ax[i]) / (rad(i) * k)) ** 2);
  const bump = (x) => Math.max(near(x, 0), near(x, 1));
  const hw = (x) => { const a = Math.max(0, (x - 0.5) / 0.5), b = Math.max(0, (-x - 0.5) / 0.5); return (W / 2) * (1 - o.n * a ** 2.6 - o.m * b ** 2.6) + (o.ow ? 0 : o.fl * bump(x)); };
  const edge = (x) => { let y = mid(x) + o.f * bump(x); if (!o.ow) ax.forEach((c, i) => { const d = x * h - c; if (Math.abs(d) < rad(i)) y = Math.max(y, wy(i) + Math.sqrt(rad(i) ** 2 - d * d) + 0.07); }); return y; };
  const low = (x) => { let y = o.gy + 0.12 * Math.max(0, (Math.abs(x) - 0.88) / 0.12); if (!o.ow) ax.forEach((c, i) => { const d = x * h - c; if (Math.abs(d) < rad(i)) y = Math.max(y, wy(i) + Math.sqrt(rad(i) ** 2 - d * d)); }); return y; };
  const xs = []; { const N = 110; for (let i = 0; i <= N; i++) xs.push(-1 + (2 * i) / N); if (!o.ow) ax.forEach((c, i) => { for (const s of [-1, 1]) xs.push((c + s * rad(i)) / h, (c + s * (rad(i) - 0.004)) / h, (c + s * rad(i) * 0.97) / h, (c + s * rad(i) * 0.88) / h); }); xs.sort((a, b) => a - b); }
  const Ht = Math.max(o.g ? o.g[4] : 0, ...o.b.map((p) => p[1])) + 0.25;

  /* paint */
  let cab = () => 0; const zc = (x) => Math.min(hw(x), W / 2) - 0.1;
  if (o.g && !o.open) {
    const [rb, rr, rf, wb, H] = o.g, p = [[rb, mid(rb)], [rr, H], [rf, H], [wb, mid(wb)]], sf = soft(p, o.gs), a = mid(rb) - 0.08, b = mid(wb) - 0.08;
    cab = (x) => (x <= rb ? a : x >= wb ? b : Math.max(mid(x) - 0.06, sf(x)));
  }
  const px = 1024 / (2 * h), CH = Math.round(Ht * px), main = look.paint, sh = (x) => mid(x);
  const G = o.g && !o.open ? o.g : null, trim = '#14171a';
  const side = (flip) => {
    const cv = canvas(1024, CH), c = cv.getContext('2d'), X = (x) => (flip ? 1024 - ((x + 1) / 2) * 1024 : ((x + 1) / 2) * 1024), Y = (y) => CH - y * px, path = (p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); c.closePath(); };
    c.fillStyle = css(main); c.fillRect(0, 0, 1024, CH);
    const top = (x) => sh(x), run = (f0, f1, x0, x1) => { const p = []; for (let i = 0; i <= 40; i++) { const x = x0 + ((x1 - x0) * i) / 40; p.push([x, f1(x)]); } for (let i = 40; i >= 0; i--) { const x = x0 + ((x1 - x0) * i) / 40; p.push([x, f0(x)]); } path(p); };
    if (G && look.roof) { c.fillStyle = css(look.roof); run((x) => top(x) + 0.02, () => Ht, -1, 1); }
    for (const d of look.side || []) {
      const [k, ...v] = d; c.fillStyle = css(v[0]);
      if (k === 'band') { const [, a, b, x0 = -1, x1 = 1] = v; run((x) => a * top(x), (x) => b * top(x), x0, x1); c.fill(); }
      if (k === 'poly') { const p = []; for (let i = 1; i < v.length; i += 2) p.push([v[i], v[i + 1] * top(v[i])]); path(p); c.fill(); }
      if (k === 'num') { const [, x, text, fg = '#111', y = 0.6, r = 0.34, sq] = v; badge(c, X(x), Y(y * top(x)), r * px, text, v[0], fg, sq); }
      if (k === 'dots') { const [, x0, x1, n, r, seed = 3] = v; let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * rnd(), y = (0.3 + 0.62 * rnd()) * top(x); c.beginPath(); c.arc(X(x), Y(y), r * px * (0.6 + rnd() * 0.7), 0, 7); c.fill(); } }
      if (k === 'camo') { const [, n, seed = 5] = v; let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const x = -1 + 2 * rnd(), y = rnd() * 1.5; path([0, 1, 2, 3, 4].map((j) => [x + 0.14 * Math.cos(j * 1.26 + rnd()) * (0.5 + rnd()), y + 0.32 * Math.sin(j * 1.26 + rnd()) * (0.5 + rnd())])); c.fill(); } }
    }
    c.strokeStyle = 'rgba(0,0,0,.42)'; c.lineWidth = 2.2; const line = (p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); c.stroke(); };
    if (o.sill !== 0) { c.fillStyle = css(o.sill || trim); run(() => 0, () => o.gy + 0.13, -1, 1); c.fill(); }
    if (o.g && !o.nodoor) {
      const f = o.g[3] - 0.03, doors = o.doors || (o.four ? [f, (o.g[1] + f) / 2 - 0.02, o.g[1] - 0.02] : [f, o.open ? o.g[2] - 0.32 : Math.max(o.g[1] + 0.05, f - 0.46)]);
      for (const d of doors) line([[d, o.gy + 0.24], [d, top(d) - 0.02]]); line([[doors[0], o.gy + 0.24], [doors[doors.length - 1], o.gy + 0.24]]);
      doors.slice(1).forEach((d) => { c.fillStyle = 'rgba(15,17,19,.75)'; c.fillRect(X(d + 0.045) - 9, Y(top(d) - 0.2), 18, 4); });
    }
    if (G) {
      const [rb, rr, rf, wb, H] = G, roofLine = (x) => cab(x), e = 0.13, p = [], y0 = (x) => Math.max(edge(x), top(x)) + 0.07;
      const x0 = o.panel ?? rb + (rr - rb) * 0.32 + 0.03, x1 = wb - (wb - rf) * 0.2 - 0.03;
      for (let i = 0; i <= 40; i++) { const x = x0 + ((x1 - x0) * i) / 40; p.push([x, Math.max(y0(x), Math.min(H - e, roofLine(x) - e))]); }
      for (let i = 40; i >= 0; i--) { const x = x0 + ((x1 - x0) * i) / 40; p.push([x, y0(x)]); }
      path(p); c.fillStyle = '#12171b'; c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.stroke();
      const pillar = o.pillars || (o.four ? [(rr + wb) / 2 - 0.06, rr + 0.02] : rr < -0.25 && !o.nopillar ? [Math.max(rr + 0.1, wb - 0.55)] : []);
      for (const q of pillar) { c.fillStyle = css(o.blackpillar ? '#1b1f23' : look.roof || main); path([[q - 0.018, y0(q) - 0.05], [q + 0.018, y0(q) - 0.05], [q + 0.012, H], [q - 0.022, H]]); c.save(); c.clip(); c.fillRect(0, 0, 1024, CH); c.restore(); }
    }
    return texture(cv);
  };
  const TW = 512, topTex = (roof) => {
    const cv = canvas(1024, TW), c = cv.getContext('2d'), X = (x) => ((x + 1) / 2) * 1024, zz = (W / 2) * 1.12, Z = (z) => TW / 2 + (z / zz) * (TW / 2), rect = (x0, x1, z0, z1) => c.fillRect(X(x0), Z(z0), X(x1) - X(x0), Z(z1) - Z(z0));
    c.fillStyle = css(main); c.fillRect(0, 0, 1024, TW);
    const cowl = o.g ? o.g[3] : 0;
    if (look.hood && !roof) { c.fillStyle = css(look.hood); rect(cowl, 0.93, -W * 0.33, W * 0.33); }
    if (look.deck && !roof) { c.fillStyle = css(look.deck); rect(-1, o.g[0], -W, W); }
    if (look.roof && roof) { c.fillStyle = css(look.roof); c.fillRect(0, 0, 1024, TW); }
    for (const d of look.top || []) {
      const [k, col, ...v] = d; c.fillStyle = css(col);
      if (k === 'mid') { const [w, at = 0, x0 = -1, x1 = 1] = v; rect(x0, x1, at - w / 2, at + w / 2); }
      if (k === 'pair') { const [w, gap, x0 = -1, x1 = 1] = v; rect(x0, x1, gap / 2, gap / 2 + w); rect(x0, x1, -gap / 2 - w, -gap / 2); }
      if (k === 'num') { const [x, text, fg, r = 0.4, z = 0] = v; if (roof && x > 0.25) continue; c.save(); c.translate(X(x), Z(z)); c.rotate(-Math.PI / 2); badge(c, 0, 0, r * px * 0.9, text, col, fg); c.restore(); }
      if (k === 'camo') { let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < v[0]; i++) { const x = rnd() * 1024, y = rnd() * TW; c.beginPath(); for (let j = 0; j < 5; j++) c.lineTo(x + 70 * Math.cos(j * 1.26 + rnd()) * (0.5 + rnd()), y + 60 * Math.sin(j * 1.26 + rnd()) * (0.5 + rnd())); c.fill(); } }
      if (k === 'flame' && !roof) for (let i = -3; i <= 3; i++) { const z = i * 0.34, len = 0.5 - Math.abs(i % 2) * 0.16; c.beginPath(); c.moveTo(X(0.98), Z(z - 0.2)); c.quadraticCurveTo(X(0.7), Z(z - 0.16), X(0.92 - len), Z(z + 0.05)); c.quadraticCurveTo(X(0.75), Z(z + 0.14), X(0.98), Z(z + 0.2)); c.fill(); }
    }
    if (!roof && o.g && !o.nohood && !o.ribs) { c.strokeStyle = 'rgba(0,0,0,.38)'; c.lineWidth = 2.2; c.strokeRect(X(cowl + 0.02), Z(W * 0.36), X(0.9) - X(cowl + 0.02), Z(-W * 0.36) - Z(W * 0.36)); if (o.g[0] > -0.8) { c.strokeRect(X(-0.95), Z(W * 0.34), X(o.g[0] - 0.02) - X(-0.95), Z(-W * 0.34) - Z(W * 0.34)); } }
    if (!roof) for (const [x0, x1, z0, z1] of o.vents || []) { c.fillStyle = trim; rect(x0, x1, z0, z1); rect(x0, x1, -z1, -z0); }
    if (roof) { const [rb, rr, rf, wb] = o.g, zt = W / 2; c.fillStyle = '#12171b'; const p = 0.16; const quad = (xa, xb, za, zb) => { c.beginPath(); c.moveTo(X(xa), Z(za)); c.lineTo(X(xb), Z(zb)); c.lineTo(X(xb), Z(-zb)); c.lineTo(X(xa), Z(-za)); c.fill(); };
      quad(rf + 0.015, wb + 0.05, zt * (1 - o.lean) * 0.9 - p, zt * 0.9 - p * 0.6); if (!o.norear) quad(rb + (rr - rb) * (o.rearcut || 0) - 0.03, rr - 0.015, zt * 0.88 - p, zt * (1 - o.lean) * 0.9 - p); if (o.glassroof) quad(rr, rf, zt * 0.62, zt * 0.62); }
    return texture(cv);
  };
  const mat = (map) => phys({ map, metalness: look.flat ? 0 : look.metal ?? 0.28, roughness: look.flat ? 0.75 : 0.34, clearcoat: look.flat ? 0 : 1 });
  const sideM = [mat(side(false)), mat(side(true))], topM = mat(topTex(false));

  /* loft: rows of points along x become a surface */
  const skin = (rows, uv, m) => { const v = [], t = [], ix = [], k = rows[0].length; rows.forEach((r, i) => r.forEach((p, j) => { v.push(...p); t.push(...uv(p)); if (i && j) { const a = (i - 1) * k + j - 1, b = i * k + j - 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } })); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); g.computeVertexNormals(); return add(B, g, m); };
  const uvS = (s) => (p) => [s > 0 ? (p[0] / h + 1) / 2 : 1 - (p[0] / h + 1) / 2, p[1] / Ht], uvT = (p) => [(p[0] / h + 1) / 2, 0.5 - p[2] / (W * 1.12)];
  const section = (x) => { const w = hw(x), e = edge(x), c = mid(x), l = Math.min(low(x), e - 0.05), rc = Math.min(o.rc, (e - l) * 0.5); return { w, e, c, l, rc }; };
  for (const s of [1, -1]) skin(xs.map((x) => { const { w, e, l, rc } = section(x), hi = e - rc; return [0, 0.25, 0.5, 0.75, 1].map((t) => [x * h, l + (hi - l) * t, s * w * (1 - 0.035 * (1 - t) ** 2 - (o.tuck || 0.03) * t * t)]); }), uvS(s), sideM[s > 0 ? 0 : 1]);
  const topRow = (x, k = 1) => { const { w, e, c, rc } = section(x), W1 = w * (1 - (o.tuck || 0.03)), half = []; for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); half.push([W1 - rc + rc * Math.cos(a), e - rc + rc * Math.sin(a)]); } const z1 = W1 - rc; for (let i = 1; i <= 10; i++) { const t = i / 10, u = Math.min(1, Math.max(0, (t - 0.2) / 0.5)), q = (1 - Math.cos(u * Math.PI)) / 2; half.push([z1 * (1 - t), e + (c + o.crown * t - e) * q]); } return [...half.map(([z, y]) => [x * h, y, z]), ...half.slice(0, -1).reverse().map(([z, y]) => [x * h, y, -z])]; };
  skin(xs.map((x) => topRow(x)), uvT, topM);
  for (const x of [-1, 1]) { const { w, l, e, rc } = section(x), W1 = w * (1 - (o.tuck || 0.03)), r = topRow(x).map((p) => [p[2], p[1]]), s = poly([[W1, l], ...r, [-W1, l]]), m = add(B, new THREE.ShapeGeometry(s), phys({ color: look.nose && x > 0 ? look.nose : main, metalness: look.metal ?? 0.28 }), x * h, 0, 0); m.rotation.y = -Math.PI / 2; }

  /* cabin */
  if (G) {
    const [rb, , , wb, H] = o.g, gx = [], N = 70; for (let i = 0; i <= N; i++) gx.push(rb + ((wb - rb) * i) / N);
    const wall = (x, y) => { const y0 = mid(x) - 0.06; return zc(x) - o.lean * (W / 2) * Math.max(0, (y - y0) / (H - y0 || 1)); };
    for (const s of [1, -1]) skin(gx.map((x) => { const y0 = mid(x) - 0.06, y1 = Math.max(y0, cab(x) - 0.07); return [0, 0.33, 0.66, 1].map((t) => { const y = y0 + (y1 - y0) * t; return [x * h, y, s * wall(x, y)]; }); }), uvS(s), sideM[s > 0 ? 0 : 1]);
    skin(gx.map((x) => { const y = cab(x), y1 = Math.max(mid(x) - 0.06, y - 0.07), z = wall(x, y1), half = [[z, y1], [z - 0.02, y1 + 0.03], [z - 0.07, y - 0.008], [z - 0.2, y + 0.012], [z * 0.5, y + 0.035], [0, y + 0.045]]; return [...half.map(([q, w]) => [x * h, w, q]), ...half.slice(0, -1).reverse().map(([q, w]) => [x * h, w, -q])]; }), uvT, mat(topTex(true)));
  }
  const seat = std({ color: look.seat ?? 0x1c1e21, roughness: 0.7 });
  if (o.open) {
    const [rb, , rf, wb, H] = o.g, x0 = rb * h, x1 = wb * h, y = Math.min(mid(rb), mid(wb)) + o.crown;
    box(B, dark(), x1 - x0, 0.05, W * 0.7, (x0 + x1) / 2, y + 0.005, 0, 0.02);
    const ws = add(B, slab([[-W * 0.36, 0], [W * 0.36, 0], [W * 0.3, 1], [-W * 0.3, 1]].map(([a, b]) => [a, b * Math.hypot(H - y, (wb - rf) * h)]), 0.05, 0.015), phys({ color: 0x9fb2bf, transparent: true, opacity: 0.5, roughness: 0.05 }), x1, y, 0); ws.rotation.set(0, Math.PI / 2, 0); ws.rotateX(-Math.atan((wb - rf) * h / (H - y)));
    for (const s of o.single ? [1] : [1, -1]) { box(B, seat, 0.42, 0.14, 0.75, x0 + 0.85, y + 0.06, s * W * 0.17, 0.06); box(B, seat, 0.16, 0.5, 0.7, x0 + 0.5, y + 0.25, s * W * 0.17, 0.07).rotation.z = 0.2; if (o.hoops) { const t = add(B, new THREE.TorusGeometry(0.28, 0.04, 8, 24, Math.PI), chrome(), x0 + 0.3, y + 0.3, s * W * 0.17); t.rotation.y = Math.PI / 2; } }
    const sw = add(B, new THREE.TorusGeometry(0.17, 0.025, 8, 24), dark(), x1 - 0.35, y + 0.2, W * 0.17); sw.rotation.y = Math.PI / 2; box(B, dark(), 0.2, 0.18, W * 0.62, x1 - 0.12, y + 0.08, 0, 0.05);
  }

  /* ends */
  const at = (z, dir) => { let lo = 0.4, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (hw(dir * m) - 0.05 > z) lo = m; else hi = m; } return dir * lo * h; };
  const ny = o.ny ?? mid(0.97) * 0.76, ty = o.ty ?? mid(-0.97) * 0.76, lens = std({ color: 0xf0f5f9, metalness: 0.45, roughness: 0.1 }), red = std({ color: look.tail ?? 0xb3161a, roughness: 0.25, emissive: 0x2a0000 });
  const front = o.lamps || 'rect', rim = o.chrome ? chrome() : dark();
  for (const s of [1, -1]) {
    const z = s * W * (o.lz || 0.35), nx = at(Math.abs(z), 1);
    if (front === 'round') { const x = nx - 0.1; const c = cyl(B, o.chrome ? chrome() : phys({ color: main }), 0.23, 0.25, 0.16, x + 0.06, ny, z, 'x'); c.castShadow = false; ball(B, lens, 0.08, 0.2, 0.2, x + 0.14, ny, z); }
    if (front === 'quad') for (const k of [0, 0.36]) { cyl(B, chrome(), 0.17, 0.17, 0.1, h - 0.01, ny, z - s * k + s * 0.03, 'x'); ball(B, lens, 0.06, 0.14, 0.14, h + 0.04, ny, z - s * k + s * 0.03); }
    if (front === 'rect') { box(B, rim, 0.1, 0.27, 0.56, nx - 0.02, ny, z, 0.03); box(B, lens, 0.08, 0.2, 0.48, nx + 0.015, ny, z, 0.03); }
    if (front === 'frog') { const x = 0.8 * h, y = edge(0.8) - 0.03; const b = ball(B, phys({ color: main }), 0.34, 0.15, 0.25, x - 0.02, y, s * (hw(0.8) - 0.34)); b.rotation.z = -0.35; const l = ball(B, lens, 0.23, 0.13, 0.2, x + 0.06, y + 0.045, s * (hw(0.8) - 0.34)); l.rotation.z = -0.62; }
    if (front === 'slim' || front === 'eye') { const x = (front === 'eye' ? 0.8 : 0.86) * h, k = x / h, y = edge(k), l = ball(B, dark(), 0.34, 0.05, front === 'eye' ? 0.13 : 0.09, x, y - 0.03, s * (hw(k) - 0.24)); l.rotation.set(s * 0.45, s * 0.42, Math.atan2(edge(k + 0.06) - edge(k - 0.06), 0.12 * h)); const l2 = ball(B, std({ color: 0xc3ced6, metalness: 0.6, roughness: 0.12 }), 0.21, 0.054, front === 'eye' ? 0.075 : 0.035, x + 0.03, y - 0.018, s * (hw(k) - 0.24)); l2.rotation.copy(l.rotation); }
    if (front === 'bar') box(B, lens, 0.05, 0.06, W * 0.42, nx + 0.1, ny + 0.1, s * W * 0.21, 0.02);
    const tz = s * W * 0.34, tx = at(Math.abs(tz), -1);
    if (o.tails === 'round') for (const k of [0, 0.36]) cyl(B, red, 0.14, 0.14, 0.09, -h + 0.0, ty, tz - s * k + s * 0.05, 'x'); else if (o.tails === 'tall') box(B, red, 0.08, 0.42, 0.2, tx - 0.03, ty + 0.08, tz + s * 0.18, 0.03); else if (o.tails !== 'bar' && o.tails !== 'none') box(B, red, 0.1, 0.17, 0.5, tx - 0.02, ty, tz - s * 0.06, 0.03).rotation.y = -s * Math.min(0.5, (h + tx) * 1.1);
  }
  if (o.tails === 'bar') box(B, red, 0.06, 0.07, W * 0.72, -h - 0.005, ty + 0.05, 0, 0.02);
  if (o.grille !== 0) box(B, dark(), 0.08, o.gh || 0.24, o.gw || W * 0.38, h - 0.005, o.grilley ?? ny, 0, 0.03);
  if (o.intake !== 0) box(B, dark(), 0.1, 0.15, W * 0.5, h - 0.03, Math.max(0.36, ny - 0.36), 0, 0.03);
  if (o.kidney) for (const s of [1, -1]) box(B, chrome(), 0.09, 0.3, 0.16, h + 0.01, ny + 0.02, s * 0.1, 0.05);

  /* add-ons */
  const deckY = mid(-0.9) + o.crown, wing = (y, x, chord, w, end = 0.2, m = phys({ color: look.wing ?? main })) => { box(B, m, chord, 0.06, w, x, y, 0, 0.03).rotation.z = 0.08; for (const s of [1, -1]) { box(B, m, chord * 1.05, end, 0.05, x, y - end * 0.2, s * w / 2, 0.02); box(B, dark(), 0.12, y - deckY + 0.05, 0.06, x + 0.1, (y + deckY) / 2, s * w * 0.27, 0.02); } };
  if (o.s === 'lip') box(B, phys({ color: look.wing ?? main }), 0.34, 0.07, W * 0.78, -h * 0.94, deckY + 0.05, 0, 0.03).rotation.z = -0.16;
  if (o.s === 'duck') { const d = add(B, slab([[0, 0], [0.75, 0], [0.05, 0.3], [-0.12, 0.3]], W * 0.62, 0.03), phys({ color: look.wing ?? main }), -h * 0.93, deckY - 0.04, 0); d.castShadow = true; }
  if (o.s === 'wing') wing(deckY + 0.42, -h * 0.9, 0.5, W * 0.86);
  if (o.s === 'big') wing(deckY + 0.72, -h * 0.95, 0.62, W * 0.95, 0.34);
  if (o.s === 'roof') { const [rb, rr, , , H] = o.g; box(B, phys({ color: look.wing ?? look.roof ?? main }), 0.42, 0.06, W * 0.62, rr * h - 0.14, H + 0.02, 0, 0.03); }
  if (o.scoop) box(B, o.scoop === 'chrome' ? chrome() : phys({ color: look.hood ?? main }), 0.75, 0.16, 0.62, (o.g[3] + 0.28) * h, mid(o.g[3] + 0.28) + o.crown + 0.07, 0, 0.07);
  if (o.engine) { const x = o.engine * h, y = mid(o.engine) + 0.12; box(B, chrome(), 0.85, 0.3, 0.6, x, y, 0, 0.06); for (const s of [1, -1]) for (let i = 0; i < 4; i++) cyl(B, chrome(), 0.05, 0.05, 0.3, x - 0.3 + i * 0.2, y + 0.18, s * 0.2); }
  if (o.lights4) for (const z of [-0.75, -0.25, 0.25, 0.75]) { cyl(B, dark(), 0.2, 0.2, 0.14, h + 0.02, ny + 0.2, z, 'x'); ball(B, lens, 0.05, 0.17, 0.17, h + 0.1, ny + 0.2, z); }
  if (o.rack) { const [, rr, rf, , H] = o.g, x = ((rr + rf) / 2) * h; box(B, dark(), (rf - rr) * h, 0.05, W * 0.62, x, H + 0.14, 0, 0.02); for (const s of [1, -1]) for (const k of [rr, rf]) box(B, dark(), 0.06, 0.18, 0.06, k * h * 0.95, H + 0.06, s * W * 0.27, 0.01); if (o.rack === 'tyre') { const t = add(B, new THREE.TorusGeometry(0.36, 0.15, 12, 32), std({ color: 0x151617, roughness: 0.7 }), x, H + 0.3, 0); t.rotation.x = Math.PI / 2; } }
  if (o.bed) { const [a, b] = o.bed, x = ((a + b) / 2) * h, w = (b - a) * h, y = mid((a + b) / 2) + o.crown; box(B, dark(), w - 0.12, 0.04, W * 0.72, x, y + 0.012, 0, 0.01); for (const s of [1, -1]) box(B, phys({ color: look.rail ?? main }), w, 0.16, 0.14, x, y + 0.04, s * (W / 2 - 0.2), 0.04); box(B, phys({ color: look.rail ?? main }), 0.14, 0.16, W * 0.8, a * h + 0.07, y + 0.04, 0, 0.04); for (let i = -4; i <= 4; i++) box(B, std({ color: 0x2b2f33, roughness: 0.8 }), w - 0.2, 0.03, 0.06, x, y + 0.04, i * 0.21, 0.01); if (o.spare) for (const k of [0.2, 0.75]) cyl(B, std({ color: 0x151617, roughness: 0.7 }), 0.42, 0.42, 0.28, a * h + 0.6 + k, y + 0.4, 0, 'z').rotation.y = 0.3; }
  if (o.fins) for (const s of [1, -1]) { const F = { tail: [[0, 0], [1.5, 0], [0.1, 0.42], [-0.3, 0.46]], bat: [[0, 0], [2.3, -0.1], [1.5, 0.22], [0.5, 0.62], [-0.55, 0.98], [-0.3, 0.5]], tall: [[0, 0], [2.0, -0.1], [1.3, 0.35], [0.5, 1.0], [-0.55, 1.6], [-0.4, 0.8]] }[o.fins]; const m = add(B, slab(F, 0.09, 0.025), phys({ color: look.wing ?? main, metalness: look.metal ?? 0.28 }), -h * 0.97, edge(-0.85) - 0.12, s * (W / 2 - 0.22)); m.rotation.x = s * 0.1; }
  if (o.fins === 'tall') { const m = add(B, slab([[0, 0], [1.8, 0], [0.7, 0.7], [-0.45, 1.5], [-0.2, 0.6]], 0.08, 0.025), phys({ color: main }), -h * 0.9, mid(-0.7), 0); m.castShadow = true; }
  if (o.jet) { cyl(B, chrome(), 0.3, 0.36, 0.5, h - 0.05, ny, 0, 'x'); ball(B, dark(), 0.25, 0.16, 0.16, h + 0.2, ny, 0); cyl(B, dark(), 0.34, 0.26, 0.5, -h - 0.05, ty, 0, 'x'); }
  if (o.pipes) for (const s of [1, -1]) cyl(B, chrome(), 0.09, 0.09, 2, 0, 0.36, s * (W / 2 + 0.02), 'x');
  if (o.scanner) box(B, std({ color: 0xff2a1a, emissive: 0xa00000 }), 0.05, 0.06, 0.8, h + 0.01, ny + 0.08, 0, 0.02);

  if (o.ribs) for (let i = 0; i < 11; i++) { const x = -0.72 + i * 0.105, z = hw(x), y = mid(x) + o.crown, a = add(B, new THREE.TorusGeometry(1, 0.035, 8, 30, Math.PI), phys({ color: 0x22262a, metalness: 0.5 }), x * h, 0.4, 0); a.rotation.y = Math.PI / 2; a.scale.set(z * 0.97, y - 0.37, 1); }

  /* chassis */
  const cm = o.chrome ? chrome() : dark();
  box(U, cm, h * 1.9, 0.1, W * 0.56, 0, o.gy, 0, 0.03); box(U, cm, Math.max(0.3, ax[1] - ax[0] - rad(0) - rad(1) - 0.1), 0.1, W * 0.86, (ax[0] + ax[1]) / 2, o.gy, 0, 0.03);
  if (!o.ow) { box(U, dark(), h * 1.8, Math.max(0.1, 0.55 - o.gy), W * 0.52, 0, (o.gy + 0.6) / 2, 0, 0.03); ax.forEach((x, i) => { for (const s of [1, -1]) { const c = add(B, new THREE.CylinderGeometry(rad(i) - 0.005, rad(i) - 0.005, 0.42, 32, 1, true, Math.PI / 2, Math.PI), dark(), x, wy(i), s * (W / 2 - 0.26)); c.rotation.x = Math.PI / 2; } }); }
  if (o.bumpers) { box(U, chrome(), 0.2, 0.2, W * 0.98, h + 0.03, Math.max(0.5, o.gy + 0.2), 0, 0.07); box(U, chrome(), 0.2, 0.2, W * 0.98, -h - 0.03, Math.max(0.5, o.gy + 0.2), 0, 0.07); }
  if (o.split) { box(U, dark(), 0.5, 0.05, W * 0.8, h - 0.13, o.gy + 0.1, 0, 0.02); }
  for (const x of [-0.45, 0.42]) cyl(U, std({ color: 0x9aa2a8, metalness: 0.9, roughness: 0.35 }), 0.13, 0.13, 0.05, x * h, o.gy - 0.05, 0);
  axles(out.parts, wheelStyle(look.wheels), ax, W / 2 + (o.ow || 0) + o.fl * 0.8, R, o.tw || 0.44);
  out.size = { h, H: Ht - 0.2, W, front: ax[1], r: R[1] ?? R[0] };
  return out;
}
