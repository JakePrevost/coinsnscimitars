/* Coins & Scimitars — three.js visual layer
   Low-poly, flat-shaded OSRS-inspired character models and battle dioramas.
   Gameplay lives in index.html; this module only renders and animates. */
import * as THREE from './vendor/three.module.min.js';

/* ---------------------------------------------------------------- palette */
const TIERS = [
  { c: 0xb0703a, d: 0x6e4220, l: 0xd79a5e }, // bronze
  { c: 0x7c7b80, d: 0x46454a, l: 0xa9a8ad }, // iron
  { c: 0xb9bcc4, d: 0x6f737c, l: 0xe2e4ea }, // steel
  { c: 0x3a3a40, d: 0x18181c, l: 0x5a5a62 }, // black
  { c: 0x5459a8, d: 0x2c2f66, l: 0x7c81cf }, // mithril
  { c: 0x4f8a5c, d: 0x29513a, l: 0x72b37e }, // adamant
  { c: 0x4fb0cc, d: 0x226277, l: 0x84d6ec }, // rune
];
const GOLD = 0xc9a24a, GOLD_D = 0x8a6a2a;

/* ---------------------------------------------------------------- helpers */
const rng = (seed => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
})(1337);

const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const STYLE = new URLSearchParams(location.search).get('style') === 'diorama' ? 'diorama' : 'flat';
const FLAT = STYLE === 'flat';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = d => d * Math.PI / 180;

const matCache = new Map();
function mat(color, kind = 'lam') {
  if (color === undefined) color = 0xff00ff;
  const key = kind + ':' + color;
  if (matCache.has(key)) return matCache.get(key);
  let m;
  if (kind === 'metal') {
    m = FLAT
      ? new THREE.MeshLambertMaterial({ color, flatShading: true })
      : new THREE.MeshPhongMaterial({ color, flatShading: true, shininess: 26, specular: 0x2f2f2f });
  } else if (kind === 'glow') {
    m = new THREE.MeshBasicMaterial({ color });
  } else {
    m = new THREE.MeshLambertMaterial({ color, flatShading: true });
  }
  m.userData.shared = true;
  matCache.set(key, m);
  return m;
}
function basic(color, opts = {}) {
  if (color === undefined) color = 0xff00ff;
  return new THREE.MeshBasicMaterial(Object.assign({ color }, opts));
}

function box(parent, w, h, d, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, o.kind));
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  parent.add(m);
  return m;
}
function cyl(parent, rt, rb, h, seg, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, false), mat(color, o.kind || 'lam'));
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  parent.add(m);
  return m;
}
function cone(parent, r, h, seg, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(color, o.kind || 'lam'));
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  parent.add(m);
  return m;
}
function ico(parent, r, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, o.detail || 0), mat(color, o.kind || 'lam'));
  m.position.set(x, y, z);
  if (o.sx) m.scale.x = o.sx;
  if (o.sy) m.scale.y = o.sy;
  if (o.sz) m.scale.z = o.sz;
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  parent.add(m);
  return m;
}
function sphere(parent, r, color, x = 0, y = 0, z = 0, seg = 8, kind = 'lam') {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1)), mat(color, kind));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function eye(parent, x, y, z, r = 0.035, color = 0xffe24a) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), basic(color));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function shadowBlob(root, rx = 0.5, rz = 0.36, op = 0.3) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: op, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.position.y = 0.015;
  m.renderOrder = 1;
  root.add(m);
  return m;
}
function anchor(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

/* ---------------------------------------------------------------- renderer */
let R, scene, camera, canvas, host, ro;
let world = null, worldKind = '';
let heroRig = null, foeRig = null;
let mode = 'battle', view = null;
let time = 0, lastT = 0, shake = 0, aura = false;
let auraRing = null;
let particles = [], projectiles = [];
let camBase = new THREE.Vector3(0.15, 2.15, 5.5);
let camLook = new THREE.Vector3(0.15, 1.02, 0);
let driftT = 0;
let hemiLight, sunLight, caveLight;

function init() {
  if (R) return;
  canvas = document.createElement('canvas');
  canvas.className = 'glcanvas';
  canvas.setAttribute('aria-hidden', 'true');
  R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  R.outputColorSpace = THREE.SRGBColorSpace;
  if (FLAT) {
    R.toneMapping = THREE.NoToneMapping;
    R.setClearColor(0x000000, 0);
  } else {
    R.toneMapping = THREE.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.0;
    R.setClearColor(0x9cc3e0, 1);
  }
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    document.body.classList.remove('gl3d', 'flat', 'diorama');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    document.body.classList.add('gl3d', STYLE);
  });

  scene = new THREE.Scene();
  if (FLAT) {
    scene.background = null;
    scene.fog = null;
  }
  camera = FLAT
    ? new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100)
    : new THREE.PerspectiveCamera(35, 1, 0.1, 90);

  const hemi = new THREE.HemisphereLight(FLAT ? 0xffffff : 0xcfe4ff, FLAT ? 0x8a7a58 : 0x53603a, FLAT ? 2.05 : 1.35);
  scene.add(hemi);
  hemiLight = hemi;
  const sun = new THREE.DirectionalLight(FLAT ? 0xfff3da : 0xfff0d0, FLAT ? 1.45 : 2.35);
  sun.position.set(-4.5, 7, 6);
  scene.add(sun);
  sunLight = sun;
  const rim = new THREE.DirectionalLight(0x9fc4ff, FLAT ? 0.28 : 0.8);
  rim.position.set(5, 4, -6);
  scene.add(rim);

  clockStart();
  ro = window.ResizeObserver ? new ResizeObserver(() => resize()) : null;
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) clockStart(); });

  const pending = window.__g3dView ? window.__g3dView() : null;
  if (pending) setView(pending);
  else if (window.__previewView) setView(window.__previewView);
  else attachHost(document.getElementById('stage'));

  document.body.classList.add('gl3d', STYLE);
  requestAnimationFrame(loop);
}

function clockStart() {
  lastT = performance.now();
}

function attachHost(el) {
  if (!el) return false;
  host = el;
  host.classList.add('glon');
  if (canvas.parentElement !== host) host.appendChild(canvas);
  if (ro) ro.disconnect();
  if (ro) ro.observe(host);
  resize();
  return true;
}

function resize() {
  if (!R || !host) return;
  const w = host.clientWidth, h = host.clientHeight;
  if (w < 2 || h < 2) return;
  const dpr = Math.min(window.devicePixelRatio || 1, (navigator.hardwareConcurrency || 6) <= 4 ? 1.5 : 2);
  R.setPixelRatio(dpr);
  R.setSize(w, h, false);
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  if (camera.isPerspectiveCamera) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  if (view) frameShot();
}

/* ---------------------------------------------------------------- textures */
function groundTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  if (kind === 'cave') {
    g.fillStyle = '#3b332b'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 240; i++) {
      const v = 40 + Math.floor(rng() * 30);
      g.fillStyle = `rgb(${v},${v - 5},${v - 9})`;
      g.fillRect(rng() * 128 | 0, rng() * 128 | 0, 2 + (rng() * 4 | 0), 2 + (rng() * 3 | 0));
    }
    g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1;
    for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
  } else {
    g.fillStyle = '#557f31'; g.fillRect(0, 0, 128, 128);
    const cols = ['#4a7029', '#5f8b37', '#6a9a3e', '#41631f', '#759f47'];
    for (let i = 0; i < 420; i++) {
      g.fillStyle = cols[(rng() * cols.length) | 0];
      const x = rng() * 128 | 0, y = rng() * 128 | 0;
      g.fillRect(x, y, 1 + (rng() * 3 | 0), 2 + (rng() * 4 | 0));
    }
    g.strokeStyle = 'rgba(30,50,10,.13)'; g.lineWidth = 1;
    for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(22, 22);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function dirtTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = kind === 'cave' ? '#4a4036' : '#8a6b43'; g.fillRect(0, 0, 64, 64);
  const cols = kind === 'cave' ? ['#3c342c', '#5a4d40', '#443a30'] : ['#7a5c37', '#9a7a4e', '#6b4f2f', '#a5875a'];
  for (let i = 0; i < 90; i++) {
    g.fillStyle = cols[(rng() * cols.length) | 0];
    g.beginPath(); g.arc(rng() * 64, rng() * 64, 1 + rng() * 3, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function skyTexture(kind) {
  const c = document.createElement('canvas'); c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  if (kind === 'cave') {
    gr.addColorStop(0, '#1b1713'); gr.addColorStop(0.55, '#2c251e'); gr.addColorStop(0.78, '#4a3b2a'); gr.addColorStop(1, '#2a2119');
  } else if (kind === 'camp') {
    gr.addColorStop(0, '#2f4b74'); gr.addColorStop(0.42, '#7e91b5'); gr.addColorStop(0.68, '#e5a867'); gr.addColorStop(0.82, '#f6c98a'); gr.addColorStop(1, '#8a7345');
  } else {
    gr.addColorStop(0, '#4f83c2'); gr.addColorStop(0.5, '#8fbce0'); gr.addColorStop(0.78, '#cfe4ef'); gr.addColorStop(1, '#e8efcf');
  }
  g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------------------------------------------------------------- world */
function clearGroup(obj) {
  if (!obj) return;
  const disposeMat = m => {
    if (!m || m.userData.shared) return;
    if (m.map) m.map.dispose();
    m.dispose();
  };
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(disposeMat);
  });
  if (obj.parent) obj.parent.remove(obj);
}

function clearFx() {
  for (const p of particles) {
    if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
    if (p.mesh.geometry && !p.light) p.mesh.geometry.dispose();
    if (p.mesh.material && !p.light) p.mesh.material.dispose();
  }
  particles = [];
  for (const p of projectiles) {
    scene.remove(p.g);
    p.g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
  projectiles = [];
}

function buildWorld(kind) {
  clearGroup(world);
  if (scene.background && scene.background.isTexture) scene.background.dispose();
  world = new THREE.Group();
  scene.add(world);
  worldKind = kind;
  const grass = kind !== 'cave';
  scene.background = skyTexture(kind);
  scene.fog = new THREE.Fog(grass ? 0xa9c6d8 : 0x3a2f26, grass ? 15 : 13, grass ? 42 : 40);

  hemiLight.intensity = kind === 'cave' ? 1.05 : kind === 'camp' ? 1.15 : 1.35;
  hemiLight.color.set(kind === 'cave' ? 0x9a8878 : 0xcfe4ff);
  hemiLight.groundColor.set(kind === 'cave' ? 0x32281f : 0x53603a);
  sunLight.color.set(kind === 'cave' ? 0xffb070 : kind === 'camp' ? 0xffc48a : 0xfff0d0);
  sunLight.intensity = kind === 'cave' ? 2.2 : kind === 'camp' ? 1.95 : 2.35;
  if (caveLight) { scene.remove(caveLight); caveLight = null; }
  if (kind === 'cave') {
    caveLight = new THREE.PointLight(0xffa060, 14, 18, 2);
    caveLight.position.set(0, 2.4, 4);
    scene.add(caveLight);
  }

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 70),
    new THREE.MeshLambertMaterial({ map: groundTexture(kind), color: grass ? 0xffffff : 0xd9c9b8 })
  );
  ground.rotation.x = -Math.PI / 2;
  world.add(ground);

  // Trampled dirt patch under the fighters
  const pts = [];
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const r = 2.55 + (rng() - 0.5) * 0.5;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r * 0.7));
  }
  const shape = new THREE.Shape();
  shape.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) shape.lineTo(pts[i].x, pts[i].y);
  shape.closePath();
  const dirt = new THREE.Mesh(new THREE.ShapeGeometry(shape),
    new THREE.MeshLambertMaterial({ map: dirtTexture(kind), color: grass ? 0xffffff : 0xc2b1a0 }));
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.012;
  world.add(dirt);

  if (kind === 'cave') buildCave(world);
  else if (kind === 'camp') buildCampWorld(world);
  else buildGlade(world);

  // low-poly props behind the action
  for (let i = 0; i < 9; i++) {
    const a = -0.4 + i * 0.34 + (rng() - 0.5) * 0.1;
    const r = 11 + rng() * 5;
    const x = Math.sin(a) * r, z = -Math.cos(a) * r - 1.5;
    if (grass) tree(world, x, z, 0.9 + rng() * 0.8);
    else rock(world, x, z, 0.9 + rng() * 1.4, 0x4d453c);
  }

  // clouds (grass only)
  if (grass) {
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const m = basic(0xf3f7fb, { fog: false });
      const base = -11 - i * 3.5;
      for (let j = 0; j < 3; j++) {
        const s = 0.9 + rng() * 0.9;
        const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), m);
        mesh.position.set((j - 1) * 1.1 + (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.35, (rng() - 0.5) * 0.5);
        mesh.scale.y = 0.42;
        g.add(mesh);
      }
      g.position.set(-9 + i * 5.5, 9 + (i % 2) * 1.4, base);
      world.add(g);
    }
  }
}

