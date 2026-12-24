import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Units: 1 = 10 mm of real toy, x forward. Proportions measured off a photo of the carded car.
const W = 2.76, RW = -2.31, FW = 2.53, WY = 0.5, R = 0.5;

function build() {
  const root = new THREE.Group(), parts = Object.fromEntries(['body', 'glass', 'cabin', 'base', 'wheels'].map((k) => [k, new THREE.Group()]));
  Object.values(parts).forEach((g) => root.add(g));
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const paint = new THREE.MeshPhysicalMaterial({ color: 0x3a4244, metalness: 0.62, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
  const black = new THREE.MeshPhysicalMaterial({ color: 0x0c0d0e, metalness: 0.1, roughness: 0.35, clearcoat: 0.8, side: THREE.DoubleSide });
  const gold = std({ color: 0xc8922f, metalness: 0.55, roughness: 0.35 }), chrome = std({ color: 0xe9edf0, metalness: 1, roughness: 0.12 });
  const matte = std({ color: 0x17191b, roughness: 0.75 }), rubber = std({ color: 0x151617, roughness: 0.6 }), seam = std({ color: 0x0b0d0e, roughness: 0.9 });
  const smoke = new THREE.MeshPhysicalMaterial({ color: 0x11171b, metalness: 0, roughness: 0.06, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false });
  const add = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = mat !== smoke; m.receiveShadow = true; g.add(m); return m; };
  const box = (g, mat, w, h, d, x, y, z, r = 0.04) => add(g, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat, x, y, z);
  const poly = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const slab = (shape, depth, bevel = 0.05) => { const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 28 }); g.translate(0, 0, -depth / 2 + bevel); return g; };

  /* ---- body: one casting ---- */
  const B = parts.body, AR = 0.66, bot = 0.27;
  const arch = (s, cx) => { const a = Math.asin((bot - WY) / AR); s.lineTo(cx + AR * Math.cos(a), bot); s.absarc(cx, WY, AR, a, Math.PI - a, false); s.lineTo(cx - AR * Math.cos(a), bot); };
  const front = new THREE.Shape();
  front.moveTo(-0.66, bot); front.lineTo(-0.66, 1.66); front.lineTo(1.28, 1.7); front.quadraticCurveTo(2.6, 1.72, 3.5, 1.6); front.quadraticCurveTo(3.7, 1.57, 3.7, 1.4); front.lineTo(3.7, 0.62); front.lineTo(3.5, bot); arch(front, FW); front.closePath();
  add(B, slab(front, W, 0.07), paint);
  const side = new THREE.Shape();
  side.moveTo(-3.62, bot); side.lineTo(-3.78, 0.5); side.lineTo(-3.76, 1.52); side.lineTo(-0.7, 1.56); side.lineTo(-0.7, bot); arch(side, RW); side.closePath();
  for (const s of [1, -1]) add(B, slab(side, 0.26, 0.06), paint, 0, 0, s * (W / 2 - 0.13));
  box(B, paint, 0.16, 1.0, W - 0.2, -3.72, 1.04, 0, 0.05);                  // tailgate
  box(B, paint, 3.05, 0.1, W - 0.3, -2.2, 0.98, 0, 0.02);                    // bed floor
  for (let i = -5; i <= 5; i++) box(B, paint, 2.9, 0.05, 0.07, -2.2, 1.045, i * 0.2, 0.02);
  for (const s of [1, -1]) { const h = add(B, new THREE.CylinderGeometry(AR + 0.03, AR + 0.03, 0.42, 32, 1, false, Math.PI, Math.PI), paint, RW, 0.62, s * 0.99); h.rotation.x = Math.PI / 2; h.scale.set(1, 1, 0.85); }
  // hood: raised centre and black panels with a gold edge
  const hood = (x0, x1, y0, y1, z0, z1, mat, lift) => { const g = new THREE.BufferGeometry(), n = 16, v = [], ix = []; for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = 1.775 - 0.1 * Math.max(0, (x - 1.28) / 2.2) ** 2.2 + lift; v.push(x, y, z0 + (y0 - z0) * t, x, y, z1 + (y1 - z1) * t); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); add(B, g, mat); };
  for (const s of [1, -1]) { hood(1.4, 3.3, s * 0.62, s * 0.98, s * 0.28, s * 1.1, gold, 0.004); hood(1.43, 3.26, s * 0.65, s * 0.95, s * 0.31, s * 1.07, black, 0.008); }

  // cab: four leaning frames and a roof
  const y0 = 1.68, y1 = 2.5, H = y1 - y0, zb = 1.29, zt = 1.06, xr0 = -0.62, xr1 = -0.56, xf0 = 1.3, xf1 = 0.52;
  const lean = Math.atan((zb - zt) / H), Hs = Math.hypot(H, zb - zt);
  const frame = (pts, hole, d, mat) => { const s = poly(pts); if (hole) s.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y)))); return add(new THREE.Group(), new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), mat); };
  const sidePts = [[xr0, 0], [xf0, 0], [xf1, Hs], [xr1, Hs]], win = [[-0.38, 0.1], [0.98, 0.1], [0.4, Hs - 0.13], [-0.34, Hs - 0.13]];
  const wsL = Math.hypot(H, xf0 - xf1), wsA = Math.atan((xf0 - xf1) / H), reL = Math.hypot(H, xr1 - xr0), reA = Math.atan((xr1 - xr0) / H);
  const fr = (L) => [[[-zb, 0], [zb, 0], [zt, L], [-zt, L]], [[-zb + 0.17, 0.09], [zb - 0.17, 0.09], [zt - 0.13, L - 0.1], [-zt + 0.13, L - 0.1]]];
  const place = (g, m, fn) => { const h = new THREE.Group(); h.add(m); fn(h, m); g.add(h); };
  const pane = (g, pts, hole, d, mat) => {
    for (const s of [1, -1]) place(g, frame(pts.side, hole && win, d, mat), (h, m) => { m.position.set(0, 0, -d); h.position.set(0, y0, s * zb); h.rotation.x = -s * lean; if (s < 0) m.position.z = 0; });
    place(g, frame(fr(wsL)[pts.k], hole && fr(wsL)[1], d, mat), (h) => { h.position.set(xf0, y0, 0); h.rotation.set(0, Math.PI / 2, 0); h.children[0].rotation.x = -wsA; h.children[0].position.z = -d; });
    place(g, frame(fr(reL)[pts.k], hole && fr(reL)[1], d, mat), (h) => { h.position.set(xr0, y0, 0); h.rotation.set(0, Math.PI / 2, 0); h.children[0].rotation.x = reA; });
  };
  pane(B, { side: sidePts, k: 0 }, true, 0.05, paint);
  pane(parts.glass, { side: win, k: 1 }, false, 0.015, smoke);
  box(B, black, xf1 - xr1 + 0.12, 0.09, zt * 2 + 0.1, (xf1 + xr1) / 2, y1 + 0.03, 0, 0.045);
  // front end
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 256; const c = cv.getContext('2d'); c.fillStyle = '#0e1011'; c.fillRect(0, 0, 8, 256); c.fillStyle = '#5d666b'; for (let y = 2; y < 256; y += 10) c.fillRect(0, y, 8, 4);
  const mesh = new THREE.CanvasTexture(cv); mesh.colorSpace = THREE.SRGBColorSpace; mesh.anisotropy = 8;
  box(B, matte, 0.05, 0.66, W - 0.22, 3.755, 1.12, 0, 0.02);
  const grille = add(B, new THREE.PlaneGeometry(1.66, 0.56), std({ map: mesh, metalness: 0.4, roughness: 0.5 }), 3.785, 1.12, 0); grille.rotation.y = Math.PI / 2;
  const lens = std({ color: 0xf3f7fa, metalness: 0.5, roughness: 0.12 });
  for (const s of [1, -1]) for (const y of [0.98, 1.27]) { box(B, chrome, 0.05, 0.27, 0.34, 3.775, y, s * 1.04, 0.02); box(B, lens, 0.05, 0.2, 0.27, 3.795, y, s * 1.04, 0.02); }
  for (const s of [1, -1]) { box(B, std({ color: 0xb01a14, roughness: 0.25 }), 0.05, 0.5, 0.17, -3.8, 1.08, s * 1.24, 0.02); box(B, std({ color: 0xd2701d, roughness: 0.3 }), 0.17, 0.09, 0.03, 3.42, 0.86, s * (W / 2 + 0.005), 0.01); }
  // side: seams, handles, stripes and arch lips
  for (const s of [1, -1]) {
    const z = s * (W / 2 + 0.003), flat = (pts, mat, k = 0) => { const m = add(B, new THREE.ShapeGeometry(poly(pts)), mat, 0, 0, z + s * k * 0.003); m.castShadow = false; if (mat.side !== THREE.DoubleSide) m.material = mat.clone(), m.material.side = THREE.DoubleSide; };
    for (const x of [-0.68, -0.52, 1.22]) flat([[x - 0.012, 0.33], [x + 0.012, 0.33], [x + 0.012, 1.6], [x - 0.012, 1.6]], seam);
    flat([[-0.52, 0.4], [1.22, 0.4], [1.22, 0.424], [-0.52, 0.424]], seam);
    flat([[-3.7, 1.33], [3.4, 1.415], [3.62, 1.4], [3.4, 1.445], [-3.7, 1.37]], gold, 1);
    [[-1.5, 0.78, 0.92], [-1.4, 0.62, 0.74], [-1.18, 0.46, 0.58]].forEach(([x, a, b]) => { flat([[x + 0.12, a - 0.018], [1.74, a - 0.018], [1.74, b + 0.018], [x - 0.06, b + 0.018]], gold, 1); flat([[x + 0.15, a], [1.72, a], [1.72, b], [x, b]], black, 2); });
    box(B, chrome, 0.2, 0.05, 0.04, -0.3, 1.2, s * (W / 2 + 0.01), 0.018);
    for (const x of [RW, FW]) { const a = Math.asin((bot - WY) / AR), t = add(B, new THREE.TorusGeometry(AR + 0.025, 0.045, 10, 40, Math.PI - 2 * a), paint, x, WY, s * (W / 2 - 0.01)); t.rotation.z = a; }
  }

  /* ---- interior ---- */
  const C = parts.cabin;
  box(C, matte, 1.75, 0.1, 2.3, 0.35, 1.0, 0); box(C, matte, 0.62, 0.32, 2.2, -0.08, 1.2, 0, 0.1);
  const back = box(C, matte, 0.2, 0.8, 2.2, -0.42, 1.58, 0, 0.09); back.rotation.z = 0.12;
  for (let i = -3; i <= 3; i++) box(C, seam, 0.02, 0.6, 0.02, -0.3, 1.6, i * 0.3, 0.005).rotation.z = 0.12;
  box(C, matte, 0.35, 0.34, 2.3, 1.05, 1.52, 0, 0.08);
  const wheel = add(C, new THREE.TorusGeometry(0.2, 0.028, 10, 32), matte, 0.72, 1.68, 0.58); wheel.rotation.set(0, Math.PI / 2, 0); wheel.rotateX(-0.45);

  /* ---- chrome base ---- */
  const U = parts.base;
  box(U, chrome, 7.2, 0.12, 1.5, 0, 0.225, 0, 0.03);
  for (const x of [-3.35, 0.1, 3.3]) box(U, chrome, x === 0.1 ? 3.3 : 0.6, 0.12, 2.5, x, 0.225, 0, 0.03);
  box(U, chrome, 0.3, 0.32, W + 0.04, 3.86, 0.55, 0, 0.09); box(U, chrome, 0.24, 0.26, W - 0.02, -3.88, 0.5, 0, 0.08);
  for (const x of [-2.9, 3.05]) { add(U, new THREE.CylinderGeometry(0.15, 0.15, 0.05, 28), std({ color: 0x9aa2a8, metalness: 0.9, roughness: 0.35 }), x, 0.155, 0); add(U, new THREE.CylinderGeometry(0.12, 0.12, 0.7, 20), chrome, x, 0.66, 0); }
  for (const s of [1, -1]) { box(U, chrome, 3.1, 0.07, 0.09, 0.1, 0.155, s * 0.52, 0.03); box(U, chrome, 1.2, 0.09, 0.22, 0.6, 0.155, s * 0.24, 0.04); }
  box(U, chrome, 0.75, 0.1, 0.62, 1.5, 0.155, 0, 0.05);

  /* ---- wheels ---- */
  const prof = [[0.3, -0.2], [0.44, -0.2], [0.49, -0.16], [R, -0.1], [R, 0.1], [0.49, 0.16], [0.44, 0.2], [0.3, 0.2]].map(([x, y]) => new THREE.Vector2(x, y));
  for (const x of [RW, FW]) {
    const ax = add(parts.wheels, new THREE.CylinderGeometry(0.045, 0.045, W - 0.1, 14), chrome, x, WY, 0); ax.rotation.x = Math.PI / 2;
    for (const s of [1, -1]) {
      const g = new THREE.Group(); g.position.set(x, WY, s * (W / 2 - 0.24)); if (s < 0) g.rotation.y = Math.PI; parts.wheels.add(g);
      add(g, new THREE.LatheGeometry(prof, 48), rubber).rotation.x = Math.PI / 2;
      add(g, new THREE.CylinderGeometry(0.36, 0.36, 0.22, 40), matte, 0, 0, 0).rotation.x = Math.PI / 2;
      add(g, new THREE.TorusGeometry(0.385, 0.032, 14, 56), gold, 0, 0, 0.2);
      for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5 + 0.31, sp = add(g, slab(poly([[-0.05, 0.05], [0.05, 0.05], [0.1, 0.34], [-0.1, 0.34]]), 0.09, 0.02), black, 0, 0, 0.15); sp.rotation.z = a; }
      add(g, new THREE.CylinderGeometry(0.1, 0.12, 0.1, 24), black, 0, 0, 0.17).rotation.x = Math.PI / 2;
      add(g, new THREE.SphereGeometry(0.045, 16, 10), chrome, 0, 0, 0.22);
    }
  }
  return { root, parts };
}

