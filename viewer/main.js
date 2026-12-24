import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { make } from './make.js';

export function mount(host, c) {
  const { root, parts, spots: SPOTS, note, size: dims, spin } = make(c), mid = SPOTS[0][2], span = Math.max(dims.h, dims.W / 2, dims.H);
  host.innerHTML = `<div class="stage"><p>Drag to turn, pinch or scroll to zoom</p></div><div class="parts" role="group" aria-label="Parts to look at">${SPOTS.map((s, i) => `<button data-i="${i}" aria-pressed="${!i}">${s[0]}</button>`).join('')}</div>
  <div class="story"><h2></h2><p class="t"></p><label>Take it apart<input type="range" min="0" max="1" step="0.01" value="0" id="apart"></label><p class="credit">${note}</p></div>`;
  const stage = host.querySelector('.stage'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  stage.prepend(r.domElement); r.domElement.setAttribute('role', 'img'); r.domElement.setAttribute('aria-label', `Rotatable 3D model of ${c.name}, ${c.colour}`);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 200), pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.62;
  const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(4, 9, 6).multiplyScalar(Math.max(1, span / 4)); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -span * 1.6, right: span * 1.6, top: span * 1.6, bottom: -span * 1.6, far: 80 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.28 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  scene.add(root);
  const ctl = new OrbitControls(cam, r.domElement); Object.assign(ctl, { enableDamping: !calm, enablePan: false, minDistance: 2.2, maxDistance: 34 * Math.max(1, span / 4), autoRotate: !calm, autoRotateSpeed: 1.1 });
  let fly = null, live = true, id = 0, was = 0, from = null;
  const wide = () => Math.max(1, 1.5 / cam.aspect);
  const pose = (i) => { const [, p, t] = SPOTS[i], tv = new THREE.Vector3(...t); return { p: new THREE.Vector3(...p).sub(tv).multiplyScalar(!i || (c.id === 'TC125' ? i === 6 : SPOTS[i][0] !== 'Wheels') ? wide() * 1.12 : Math.min(1.5, wide())).add(tv), t: tv }; };
  const tell = (i) => { host.querySelector('.story h2').textContent = SPOTS[i][3]; host.querySelector('.t').textContent = SPOTS[i][4]; host.querySelectorAll('.parts button').forEach((b, k) => b.setAttribute('aria-pressed', k === i)); };
  const show = (i) => { tell(i); ctl.autoRotate = false; const to = pose(i); if (calm) { cam.position.copy(to.p); ctl.target.copy(to.t); } else fly = { a: cam.position.clone(), at: ctl.target.clone(), to, t0: performance.now() }; };
  host.querySelector('.parts').onclick = (e) => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); };
  ctl.addEventListener('start', () => { stage.querySelector('p')?.remove(); fly = null; ctl.autoRotate = false; });
  host.querySelector('#apart').oninput = (e) => { const v = +e.target.value; parts.body.position.y = v * 4.3; if (parts.glass) { parts.glass.position.y = v * 2.05; parts.cabin.position.y = v * 0.75; } ctl.autoRotate = false; fly = null; if (!was) { const s = pose(0); from = s.p.clone().sub(s.t); } was = v; ctl.target.set(mid[0], mid[1] + v * 1.9, mid[2]); cam.position.copy(from).multiplyScalar(1 + v * 0.45).add(ctl.target); };
  const size = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(stage); size(); tell(0); { const s = pose(0); cam.position.copy(s.p); ctl.target.copy(s.t); }
  const tick = (now) => {
    if (!live) return; id = requestAnimationFrame(tick);
    if (fly) { const k = Math.min(1, (now - fly.t0) / 800), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; ctl.target.lerpVectors(fly.at, fly.to.t, e); const c0 = fly.a.clone().sub(fly.at), c1 = fly.to.p.clone().sub(fly.to.t), s0 = new THREE.Spherical().setFromVector3(c0), s1 = new THREE.Spherical().setFromVector3(c1); let d = s1.theta - s0.theta; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; cam.position.setFromSpherical(new THREE.Spherical(s0.radius + (s1.radius - s0.radius) * e, s0.phi + (s1.phi - s0.phi) * e, s0.theta + d * e)).add(ctl.target); if (k === 1) fly = null; }
    if (spin && !calm) spin.rotation.y = now / 700; ctl.update(); floor.visible = cam.position.y > 0.02; r.render(scene, cam);
  };
  id = requestAnimationFrame(tick);
  return () => { live = false; cancelAnimationFrame(id); ro.disconnect(); ctl.dispose(); scene.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); }); pm.dispose(); r.dispose(); };
}