function tree(parent, x, z, s = 1) {
  const g = new THREE.Group();
  cyl(g, 0.13 * s, 0.2 * s, 1.5 * s, 5, 0x5a4026, 0, 0.75 * s, 0);
  const greens = [0x3f6b2a, 0x4f7d31, 0x365c24];
  for (let i = 0; i < 3; i++) {
    const m = ico(g, (0.9 - i * 0.16) * s, greens[i], (rng() - 0.5) * 0.5 * s, (1.5 + i * 0.55) * s, (rng() - 0.5) * 0.4 * s, { sy: 0.9 });
    m.rotation.y = rng() * 3;
  }
  g.position.set(x, 0, z);
  parent.add(g);
  return g;
}
function rock(parent, x, z, s = 1, color = 0x6b655c) {
  const m = ico(parent, s, color, x, s * 0.32, z, { sy: 0.55, detail: 0 });
  m.rotation.y = rng() * 3;
  m.rotation.z = (rng() - 0.5) * 0.3;
  return m;
}
function tuft(parent, x, z, color = 0x5e8737) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) cone(g, 0.04, 0.28, 3, color, (i - 1) * 0.07, 0.13, (rng() - 0.5) * 0.08, { rz: (i - 1) * 0.22 });
  g.position.set(x, 0, z);
  parent.add(g);
}

function buildGlade(w) {
  // flowers, tufts, rocks around the patch
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2, r = 3.6 + rng() * 6;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 1;
    if (rng() < 0.75) tuft(w, x, z, rng() < 0.5 ? 0x5e8737 : 0x6d9441);
    else {
      const f = new THREE.Group();
      cyl(f, 0.012, 0.012, 0.22, 3, 0x4f7a31, 0, 0.11, 0);
      ico(f, 0.045, [0xe7d84b, 0xe8e8e0, 0xb276d6][i % 3], 0, 0.23, 0, { sy: 0.5 });
      f.position.set(x, 0, z); w.add(f);
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2, r = 4.6 + rng() * 5;
    rock(w, Math.cos(a) * r, Math.sin(a) * r * 0.85 - 1, 0.25 + rng() * 0.55, 0x736c60);
  }
  // a few distant conifers
  for (let i = 0; i < 5; i++) {
    const x = -13 + i * 6.4 + (rng() - 0.5) * 2;
    tree(w, x, -15 - rng() * 4, 1.3 + rng() * 0.6);
  }
}

function buildCave(w) {
  const rockMat = 0x453d34;
  for (let i = 0; i < 14; i++) {
    const a = -0.7 + i * 0.25, r = 6.5 + rng() * 5;
    const x = Math.sin(a) * r, z = -Math.cos(a) * r - 1;
    const big = 1.2 + rng() * 2.4;
    const m = ico(w, big, rockMat, x, big * 0.25, z, { sy: 0.8 + rng() * 0.8 });
    m.rotation.y = rng() * 3;
    if (rng() < 0.5) cone(w, 0.3 + rng() * 0.5, 2 + rng() * 2, 5, 0x3a332b, x + 0.5, 1.6, z + 0.4, { rx: Math.PI });
  }
  // lava cracks
  const lava = new THREE.MeshBasicMaterial({ color: 0xff6b1a, fog: false });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.12 + rng() * 0.18, 1.6 + rng() * 2), lava);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rng() * 3;
    m.position.set((rng() - 0.5) * 12, 0.02, -3 - rng() * 5);
    w.add(m);
  }
  const glow = new THREE.PointLight(0xff6b1a, 3.5, 9, 2);
  glow.position.set(0, 0.5, -4.5);
  w.add(glow);
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2, r = 3.8 + rng() * 5;
    rock(w, Math.cos(a) * r, Math.sin(a) * r - 1, 0.2 + rng() * 0.5, 0x4f463c);
  }
}

function buildCampWorld(w) {
  // tent to the right
  const tent = new THREE.Group();
  const tmat = 0xb99a6a, td = 0x8a6f45;
  const cloth = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.8, 4), mat(tmat, 'lam'));
  cloth.rotation.y = Math.PI / 4;
  cloth.position.y = 0.9;
  tent.add(cloth);
  const flap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 3), mat(0x2b2118, 'lam'));
  flap.rotation.y = Math.PI / 4;
  flap.position.set(-0.35, 0.5, 0.85);
  tent.add(flap);
  cyl(tent, 0.03, 0.03, 2.2, 4, 0x6b4a2a, 0, 1.05, 0);
  tent.position.set(2.7, 0, -1.4);
  tent.rotation.y = -0.25;
  w.add(tent);

  // logs around the fire
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    ico(w, 0.15, 0x6f675c, Math.cos(a) * 0.78 + 0.8, 0.09, Math.sin(a) * 0.62 + 0.1, { sy: 0.7 });
  }
  for (let i = 0; i < 3; i++) {
    const l = cyl(w, 0.09, 0.11, 0.8, 5, 0x5a3d22, 0.8, 0.14, 0.08, { rz: Math.PI / 2 });
    l.rotation.y = i * 1.1;
  }
  const fire = new THREE.Group(); fire.position.set(0.8, 0.1, 0.08);
  const flames = [];
  const flameCols = [0xff5a14, 0xff8a1e, 0xffb23a, 0xffd86a, 0xfff0a8];
  for (let i = 0; i < 5; i++) {
    const h = 0.24 + (i % 3) * 0.1 + Math.random() * 0.08;
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(0.075 + (i % 2) * 0.035, h, 5),
      new THREE.MeshBasicMaterial({
        color: flameCols[i], transparent: true, opacity: i < 3 ? 0.72 : 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    m.position.set((i - 2) * 0.035, h * 0.42, (i % 2 ? 0.04 : -0.03));
    m.rotation.z = (i - 2) * 0.1;
    flames.push(m);
    fire.add(m);
  }
  w.add(fire);
  const fl = new THREE.PointLight(0xff9a3c, 3.8, 5.5, 2);
  fl.position.set(0.8, 0.9, 0.35);
  w.add(fl);
  fire.userData.light = fl;
  fire.userData.flames = flames;
  world.userData.fire = fire;

  // log seat and small rocks
  const seat = cyl(w, 0.22, 0.22, 1.5, 6, 0x6b4a2a, -1.6, 0.22, 1.1, { rz: Math.PI / 2 });
  seat.rotation.y = 0.3;
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2, r = 4 + rng() * 4;
    tuft(w, Math.cos(a) * r, Math.sin(a) * r - 1);
  }
}