const SPOTS = [
  ['Whole truck', [6.2, 3.4, 7.4], [0, 1.05, 0], "'83 Chevy Silverado, 2025", 'A square-body pickup sitting right down on its wheels. Jun Imai designed the casting, which first came out in 2008. Yours is the second colour of number 157/250: dark grey metallic with a black roof.'],
  ['Side stripes', [1.2, 1.5, 5.4], [0.3, 0.85, 1.3], 'Black and gold stripes', 'One gold line runs the full length at the waist. Below it, three black bars edged in gold step back towards the rear wheel, which makes the truck look longer and lower.'],
  ['Wheels', [3.9, 0.9, 3.6], [2.53, 0.5, 1.2], 'Five spokes, gold rim', 'Black five-spoke wheels with a gold lip that picks up the stripes. Both axles are plain steel pins that turn freely under the base.'],
  ['Front', [8, 1.9, 2.5], [3.7, 0.95, 0], 'Grille and stacked lights', 'The wide, flat grille and stacked square headlights are what mark this as an early-80s truck. The bumper belongs to the chrome base, not the painted body.'],
  ['Tray', [-5.6, 4.6, 3.4], [-2.1, 1.1, 0], 'Open tray', 'The tray is cast as part of the body, with ribs along the floor and the inner guards showing over the rear wheels.'],
  ['Cab', [3.4, 3.2, 3.6], [0.3, 1.85, 0.2], 'Cab and smoked windows', 'One tinted plastic piece makes all the windows. Behind it is a black bench seat and dash.'],
  ['Underneath', [0.8, -7.2, 3.4], [0, 0.35, 0], 'Chrome base', 'The base is chromed plastic. Two rivets hold the whole toy together, which is why customisers drill them out to repaint one.'],
];