/* ---------------------------------------------------------------- knight */
function makeHero(gear = {}) {
  const A = TIERS[clamp(gear.a | 0, 0, 6)] || TIERS[2];
  const W = TIERS[clamp(gear.w | 0, 0, 6)] || TIERS[2];
  const root = new THREE.Group();
  const rig = { root, gear };
  shadowBlob(root, 0.63, 0.45, 0.4);

  const metal = A.c, dark = A.d, light = A.l;

  /* ---------------- legs ---------------- */
  const legs = new THREE.Group(); root.add(legs);
  function leg(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.18, 0.94, side * 0.045);
    g.rotation.y = side * 0.08;
    legs.add(g);
    box(g, 0.245, 0.35, 0.26, metal, 0, -0.19, 0, { kind: 'metal' });
    box(g, 0.26, 0.09, 0.27, light, 0, -0.38, 0.015, { kind: 'metal' }); // knee
    box(g, 0.215, 0.32, 0.225, dark, 0, -0.56, 0, { kind: 'metal' });
    box(g, 0.22, 0.09, 0.235, metal, 0, -0.73, 0.01, { kind: 'metal' }); // ankle
    box(g, 0.245, 0.15, 0.33, 0x3b2c1e, 0, -0.855, 0.065, { kind: 'lam' });
    box(g, 0.25, 0.07, 0.36, 0x241a11, 0, -0.925, 0.075, { kind: 'lam' });
    box(g, 0.25, 0.09, 0.14, 0x4a3826, 0, -0.86, 0.24, { rx: -0.35, kind: 'lam' });
    return g;
  }
  rig.legL = leg(1);
  rig.legR = leg(-1);

  // tassets
  box(root, 0.14, 0.22, 0.23, dark, 0.3, 0.82, 0.02, { rz: -0.12, kind: 'metal' });
  box(root, 0.14, 0.22, 0.23, dark, -0.3, 0.82, 0.02, { rz: 0.12, kind: 'metal' });

  /* ---------------- torso ---------------- */
  const torso = new THREE.Group(); torso.position.y = 0.94; root.add(torso);
  rig.torso = torso;

  // belt / waist
  box(torso, 0.47, 0.08, 0.3, 0x3b2a1a, 0, -0.02, 0);
  box(torso, 0.09, 0.07, 0.03, GOLD, 0, -0.02, 0.16, { kind: 'metal' });

  // abdomen plates
  for (let i = 0; i < 3; i++) {
    box(torso, 0.4 + i * 0.025, 0.075, 0.3, i === 1 ? light : metal, 0, 0.055 + i * 0.075, 0.005, { kind: 'metal' });
  }

  // cuirass
  box(torso, 0.55, 0.36, 0.33, metal, 0, 0.35, 0, { kind: 'metal' });
  box(torso, 0.58, 0.12, 0.34, dark, 0, 0.17, 0, { kind: 'metal' }); // bottom rim
  // chest facets
  box(torso, 0.25, 0.21, 0.05, light, 0.135, 0.4, 0.18, { ry: -0.08, kind: 'metal' });
  box(torso, 0.25, 0.21, 0.05, light, -0.135, 0.4, 0.18, { ry: 0.08, kind: 'metal' });
  box(torso, 0.055, 0.36, 0.05, dark, 0, 0.35, 0.2, { kind: 'metal' });
  box(torso, 0.42, 0.04, 0.05, GOLD, 0, 0.51, 0.19, { kind: 'metal' });
  // back ridge
  box(torso, 0.3, 0.28, 0.04, dark, 0, 0.36, -0.18, { kind: 'metal' });

  // gorget
  box(torso, 0.3, 0.1, 0.28, 0x2b2b30, 0, 0.56, 0);

  // pauldrons
  for (const s of [1, -1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.365, 0.52, 0);
    torso.add(p);
    cyl(p, 0.105, 0.2, 0.17, 6, metal, 0, 0.02, 0, { kind: 'metal', ry: Math.PI / 6 });
    cyl(p, 0.21, 0.22, 0.045, 6, dark, 0, -0.075, 0, { kind: 'metal', ry: Math.PI / 6 });
    cyl(p, 0.07, 0.11, 0.1, 6, light, 0, 0.13, 0, { kind: 'metal', ry: Math.PI / 6 });
    box(p, 0.055, 0.055, 0.055, GOLD, 0, 0.1, 0.04, { kind: 'metal' });
    box(p, 0.05, 0.16, 0.05, dark, s * 0.14, -0.02, 0.04, { rz: s * 0.3, kind: 'metal' });
  }

  /* ---------------- head ---------------- */
  const head = new THREE.Group(); head.position.y = 0.6; torso.add(head);
  head.scale.setScalar(1.07);
  rig.head = head;
  rig.plume = [];

  box(head, 0.33, 0.3, 0.31, metal, 0, 0.16, 0, { kind: 'metal' });          // helm body
  box(head, 0.35, 0.1, 0.33, dark, 0, 0.02, 0, { kind: 'metal' });            // flared base
  box(head, 0.075, 0.14, 0.3, dark, 0.185, 0.06, 0, { rz: 0.08, kind: 'metal' }); // cheek guards
  box(head, 0.075, 0.14, 0.3, dark, -0.185, 0.06, 0, { rz: -0.08, kind: 'metal' });
  cyl(head, 0.09, 0.18, 0.13, 6, metal, 0, 0.36, 0, { kind: 'metal', ry: Math.PI / 6 }); // dome
  cyl(head, 0.05, 0.09, 0.06, 6, dark, 0, 0.445, 0, { kind: 'metal', ry: Math.PI / 6 });

  // dark visor with vertical slits (iconic great-helm)
  box(head, 0.27, 0.2, 0.035, 0x0b0c0e, 0, 0.15, 0.163);
  for (let i = -2; i <= 1; i++) {
    box(head, 0.034, 0.21, 0.025, 0x3a3b40, i * 0.06 + 0.03, 0.15, 0.181, { kind: 'metal' });
  }
  box(head, 0.2, 0.026, 0.02, 0x08090b, 0, 0.045, 0.184);
  box(head, 0.34, 0.04, 0.045, GOLD, 0, 0.285, 0.166, { kind: 'metal' });
  box(head, 0.31, 0.032, 0.042, dark, 0, 0.028, 0.166, { kind: 'metal' });
  // rivets
  for (const x of [-0.15, 0.15]) for (const y of [0.27, 0.05]) box(head, 0.035, 0.035, 0.02, GOLD, x, y, 0.188, { kind: 'metal' });

  // purple plume
  box(head, 0.12, 0.07, 0.15, GOLD_D, 0, 0.47, 0, { kind: 'metal' });
  const plumeCols = [0x5b2a9e, 0x7a3fc4, 0x431a7a];
  let py = 0.49, pz = -0.005;
  for (let i = 0; i < 3; i++) {
    const seg = cyl(head, 0.042 + (2 - i) * 0.03, 0.1 - i * 0.018, 0.17, 4, plumeCols[i % 3],
      0, py + 0.085, pz, { kind: 'lam' });
    seg.rotation.x = -0.08 - i * 0.14;
    seg.rotation.y = Math.PI / 4;
    seg.scale.z = 0.9;
    pz -= 0.055 + i * 0.012;
    py += 0.145;
    rig.plume.push(seg);
  }
  const backFeather = cyl(head, 0.022, 0.06, 0.2, 4, 0x3a1566, 0, 0.7, -0.09, { kind: 'lam' });
  backFeather.rotation.x = -0.5;
  backFeather.rotation.y = Math.PI / 4;
  rig.plume.push(backFeather);

  // neck / face skin hint
  // neck / face skin hint
  box(torso, 0.15, 0.09, 0.15, 0x8a5a3a, 0, 0.58, 0.03);

  /* ---------------- arms ---------------- */
  function arm(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.39, 0.49, 0);
    torso.add(g);
    box(g, 0.16, 0.3, 0.18, metal, 0, -0.16, 0, { kind: 'metal' });
    box(g, 0.17, 0.06, 0.19, dark, 0, -0.32, 0, { kind: 'metal' });
    const fore = new THREE.Group(); fore.position.y = -0.33; g.add(fore);
    box(fore, 0.15, 0.27, 0.16, dark, 0, -0.14, 0, { kind: 'metal' });
    box(fore, 0.17, 0.1, 0.18, metal, 0, -0.28, 0, { kind: 'metal' }); // gauntlet
    box(fore, 0.13, 0.12, 0.14, 0x3b2a1a, 0, -0.36, 0.01);
    return { g, fore };
  }
  const armR = arm(-1); armR.g.rotation.set(0.02, 0, -0.16); armR.fore.rotation.x = -0.22;
  const armL = arm(1); armL.g.rotation.set(-0.72, 0, 0.22); armL.fore.rotation.x = -0.9;
  rig.armR = armR.g; rig.armL = armL.g;
  rig.foreR = armR.fore; rig.foreL = armL.fore;

  /* ---------------- scimitar ---------------- */
  const sword = new THREE.Group();
  sword.position.set(0, -0.36, 0.04);
  sword.rotation.set(0.4, -0.55, 2.8);
  armR.fore.add(sword);
  rig.sword = sword;
  cyl(sword, 0.038, 0.038, 0.16, 6, 0x3a2416, 0, -0.06, 0);
  sphere(sword, 0.05, GOLD, 0, -0.15, 0, 6, 'metal');
  box(sword, 0.25, 0.05, 0.08, GOLD, 0, 0.03, 0, { kind: 'metal' });
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.06, 0.05);
  bladeShape.lineTo(-0.075, 0.45);
  bladeShape.quadraticCurveTo(-0.07, 0.86, 0.2, 1.1);
  bladeShape.quadraticCurveTo(0.04, 0.83, 0.075, 0.45);
  bladeShape.lineTo(0.055, 0.05);
  bladeShape.closePath();
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.024, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 1 }), mat(W.c, 'metal'));
  blade.position.z = -0.012;
  sword.add(blade);
  // fuller
  box(sword, 0.014, 0.36, 0.026, W.d, 0, 0.25, 0, { kind: 'metal' });
  // glint edge
  box(sword, 0.012, 0.42, 0.012, W.l, 0.062, 0.3, 0.002, { kind: 'metal', rz: -0.06 });

  /* ---------------- kite shield ---------------- */
  const shield = new THREE.Group();
  shield.scale.setScalar(0.88);
  armL.fore.add(shield);
  rig.shield = shield;

  const sh = new THREE.Shape();
  sh.moveTo(0, 0.44);
  sh.lineTo(0.3, 0.35);
  sh.quadraticCurveTo(0.42, 0.02, 0.3, -0.16);
  sh.quadraticCurveTo(0.15, -0.35, 0, -0.56);
  sh.quadraticCurveTo(-0.15, -0.35, -0.3, -0.16);
  sh.quadraticCurveTo(-0.42, 0.02, -0.3, 0.35);
  sh.lineTo(0, 0.44);
  sh.closePath();
  const sgeo = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.014, bevelSegments: 1 });
  const face = new THREE.MeshPhongMaterial({ color: 0x1a1c22, flatShading: true, shininess: 45, specular: 0x2a2a2a });
  const rim = new THREE.MeshPhongMaterial({ color: GOLD_D, flatShading: true, shininess: 30, specular: 0x2a2a2a });
  const sm = new THREE.Mesh(sgeo, [face, rim]);
  sm.position.z = -0.02;
  shield.add(sm);
  // gold cross
  box(shield, 0.05, 0.8, 0.028, GOLD, 0, -0.06, 0.035, { kind: 'metal' });
  box(shield, 0.5, 0.05, 0.028, GOLD, 0, 0.1, 0.035, { kind: 'metal' });
  box(shield, 0.1, 0.1, 0.04, GOLD_D, 0, 0.1, 0.04, { rz: Math.PI / 4, kind: 'metal' });
  for (const x of [-0.28, 0.28]) for (const y of [0.3, -0.15]) sphere(shield, 0.022, GOLD, x, y, 0.035, 6, 'metal');
  // back straps
  box(shield, 0.06, 0.42, 0.03, 0x4a3320, 0, 0.02, -0.055);
  box(shield, 0.24, 0.06, 0.03, 0x4a3320, 0, 0.16, -0.055);
  // gauntlet gripping the inner rim
  box(shield, 0.14, 0.09, 0.09, 0x3b2a1a, -0.32, 0.36, 0.045);
  box(shield, 0.09, 0.13, 0.08, metal, -0.34, 0.42, 0.035, { kind: 'metal', rz: 0.2 });

  // Attach the shield to the forearm. The local transform is solved so its
  // idle world pose matches the old held pose, then it follows every arm move.
  root.updateMatrixWorld(true);
  const shieldWorldRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.04, -0.42, -0.1));
  const foreWorldRot = new THREE.Quaternion();
  armL.fore.getWorldQuaternion(foreWorldRot);
  shield.quaternion.copy(foreWorldRot.clone().invert().multiply(shieldWorldRot));
  shield.position.copy(armL.fore.worldToLocal(new THREE.Vector3(0.92, 1.12, 0.38)));

  /* anchors */
  rig.anchors = {
    head: anchor(root, 0, 1.82, 0),
    chest: anchor(root, 0, 1.25, 0.1),
    hit: anchor(root, 0, 1.15, 0.05),
    hand: anchor(armR.fore, 0, -0.36, 0.05),
    shield: anchor(shield, 0, 0.05, 0.06),
  };
  rig.baseShield = { pos: shield.position.clone(), quat: shield.quaternion.clone() };
  rig.baseSwordRot = sword.rotation.clone();

  /* ---------------- animation state ---------------- */
  rig.state = { name: 'idle', t: 0, dur: 1, flash: 0 };
  rig.play = (name, opts = {}) => {
    rig.state.name = name; rig.state.t = 0;
    rig.state.dur = name === 'attack' ? 0.5 : name === 'cast' ? 0.55 : name === 'hurt' ? 0.36 : name === 'dodge' ? 0.34 : name === 'block' ? 0.42 : name === 'die' ? 0.9 : 1;
    rig.state.opts = opts;
  };
  rig.update = (dt, t) => {    const s = rig.state; s.t += dt;
    const k = Math.min(1, s.t / s.dur);
    // idle breathing + plume sway
    const br = REDUCED ? 0 : Math.sin(t * 1.9) * 0.008;
    const sway = REDUCED ? 0 : Math.sin(t * 1.4);
    torso.position.y = 0.94 + br;
    torso.rotation.y = Math.sin(t * 1.1) * 0.012;
    rig.plume.forEach((p, i) => { p.rotation.z = Math.sin(t * 2.1 + i * 0.6) * 0.035; });
    rig.legL.rotation.x = 0; rig.legR.rotation.x = 0;
    rig.armR.rotation.set(0.02, 0, -0.16);
    rig.foreR.rotation.x = -0.22;
    rig.armL.rotation.set(-0.72 + sway * 0.09, 0, 0.22 + sway * 0.05);
    rig.foreL.rotation.x = -0.9 + sway * 0.06;
    shield.position.copy(rig.baseShield.pos);
    shield.quaternion.copy(rig.baseShield.quat);
    rig.sword.rotation.copy(rig.baseSwordRot);
    torso.position.z = 0;
    rig.root.rotation.z = 0;
    rig.root.position.y = 0;

    if (s.name === 'attack') {
      const wind = easeOut(clamp(k / 0.16, 0, 1));
      const strike = easeOut(clamp((k - 0.16) / 0.16, 0, 1));
      const recover = easeOut(clamp((k - 0.32) / 0.68, 0, 1));
      const swordBase = rig.baseSwordRot;
      const swordJab = { x: 0, y: 0, z: Math.PI };
      let armX, armZ, foreX, torsoX, torsoY;
      if (k < 0.16) {
        armX = 0.02 + 0.23 * wind;
        armZ = -0.16 - 0.12 * wind;
        foreX = -0.22 - 0.62 * wind;
        torsoX = -0.03 * wind;
        torsoY = -0.08 * wind;
        rig.sword.rotation.set(
          swordBase.x + (swordJab.x - swordBase.x) * wind,
          swordBase.y + (swordJab.y - swordBase.y) * wind,
          swordBase.z + (swordJab.z - swordBase.z) * wind
        );
      } else if (k < 0.32) {
        armX = 0.25 + (-1.4 - 0.25) * strike;
        armZ = -0.28 + (0.2 + 0.28) * strike;
        foreX = -0.84 + 0.84 * strike;
        torsoX = -0.03 + 0.18 * strike;
        torsoY = -0.08 + 0.48 * strike;
        rig.sword.rotation.set(swordJab.x, swordJab.y, swordJab.z);
        torso.position.z = 0.1 * strike;
        rig.legL.rotation.x = 0.1 * strike;
        rig.legR.rotation.x = -0.07 * strike;
      } else {
        armX = -1.4 + 1.42 * recover;
        armZ = 0.2 - 0.36 * recover;
        foreX = 0 - 0.22 * recover;
        torsoX = 0.15 * (1 - recover);
        torsoY = 0.4 * (1 - recover);
        torso.position.z = 0.1 * (1 - recover);
        rig.sword.rotation.set(
          swordJab.x + (swordBase.x - swordJab.x) * recover,
          swordJab.y + (swordBase.y - swordJab.y) * recover,
          swordJab.z + (swordBase.z - swordJab.z) * recover
        );
        rig.legL.rotation.x = 0.1 * (1 - recover);
        rig.legR.rotation.x = -0.07 * (1 - recover);
      }
      rig.armR.rotation.set(armX, 0, armZ);
      rig.foreR.rotation.x = foreX;
      torso.rotation.x = torsoX;
      torso.rotation.y = torsoY;
      // Pull the shield in tight to the hip while the sword arm extends.
      const tuck = k < 0.32 ? wind : 1 - recover;
      rig.armL.rotation.set(-0.72 + 1.22 * tuck, 0, 0.22 - 0.02 * tuck);
      rig.foreL.rotation.x = -0.9 + 0.7 * tuck;
    } else if (s.name === 'cast') {
      const lift = Math.sin(Math.min(1, k * 1.8) * Math.PI * 0.5);
      rig.armR.rotation.x = 0.02 - lift * 1.6;
      rig.armR.rotation.z = -0.16 - lift * 0.3;
      rig.foreR.rotation.x = -0.22 - lift * 0.35;
      torso.rotation.y = -0.12 * lift;
      if (k > 0.28 && !s.castFx) { s.castFx = true; if (view) fireballFx(); }
    } else if (s.name === 'hurt') {
      const punch = Math.sin(Math.min(1, k) * Math.PI);
      torso.rotation.x = -0.24 * punch;
      rig.root.position.z = -0.08 * punch;
      torso.rotation.y = 0.1 * punch;
    } else if (s.name === 'dodge') {
      const punch = Math.sin(Math.min(1, k) * Math.PI);
      torso.rotation.y = -0.34 * punch;
      torso.rotation.x = -0.08 * punch;
    } else if (s.name === 'block') {
      const up = Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5);
      rig.armL.rotation.set(-0.72 - 0.48 * up, 0, 0.22 - 0.12 * up);
      rig.foreL.rotation.x = -0.9 - 0.45 * up;
      shield.quaternion.copy(rig.baseShield.quat);
      shield.rotateX(0.95 * up);
      torso.rotation.x = 0.06 * up;
      if (k > 0.3 && !s.blockFx) { s.blockFx = true; if (view) blockFx(s.opts && s.opts.grade); }
    } else if (s.name === 'die') {
      const e = easeOut(k);
      rig.root.rotation.z = -1.35 * e;
      rig.root.position.y = -0.18 * e;
      rig.root.position.x = -0.35 * e;
      rig.root.rotation.x = 0.15 * e;
    }
    if (k >= 1 && s.name !== 'idle' && s.name !== 'die') { s.name = 'idle'; s.t = 0; s.dur = 1; s.slashed = false; s.castFx = false; s.blockFx = false; }
  };
  return rig;
}

/* ---------------------------------------------------------------- goblin */
function makeGoblin(o = {}) {
  const boss = !!o.boss;
  const skin = o.color || (boss ? 0x2f6b2a : 0x6aa84f);
  const root = new THREE.Group();
  const rig = { root };
  const s = boss ? 1.5 : 1.3;
  root.scale.setScalar(s);
  shadowBlob(root, 0.46, 0.33, 0.38);
  const body = new THREE.Group(); root.add(body);
  rig.body = body;

  const darkSkin = shade(skin, 0.78);
  const pants = 0x5c4328, pantsD = 0x3e2c18;
  // legs
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.set(side * 0.15, 0.42, 0); body.add(g);
    box(g, 0.17, 0.27, 0.18, pants, 0, -0.13, 0);
    box(g, 0.15, 0.14, 0.16, skin, 0, -0.31, 0.02);
    box(g, 0.18, 0.07, 0.27, 0x3b2b1a, 0, -0.38, 0.06);
  }
  // loincloth
  box(body, 0.36, 0.16, 0.3, pants, 0, 0.48, 0);
  box(body, 0.1, 0.22, 0.03, pantsD, 0, 0.4, 0.16);
  box(body, 0.08, 0.18, 0.03, pantsD, 0.11, 0.4, 0.155, { rz: 0.15 });
  box(body, 0.08, 0.2, 0.03, pantsD, -0.11, 0.41, 0.155, { rz: -0.12 });
  // belly / chest
  ico(body, 0.29, skin, 0, 0.66, 0, { sx: 1.15, sy: 0.8, sz: 0.82 });
  box(body, 0.4, 0.24, 0.25, skin, 0, 0.8, 0.02);
  // leather harness
  box(body, 0.45, 0.07, 0.26, 0x4a3320, 0, 0.79, 0, { rz: 0.55 });
  box(body, 0.07, 0.07, 0.03, GOLD_D, 0.12, 0.74, 0.15, { kind: 'metal' });
  // arms
  const arms = {};
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.set(side * 0.28, 0.82, 0); body.add(g);
    box(g, 0.13, 0.28, 0.14, skin, 0, -0.14, 0, { rz: side * 0.08 });
    const fore = new THREE.Group(); fore.position.y = -0.28; g.add(fore);
    box(fore, 0.12, 0.25, 0.13, darkSkin, 0, -0.12, 0);
    box(fore, 0.15, 0.12, 0.15, skin, 0, -0.26, 0.01);
    arms[side] = { g, fore };
  }
  arms[1].g.rotation.x = -0.35;
  arms[-1].g.rotation.x = 0.35;
  arms[1].fore.rotation.x = -0.3;
  arms[-1].fore.rotation.x = -0.45;
  // crude dagger in right hand
  const dagger = new THREE.Group(); dagger.position.set(0, -0.34, 0.04); dagger.rotation.z = 2.3;
  arms[-1].fore.add(dagger);
  cyl(dagger, 0.025, 0.025, 0.1, 5, 0x4a3320, 0, -0.04, 0);
  box(dagger, 0.14, 0.03, 0.04, 0x8a7a3a, 0, 0.02, 0, { kind: 'metal' });
  box(dagger, 0.06, 0.46, 0.02, 0x9a9a96, 0, 0.26, 0, { kind: 'metal' });
  // head
  const head = new THREE.Group(); head.position.y = 1.0; body.add(head);
  rig.head = head;
  box(head, 0.36, 0.34, 0.33, skin, 0, 0.1, 0);
  box(head, 0.3, 0.11, 0.05, darkSkin, 0, 0.21, 0.17);
  box(head, 0.25, 0.1, 0.25, darkSkin, 0, -0.05, 0.04);
  // ears
  for (const side of [1, -1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 4), mat(skin));
    ear.position.set(side * 0.31, 0.1, -0.01);
    ear.rotation.z = side * Math.PI / 2;
    ear.rotation.y = side * -0.3;
    ear.scale.z = 0.38;
    head.add(ear);
  }
  // nose
  cone(head, 0.07, 0.24, 4, darkSkin, 0, 0.06, 0.24, { rx: Math.PI / 2, ry: Math.PI / 4 });
  // eyes
  for (const side of [1, -1]) {
    eye(head, side * 0.09, 0.145, 0.162, 0.04, boss ? 0xff5a2a : 0xffe24a);
    box(head, 0.13, 0.035, 0.04, 0x2c3a1e, side * 0.085, 0.195, 0.17, { rz: side * 0.22 });
  }
  // mouth + teeth
  box(head, 0.21, 0.06, 0.03, 0x2a1a14, 0, 0.0, 0.158);
  for (const side of [1, -1]) cone(head, 0.02, 0.055, 4, 0xf1ead6, side * 0.06, 0.02, 0.172, { rx: Math.PI });
  // boss extras
  if (boss) {
    cyl(head, 0.16, 0.19, 0.12, 6, 0x4a4a50, 0, 0.27, 0, { kind: 'metal', ry: Math.PI / 6 });
    for (const side of [1, -1]) {
      const horn = cone(head, 0.05, 0.3, 4, 0xd8d0b8, side * 0.17, 0.36, 0, { rz: side * -0.6, kind: 'lam' });
      horn.rotation.x = 0.15;
    }
    box(body, 0.14, 0.08, 0.16, 0x5a5a60, 0.28, 0.86, 0, { kind: 'metal', rz: -0.3 });
    box(body, 0.14, 0.08, 0.16, 0x5a5a60, -0.28, 0.86, 0, { kind: 'metal', rz: 0.3 });
  }
  rig.anchors = {
    head: anchor(root, 0, 1.32, 0),
    chest: anchor(root, 0, 0.82, 0.1),
    hit: anchor(root, 0, 1.0, 0.05),
  };
  rig.play = (n) => { rig.state = { name: n, t: 0, dur: n === 'die' ? 0.8 : n === 'flinch' ? 0.35 : n === 'windup' ? 0.4 : 1 }; };
  rig.state = { name: 'idle', t: 0, dur: 1 };
  rig.update = (dt, t) => {
    const st = rig.state; st.t += dt; const k = Math.min(1, st.t / st.dur);
    body.position.y = REDUCED ? 0 : Math.sin(t * 2.6) * 0.012;
    body.rotation.x = 0.16; root.rotation.z = 0;
    if (st.name === 'windup') {
      const e = Math.sin(k * Math.PI);
      body.rotation.x = 0.16 + 0.14 * e;
      arms[-1].g.rotation.x = 0.35 - 1.9 * e;
      arms[-1].fore.rotation.x = -0.45 - 0.4 * e;
    } else if (st.name === 'flinch') {
      const e = Math.sin(k * Math.PI);
      body.rotation.x = 0.16 - 0.3 * e;
      body.position.z = -0.06 * e;
    } else if (st.name === 'die') {
      const e = easeOut(k);
      root.rotation.z = -1.4 * e; root.position.y = -0.05 * e; root.rotation.x = 0.2 * e;
    } else {
      arms[-1].g.rotation.x = 0.35 + Math.sin(t * 2.2) * 0.04;
      arms[1].g.rotation.x = -0.35 - Math.sin(t * 2.2 + 1) * 0.04;
    }
    if (k >= 1 && st.name !== 'idle' && st.name !== 'die') { st.name = 'idle'; st.t = 0; }
  };
  return rig;
}

/* ---------------------------------------------------------------- foes */
function finishFoe(root, opts = {}) {
  const body = opts.body || root;
  const head = opts.head || null;
  const armR = opts.armR || null;
  const idleY = body.position.y;
  const baseRot = body.rotation.clone();
  const baseHead = head ? head.rotation.clone() : null;
  const baseArm = armR ? armR.rotation.clone() : null;
  const rig = { root, body, head, armR };
  rig.state = { name: 'idle', t: 0, dur: 1 };
  rig.play = (n) => {
    rig.state.name = n; rig.state.t = 0;
    rig.state.dur = n === 'die' ? 0.9 : n === 'flinch' ? 0.36 : n === 'windup' ? 0.45 : 1;
  };
  rig.update = (dt, t) => {
    const st = rig.state; st.t += dt; const k = Math.min(1, st.t / st.dur);
    body.rotation.copy(baseRot);
    body.position.y = idleY + (REDUCED ? 0 : Math.sin(t * 2.4 + (opts.phase || 0)) * 0.01);
    if (head) head.rotation.copy(baseHead);
    if (armR) armR.rotation.copy(baseArm);
    if (st.name === 'windup') {
      const e = Math.sin(k * Math.PI);
      body.rotation.x += (opts.hunch || 0.1) * e;
      if (head) head.rotation.x += -0.22 * e;
      if (armR) armR.rotation.x += -1.35 * e;
    } else if (st.name === 'flinch') {
      const e = Math.sin(k * Math.PI);
      body.rotation.x -= 0.28 * e;
      body.position.z = -0.09 * e;
    } else if (st.name === 'die') {
      const e = easeOut(k);
      root.rotation.z = (opts.dieDir || -1) * 1.35 * e;
      root.rotation.x = 0.16 * e;
      root.position.y = -0.12 * e;
    }
    if (st.name !== 'flinch') body.position.z = 0;
    if (k >= 1 && st.name !== 'idle' && st.name !== 'die') { st.name = 'idle'; st.t = 0; st.dur = 1; }
  };
  if (head) rig.headGroup = head;
  return rig;
}