export function mount(host) {
  host.innerHTML = `<div class="stage"><p>Drag to turn, pinch or scroll to zoom</p></div><div class="parts" role="group" aria-label="Parts to look at">${SPOTS.map((s, i) => `<button data-i="${i}" aria-pressed="${!i}">${s[0]}</button>`).join('')}</div>
  <div class="story"><h2></h2><p class="t"></p><label>Take it apart<input type="range" min="0" max="1" step="0.01" value="0" id="apart"></label><p class="credit">A simplified model built by hand from a photo of the car, not a scan. Logos are left off, and the underside is approximate.</p></div>`;
  const stage = host.querySelector('.stage'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  stage.prepend(r.domElement); r.domElement.setAttribute('role', 'img'); r.domElement.setAttribute('aria-label', 'Rotatable 3D model of a dark grey pickup with gold stripes');
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 80), pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.9;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.28 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const { root, parts } = build(); scene.add(root);
  const ctl = new OrbitControls(cam, r.domElement); Object.assign(ctl, { enableDamping: !calm, enablePan: false, minDistance: 2.2, maxDistance: 34, autoRotate: !calm, autoRotateSpeed: 1.1 });
  let fly = null, live = true, id = 0, was = 0, from = null;
  const wide = () => Math.max(1, 1.5 / cam.aspect);
  const pose = (i) => { const [, p, t] = SPOTS[i], tv = new THREE.Vector3(...t); return { p: new THREE.Vector3(...p).sub(tv).multiplyScalar(i === 0 || i === 6 ? wide() * 1.12 : Math.min(1.5, wide())).add(tv), t: tv }; };
  const tell = (i) => { host.querySelector('.story h2').textContent = SPOTS[i][3]; host.querySelector('.t').textContent = SPOTS[i][4]; host.querySelectorAll('.parts button').forEach((b, k) => b.setAttribute('aria-pressed', k === i)); };
  const show = (i) => { tell(i); ctl.autoRotate = false; const to = pose(i); if (calm) { cam.position.copy(to.p); ctl.target.copy(to.t); } else fly = { a: cam.position.clone(), at: ctl.target.clone(), to, t0: performance.now() }; };
  host.querySelector('.parts').onclick = (e) => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); };
  ctl.addEventListener('start', () => { stage.querySelector('p')?.remove(); fly = null; ctl.autoRotate = false; });
  host.querySelector('#apart').oninput = (e) => { const v = +e.target.value; parts.body.position.y = v * 4.3; parts.glass.position.y = v * 2.05; parts.cabin.position.y = v * 0.75; ctl.autoRotate = false; fly = null; if (!was) { const s = pose(0); from = s.p.clone().sub(s.t); } was = v; ctl.target.set(0, 1.05 + v * 1.9, 0); cam.position.copy(from).multiplyScalar(1 + v * 0.45).add(ctl.target); };
  const size = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(stage); size(); tell(0); { const s = pose(0); cam.position.copy(s.p); ctl.target.copy(s.t); }
  const tick = (now) => {
    if (!live) return; id = requestAnimationFrame(tick);
    if (fly) { const k = Math.min(1, (now - fly.t0) / 800), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; ctl.target.lerpVectors(fly.at, fly.to.t, e); const c0 = fly.a.clone().sub(fly.at), c1 = fly.to.p.clone().sub(fly.to.t), s0 = new THREE.Spherical().setFromVector3(c0), s1 = new THREE.Spherical().setFromVector3(c1); let d = s1.theta - s0.theta; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; cam.position.setFromSpherical(new THREE.Spherical(s0.radius + (s1.radius - s0.radius) * e, s0.phi + (s1.phi - s0.phi) * e, s0.theta + d * e)).add(ctl.target); if (k === 1) fly = null; }
    ctl.update(); floor.visible = cam.position.y > 0.02; r.render(scene, cam);
  };
  id = requestAnimationFrame(tick);
  return () => { live = false; cancelAnimationFrame(id); ro.disconnect(); ctl.dispose(); scene.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); }); pm.dispose(); r.dispose(); };
}