function makeChicken(o = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  root.scale.setScalar(1.5);
  shadowBlob(root, 0.24, 0.18, 0.3);
  const C = 0xf3eddc, C2 = 0xded5c2, RED = 0xd42f22, OR = 0xe8a21a;
  // legs
  for (const side of [1, -1]) {
    cyl(body, 0.014, 0.018, 0.17, 4, OR, side * 0.075, 0.1, 0.01);
    for (let i = -1; i <= 1; i++) box(body, 0.11, 0.02, 0.035, OR, side * 0.075, 0.012, 0.05 + i * 0.035);
  }
  // body
  ico(body, 0.22, C, 0, 0.34, 0, { sx: 1.0, sy: 0.92, sz: 1.28, detail: 1 });
  // wings
  for (const side of [1, -1]) {
    const w = ico(body, 0.15, C2, side * 0.2, 0.35, -0.01, { sx: 0.35, sy: 0.8, sz: 1.0 });
    w.rotation.z = side * 0.25;
  }
  // tail feathers
  for (let i = 0; i < 3; i++) {
    const tf = cone(body, 0.055, 0.28, 4, i === 1 ? C2 : C, (i - 1) * 0.05, 0.46, -0.25, { rx: -0.9 });
    tf.rotation.z = (i - 1) * 0.3;
  }
  // neck + head
  const head = new THREE.Group(); head.position.set(0, 0.52, 0.15); body.add(head);
  cyl(head, 0.05, 0.07, 0.16, 5, C, 0, -0.03, -0.02, { rx: 0.25 });
  ico(head, 0.115, C, 0, 0.08, 0.02, { detail: 1 });
  // comb
  for (let i = 0; i < 3; i++) {
    const cb = box(head, 0.035, 0.09 + i * 0.01, 0.06, RED, 0, 0.19, 0.03 - i * 0.05, { rz: 0.1 });
    cb.rotation.x = -0.2;
  }
  // beak + wattle
  cone(head, 0.045, 0.12, 4, OR, 0, 0.075, 0.16, { rx: Math.PI / 2 });
  cone(head, 0.03, 0.08, 4, RED, 0, 0.01, 0.14, { rx: Math.PI });
  // eyes
  eye(head, 0.075, 0.12, 0.075, 0.022, 0x111111);
  eye(head, -0.075, 0.12, 0.075, 0.022, 0x111111);
  const rig = finishFoe(root, {
    body, head, scale: 1, hunch: 0.16,
    anchors: { head: anchor(root, 0, 0.72, 0.1), chest: anchor(root, 0, 0.44, 0), hit: anchor(root, 0, 0.4, 0.05) },
  });
  rig.species = 'chicken';
  return rig;
}

function makeRat(o = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  root.scale.setScalar(1.55);
  shadowBlob(root, 0.3, 0.2, 0.32);
  const FUR = 0x6d5a4a, FUR2 = 0x82705c, PINK = 0xc98d8d, DARK = 0x2a1d16;
  // legs
  for (const [x, z] of [[0.14, 0.24], [-0.14, 0.24], [0.16, -0.26], [-0.16, -0.26]]) {
    cyl(body, 0.035, 0.045, 0.16, 5, PINK, x, 0.09, z);
    box(body, 0.08, 0.035, 0.11, PINK, x, 0.015, z + 0.03);
  }
  // body + haunches
  ico(body, 0.24, FUR, 0, 0.31, -0.03, { sx: 1.0, sy: 0.82, sz: 1.55, detail: 1 });
  ico(body, 0.16, FUR2, 0, 0.3, -0.28, { sx: 1.0, sy: 0.9, sz: 1.0 });
  // head
  const head = new THREE.Group(); head.position.set(0, 0.36, 0.36); body.add(head);
  ico(head, 0.16, FUR, 0, 0, 0, { sx: 0.9, sy: 0.85, sz: 1.15, detail: 1 });
  cone(head, 0.07, 0.19, 5, FUR2, 0, -0.03, 0.19, { rx: Math.PI / 2 });
  sphere(head, 0.035, PINK, 0, -0.035, 0.28, 6);
  // ears
  for (const side of [1, -1]) {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.025, 7), mat(PINK));
    e.position.set(side * 0.1, 0.13, -0.01);
    e.rotation.x = Math.PI / 2;
    e.rotation.z = side * -0.2;
    head.add(e);
    const inn = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.03, 6), mat(0x9a5b62));
    inn.position.set(side * 0.1, 0.13, 0.0);
    inn.rotation.x = Math.PI / 2;
    head.add(inn);
  }
  eye(head, 0.085, 0.04, 0.11, 0.022, 0x120a0a);
  eye(head, -0.085, 0.04, 0.11, 0.022, 0x120a0a);
  // lower jaw, gum and incisors, so the teeth sit in the mouth
  box(head, 0.12, 0.06, 0.18, FUR2, 0, -0.095, 0.19);
  box(head, 0.09, 0.025, 0.045, 0x8a4a52, 0, -0.115, 0.265);
  box(head, 0.032, 0.07, 0.022, 0xf1e8cf, 0.026, -0.13, 0.272);
  box(head, 0.032, 0.07, 0.022, 0xf1e8cf, -0.026, -0.13, 0.272);
  // whiskers
  for (const side of [1, -1]) for (let i = 0; i < 2; i++) box(head, 0.13, 0.004, 0.004, 0xd8cbb8, side * 0.12, -0.025 + i * 0.025, 0.265, { rz: side * 0.07 });
  // tail
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.28, -0.38), new THREE.Vector3(0.12, 0.3, -0.62),
    new THREE.Vector3(0.24, 0.4, -0.8), new THREE.Vector3(0.3, 0.52, -0.9),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.022, 5, false), mat(PINK));
  body.add(tail);
  const rig = finishFoe(root, {
    body, head, hunch: 0.12,
    anchors: { head: anchor(root, 0, 0.62, 0.3), chest: anchor(root, 0, 0.38, 0), hit: anchor(root, 0, 0.38, 0.1) },
  });
  rig.species = 'rat';
  return rig;
}

function makeCow(o = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  root.scale.setScalar(1.05);
  shadowBlob(root, 0.62, 0.36, 0.32);
  const W = 0xf0ead9, BK = 0x2b2622, PINK = 0xd98f8a;
  // legs
  for (const [x, z] of [[0.26, 0.38], [-0.26, 0.38], [0.28, -0.42], [-0.28, -0.42]]) {
    box(body, 0.18, 0.56, 0.2, W, x, 0.3, z);
    box(body, 0.19, 0.09, 0.21, 0x3a322c, x, 0.045, z + 0.01);
  }
  // barrel
  box(body, 0.74, 0.62, 1.12, W, 0, 0.8, -0.02);
  // black patches (slightly proud of the hide)
  box(body, 0.03, 0.34, 0.4, BK, 0.375, 0.86, 0.18);
  box(body, 0.03, 0.26, 0.3, BK, -0.375, 0.72, -0.3);
  box(body, 0.34, 0.03, 0.36, BK, 0.08, 1.112, -0.2);
  box(body, 0.03, 0.3, 0.26, BK, -0.375, 0.9, 0.3);
  // udder
  ico(body, 0.16, PINK, 0, 0.47, -0.26, { sx: 1.0, sy: 0.7, sz: 0.8 });
  // tail
  cyl(body, 0.022, 0.03, 0.5, 4, W, 0, 0.78, -0.58);
  box(body, 0.07, 0.14, 0.07, BK, 0, 0.53, -0.59);
  // neck + head
  const head = new THREE.Group(); head.position.set(0, 1.0, 0.58); body.add(head);
  box(head, 0.36, 0.12, 0.24, W, 0, -0.12, 0.02);
  box(head, 0.42, 0.42, 0.42, W, 0, 0.08, 0.16);
  box(head, 0.3, 0.2, 0.2, PINK, 0, 0.0, 0.39);
  box(head, 0.03, 0.16, 0.1, BK, 0.32, 0.1, 0.16);
  eye(head, 0.21, 0.17, 0.32, 0.035, 0x120e0a);
  eye(head, -0.21, 0.17, 0.32, 0.035, 0x120e0a);
  // nostrils
  for (const x of [0.07, -0.07]) box(head, 0.035, 0.05, 0.02, 0x7a4a48, x, 0.02, 0.485);
  // ears
  for (const side of [1, -1]) box(head, 0.22, 0.09, 0.14, W, side * 0.3, 0.2, 0.1, { rz: side * 0.2 });
  // horns
  for (const side of [1, -1]) {
    const h = cone(head, 0.055, 0.3, 4, 0xe4d8b6, side * 0.16, 0.36, 0.12, { rz: side * -0.5 });
    h.rotation.x = -0.15;
  }
  const rig = finishFoe(root, {
    body, head, hunch: 0.08,
    anchors: { head: anchor(root, 0, 1.42, 0.7), chest: anchor(root, 0, 0.9, 0.3), hit: anchor(root, 0, 0.9, 0.2) },
  });
  rig.species = 'cow';
  return rig;
}

function makeSkeleton(o = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  shadowBlob(root, 0.44, 0.3, 0.32);
  const B = 0xdcd4bf, B2 = 0xb8ae96, DARK = 0x25201a, RUST = 0x7d6a52;
  // legs
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.set(side * 0.15, 0.86, 0); body.add(g);
    bone(g, 0.055, 0.34, 0, -0.16, 0, B);
    sphere(g, 0.06, B2, 0, -0.34, 0, 5);
    bone(g, 0.045, 0.34, 0, -0.53, 0, B);
    box(g, 0.13, 0.08, 0.25, B2, 0, -0.73, 0.06);
    for (let i = -1; i <= 1; i++) box(g, 0.035, 0.04, 0.1, B, i * 0.045, -0.72, 0.2);
  }
  // pelvis + spine
  box(body, 0.32, 0.12, 0.2, B2, 0, 0.9, 0);
  for (let i = 0; i < 4; i++) cyl(body, 0.04, 0.045, 0.11, 5, B, 0, 0.98 + i * 0.11, -0.01);
  // ribcage
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.19 - i * 0.012, 0.022, 4, 10), mat(B));
    r.rotation.x = Math.PI / 2;
    r.scale.z = 0.72;
    r.position.set(0, 1.05 + i * 0.1, 0.005);
    body.add(r);
  }
  box(body, 0.045, 0.36, 0.04, B2, 0, 1.2, 0.175);
  // shoulders
  box(body, 0.48, 0.06, 0.12, B2, 0, 1.43, 0);
  // skull
  const head = new THREE.Group(); head.position.set(0, 1.46, 0.02); body.add(head);
  box(head, 0.29, 0.27, 0.28, B, 0, 0.15, 0);
  box(head, 0.25, 0.09, 0.26, B2, 0, 0.01, 0.01);
  box(head, 0.08, 0.1, 0.04, 0x17130e, 0.07, 0.17, 0.15);
  box(head, 0.08, 0.1, 0.04, 0x17130e, -0.07, 0.17, 0.15);
  box(head, 0.05, 0.08, 0.04, 0x17130e, 0, 0.09, 0.15);
  box(head, 0.16, 0.045, 0.05, B2, 0, 0.005, 0.15);
  for (let i = -2; i <= 2; i++) box(head, 0.025, 0.05, 0.02, 0xece5d2, i * 0.032, 0.005, 0.17);
  // arms
  const arms = {};
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.set(side * 0.26, 1.42, 0); body.add(g);
    bone(g, 0.04, 0.3, 0, -0.15, 0, B);
    sphere(g, 0.045, B2, 0, -0.31, 0, 5);
    const fore = new THREE.Group(); fore.position.y = -0.31; g.add(fore);
    bone(fore, 0.035, 0.28, 0, -0.14, 0, B);
    box(fore, 0.1, 0.1, 0.1, B2, 0, -0.3, 0.01);
    arms[side] = { g, fore };
  }
  arms[1].g.rotation.set(-0.4, 0, 0.16);
  arms[1].fore.rotation.x = -0.6;
  arms[-1].g.rotation.set(-0.2, 0, -0.14);
  arms[-1].fore.rotation.x = -0.5;
  // rusty scimitar
  const sw = new THREE.Group(); sw.position.set(0, -0.3, 0.02); sw.rotation.z = 2.2; arms[-1].fore.add(sw);
  cyl(sw, 0.025, 0.025, 0.12, 5, 0x4a3620, 0, -0.04, 0);
  box(sw, 0.16, 0.03, 0.05, 0x8a7540, 0, 0.02, 0, { kind: 'metal' });
  box(sw, 0.06, 0.55, 0.018, RUST, 0.01, 0.3, 0, { kind: 'metal', rz: -0.08 });
  // round wooden shield on left arm
  const sh = new THREE.Group(); sh.position.set(0.1, -0.28, 0.06); sh.rotation.z = Math.PI / 2; arms[1].fore.add(sh);
  const disc = cyl(sh, 0.3, 0.3, 0.05, 10, 0x7a5c38, 0, 0, 0);
  disc.rotation.x = Math.PI / 2;
  cyl(sh, 0.07, 0.07, 0.07, 8, 0x77716a, 0, 0, 0.04, { kind: 'metal' });
  // tattered kilt
  for (let i = 0; i < 5; i++) box(body, 0.09, 0.26 + (i % 2) * 0.08, 0.03, 0x5a4630, -0.18 + i * 0.09, 0.78, 0.11, { rz: (i - 2) * 0.03 });
  const rig = finishFoe(root, {
    body, head, hunch: 0.04,
    anchors: { head: anchor(root, 0, 1.72, 0.05), chest: anchor(root, 0, 1.2, 0.1), hit: anchor(root, 0, 1.15, 0.1) },
  });
  rig.species = 'skeleton';
  return rig;
}
function bone(parent, r, len, x, y, z, color) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, len, 5), mat(color));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function makeGiant(o = {}) {
  const boss = !!o.boss;
  const skin = o.color || (boss ? 0xa8804f : 0xc99a72);
  const dark = shade(skin, 0.82);
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  root.scale.setScalar(boss ? 1.32 : 1.2);
  shadowBlob(root, 0.72, 0.47, 0.4);
  const CLOTH = 0x6f5333;
  // legs
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.set(side * 0.24, 0.82, 0); body.add(g);
    box(g, 0.3, 0.5, 0.34, skin, 0, -0.25, 0);
    box(g, 0.26, 0.34, 0.3, dark, 0, -0.62, 0.01);
    box(g, 0.3, 0.16, 0.4, 0x4a3420, 0, -0.83, 0.08);
    for (let i = -1; i <= 1; i++) box(g, 0.07, 0.05, 0.12, 0xb9a583, i * 0.08, -0.86, 0.24);
  }
  // kilt
  box(body, 0.62, 0.24, 0.5, CLOTH, 0, 0.78, 0);
  for (let i = 0; i < 5; i++) box(body, 0.12, 0.24, 0.04, shade(CLOTH, 0.85), -0.24 + i * 0.12, 0.62, 0.25);
  // belly / chest
  ico(body, 0.46, skin, 0, 1.12, 0.02, { sx: 1.0, sy: 0.95, sz: 0.78, detail: 1 });
  box(body, 0.66, 0.3, 0.5, skin, 0, 1.45, 0);
  box(body, 0.56, 0.12, 0.52, dark, 0, 1.3, 0.02);
  // pecs / abs
  box(body, 0.24, 0.18, 0.14, dark, 0.14, 1.38, 0.27);
  box(body, 0.24, 0.18, 0.14, dark, -0.14, 1.38, 0.27);
  for (let i = 0; i < 2; i++) box(body, 0.13, 0.12, 0.1, shade(skin, 0.9), 0.11, 1.16 - i * 0.14, 0.33);
  for (let i = 0; i < 2; i++) box(body, 0.13, 0.12, 0.1, shade(skin, 0.9), -0.11, 1.16 - i * 0.14, 0.33);
  // arms
  const arms = {};
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.set(side * 0.5, 1.48, 0); body.add(g);
    box(g, 0.24, 0.44, 0.26, skin, 0, -0.2, 0);
    const fore = new THREE.Group(); fore.position.y = -0.42; g.add(fore);
    box(fore, 0.22, 0.42, 0.24, dark, 0, -0.19, 0);
    box(fore, 0.27, 0.18, 0.28, skin, 0, -0.43, 0.02);
    if (boss) {
      box(fore, 0.2, 0.28, 0.26, 0x6a6a72, 0, -0.04, 0, { kind: 'metal' });
      for (let i = 0; i < 3; i++) cone(fore, 0.035, 0.12, 4, 0x8a8a92, (i - 1) * 0.07, 0.1, 0.1, { rx: -1.2, kind: 'metal' });
    }
    arms[side] = { g, fore };
  }
  arms[1].g.rotation.set(-0.2, 0, 0.12);
  arms[-1].g.rotation.set(-0.5, 0, -0.18);
  arms[-1].fore.rotation.x = -0.4;
  // head
  const head = new THREE.Group(); head.position.set(0, 1.62, 0.02); body.add(head);
  ico(head, 0.24, skin, 0, 0.14, 0.01, { sx: 1.0, sy: 1.05, sz: 0.95, detail: 1 });
  box(head, 0.34, 0.12, 0.3, dark, 0, 0.02, 0.02);
  cone(head, 0.075, 0.22, 4, dark, 0, 0.09, 0.26, { rx: 1.45 });
  eye(head, 0.1, 0.18, 0.215, 0.035, 0xffe24a);
  eye(head, -0.1, 0.18, 0.215, 0.035, 0xffe24a);
  box(head, 0.13, 0.04, 0.03, dark, 0.1, 0.245, 0.225, { rz: 0.25 });
  box(head, 0.13, 0.04, 0.03, dark, -0.1, 0.245, 0.225, { rz: -0.25 });
  box(head, 0.24, 0.07, 0.06, 0x3a1c14, 0, -0.02, 0.22);
  for (const x of [-0.08, 0, 0.08]) box(head, 0.045, 0.07, 0.03, 0xe8dfc8, x, -0.03, 0.25);
  for (const side of [1, -1]) {
    const ear = box(head, 0.16, 0.13, 0.08, skin, side * 0.28, 0.12, 0);
    ear.rotation.z = side * -0.25;
    box(head, 0.06, 0.1, 0.04, dark, side * 0.34, 0.12, 0.02);
  }
  // club
  const club = new THREE.Group(); club.position.set(0, -0.44, 0.12); club.rotation.set(0.15, 0.1, 0.62);
  arms[-1].fore.add(club);
  cyl(club, 0.1, 0.07, 1.45, 6, 0x5a3f26, 0, 0.35, 0);
  ico(club, 0.26, 0x6b4a2a, 0, 1.08, 0, { sy: 1.2 });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    cone(club, 0.05, 0.2, 4, 0x8a8a84, Math.cos(a) * 0.22, 1.08 + Math.sin(a) * 0.17, Math.sin(a) * 0.22, { kind: 'metal' });
  }
  if (boss) {
    cyl(head, 0.25, 0.28, 0.1, 7, 0x5f5a50, 0, 0.34, 0.02, { kind: 'metal' });
    for (const side of [1, -1]) cone(head, 0.055, 0.32, 4, 0xd8cdb0, side * 0.19, 0.44, 0.01, { rz: side * -0.6 });
    box(body, 0.08, 0.4, 0.06, 0x8a2a1a, 0.2, 1.5, 0.27, { rz: 0.4 });
    box(body, 0.08, 0.4, 0.06, 0x8a2a1a, -0.2, 1.5, 0.27, { rz: -0.4 });
  }
  // bone necklace
  for (let i = 0; i < 7; i++) {
    const a = -0.8 + i * 0.27;
    const b = box(body, 0.05, 0.12, 0.04, 0xe2d8bd, Math.sin(a) * 0.26, 1.42 - Math.cos(a) * 0.05, 0.26 + Math.cos(a) * 0.03);
    b.rotation.z = a;
  }
  const rig = finishFoe(root, {
    body, head, armR: arms[-1].g, hunch: 0.1,
    anchors: { head: anchor(root, 0, 2.05, 0.1), chest: anchor(root, 0, 1.35, 0.2), hit: anchor(root, 0, 1.3, 0.1) },
  });
  rig.species = 'giant';
  return rig;
}

function makeDemon(o = {}) {
  const boss = !!o.boss;
  const skin = o.color || (boss ? 0x6a0d0d : 0xa8231a);
  const dark = shade(skin, 0.7), light = shade(skin, 1.25);
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  root.scale.setScalar(boss ? 1.12 : 1.0);
  shadowBlob(root, 0.5, 0.36, 0.34);
  // legs (digitigrade)
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.set(side * 0.2, 0.92, 0); body.add(g);
    box(g, 0.22, 0.34, 0.26, dark, 0, -0.14, 0, { rx: 0.28 });
    const sh = new THREE.Group(); sh.position.set(0, -0.3, 0.1); g.add(sh);
    box(sh, 0.18, 0.32, 0.2, skin, 0, -0.15, 0, { rx: -0.5 });
    box(sh, 0.24, 0.14, 0.34, 0x241a14, 0, -0.36, 0.08);
    for (let i = -1; i <= 1; i++) cone(sh, 0.035, 0.1, 4, 0x201712, i * 0.07, -0.4, 0.28, { rx: 1.3 });
  }
  // kilt / hips
  box(body, 0.5, 0.18, 0.34, 0x201a18, 0, 0.86, 0);
  box(body, 0.22, 0.26, 0.04, 0x171311, 0, 0.72, 0.18);
  // torso
  ico(body, 0.34, skin, 0, 1.2, 0.02, { sx: 1.1, sy: 1.0, sz: 0.72, detail: 1 });
  box(body, 0.5, 0.2, 0.36, light, 0, 1.35, 0.03);
  // abs
  for (let i = 0; i < 3; i++) {
    box(body, 0.1, 0.09, 0.08, dark, 0.08, 1.22 - i * 0.1, 0.26);
    box(body, 0.1, 0.09, 0.08, dark, -0.08, 1.22 - i * 0.1, 0.26);
  }
  // arms
  const arms = {};
  for (const side of [1, -1]) {
    const g = new THREE.Group(); g.position.set(side * 0.38, 1.42, 0); body.add(g);
    box(g, 0.17, 0.36, 0.2, skin, 0, -0.17, 0);
    const fore = new THREE.Group(); fore.position.y = -0.35; g.add(fore);
    box(fore, 0.15, 0.34, 0.17, dark, 0, -0.15, 0);
    const hand = new THREE.Group(); hand.position.y = -0.33; fore.add(hand);
    box(hand, 0.16, 0.12, 0.17, skin, 0, 0, 0);
    for (let i = 0; i < 3; i++) cone(hand, 0.025, 0.14, 4, 0xe0cfae, (i - 1) * 0.05, -0.08, 0.06, { rx: 2.8 });
    arms[side] = { g, fore, hand };
  }
  arms[1].g.rotation.set(-0.35, 0, 0.22);
  arms[1].fore.rotation.x = -0.55;
  arms[-1].g.rotation.set(-0.6, 0, -0.25);
  arms[-1].fore.rotation.x = -0.5;
  // head
  const head = new THREE.Group(); head.position.set(0, 1.6, 0.02); body.add(head);
  box(head, 0.34, 0.3, 0.32, skin, 0, 0.1, 0);
  box(head, 0.3, 0.1, 0.06, dark, 0, 0.21, 0.16);
  box(head, 0.26, 0.12, 0.3, dark, 0, -0.04, 0.02);
  // horns (curved stack)
  for (const side of [1, -1]) {
    let hx = side * 0.14, hy = 0.26, hz = 0.02;
    for (let i = 0; i < 3; i++) {
      const r = 0.06 - i * 0.012;
      const seg = cone(head, r, 0.18, 5, i === 2 ? 0xd6c9a8 : 0x3a2c24, hx, hy, hz, { rz: side * -0.5 });
      seg.rotation.x = -0.1 + i * 0.1;
      hx += side * 0.09; hy += 0.15; hz -= 0.03;
    }
  }
  eye(head, 0.09, 0.11, 0.17, 0.04, 0xffd23a);
  eye(head, -0.09, 0.11, 0.17, 0.04, 0xffd23a);
  box(head, 0.1, 0.035, 0.03, 0x2a0d08, 0.09, 0.18, 0.175, { rz: 0.3 });
  box(head, 0.1, 0.035, 0.03, 0x2a0d08, -0.09, 0.18, 0.175, { rz: -0.3 });
  box(head, 0.2, 0.06, 0.04, 0x1a0806, 0, 0.02, 0.17);
  for (const x of [-0.06, 0.06]) cone(head, 0.02, 0.07, 4, 0xf1e6ce, x, 0.04, 0.19, { rx: Math.PI });
  // goatee
  cone(head, 0.05, 0.16, 4, 0x241a14, 0, -0.08, 0.14, { rx: Math.PI });
  // tail (one connected curve, with the spade seated on the tip)
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.9, -0.18),
    new THREE.Vector3(0.16, 0.74, -0.4),
    new THREE.Vector3(0.42, 0.62, -0.48),
    new THREE.Vector3(0.68, 0.72, -0.4),
    new THREE.Vector3(0.84, 0.9, -0.28),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.04, 5, false), mat(skin));
  body.add(tailMesh);
  const tailTip = tailCurve.getPoint(1);
  const tailDir = tailCurve.getTangent(1).normalize();
  const spade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 4), mat(0x2a1a14));
  spade.position.copy(tailTip).addScaledVector(tailDir, 0.11);
  spade.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tailDir);
  body.add(spade);
  // wings
  const wings = [];
  if (boss) {
    for (const side of [1, -1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.28, 1.5, -0.2);
      body.add(wing);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.1);
      shape.lineTo(side * 0.55, 0.62);
      shape.lineTo(side * 1.18, 0.42);
      shape.lineTo(side * 0.88, 0.04);
      shape.lineTo(side * 1.02, -0.18);
      shape.lineTo(side * 0.68, -0.2);
      shape.lineTo(side * 0.8, -0.46);
      shape.lineTo(side * 0.46, -0.42);
      shape.lineTo(side * 0.52, -0.66);
      shape.lineTo(side * 0.2, -0.48);
      shape.lineTo(0, -0.18);
      shape.closePath();
      const mem = new THREE.Mesh(new THREE.ShapeGeometry(shape),
        new THREE.MeshLambertMaterial({ color: 0x5c0f0f, side: THREE.DoubleSide, flatShading: true }));
      wing.add(mem);
      const pts = [[0, 0.1, 0.55, 0.62], [0.55, 0.62, 1.18, 0.42], [0, 0.1, 0.88, 0.04], [0, 0.1, 1.02, -0.18], [0, 0.1, 0.52, -0.66]];
      for (const [x1, y1, x2, y2] of pts) {
        const a = new THREE.Vector3(side * x1, y1, 0.012);
        const b = new THREE.Vector3(side * x2, y2, 0.012);
        const dir = b.clone().sub(a);
        const len = dir.length();
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, len, 4), mat(0x3a0b0b));
        strut.position.copy(a).addScaledVector(dir, 0.5);
        strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        wing.add(strut);
      }
      const claw = cone(wing, 0.045, 0.16, 4, 0xd6c9a8, side * 1.16, 0.42, 0.01, { rz: side * -1.1 });
      void claw;
      wing.rotation.set(-0.2, side * 0.62, side * 0.1);
      wing.userData.baseZ = side * 0.1;
      wing.userData.side = side;
      wings.push(wing);
    }
  }
  const rig = finishFoe(root, {
    body, head, armR: arms[-1].g, hunch: 0.14,
    anchors: { head: anchor(root, 0, 2.02, 0.1), chest: anchor(root, 0, 1.35, 0.1), hit: anchor(root, 0, 1.25, 0.1) },
  });
  if (wings.length) {
    const base = rig.update;
    rig.update = (dt, t) => {
      base(dt, t);
      wings.forEach((w, i) => {
        w.rotation.z = w.userData.baseZ + Math.sin(t * 1.7 + i * Math.PI) * 0.09;
        w.rotation.x = -0.2 + Math.sin(t * 1.2 + i) * 0.04;
      });
    };
  }
  rig.species = 'demon';
  return rig;
}

function makeDragon(o = {}) {
  const color = o.color || 0x3e9a3a;
  const dark = shade(color, 0.72), light = shade(color, 1.3);
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  root.scale.setScalar(0.94);
  shadowBlob(root, 0.88, 0.57, 0.4);
  // legs
  for (const [x, z, s] of [[0.5, 0.5, 1], [-0.5, 0.5, 1], [0.55, -0.5, 0.9], [-0.55, -0.5, 0.9]]) {
    const g = new THREE.Group(); g.position.set(x, 0.6, z); body.add(g);
    box(g, 0.28 * s, 0.45, 0.3, dark, 0, -0.1, 0);
    box(g, 0.25, 0.3, 0.28, color, 0, -0.35, 0.02);
    box(g, 0.3, 0.12, 0.42, dark, 0, -0.52, 0.1);
    for (let i = -1; i <= 1; i++) cone(g, 0.04, 0.16, 4, 0xe8ddc4, i * 0.09, -0.56, 0.3, { rx: 1.2 });
  }
  // barrel
  ico(body, 0.55, color, 0, 0.92, 0, { sx: 1.05, sy: 0.9, sz: 1.65, detail: 1 });
  // belly plates
  for (let i = 0; i < 4; i++) box(body, 0.55 - i * 0.04, 0.1, 0.34, light, 0, 0.63, 0.65 - i * 0.32);
  // tail
  let tz = -0.85, ty = 0.82;
  for (let i = 0; i < 5; i++) {
    const r = 0.3 - i * 0.05;
    const seg = ico(body, r, i % 2 ? color : dark, Math.sin(i * 0.8) * 0.25, ty, tz, { sy: 0.8, sz: 1.4 });
    tz -= r * 1.4; ty -= 0.03;
    void seg;
  }
  cone(body, 0.18, 0.5, 5, dark, 0.1, ty - 0.02, tz, { rx: Math.PI / 2 });
  // neck
  const neck = new THREE.Group(); neck.position.set(0, 1.2, 0.55); body.add(neck);
  const neckSegs = [];
  let ny = 0, nz = 0;
  for (let i = 0; i < 3; i++) {
    const seg = ico(neck, 0.28 - i * 0.035, color, 0, ny, nz, { sx: 0.9, sy: 0.9, sz: 1.1 });
    neckSegs.push(seg);
    ny += 0.22; nz += 0.2;
  }
  // head
  const head = new THREE.Group(); head.position.set(0, ny + 0.05, nz + 0.15); neck.add(head);
  box(head, 0.42, 0.34, 0.5, color, 0, 0, 0);
  box(head, 0.34, 0.18, 0.42, dark, 0, -0.13, 0.3);
  box(head, 0.3, 0.14, 0.34, color, 0, 0.16, 0.06);
  box(head, 0.26, 0.09, 0.3, light, 0, 0.02, 0.28);
  // snout
  box(head, 0.3, 0.16, 0.4, color, 0, -0.02, 0.42);
  box(head, 0.26, 0.08, 0.34, light, 0, -0.1, 0.44);
  for (const x of [-0.06, 0.06]) box(head, 0.035, 0.05, 0.03, 0x1e140e, x, 0.04, 0.63);
  // eyes
  eye(head, 0.18, 0.12, 0.3, 0.045, 0xffe23a);
  eye(head, -0.18, 0.12, 0.3, 0.045, 0xffe23a);
  box(head, 0.13, 0.04, 0.04, dark, 0.18, 0.19, 0.3, { rz: 0.35 });
  box(head, 0.13, 0.04, 0.04, dark, -0.18, 0.19, 0.3, { rz: -0.35 });
  // teeth
  for (let i = 0; i < 4; i++) {
    cone(head, 0.025, 0.11, 4, 0xf0e8d2, -0.12 + i * 0.08, -0.11, 0.57, { rx: Math.PI });
  }
  // horns
  for (const side of [1, -1]) {
    const h = cone(head, 0.07, 0.45, 5, 0xd8cdb0, side * 0.16, 0.26, -0.12, { rx: -0.7 });
    h.rotation.z = side * -0.2;
    const h2 = cone(head, 0.045, 0.28, 5, 0xbfb396, side * 0.2, 0.16, -0.25, { rx: -0.9 });
    h2.rotation.z = side * -0.35;
  }
  // dorsal spikes + neck spikes
  for (let i = 0; i < 5; i++) {
    cone(body, 0.06, 0.22 - i * 0.015, 4, 0x2f5c2a, 0, 1.38 - i * 0.02, 0.55 - i * 0.42, { rx: -0.5 });
  }
  for (let i = 0; i < 3; i++) cone(neck, 0.05, 0.16, 4, 0x2f5c2a, 0, 0.15 + i * 0.2, -0.15 + i * 0.02);
  // wings folded
  const wings = [];
  for (const side of [1, -1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.38, 1.35, 0.1);
    wing.rotation.z = side * 0.55;
    wing.rotation.y = side * -0.35;
    wing.userData.side = side;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(side * 1.0, 0.55);
    shape.lineTo(side * 0.85, 0.0);
    shape.lineTo(side * 0.95, -0.28);
    shape.lineTo(side * 0.55, -0.3);
    shape.lineTo(side * 0.3, -0.62);
    shape.lineTo(side * 0.1, -0.25);
    shape.closePath();
    const mem = new THREE.Mesh(new THREE.ShapeGeometry(shape),
      new THREE.MeshLambertMaterial({ color: dark, flatShading: true, side: THREE.DoubleSide }));
    wing.add(mem);
    // wing bones
    for (let i = 0; i < 3; i++) {
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.95 - i * 0.08, 4), mat(dark));
      bone.position.set(side * (0.3 + i * 0.11), 0.02 + i * 0.06, 0);
      bone.rotation.z = side * (-0.5 - i * 0.18);
      wing.add(bone);
    }
    body.add(wing);
    wings.push(wing);
  }
  const rig = finishFoe(root, {
    body, head, hunch: 0.12,
    anchors: { head: anchor(root, 0, 1.9, 0.9), chest: anchor(root, 0, 1.0, 0.5), hit: anchor(root, 0, 1.05, 0.4) },
  });
  const baseUpdate = rig.update;
  rig.update = (dt, t) => {
    baseUpdate(dt, t);
    neck.rotation.y = Math.sin(t * 0.5) * 0.06;
    head.rotation.x += Math.sin(t * 0.8) * 0.025;
    wings.forEach((w, i) => {
      w.rotation.z = w.userData.side * 0.55 + Math.sin(t * 1.2 + i * 2) * 0.035;
      w.rotation.y = w.userData.side * -0.35 + Math.sin(t * 0.9 + i) * 0.03;
    });
  };
  rig.species = 'dragon';
  return rig;
}
function easeOut(x) { return 1 - Math.pow(1 - x, 3); }

function worldPos(obj) {
  const v = new THREE.Vector3();
  obj.getWorldPosition(v);
  return v;
}

function spark(pos, color, count = 10, power = 1, kind = 'basic') {
  for (let i = 0; i < count; i++) {
    const geo = new THREE.TetrahedronGeometry(0.02 + Math.random() * 0.035, 0);
    const m = new THREE.Mesh(geo, basic(color, { transparent: true, opacity: 1 }));
    m.position.copy(pos);
    scene.add(m);
    const sp = new THREE.Vector3((Math.random() - 0.5) * 2.4, Math.random() * 2.2, (Math.random() - 0.5) * 1.4).multiplyScalar(power);
    particles.push({ mesh: m, vel: sp, life: 0.35 + Math.random() * 0.4, t: 0, grav: kind === 'magic' ? -1.2 : 4, fade: true });
  }
}

function blockFx(grade) {
  const p = worldPos(rigShieldAnchor());
  spark(p, 0xffe066, grade === 'perfect' ? 18 : grade === 'good' ? 10 : 5, grade === 'perfect' ? 1.4 : 0.8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 24),
    basic(0xffe066, { transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.position.copy(p);
  ring.rotation.x = 0;
  scene.add(ring);
  particles.push({ mesh: ring, vel: new THREE.Vector3(), life: 0.45, t: 0, grav: 0, grow: 2.2, fade: true });
}
function rigShieldAnchor() {
  return heroRig ? heroRig.anchors.shield : scene;
}

function fireballFx() {
  if (!heroRig || !foeRig) return;
  const a = worldPos(heroRig.anchors.hand);
  const b = worldPos(foeRig.anchors.hit);
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), basic(0xffe28a));
  g.add(core);
  const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0),
    basic(0xff7a1a, { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(halo);
  g.position.copy(a);
  scene.add(g);
  projectiles.push({ g, from: a.clone(), to: b.clone(), t: 0, dur: 0.18 });
}

function impactFx(kind) {
  if (!foeRig) return;
  const p = worldPos(foeRig.anchors.hit);
  if (kind === 'magic') {
    spark(p, 0xffb23a, 20, 1.5, 'magic');
    spark(p, 0xff5a1a, 12, 1.1, 'magic');
    const light = new THREE.PointLight(0xff8a2a, 8, 5, 2);
    light.position.copy(p);
    scene.add(light);
    particles.push({ mesh: light, light: true, life: 0.22, t: 0, vel: new THREE.Vector3(), grav: 0 });
  } else {
    spark(p, 0xffe9c0, 7, 0.8);
  }
}

function updateFx(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.t += dt;
    if (p.t >= p.life) {
      if (p.light) { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); }
      else { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); if (p.mesh.geometry) p.mesh.geometry.dispose(); if (p.mesh.material) p.mesh.material.dispose(); }
      particles.splice(i, 1); continue;
    }
    if (p.light) { p.mesh.intensity = 8 * (1 - p.t / p.life); continue; }
    const q = 1 - p.t / p.life;
    if (!p.ring) {
      p.vel.y -= p.grav * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
    }
    if (p.grow) p.mesh.scale.setScalar(1 + p.grow * (p.t / p.life));
    if (p.fade) p.mesh.material.opacity = q;
    else p.mesh.scale.setScalar(q);
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; p.t += dt;
    const k = Math.min(1, p.t / p.dur);
    p.g.position.lerpVectors(p.from, p.to, k);
    p.g.position.y += Math.sin(k * Math.PI) * 0.5;
    if (k >= 1) {
      scene.remove(p.g);
      p.g.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      projectiles.splice(i, 1);
    }
  }
}

/* ---------------------------------------------------------------- camera / view */
function frameShot() {
  if (!view) return;
  if (FLAT) {
    const w = host ? host.clientWidth : 1;
    const h = host ? host.clientHeight : 1;
    const aspect = Math.max(w / Math.max(h, 1), 0.6);
    const shortStage = h < 360;
    let height = shortStage ? 4.65 : 5.2;
    let cx = 0.02, cy = shortStage ? 1.6 : 1.75, tilt = 1.4;
    if (mode === 'title') {
      height = 6.2; cx = 0.1; cy = 1.55; tilt = 1.5;
    } else if (mode === 'camp') {
      height = 3.15; cx = -0.1; cy = 1.5; tilt = 1.0;
    } else if (view.foe && view.foe.s === 'dragon') {
      height = shortStage ? 5.0 : 5.5; cx = 0.15; cy = shortStage ? 1.65 : 1.7;
    } else if (view.foe && view.foe.s === 'demon' && view.foe.boss) {
      height = shortStage ? 5.5 : 6.3; cx = 0.1; cy = shortStage ? 1.65 : 1.75;
    }
    const width = height * aspect;
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
    camBase.set(cx, cy + tilt, 14);
    camLook.set(cx, cy, 0);
    camera.position.copy(camBase);
    camera.lookAt(camLook);
    return;
  }
  const aspect = Math.max(camera.aspect || 1, 0.62);
  let fov = 35, fitW = 2.0, fitH = 2.15, cx = 0.02, cy = 1.12;
  if (mode === 'title') {
    fov = 35; fitW = 2.1; fitH = 2.1; cx = 0.15; cy = 1.2;
  } else if (mode === 'camp') {
    fov = 30; fitW = 1.15; fitH = 1.45; cx = -0.1; cy = 1.18;
  } else if (view.foe && view.foe.s === 'dragon') {
    fov = 36; fitW = 2.4; fitH = 1.9; cx = 0.2; cy = 1.15;
  }
  camera.fov = fov;
  camera.updateProjectionMatrix();
  const tan = Math.tan(rad(fov / 2));
  const dist = Math.max(fitH / tan, fitW / (tan * aspect)) + 0.4;
  camBase.set(cx, cy + 0.9, dist);
  camLook.set(cx, cy, 0);
  camera.position.copy(camBase);
  camera.lookAt(camLook);
}

function setView(v) {
  if (!v) return;
  init();
  view = v;
  mode = v.mode || 'battle';
  const hostId = mode === 'title' ? 'titleStage' : mode === 'camp' ? 'campStage' : 'stage';
  const el = document.getElementById(hostId) || document.getElementById('stage');
  if (el) attachHost(el);

  if (FLAT) {
    if (world) { clearGroup(world); world = null; }
    worldKind = 'flat';
    scene.background = null;
    scene.fog = null;
  } else {
    const kind = mode === 'camp' ? 'camp' : v.cave ? 'cave' : 'grass';
    if (kind !== worldKind) buildWorld(kind);
  }

  // clear actors
  clearFx();
  if (auraRing) { clearGroup(auraRing); auraRing = null; }
  if (heroRig) { clearGroup(heroRig.root); heroRig = null; }
  if (foeRig) { clearGroup(foeRig.root); foeRig = null; }
  aura = !!v.aura;

  const gear = v.gear || { w: 2, a: 2 };
  heroRig = makeHero(gear);
  if (mode === 'camp') {
    heroRig.root.position.set(-0.55, 0, 0.55);
    heroRig.root.rotation.y = 0.26;
    scene.add(heroRig.root);
    setAura(aura);
    frameShot();
    return;
  }
  if (mode === 'title') {
    heroRig.root.scale.setScalar(FLAT ? 0.9 : 1);
    heroRig.root.position.set(-1.1, 0, 1.0);
    heroRig.root.rotation.y = 0.55;
    scene.add(heroRig.root);
    foeRig = makeDragon({ color: 0x3e9a3a, boss: false });
    if (FLAT) foeRig.root.scale.multiplyScalar(0.9);
    foeRig.root.position.set(1.25, 0, -0.55);
    foeRig.root.rotation.y = -1.0;
    scene.add(foeRig.root);
    setAura(false);
    frameShot();
    return;
  }

  // battle
  const big = v.foe && v.foe.s === 'dragon';
  const wideBoss = v.foe && v.foe.s === 'demon' && v.foe.boss;
  if (FLAT) heroRig.root.scale.setScalar(0.9);
  heroRig.root.position.set(-0.84, 0, 0.72);
  heroRig.root.rotation.y = 0.52;
  scene.add(heroRig.root);
  foeRig = makeFoe(v.foe || { s: 'goblin' });
  const fs = foeRig.root.userData.scale || 1;
  foeRig.root.position.set(big ? 0.85 : wideBoss ? 0.72 : 1.04, 0, big ? -0.45 : -0.12);
  foeRig.root.rotation.y = big ? -0.55 : -0.6;
  foeRig.root.scale.multiplyScalar(fs * (FLAT ? 0.9 : 1));
  scene.add(foeRig.root);
  setAura(aura);
  frameShot();
}

function makeFoe(f) {
  let rig;
  switch (f.s) {
    case 'chicken': rig = makeChicken(f); break;
    case 'rat': rig = makeRat(f); break;
    case 'cow': rig = makeCow(f); break;
    case 'skeleton': rig = makeSkeleton(f); break;
    case 'giant': rig = makeGiant(f); break;
    case 'demon': rig = makeDemon(f); break;
    case 'dragon': rig = makeDragon(f); break;
    default: rig = makeGoblin(f); break;
  }
  rig.root.userData.scale = rig.scale || 1;
  return rig;
}

/* ---------------------------------------------------------------- loop */
function loop(now) {
  requestAnimationFrame(loop);
  if (!R) return;
  const dt = clamp((now - lastT) / 1000, 0, 0.05);
  lastT = now;
  if (!host || host.clientWidth < 2 || document.hidden) return;
  time += dt;

  if (heroRig) heroRig.update(dt, time);
  if (foeRig) foeRig.update(dt, time);

  // aura
  if (auraRing) {
    auraRing.rotation.z += dt * 0.8;
    auraRing.position.y = 0.03 + Math.sin(time * 2.5) * 0.01;
    auraRing.material.opacity = 0.35 + Math.sin(time * 3) * 0.12;
  }
  // camp fire flicker
  if (worldKind === 'camp' && world && world.userData.fire) {
    const f = world.userData.fire;
    f.userData.flames.forEach((fl, i) => {
      fl.scale.y = 1 + Math.sin(time * 9 + i * 2) * 0.18;
      fl.scale.x = 1 + Math.sin(time * 7 + i) * 0.1;
    });
    if (f.userData.light) f.userData.light.intensity = 5.2 + Math.sin(time * 11) * 1.1;
  }

  updateFx(dt);

  // camera drift + shake
  const drift = REDUCED ? 0 : 1;
  driftT = time;
  camera.position.copy(camBase);
  camera.position.x += Math.sin(driftT * 0.23) * 0.045 * drift;
  camera.position.y += Math.sin(driftT * 0.31) * 0.035 * drift;
  if (shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    shake *= Math.pow(0.02, dt);
  }
  camera.lookAt(camLook);

  R.render(scene, camera);
}

function setAura(on) {
  aura = on;
  if (!scene) return;
  if (auraRing) { clearGroup(auraRing); auraRing = null; }
  if (!on) return;
  const g = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 6, 32),
    basic(0xffe9a0, { transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.rotation.x = -Math.PI / 2;
  g.position.y = 0.03;
  auraRing = g;
  (heroRig ? heroRig.root : scene).add(g);
}

function project(which) {
  if (!R || !host) return null;
  const rig = which === 'hero' ? heroRig : foeRig;
  if (!rig) return null;
  const p = worldPos(which === 'hero' ? rig.anchors.chest : rig.anchors.hit);
  const v = p.clone().project(camera);
  const rect = host.getBoundingClientRect();
  return { x: (v.x * 0.5 + 0.5) * rect.width, y: (-v.y * 0.5 + 0.5) * rect.height };
}

function projectHeroHead() {
  if (!R || !host || !heroRig) return null;
  const p = worldPos(heroRig.anchors.chest);
  const v = p.clone().project(camera);
  const rect = host.getBoundingClientRect();
  return { x: (v.x * 0.5 + 0.5) * rect.width, y: (-v.y * 0.5 + 0.5) * rect.height };
}

/* ---------------------------------------------------------------- api */
const API = {
  setView,
  anim(name, opts = {}) {
    if (!heroRig) return;
    if (name === 'attack') heroRig.play('attack');
    else if (name === 'cast') heroRig.play('cast');
    else if (name === 'hurt') { heroRig.play('hurt'); shake = 0.03; }
    else if (name === 'dodge') { heroRig.play('dodge'); }
    else if (name === 'block') heroRig.play('block', opts);
    else if (name === 'die') heroRig.play('die');
    else if (name === 'eat') { heroRig.play('cast'); }
    else if (name === 'foeHit') { if (foeRig) foeRig.play('flinch'); impactFx(opts.kind); }
    else if (name === 'foeWindup') { if (foeRig) foeRig.play('windup'); }
    else if (name === 'foeDodge') { if (foeRig) foeRig.play('flinch'); }
    else if (name === 'foeDie') { if (foeRig) foeRig.play('die'); }
    else if (name === 'heroDie') { heroRig.play('die'); }
    else if (name === 'shake') { shake = opts.power || 0.05; }
  },
  project,
  projectHeroHead,
  setAura,
  resize,
  info() {
    return {
      calls: R ? R.info.render.calls : 0,
      triangles: R ? R.info.render.triangles : 0,
      geometries: R ? R.info.memory.geometries : 0,
      textures: R ? R.info.memory.textures : 0,
    };
  },
  debug() {
    const cam = camera ? {
      type: camera.type, left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom,
      zoom: camera.zoom, pos: camera.position.toArray(), look: camLook.toArray(),
      host: host ? [host.clientWidth, host.clientHeight] : null,
    } : null;
    let box = null;
    if (heroRig && camera) {
      const b = new THREE.Box3().setFromObject(heroRig.root);
      const v = new THREE.Vector3();
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
        v.set(x, y, z).project(camera);
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
      }
      box = { ndc: [minX, maxX, minY, maxY], px: [(maxX - minX) * 0.5 * host.clientWidth, (maxY - minY) * 0.5 * host.clientHeight] };
    }
    return { cam, box };
  },
  ready: true,
};

// debug helpers
function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c.getHex();
}

window.GAME3D = API;
if (document.getElementById('stage') || document.getElementById('titleStage')) {
  try { init(); } catch (e) { console.error('[Coins & Scimitars] 3D unavailable:', e); }
}
