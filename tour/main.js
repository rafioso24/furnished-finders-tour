import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

/* ---------- Units: 1 world unit = 1 foot. x: left(0)→right(20). z: back(0)→front(50). y: up. ---------- */
const H1 = 9, FL2 = 10, TALL = 18.5, EYE = 5.4, RAD = 0.8;

const scene = new THREE.Scene();
// ?shell=blender loads the Blender-built house.glb for walls, floors, ceilings and stairs, and takes collision from collision.json.
const BLENDER = new URLSearchParams(location.search).get('shell') !== 'code';   // the Blender shell is the default; ?shell=code gives the old code-built one
let SKIP_SHELL = false; const BAKE = BLENDER && new URLSearchParams(location.search).get('bake') !== '0'; let BAKE_GAIN = 1;   // baked lightmaps are the default; ?bake=0 turns them off. SKIP_SHELL: while true (and BLENDER), box() and plane() add nothing
const skipShell = fn => { const was = SKIP_SHELL; SKIP_SHELL = true; try { return fn(); } finally { SKIP_SHELL = was; } };
scene.background = new THREE.Color('#bfe0f2');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.3;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(70, 1, 0.25, 6000);
camera.rotation.order = 'YXZ';

const AMB = new THREE.AmbientLight('#ffffff', .9), HEMI = new THREE.HemisphereLight('#f4f8ff', '#c9b79c', .95); scene.add(AMB, HEMI);
const MOOD = { k: 0, target: 0, refs: {}, lamps: [] };
function lampReg(m) { const l = new THREE.PointLight('#ffa95a', 0, 17, 1.5); l.position.copy(m.position); l.position.y -= .2; scene.add(l); MOOD.lamps.push({ m, l, e0: m.material.emissive.clone(), i0: m.material.emissiveIntensity }); }
const lamp = new THREE.PointLight('#fff1dc', 28, 40, 1.4);
scene.add(lamp);

const PH = { stills: [] };   // textures that get real listing-photo detail blended in once the crops load
/* ---------- Procedural textures ---------- */
function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
function planks(base, vary, rows, seam, knots) {
  return tex(512, 512, (g, w, h) => {
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const j = (rnd() - .5) * vary;
      g.fillStyle = shade(base, j); g.fillRect(0, r * rh, w, rh);
      for (let k = 0; k < 14; k++) { g.strokeStyle = shade(base, j - 8 + rnd() * 16) + '55'; g.beginPath(); const y = r * rh + rnd() * rh; g.moveTo(0, y); g.lineTo(w, y + (rnd() - .5) * 4); g.stroke(); }
      g.fillStyle = seam; g.fillRect(0, r * rh, w, 2);
    }
    for (let k = 0; k < knots; k++) { const x = rnd() * w, y = rnd() * h; g.fillStyle = '#5a341a99'; g.beginPath(); g.ellipse(x, y, 6 + rnd() * 5, 3 + rnd() * 2, 0, 0, 7); g.fill(); }
  });
}
function shade(hex, d) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v + d))); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map(v => v.toString(16).padStart(2, '0')).join(''); }
function tiles(base, grout, n, vary) {
  return tex(512, 512, (g, w, h) => {
    g.fillStyle = grout; g.fillRect(0, 0, w, h); const s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = shade(base, (rnd() - .5) * vary); g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); }
  });
}
function porcelain(base, vein, grout, n) { // polished square tiles: soft veining, light bevel, thin grout
  return tex(1024, 1024, (g, w, h) => {
    g.fillStyle = grout; g.fillRect(0, 0, w, h); const sz = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = i * sz + 3, y = j * sz + 3, q = sz - 6;
      const gr = g.createLinearGradient(x, y, x + q, y + q); gr.addColorStop(0, shade(base, Math.round(8 + (rnd() - .5) * 8))); gr.addColorStop(1, shade(base, Math.round(-6 + (rnd() - .5) * 8))); g.fillStyle = gr; g.fillRect(x, y, q, q);
      g.save(); g.beginPath(); g.rect(x, y, q, q); g.clip(); g.strokeStyle = vein; g.globalAlpha = .22;
      for (let k = 0; k < 5; k++) { g.lineWidth = 1 + rnd() * 2.5; g.beginPath(); let px = x + rnd() * q, py = y; g.moveTo(px, py); for (let t = 0; t < 6; t++) { px += (rnd() - .4) * 90; py += q / 6; g.lineTo(px, py); } g.stroke(); }
      g.restore(); g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, q, 2); g.fillRect(x, y, 2, q); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y + q - 2, q, 2); g.fillRect(x + q - 2, y, 2, q); }
  });
}
function arabesque() {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = '#e9e5dc'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c1c20';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const cx = i * 64 + 32, cy = j * 64 + 32, R = 30, k = 11; g.beginPath(); g.moveTo(cx, cy - R); g.quadraticCurveTo(cx + k, cy - k, cx + R, cy); g.quadraticCurveTo(cx + k, cy + k, cx, cy + R); g.quadraticCurveTo(cx - k, cy + k, cx - R, cy); g.quadraticCurveTo(cx - k, cy - k, cx, cy - R); g.fill(); g.beginPath(); g.arc(i * 64, j * 64, 7, 0, 7); g.fill(); g.beginPath(); g.arc(i * 64 + 64, j * 64, 7, 0, 7); g.fill(); g.beginPath(); g.arc(i * 64, j * 64 + 64, 7, 0, 7); g.fill(); }
  });
}
const T = {
  cedar: planks('#b8844f', 40, 6, '#7a5230', 10),
  whitePlank: planks('#f1eee6', 12, 6, '#bdb7a8', 0),
  woodDark: planks('#5f5049', 22, 8, '#2e2420', 0),
  tileGray: porcelain('#c9c6bd', '#8f8c85', '#a29f97', 2),   // greyer to match photos 5 and 7
  tileBeige: porcelain('#dccfb6', '#a8987a', '#bcae94', 2),
  tileBlack: arabesque(),
  herring: tex(256, 256, (g, w, h) => { g.fillStyle = '#d9d9d6'; g.fillRect(0, 0, w, h);
    for (let y = -16; y < h + 16; y += 16) for (let x = -32; x < w + 32; x += 32) { for (const flip of [0, 1]) { g.save(); g.translate(x + (flip ? 16 : 0), y); g.rotate(flip ? Math.PI / 4 : -Math.PI / 4);
      g.fillStyle = shade('#c9c8c4', (rnd() - .5) * 40); g.fillRect(0, 0, 14, 5); g.restore(); } } }),
};
T.grass = tex(128, 128, (g, w, h) => { g.fillStyle = '#6aa83e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = shade('#6aa83e', (rnd() - .5) * 50) + 'cc'; g.fillRect(rnd() * w, rnd() * h, 2, 3); } });
T.grass.repeat.set(35, 40);
T.pavers = tex(256, 256, (g, w, h) => { g.fillStyle = '#9a7a5c'; g.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let c = -1; c < 8; c++) { g.fillStyle = shade('#bb8b62', (rnd() - .5) * 30); g.fillRect(c * 32 + (r % 2 ? 16 : 0) + 1, r * 16 + 1, 30, 14); } });
T.trunk = tex(64, 128, (g, w, h) => { g.fillStyle = '#9a8a74'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 9) { g.fillStyle = '#6f604c'; g.fillRect(0, y, w, 3); } for (let i = 0; i < 80; i++) { g.fillStyle = shade('#9a8a74', (rnd() - .5) * 40) + '88'; g.fillRect(rnd() * w, rnd() * h, 3, 6); } });
T.frond = tex(256, 64, (g, w, h) => { g.lineCap = 'round'; g.strokeStyle = '#2f6b2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 32); g.lineTo(w, 32); g.stroke();
  for (let u = 8; u < w - 6; u += 8) { for (const sgn of [-1, 1]) { g.strokeStyle = (u / 8 % 2) ? '#3f8f3a' : '#4aa045'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(u, 32); g.lineTo(u + 16, 32 + sgn * 29); g.stroke(); } } });
T.frond.wrapS = T.frond.wrapT = THREE.ClampToEdgeWrapping;
T.splash = tex(512, 128, (g, w, h) => { g.fillStyle = '#bdb7aa'; g.fillRect(0, 0, w, h); // herringbone backsplash: cream tiles, light grout, big enough to read from across the room
  g.fillStyle = '#9a9a98'; g.fillRect(0, 0, w, h);   // pearl hex mosaic (photo 5): small grey-white hexagons with dark grout
  for (let r = -1; r < 14; r++) for (let c = -1; c < 40; c++) { const x = c * 13 + (r % 2 ? 6.5 : 0), y = r * 11.3; g.fillStyle = shade('#e6e4de', (rnd() - .5) * 40); g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; g.lineTo(x + Math.cos(a) * 6.4, y + Math.sin(a) * 6.4); } g.closePath(); g.fill(); } });
const persian = (navy, royal, ivory, sky) => tex(512, 1024, (g, w, h) => { // Persian rug
  const dia = (cx, cy, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath(); g.fill(); };
  const flower = (cx, cy, r, c1, c2) => { g.fillStyle = c1; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.ellipse(cx + Math.cos(a) * r * .62, cy + Math.sin(a) * r * .62, r * .42, r * .2, a, 0, 7); g.fill(); } g.fillStyle = c2; g.beginPath(); g.arc(cx, cy, r * .3, 0, 7); g.fill(); };
  g.fillStyle = navy; g.fillRect(0, 0, w, h); g.fillStyle = ivory; g.fillRect(14, 14, w - 28, h - 28); g.fillStyle = navy; g.fillRect(26, 26, w - 52, h - 52);
  g.fillStyle = ivory; g.fillRect(64, 64, w - 128, h - 128); g.fillStyle = navy; g.fillRect(122, 122, w - 244, h - 244); g.fillStyle = royal; g.fillRect(132, 132, w - 264, h - 264);
  for (let x = 92; x < w - 60; x += 46) { dia(x, 93, 15, navy); dia(x, h - 93, 15, navy); flower(x + 23, 93, 8, sky, navy); flower(x + 23, h - 93, 8, sky, navy); }
  for (let y = 92; y < h - 60; y += 46) { dia(93, y, 15, navy); dia(w - 93, y, 15, navy); flower(93, y + 23, 8, sky, navy); flower(w - 93, y + 23, 8, sky, navy); }
  for (let y = 190, row = 0; y < h - 170; y += 78, row++) for (let x = 190 + (row % 2) * 40; x < w - 170; x += 80) flower(x, y, 17, ivory, sky);   // white flower lattice on the blue field
  for (const [sx, sy] of [[132, 132], [w - 132, 132], [132, h - 132], [w - 132, h - 132]]) { g.fillStyle = ivory; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + (sx < w / 2 ? 120 : -120), sy); g.lineTo(sx, sy + (sy < h / 2 ? 120 : -120)); g.closePath(); g.fill(); dia(sx + (sx < w / 2 ? 38 : -38), sy + (sy < h / 2 ? 38 : -38), 16, navy); }
  dia(w / 2, h / 2, 215, ivory); dia(w / 2, h / 2, 190, navy); dia(w / 2, h / 2, 150, ivory); dia(w / 2, h / 2, 125, royal); dia(w / 2, h / 2, 80, ivory); flower(w / 2, h / 2, 46, navy, sky);
  for (const dy of [-1, 1]) { dia(w / 2, h / 2 + dy * 280, 60, ivory); dia(w / 2, h / 2 + dy * 280, 44, navy); flower(w / 2, h / 2 + dy * 280, 22, ivory, sky); }
});
T.persian = persian('#1a2f6b', '#2a4fa0', '#f4f1e6', '#a9c3e8');
T.persianLight = persian('#6f93c4', '#9dbbe0', '#f6f3ea', '#c9dcf2');
const WALL = '#efe9db', TEAL = '#b4dbd6';
function cloth(m, k = 1) { // woven fabric from world coordinates: thread grid, slub noise, soft pile shading
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ch(i), ch(i + vec2(1,0)), f.x), mix(ch(i + vec2(0,1)), ch(i + vec2(1,1)), f.x), f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 an = abs(vWN); vec2 p = an.y > .6 ? vWP.xz : (an.x > an.z ? vWP.zy : vWP.xy);
  float w1 = sin(p.x * 210.0), w2 = sin(p.y * 210.0);
  float weave = (w1 * w2) * .5 + .5, over = step(0.0, sin(p.x * 105.0) * sin(p.y * 105.0));
  float slub = cn(p * vec2(60.0, 9.0)) * .5 + cn(p * vec2(9.0, 60.0)) * .5;
  float pile = cn(p * 420.0);
  float t = (weave - .5) * .16 + (over - .5) * .05 + (slub - .5) * .14 + (pile - .5) * .08 + (cn(p * 3.0) - .5) * .06;
  diffuseColor.rgb *= 1.0 + t * ${k.toFixed(2)}; }`);
  };
  m.customProgramCacheKey = () => 'cloth' + k; return m; }
const fab = (c, k = 1) => cloth(new THREE.MeshLambertMaterial({ color: c }), k);
// Louvered door leaf: white stiles and rails, dark recess, thin flat slats tilted down toward the room (outer edge lower), each overlapping the one below.
// face: '+z' | '+x' | '-x' = direction the door faces. t0..t1 = span along the wall, y0..y1 = height, p = wall-face coordinate.
let LV = null;
function louverLeaf(face, p, t0, t1, y0, y1, pitch = .19, mid = false) {
  if (!LV) LV = { w: mat('#f6f4ee'), d: mat('#33302b'), g: new THREE.BoxGeometry(1, .03, .3) };
  const st = .15, tilt = 1.0, th = face === '+z' ? 0 : face === '+x' ? Math.PI / 2 : -Math.PI / 2, nx = face === '+x' ? 1 : face === '-x' ? -1 : 0, nz = face === '+z' ? 1 : 0;
  const B = (a0, a1, b0, b1, d0, d1, m) => face === '+z' ? box(a0, a1, b0, b1, p + d0, p + d1, m) : face === '+x' ? box(p + d0, p + d1, b0, b1, a0, a1, m) : box(p - d1, p - d0, b0, b1, a0, a1, m);
  B(t0, t1, y0, y0 + st, 0, .07, LV.w); B(t0, t1, y1 - st, y1, 0, .07, LV.w); B(t0, t0 + st, y0, y1, 0, .07, LV.w); B(t1 - st, t1, y0, y1, 0, .07, LV.w);   // frame
  B(t0 + st, t1 - st, y0 + st, y1 - st, 0, .02, LV.d);                                                                                              // dark recess
  const a = t0 + st + .015, b = t1 - st - .015, len = b - a, tc = (a + b) / 2, ym = (y0 + y1) / 2;
  if (mid) B(t0 + st, t1 - st, ym - .3, ym + .3, 0, .07, LV.w);   // solid mid-rail where the two louvered halves meet
  for (let y = y0 + st + .12; y < y1 - st - .06; y += pitch) { if (mid && Math.abs(y - ym) < .36) continue; const m = new THREE.Mesh(LV.g, LV.w); m.scale.x = len; m.rotation.order = 'YXZ'; m.rotation.set(tilt, th, 0);
    const off = .075; m.position.set(face === '+z' ? tc : p + nx * off, y, face === '+z' ? p + off : tc); scene.add(m); } }
// Pillow geometry: a puffy superellipsoid that is fat in the middle, tapers to a seam at the edges and pinches at the corners
const PGC = new Map();
function pillowGeo(w, h, d) { const key = [w, h, d].join(','); if (PGC.has(key)) return PGC.get(key);
  const g = new THREE.SphereGeometry(1, 28, 20), pos = g.attributes.position, sp = (v, n) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);
  for (let i = 0; i < pos.count; i++) { let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); x = sp(x, 3.4); z = sp(z, 3.4); y = sp(y, 2.2);
    const e = Math.max(Math.abs(x), Math.abs(z)), c = Math.abs(x) * Math.abs(z);
    y *= .55 + .45 * Math.pow(1 - Math.pow(e, 2.6), .75) - .12 * c;                     // thinner toward the edges, pinched corners
    x *= 1 - .05 * c; z *= 1 - .05 * c; pos.setXYZ(i, x * w / 2, y * h / 2 * 1.5, z * d / 2); }
  g.computeVertexNormals(); PGC.set(key, g); return g; }
// A normal bed pillow: a flat slab (wid across x, len along z, thickness t up) with softly tapered edges and corners, not an egg
function sleepPillow(wid, len, t, m, x, y, z, ry = 0, rz = 0) { const g = new THREE.BoxGeometry(wid, t, len, 14, 4, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (wid / 2), v = p.getZ(i) / (len / 2), e = Math.max(Math.abs(u), Math.abs(v)), c = Math.hypot(u, v) / 1.414;
    p.setY(i, p.getY(i) * (1 - .72 * Math.pow(e, 5)) * (1 - .25 * Math.pow(c, 6)) + (p.getY(i) > 0 ? .04 * (1 - e * e) : 0));
    p.setX(i, p.getX(i) * (1 - .04 * v * v)); }
  g.computeVertexNormals(); const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.rotation.set(0, ry, rz); scene.add(me); return me; }
const pillowMesh = (w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(pillowGeo(w, h, d), m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); scene.add(me); return me; };
function woodify(m) { // real wood grain from world coordinates: long fibres, growth rings, pores, per-object tone
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1,0)), f.x), mix(wh(i + vec2(0,1)), wh(i + vec2(1,1)), f.x), f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 an = abs(vWN); float a, b;
  if (an.y > .75) { bool zl = an.z > an.x; a = vWP.x; b = vWP.z; if (zl) { a = vWP.z; b = vWP.x; } } else if (an.x > an.z) { a = vWP.z; b = vWP.y; } else { a = vWP.x; b = vWP.y; }
  if (an.y <= .75 && b == vWP.y && false) { }
  float wob = wn(vec2(a * .6, b * 2.0)) * 2.2;
  float ring = sin((b * 9.0 + wob * 3.0 + wn(vec2(a * .25, b * .8)) * 5.0) * 1.6);
  float fib = wn(vec2(a * 1.2, b * 70.0)) * .6 + wn(vec2(a * 3.0, b * 190.0)) * .4;
  float pore = step(.86, wn(vec2(a * 14.0, b * 260.0)));
  float t = ring * .07 + (fib - .5) * .22 - pore * .07 + (wn(vec2(a * .08, b * .5)) - .5) * .12;
  diffuseColor.rgb *= 1.0 + t; }`);
  };
  m.customProgramCacheKey = () => 'wood'; return m; }
const mat = (c, o = {}) => { const m = new THREE.MeshLambertMaterial({ color: c, ...o });
  if (!o.map && !o.transparent && typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) { const r = parseInt(c.slice(1, 3), 16) / 255, g = parseInt(c.slice(3, 5), 16) / 255, bl = parseInt(c.slice(5, 7), 16) / 255, mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), l = (mx + mn) / 2, d = mx - mn;
    if (d > .01 && mx === r) { const h = ((g - bl) / d + (g < bl ? 6 : 0)) * 60, sa = d / (1 - Math.abs(2 * l - 1)); if (h >= 20 && h <= 40 && sa > .22 && sa < .62 && l > .1 && l < .56 && !(h < 22 && l > .38)) woodify(m); } }
  return m; };
// Textured plaster: world-space mottling plus a fine trowel grain, patched into a Lambert material (no texture stretching on long walls)
function boards(m) { // painted wood boards from world coordinates: soft grooves every 6 in, grain, per-board tone
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
float ph(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1,0)), f.x), mix(ph(i + vec2(0,1)), ph(i + vec2(1,1)), f.x), f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 an = abs(vWN); if (an.y < .7) { float s = an.x > an.z ? vWP.z : vWP.x; float id = floor(s / .5), f = fract(s / .5);
  float seam = smoothstep(0.0, .07, f) * smoothstep(0.0, .07, 1.0 - f);
  float grain = pn(vec2(vWP.y * 1.3 + id * 7.0, s * 46.0)) * .6 + pn(vec2(vWP.y * 4.0 + id, s * 120.0)) * .4;
  diffuseColor.rgb *= (1.0 + (ph(vec2(id, 3.0)) - .5) * .08) * (.9 + .1 * seam) * (1.0 + (grain - .5) * .12); } }`);
  };
  m.customProgramCacheKey = () => 'boards'; return m; }
// Wood-board soffit: on downward faces add board seams every 6 in running front to back, darker V-grooves and long grain
function soffit(m) { const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = sh => { prev(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ if (vWN.y < -.6) { float sx = vWP.x / .5, id = floor(sx), f = fract(sx);
  float groove = smoothstep(.0, .06, f) * smoothstep(.0, .06, 1.0 - f);
  float grain = pn(vec2(vWP.x * 40.0 + id * 9.0, vWP.z * 2.2)) * .6 + pn(vec2(vWP.x * 120.0, vWP.z * 6.0 + id)) * .4;
  float ring = sin((vWP.x * 14.0 + pn(vec2(id, vWP.z * .7)) * 4.0) * 3.14159) * .5 + .5;
  diffuseColor.rgb *= (.55 + .45 * groove) * (.9 + (ph(vec2(id, 5.0)) - .5) * .16) * (1.0 + (grain - .5) * .35 + (ring - .5) * .08); } }`); };
  m.customProgramCacheKey = () => key.call(m) + 'soffit'; return m; }
function plaster(m, k = 1) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
float ph(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1,0)), f.x), mix(ph(i + vec2(0,1)), ph(i + vec2(1,1)), f.x), f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 an = abs(vWN); vec2 uv = an.x > an.z ? vWP.zy : vWP.xy; if (an.y > max(an.x, an.z)) uv = vWP.xz;
  float big = pn(uv * 1.7) * .5 + pn(uv * 4.3 + 7.0) * .3;
  float fine = pn(uv * 38.0) * .6 + pn(uv * 90.0) * .4;
  float swirl = pn(vec2(uv.x * 2.4 + pn(uv * 3.0) * 1.6, uv.y * 2.4));
  float t = (big - .4) * .09 + (fine - .5) * .085 + (swirl - .5) * .05;
  diffuseColor.rgb *= 1.0 + t * ${k.toFixed(2)}; }`);
  };
  m.customProgramCacheKey = () => 'plaster' + k; return m;
}
const M = { wall: mat(WALL), teal: mat(TEAL), white: mat('#f4f1ea'), wood: mat('#8a5a33'), woodDk: mat('#4d3322'), black: mat('#1b1b1e'), steel: mat('#b9bcc0'),
  glass: new THREE.MeshBasicMaterial({ color: '#dff0ff', transparent: true, opacity: .12, depthWrite: false }), door: mat('#2b2f3a'), cab: mat('#f3f0e8'), top: mat('#f7f5ef'), marble: mat('#e8e6e2'),
  fabric: fab('#8b8a7c'), bed: fab('#e9e6df'), stripe: mat('#d8d4ca'), rug: fab('#6b6a62'), green: new THREE.MeshLambertMaterial({ map: T.grass }), conc: mat('#b9b5ad'), fence: mat('#d9cdb4') };

/* ---------- Geometry helpers ---------- */
const COL = []; // collision rects {x0,x1,z0,z1,l} (l=0 → both floors)
// Rounded box: a 3x3x3 box whose edge and corner vertices are pushed onto a small radius, with smooth normals (soft furniture corners without many triangles)
const RB = new Map();
function roundedGeo(w, h, d, r) {
  const key = [w, h, d, r].map(v => v.toFixed(3)).join('|'); if (RB.has(key)) return RB.get(key);
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), pos = g.attributes.position, nor = g.attributes.normal, hw = w / 2, hh = h / 2, hd = d / 2, iw = hw - r, ih = hh - r, id = hd - r, v = new THREE.Vector3(), c = new THREE.Vector3();
  const snap = (u, half, inner) => Math.abs(u) > half * .6 ? Math.sign(u) * half : Math.sign(u) * inner;
  for (let i = 0; i < pos.count; i++) {
    v.set(snap(pos.getX(i), hw, iw), snap(pos.getY(i), hh, ih), snap(pos.getZ(i), hd, id));
    c.set(Math.max(-iw, Math.min(iw, v.x)), Math.max(-ih, Math.min(ih, v.y)), Math.max(-id, Math.min(id, v.z)));
    const dir = v.clone().sub(c); const L = dir.length();
    if (L > 1e-6) { dir.divideScalar(L); v.copy(c).addScaledVector(dir, r); nor.setXYZ(i, dir.x, dir.y, dir.z); }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  RB.set(key, g); return g;
}
function box(x0, x1, y0, y1, z0, z1, m) {
  if (BLENDER && SKIP_SHELL) return new THREE.Mesh();
  const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0), mn = Math.min(w, h, d), mx = Math.max(w, h, d);
  const geo = (mn >= .15 && mx >= .5 && mx <= 9 && m && !m.map && !m.transparent) ? roundedGeo(w, h, d, Math.min(.11, mn * .28)) : new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); scene.add(mesh); return mesh;
}
function col(x0, x1, z0, z1, l = 0) { const [y0, y1] = l === 3 ? [-1, 4] : l === 1 ? [0, 9.5] : l === 2 ? [10, 18.6] : [-1, 99]; COL.push({ x0, x1, z0, z1, y0, y1 }); }
function furn(cx, cz, w, d, h, m, o = {}) { // centered footprint, base y = o.y
  const y = o.y || 0; box(cx - w / 2, cx + w / 2, y, y + h, cz - d / 2, cz + d / 2, m);
  if (o.c !== false && !o.y) col(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, o.l ?? 1);
}
function plane(x0, x1, z0, z1, y, t, up, rep = 4, color = '#fff') {
  if (BLENDER && SKIP_SHELL) return;
  const w = x1 - x0, d = z1 - z0; const g = new THREE.PlaneGeometry(w, d);
  const tt = t.clone(); tt.needsUpdate = true; tt.repeat.set(w / rep, d / rep);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tt, color, ...(up ? {} : { emissive: '#ffffff', emissiveMap: tt, emissiveIntensity: .55 }) }));
  m.rotation.x = up ? -Math.PI / 2 : Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); scene.add(m);
}
/* wall along axis 'x' (at z=c) or 'z' (at x=c). ops: {a,b,y0,y1,kind:'open'|'win'|'closed'} absolute coords */
function wall(ax, c, from, to, y0, y1, lvl, ops = [], m = M.wall, t = 0.4) {
  (window.__shell ??= { walls: [] }).walls.push({ ax, c, from, to, y0, y1, lvl, t, ops: ops.map(o => ({ a: o.a, b: o.b, y0: o.y0, y1: o.y1, kind: o.kind, low: o.low, high: o.high })) });   // recorded so Blender can rebuild the shell
  const seg = (a, b, ya, yb, solid) => {
    if (b - a < 0.01 || yb - ya < 0.01) return;
    skipShell(() => ax === 'x' ? box(a, b, ya, yb, c - t / 2, c + t / 2, m) : box(c - t / 2, c + t / 2, ya, yb, a, b, m));
    if (solid) ax === 'x' ? col(a, b, c - t / 2, c + t / 2, lvl) : col(c - t / 2, c + t / 2, a, b, lvl);
  };
  let cur = from;
  for (const o of ops.sort((p, q) => p.a - q.a)) {
    seg(cur, o.a, y0, y1, true);
    if (o.low) o.low.forEach(([la, lb, ya, yb]) => seg(la, lb, ya, yb, false)); else seg(o.a, o.b, y0, o.y0, o.kind !== 'open' && o.y0 > y0 && false);   // o.low: explicit solid pieces under an op (used where ops overlap in x)
    if (o.high) o.high.forEach(([ha, hb, ya, yb]) => seg(ha, hb, ya, yb, false)); else seg(o.a, o.b, o.y1, y1, false);   // o.high: explicit pieces above an op (where ops overlap in x)
    if (o.kind === 'win' || o.kind === 'closed') {
      if (!o.leaf) ax === 'x' ? col(o.a, o.b, c - t / 2, c + t / 2, lvl) : col(c - t / 2, c + t / 2, o.a, o.b, lvl);
      const gm = o.kind === 'win' ? M.glass : (o.m || M.door);
      const ts = 0.12, mid = (o.a + o.b) / 2, len = o.b - o.a;
      const g = new THREE.Mesh(ax === 'x' ? new THREE.BoxGeometry(len, o.y1 - o.y0, ts) : new THREE.BoxGeometry(ts, o.y1 - o.y0, len), gm);
      g.position.set(ax === 'x' ? mid : c, (o.y0 + o.y1) / 2, ax === 'x' ? c : mid); if (!(BLENDER && o.kind === 'win')) scene.add(g);   // in blender mode the glass is in house.glb
      if (o.kind === 'win') { // mullions
        const n = o.mull ?? Math.max(1, Math.round(len / 2)); for (let i = 0; i <= n; i++) { const p = o.a + len * i / n;
          ax === 'x' ? box(p - .05, p + .05, o.y0, o.y1, c - .08, c + .08, M.white) : box(c - .08, c + .08, o.y0, o.y1, p - .05, p + .05, M.white); }
      }
    }
    cur = o.b;
  }
  seg(cur, to, y0, y1, true);
}
let BEAMM = null;   // rough stucco texture for the white beams (photos 2-4)
function beams(x0, x1, z0, z1, yTop, axis = 'x', every = 6.5, yAt = null) { // white beams under ceiling
  if (!BEAMM) { const bt = tex(128, 128, (g, w, h) => { g.fillStyle = '#f1eee6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = shade('#f1eee6', (rnd() - .5) * 14) + '88'; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 2, 2 + rnd() * 2); } for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(120,110,95,.1)'; g.beginPath(); const y = rnd() * h; g.moveTo(0, y); g.lineTo(w, y + (rnd() - .5) * 8); g.stroke(); } }); BEAMM = cloth(new THREE.MeshLambertMaterial({ map: bt })); }
  if (yAt) {   // pitched ceiling: beams hang under the slope
    if (axis === 'x') for (let z = z0 + every / 2; z < z1; z += every) box(x0, x1, yAt(z) - .8, yAt(z), z - .3, z + .3, BEAMM);
    else for (let x = x0 + every / 2; x < x1; x += every) { const ya = yAt(z0), yb = yAt(z1), L = Math.hypot(z1 - z0, yb - ya), m = new THREE.Mesh(new THREE.BoxGeometry(.6, .8, L), BEAMM); m.position.set(x, (ya + yb) / 2 - .4, (z0 + z1) / 2); m.rotation.x = -Math.atan2(yb - ya, z1 - z0); scene.add(m); }
    return; }
  if (axis === 'x') for (let z = z0 + every / 2; z < z1; z += every) box(x0, x1, yTop - .8, yTop, z - .3, z + .3, BEAMM);
  else for (let x = x0 + every / 2; x < x1; x += every) box(x - .3, x + .3, yTop - .8, yTop, z0, z1, BEAMM);
}
function room(r) {
  const base = r.lvl === 2 ? FL2 : 0, top = r.ch ?? (r.lvl === 2 ? TALL : H1);
  skipShell(() => {
    if (r.floorRects) for (const [a, b, c, d] of r.floorRects) plane(a, b, c, d, base + .01, T[r.floor], true, r.frep || 4);
    else plane(r.x0, r.x1, r.z0, r.z1, base + .01, T[r.floor], true, r.frep || 4);
    plane(r.x0, r.x1, r.z0, r.z1, top - .01, T[r.ceil], false, 4);
  });
  const sl = r.slope, yAt = sl ? (z => sl.ya + (sl.yb - sl.ya) * (z - sl.za) / (sl.zb - sl.za)) : null;
  if (r.beams) beams(r.x0, r.x1, r.z0, r.z1, top, r.beams, r.every, yAt);
  if (r.zb) { beams(0, 0, 0, 0, top, 'x', 999);   // two beams run kitchen to dining and stop at a white rectangular duct over the bar
    for (const x of r.zb.xs) box(x - .3, x + .3, top - .8, top, r.zb.z0, r.zb.z1, BEAMM);
    if (r.zb.duct) box(.2, 19.8, top - 1.05, top, r.zb.duct[0], r.zb.duct[1], mat('#f3f1ea')); }
}

/* ---------- Shell ---------- */
// ground, patios
box(-60, 80, -1.4, -.05, -60, 35.9, M.green); box(-60, 15.1, -1.4, -.05, 35.9, 50.3, M.green); box(20.2, 80, -1.4, -.05, 35.9, 50.3, M.green); box(-60, 80, -1.4, -.05, 50.3, 66, M.green); box(-60, 80, -1.4, -.3, 66, 72, M.green); box(-60, 80, -1.4, -.05, 72, 110, M.green);   // the 66-72 strip is built with the driveways below // ground (hole for the sunken entry)
box(15.1, 20, -1.4, -.65, 36, 50, mat('#8a8579'));
box(0, 20, -.1, 0, -16, 0, M.conc);        // back patio
box(-300, 160, -1.4, -.05, -300, -60, M.green);   // stops at x 160 so the community canal behind the rest of the street shows
// Realistic canal water: dark tea-green body, small moving wind ripples, sky reflection that grows at grazing angles (Fresnel), and sun glints.
const WATER_U = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(.3, .6, .4).normalize() }, uSky: { value: new THREE.Color('#a9cde8') }, uDeep: { value: new THREE.Color('#1d3a35') }, uShallow: { value: new THREE.Color('#3d6355') }, uSunCol: { value: new THREE.Color('#fff4dc') } };
function waterMat() { return new THREE.ShaderMaterial({ uniforms: WATER_U, side: THREE.DoubleSide,
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime; uniform vec3 uSun, uSky, uDeep, uShallow, uSunCol; varying vec3 vW;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
    float wav(vec2 p){ float t = uTime; return n(p * .35 + vec2(t * .25, t * .12)) * .5 + n(p * .9 - vec2(t * .35, -t * .2)) * .3 + n(p * 2.3 + vec2(t * .6, t * .45)) * .2; }
    void main(){ vec2 p = vW.xz; float e = .15, c = wav(p);
      vec3 N = normalize(vec3(-(wav(p + vec2(e, 0.)) - c) / e * .45, 1.0, -(wav(p + vec2(0., e)) - c) / e * .45));
      vec3 V = normalize(cameraPosition - vW); float d = length(cameraPosition - vW);
      N = normalize(mix(N, vec3(0., 1., 0.), clamp(d / 900.0, 0., .85)));           // ripples flatten into a calm sheen far away
      float fr = .03 + .97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
      vec3 R = reflect(-V, N); vec3 sky = mix(uSky * .85, uSky * 1.1, clamp(R.y, 0., 1.));
      vec3 body = mix(uShallow, uDeep, clamp(.4 + n(p * .02) * .6, 0., 1.));
      vec3 col = mix(body, sky * .8, clamp(fr * 1.1, 0., .65));
      float sp = pow(max(dot(R, normalize(uSun)), 0.0), 220.0) * 2.2 + pow(max(dot(R, normalize(uSun)), 0.0), 30.0) * .12;
      col += uSunCol * sp; gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }` }); }
// Greenspace behind the back gate: lawn, 5 mature oaks, and a lake finger curving along the right side
{ const sh = new THREE.Shape(); sh.moveTo(30, -18); sh.bezierCurveTo(36, -30, 34, -60, 44, -84); sh.bezierCurveTo(52, -100, 90, -96, 140, -110); sh.lineTo(140, -18); sh.closePath();
  const lk = new THREE.Mesh(new THREE.ShapeGeometry(sh), waterMat()); lk.rotation.x = Math.PI / 2; lk.position.y = -.03; scene.add(lk);
  const sh2 = new THREE.Shape(); sh2.moveTo(27, -16); sh2.bezierCurveTo(33, -30, 31, -60, 41, -86); sh2.bezierCurveTo(50, -104, 90, -100, 140, -114); sh2.lineTo(140, -16); sh2.closePath();
  const bank = new THREE.Mesh(new THREE.ShapeGeometry(sh2), new THREE.MeshLambertMaterial({ color: '#b9a77c', side: THREE.DoubleSide })); bank.rotation.x = Math.PI / 2; bank.position.y = -.035; scene.add(bank); }
function lumpy(detail, amp) { // smooth, slightly lumpy sphere (shared vertices get the same offset, normals point outward)
  const g = new THREE.IcosahedronGeometry(1, detail), pos = g.attributes.position, nor = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) { let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const L = Math.hypot(x, y, z); x /= L; y /= L; z /= L;
    const r = 1 + amp * (Math.sin(x * 3.1 + 1.3) * Math.sin(y * 2.7 + .4) * Math.sin(z * 3.5 + 2.1) + .5 * Math.sin(x * 6.3 + y * 4.1 + 2.0) * Math.cos(z * 5.2 - y * 2.2));
    pos.setXYZ(i, x * r, y * r, z * r); nor.setXYZ(i, x, y, z); }
  return g; }
const OI = lumpy(2, .14);
const OAKS = [];   // positions only, in Blender mode they become Poly Haven trees
function oak(x, z, sc) { if (BLENDER) { OAKS.push([x, z, sc]); return; } const g = new THREE.Group(); g.position.set(x, 0, z); const bark = mat('#5d4a39'), trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1 * sc, 1.7 * sc, 12 * sc, 9), bark); trunk.position.y = 6 * sc; g.add(trunk);
  for (let i = 0; i < 6; i++) { const br = new THREE.Mesh(new THREE.CylinderGeometry(.35 * sc, .7 * sc, (i < 4 ? 12 : 16) * sc, 7), bark); br.position.set(Math.cos(i * 1.6) * 3 * sc, 14 * sc, Math.sin(i * 1.6) * 3 * sc); br.rotation.z = Math.cos(i * 1.6) * .9; br.rotation.x = Math.sin(i * 1.6) * .9; g.add(br); }
  const gr = ['#2f6a2f', '#3a7a36', '#285a2a', '#44843c'].map(c => mat(c));
  for (let i = 0; i < 34; i++) { const a = rnd() * 6.28, d = rnd() * 15 * sc, bl = new THREE.Mesh(OI, gr[Math.floor(rnd() * 4)]); bl.scale.setScalar((4 + rnd() * 5) * sc); bl.position.set(Math.cos(a) * d, (17 + rnd() * 9) * sc, Math.sin(a) * d); bl.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); g.add(bl); }
  for (let i = 0; i < 6; i++) { const mo = new THREE.Mesh(OI, mat('#9aa58a')); mo.scale.set((1.2 + rnd()) * sc, .6 * sc, (1.2 + rnd()) * sc); mo.position.set((rnd() - .5) * 18 * sc, (15 + rnd() * 6) * sc, (rnd() - .5) * 18 * sc); g.add(mo); }   // Spanish moss
  scene.add(g); }
// Mature frangipani (plumeria) in the back patio, left side: thick grey forked trunk, big green leaves at the branch tips, clusters of pink flowers
{ const g = new THREE.Group(); g.position.set(3.6, 0, -8.5); const bark = mat('#8c8a7a'), leaf = ['#3f8a3c', '#4c9a44', '#356f34'].map(c => mat(c)), pinks = ['#f48fb8', '#f6a9c8', '#ec6aa8'].map(c => mat(c)), yel = mat('#f7d24a');
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(.55, .85, 4.2, 9), bark); tr.position.y = 2.1; g.add(tr);
  const tips = [];
  for (let i = 0; i < 5; i++) { const ang = i * 1.26 + .3, lean = .55 + (i % 2) * .25, len = 6.5 + (i % 3) * 1.3;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(.22, .42, len, 7), bark); const bx = Math.cos(ang) * Math.sin(lean) * len / 2, bz = Math.sin(ang) * Math.sin(lean) * len / 2;
    br.position.set(bx, 4 + Math.cos(lean) * len / 2, bz); br.rotation.z = -Math.cos(ang) * lean; br.rotation.x = Math.sin(ang) * lean; g.add(br);
    tips.push([bx * 2, 4 + Math.cos(lean) * len, bz * 2]); }
  for (const [tx, ty, tz] of tips) {
    for (let k = 0; k < 9; k++) { const a = k * 0.7 + tx, lf = new THREE.Mesh(OI, leaf[k % 3]); lf.scale.set(1.9, .18, .75); lf.position.set(tx + Math.cos(a) * 1.5, ty - .2 + (k % 3) * .35, tz + Math.sin(a) * 1.5); lf.rotation.y = -a; lf.rotation.z = .25 + (k % 2) * .2; g.add(lf); }       // big paddle leaves
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + tz, fx = tx + Math.cos(a) * 1.1, fz = tz + Math.sin(a) * 1.1, fy = ty + 1.0 + (k % 2) * .35;
      for (let n = 0; n < 5; n++) { const pa = n * 1.2566, pt = new THREE.Mesh(OI, pinks[(k + n) % 3]); pt.scale.set(.62, .12, .3); pt.position.set(fx + Math.cos(pa) * .45, fy, fz + Math.sin(pa) * .45); pt.rotation.y = -pa; g.add(pt); }
      const ct = new THREE.Mesh(OI, yel); ct.scale.setScalar(.22); ct.position.set(fx, fy + .04, fz); g.add(ct); } }
  scene.add(g); }
for (const [x, z, sc] of [[-8, -52, .9], [10, -60, 1.0], [-27, -72, .95], [21, -46, .8], [0, -90, 1.05]]) oak(x, z, sc);
// Back facade (photo 30): terracotta fascia at the roofline, black balcony railing in front of the master French doors, dark small window
{ const TC = soffit(plaster(mat('#9a5a3c'))), IR = mat('#17171a');
  box(-.3, 20.3, TALL - .2, TALL + .5, -.5, -.2, TC); box(-.3, 20.3, FL2 - .35, FL2 - .05, -.45, -.2, mat('#e4d9c3'));
  box(2, 4.4, FL2 + 4, FL2 + 6, -.05, .12, IR); }
// Backyard round 3: lawn light/dark mowing patches, reeds and cattails at the lake edge, AC condenser by the back wall, extra Spanish moss strands
{ for (let i = 0; i < 26; i++) { const px = -40 + rnd() * 80, pz = -20 - rnd() * 90; const pm = new THREE.Mesh(new THREE.CircleGeometry(4 + rnd() * 9, 18), new THREE.MeshLambertMaterial({ color: i % 2 ? '#7cb84a' : '#5a9a38', transparent: true, opacity: .55, depthWrite: false })); pm.rotation.x = -Math.PI / 2; pm.scale.y = .5 + rnd() * .6; pm.position.set(px, .012 + i * .0004, pz); scene.add(pm); }
  const RD = mat('#7a8f3a'), CT = mat('#5a3a22');
  for (let i = 0; i < 40; i++) { const t = rnd(), zz = -30 - t * 55, xx = 29 + t * 8 + (rnd() - .5) * 2.5 + (zz < -60 ? (-60 - zz) * .35 : 0); const h = 2 + rnd() * 1.6; const rd = new THREE.Mesh(new THREE.CylinderGeometry(.03, .05, h, 4), RD); rd.position.set(xx, h / 2, zz); rd.rotation.z = (rnd() - .5) * .3; scene.add(rd); if (i % 4 === 0) { const ct = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .5, 6), CT); ct.position.set(xx, h + .1, zz); scene.add(ct); } }
  box(.4, 2.6, 0, 2.3, -10.8, -9.4, mat('#d4d2cc')); box(.4, 2.6, 2.3, 2.4, -10.85, -9.35, mat('#b9b7b0')); for (let k = 0; k < 6; k++) box(.45, 2.55, .3 + k * .33, .36 + k * .33, -9.4, -9.34, mat('#8f8d86'));
  { const MG = lumpy(2, .12), MC = [mat('#9aa58a'), mat('#8b9a7c'), mat('#a7b096')];
    for (const [x, z, sc] of [[-8, -52, .9], [10, -60, 1.0], [-27, -72, .95], [21, -46, .8], [0, -90, 1.05]]) for (let k = 0; k < 9; k++) { const a = k * .7 + x, rr = (7 + (k % 3) * 3) * sc, cx = x + Math.cos(a) * rr, cz = z + Math.sin(a) * rr, cy = (15 - (k % 3) * .8) * sc;
      for (let n = 0; n < 4; n++) { const mo = new THREE.Mesh(MG, MC[(k + n) % 3]); const len = (1.2 + n * .45) * sc; mo.scale.set(.5 * sc, len, .5 * sc); mo.position.set(cx + (n % 2 - .5) * .5, cy - len * .9 - n * .15, cz + (n - 1.5) * .25); scene.add(mo); } } } }
// Round 4: lake bank rocks and mud, grass tufts; stair skirt boards and closet louver leaf; loft door kick plate, sign and threshold
{ for (let i = 0; i < 34; i++) { const t = rnd(), zz = -22 - t * 70, xx = 27 + t * 12 + (zz < -62 ? (-62 - zz) * .3 : 0) + (rnd() - .5) * 1.6; const r = .3 + rnd() * .5; const rk = new THREE.Mesh(OI, mat(i % 3 ? '#8d887c' : '#6f6a5e')); rk.scale.set(r * 1.3, r * .6, r); rk.position.set(xx, r * .25, zz); rk.rotation.y = rnd() * 3; scene.add(rk); }
  const TF = [mat('#4f8a30'), mat('#78b04a'), mat('#6a9c3c')];
  for (let i = 0; i < 160; i++) { const tx = -30 + rnd() * 60, tz = -20 - rnd() * 60; if (tx > 22 && tz < -22) continue; for (let b = 0; b < 4; b++) { const bl = new THREE.Mesh(new THREE.ConeGeometry(.05, .6 + rnd() * .4, 4), TF[(i + b) % 3]); bl.position.set(tx + (b - 1.5) * .07, .3, tz + (b % 2) * .08); bl.rotation.z = (b - 1.5) * .22; scene.add(bl); } }
    { const Y = FL2, LV = mat('#f6f4ee'); box(7.9, 8.0, Y, Y + 6.7, 6.7, 8.2, mat('#e3e6e8')); for (let k = 0; k < 17; k++) box(7.82, 7.9, Y + .3 + k * .38, Y + .38 + k * .38, 6.75, 8.15, LV); box(7.8, 8.05, Y, Y + 6.7, 8.15, 8.25, LV);
    for (const z of [6.62, 6.76]) box(7.9, 8.5, Y, Y + 6.9, z - .06, z + .06, LV); box(7.9, 8.5, Y + 6.84, Y + 6.96, 4.0, 6.82, LV); box(7.9, 8.5, Y, Y + 6.9, 3.94, 4.06, LV); }
  { const Y = FL2; box(14.2, 14.26, Y, Y + .7, 26.9, 29.4, mat('#b8b3a8')); box(14.2, 14.3, Y, Y + .06, 26.62, 29.68, mat('#8a8578')); } }   /* the paper sign on the loft door was removed: the door is now a frosted glass double door */
// Back patio dressing (photo 30): two terracotta planters, a small bistro table and two chairs
{ for (const [x, z] of [[1.2, -2.2], [18.6, -2.4]]) { const pt = new THREE.Mesh(new THREE.CylinderGeometry(.5, .35, .8, 12), mat('#b5654a')); pt.position.set(x, .4, z); scene.add(pt); for (let i = 0; i < 6; i++) { const lf = new THREE.Mesh(OI, mat('#3f8f46')); lf.scale.set(.2, .6, .2); lf.position.set(x + Math.cos(i * 1.05) * .25, 1.2, z + Math.sin(i * 1.05) * .25); lf.rotation.z = Math.cos(i * 1.05) * .4; lf.rotation.x = Math.sin(i * 1.05) * .4; scene.add(lf); } }
  const MT = mat('#2a2a2e'); const tb = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, .1, 16), MT); tb.position.set(6.5, 2.4, -5); scene.add(tb); box(6.45, 6.55, 0, 2.4, -5.05, -4.95, MT);
  for (const [x, z] of [[5, -5], [8, -5]]) { box(x - .6, x + .6, 1.4, 1.5, z - .6, z + .6, MT); box(x - .6, x + .6, 1.5, 3.0, z + (x < 6.5 ? -.6 : .5), z + (x < 15 ? -.5 : .6), MT); for (const [dx, dz] of [[-.55, -.55], [.55, -.55], [-.55, .55], [.55, .55]]) box(x + dx - .04, x + dx + .04, 0, 1.4, z + dz - .04, z + dz + .04, MT); } }
// Round 6: master bedroom wall art, ship model, sheer drapes; stair art + lower rail; hall casing
{ const Y = FL2, FRM = mat('#2a211b');
  box(8.6, 10.3, Y + 4.1, Y + 6.3, .27, .34, FRM); { const ht = tex(128, 96, (g, w, h) => { const sk = g.createLinearGradient(0, 0, 0, h); sk.addColorStop(0, '#9fc2dc'); sk.addColorStop(.55, '#e8eef0'); sk.addColorStop(.56, '#3a6f8c'); sk.addColorStop(1, '#27506a'); g.fillStyle = sk; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f1ea'; for (let i = 0; i < 6; i++) g.fillRect(14 + i * 18, 40 - (i % 3) * 5, 10, 16); g.fillStyle = '#c9c4b8'; g.fillRect(0, 58, w, 3); });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.95), new THREE.MeshBasicMaterial({ map: ht })); pm.position.set(9.45, Y + 5.2, .355); scene.add(pm); }
  { const hx = 9.5, hz = 20.4, hy = Y + 5.6; box(hx - .45, hx + .45, hy, hy + .18, hz - .15, hz + .15, mat('#2a3a5a')); box(hx - .02, hx + .02, hy + .18, hy + 1.1, hz - .02, hz + .02, mat('#8a6a3a')); const sl = new THREE.Mesh(new THREE.BoxGeometry(.04, .7, .5), mat('#f4f1ea')); sl.position.set(hx, hy + .6, hz + .2); scene.add(sl); }
  for (const [a, b] of [[10.05, 10.45], [19.45, 19.8]]) { box(a, b, Y + .2, Y + 7.4, .34, .46, mat('#f2ecde')); for (let k = 0; k < 3; k++) box(a + k * (b - a) / 3, a + k * (b - a) / 3 + .02, Y + .2, Y + 7.4, .32, .48, mat('#d8d0bc')); }
  box(10.0, 19.9, Y + 7.38, Y + 7.45, .3, .5, mat('#8a6a3a'));
  const WH2 = mat('#f4f1ea'); box(14.85, 15.0, Y, Y + 6.95, 21.9, 21.98, WH2); box(17.7, 17.85, Y, Y + 6.95, 21.9, 21.98, WH2); box(14.85, 17.85, Y + 6.8, Y + 6.95, 21.9, 21.98, WH2); }
// Backyard flower beds with stone edging by the patio fence (bougainvillea pinks, white and yellow blooms)
{ for (const [bx, bz, br] of [[-5, -26, 3.0], [23, -26, 2.8], [2.6, -14.3, 1.9], [8.4, -13.3, 1.6]]) { const bd = new THREE.Mesh(new THREE.CircleGeometry(br, 20), mat('#4a3626')); bd.rotation.x = -Math.PI / 2; bd.scale.y = .45; bd.position.set(bx, .03, bz); scene.add(bd);
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, st = new THREE.Mesh(OI, mat(i % 2 ? '#c9c4b6' : '#b3ad9f')); st.scale.set(.3, .17, .25); st.position.set(bx + Math.cos(a) * br, .1, bz + Math.sin(a) * br * .45); scene.add(st); }
    for (let i = 0; i < 16; i++) { const fx = bx + (rnd() - .5) * br * 1.6, fz = bz + (rnd() - .5) * br * .7; const lf = new THREE.Mesh(OI, mat('#3f8f46')); lf.scale.set(.4, .3, .4); lf.position.set(fx, .35, fz); scene.add(lf); const fl = new THREE.Mesh(OI, mat(['#f48fb8', '#f7f3e8', '#f7d24a', '#ec6aa8'][i % 4])); fl.scale.set(.2, .12, .2); fl.position.set(fx, .65, fz); scene.add(fl); } } }
// Round 7: patio slab pattern, lake ripples/glints, hall light, bath wall liner, closet linens, fan pull chain
{ const sl = tex(256, 256, (g, w, h) => { g.fillStyle = '#b8b4aa'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = shade('#b8b4aa', (rnd() - .5) * 26) + '99'; g.fillRect(rnd() * w, rnd() * h, 3 + rnd() * 4, 3 + rnd() * 4); } g.fillStyle = '#8c887e'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h); g.fillRect(0, h / 2, w, 2); g.fillRect(w / 2, 0, 2, h); });
  plane(.2, 19.8, -15.8, -.2, .015, tex(256, 256, (g, w, h) => { g.fillStyle = '#bcb9b0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(rnd() * w, rnd() * h, 12 + rnd() * 30, 10 + rnd() * 24); } g.fillStyle = '#a7a49b'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); }), true, 3);
  const RP = new THREE.MeshBasicMaterial({ color: '#cfe4ee', transparent: true, opacity: .28, depthWrite: false }); RP.visible = false;   // old fake ripple strips hidden: the water shader draws real ripples (loops kept so the random sequence is unchanged)

  for (let i = 0; i < 46; i++) { const t = rnd(), zz = -22 - t * 70, xx = 34 + t * 10 + rnd() * 30; const rp = new THREE.Mesh(new THREE.PlaneGeometry(1.5 + rnd() * 4, .12 + rnd() * .15), RP); rp.rotation.x = -Math.PI / 2; rp.position.set(xx, -.02, zz); scene.add(rp); }
  const SG = new THREE.MeshBasicMaterial({ color: '#fff4d8', transparent: true, opacity: .45, depthWrite: false }); SG.visible = false; for (let i = 0; i < 14; i++) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(.6 + rnd() * 1.4, .1), SG); gl.rotation.x = -Math.PI / 2; gl.position.set(44 + rnd() * 40, -.015, -50 - rnd() * 45); scene.add(gl); } }
{ const Y = FL2, GW = plaster(mat('#e6e6e3'));
  box(.2, .24, Y, Y + 9, 14.0, 21.5, GW); box(.2, 8.0, Y, Y + 9, 21.46, 21.5, GW); box(7.96, 8.0, Y, Y + 9, 13.2, 15.5, GW); box(7.96, 8.0, Y, Y + 9, 18.2, 21.5, GW); box(4.7, 8.0, Y, Y + 9, 13.16, 13.2, GW);
  for (const z of [24.2]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .12, 18), new THREE.MeshLambertMaterial({ color: '#fffaf0', emissive: '#fff1d0', emissiveIntensity: .6 })); l.position.set(17, TALL - .08, z); scene.add(l); }
  const hl = new THREE.PointLight('#ffeccc', .45, 16); hl.position.set(17, FL2 + 7.5, 28); scene.add(hl);
  box(14.18, 14.22, TALL - 2.0, TALL - 1.0, 10.69, 10.71, mat('#b9b9b9')); const pc = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), mat('#c9a14a')); pc.position.set(14.2, TALL - 2.0, 10.7); scene.add(pc); }
// Patio colliders (outdoor: l=0 spans all heights)
col(5.4, 7.6, -6.1, -3.9); col(4.35, 5.65, -5.65, -4.35); col(7.35, 8.65, -5.65, -4.35); col(.7, 1.7, -2.7, -1.7); col(18.1, 19.1, -2.9, -1.9);
// extra oaks for variety, leaning shrubs behind the back fence, closet soffit beam, lamp finials and duvet fold band
oak(-40, -45, .85); oak(-14, -104, .9); oak(-48, -90, .8);
for (let i = 0; i < 16; i++) { if (i > 10) continue; const sx = -30 + i * 3.4, bl = new THREE.Mesh(OI, mat(['#3d7d3a', '#4f9444', '#2f6a30'][i % 3])); bl.scale.set(1.5 + rnd(), 1.2 + rnd() * .6, 1.3 + rnd()); bl.position.set(sx, 1.2, -22.5 - rnd()); scene.add(bl); }
{ const Y = FL2; box(.2, 8.0, TALL - 1.1, TALL, 6.2, 7.6, mat('#eeebe3')); box(.2, 8.0, TALL - 1.15, TALL - 1.1, 6.15, 7.65, mat('#d9d4c6'));   // closet soffit beam (photo 11)
  for (const z0 of [5.4, 14.3]) { box(19.18, 19.22, Y + 3.5, Y + 3.9, z0 + .83, z0 + .87, mat('#c9a14a')); box(19.1, 19.3, Y + 3.9, Y + 4.0, z0 + .75, z0 + .95, mat('#c9a14a')); box(19.0, 19.4, Y + 2.2, Y + 2.25, z0 + .65, z0 + 1.05, mat('#a9a79f')); }
  box(13.15, 19.7, Y + 1.95, Y + 1.98, 7.55, 13.85, mat('#f7f3e8')); box(13.4, 14.0, Y + 1.97, Y + 2.0, 7.55, 13.85, mat('#cfc9ba')); }
// Roof (photos: Street View). Two shed lines face the street with a clear clerestory glass band between them (the loft "skylight"), then one slope runs down the back from the apex.
let SHG = null; const mkSHG = () => tex(128, 128, (g, w, h) => { g.fillStyle = '#5c4d42'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(20,14,10,.35)'; g.fillRect(0, y, w, 1.5); for (let x = (y / 8 % 2) * 8; x < w; x += 16) g.fillRect(x, y, 1, 8); } for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,235,210' : '20,14,10'},${.03 + rnd() * .06})`; g.fillRect(rnd() * w, rnd() * h, 3, 2); } });
// Clear clerestory glass: pale sky reflected in the top, a soft blue-grey below, two faint diagonal glints. Shared by every roof on the street and the community roofs.
let CLG = null; const mkCLG = () => new THREE.MeshLambertMaterial({ emissive: '#7fa6ba', emissiveIntensity: .35, map: tex(512, 64, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#eef6fa'); gr.addColorStop(.45, '#b9d4e1'); gr.addColorStop(1, '#8eb0c2'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.22)'; for (const x of [60, 210, 330, 450]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 26, 0); g.lineTo(x - 6, h); g.lineTo(x - 32, h); g.closePath(); g.fill(); } }) });
function roofShell(x0, x1, zF, zB, yb, rs = 1, detail = true) {
  if (!CLG) CLG = mkCLG();
  if (!SHG) SHG = mkSHG();
  const R = zF - zB, zA = detail ? 35.2 : zF - .17 * R, zP = detail ? 25 : zF - .5 * R, yA = yb + (detail ? 3.7 : 2.3) * rs, yB = yb + (detail ? 6.1 : 5.0) * rs, yP = yb + (detail ? 7.9 : 7.4) * rs, zE = zB - .6, yE = yb + .4 * rs, zO = zF + .9;
  const yBa = yB + (yP - yB) * (.7 / (zA + .7 - zP)), W = x1 - x0;
  const shm = new THREE.MeshLambertMaterial({ map: SHG, side: THREE.DoubleSide }); const strip = (p0, p1) => { const len = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, p0[1], p0[0], x1, p0[1], p0[0], x1, p1[1], p1[0], x0, p1[1], p1[0]], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, W / 8, 0, W / 8, len / 4, 0, len / 4], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); const m = new THREE.Mesh(g, shm); m.castShadow = true; scene.add(m); };
  strip([zO, yb], [zA, yA]); strip([zA + .7, yB], [zP, yP]); strip([zP, yP], [zE, yE]);
  const sh = new THREE.Shape([[zO, yb], [zA, yA], [zA, yBa], [zP, yP], [zE, yE], [zE, yb]].map(([z, y]) => new THREE.Vector2(-z, y)));
  const capM = new THREE.MeshLambertMaterial({ color: '#f3e8cc', side: THREE.DoubleSide });
  for (const x of [x0, x1]) { const cg = new THREE.ShapeGeometry(sh); cg.rotateY(Math.PI / 2); const c = new THREE.Mesh(cg, capM); c.position.x = x; scene.add(c); }
  const wg = new THREE.BoxGeometry(W, yBa - yA, .12); const wm = new THREE.Mesh(wg, CLG); wm.position.set((x0 + x1) / 2, (yA + yBa) / 2, zA); scene.add(wm);   // clear clerestory glass
  if (detail) { for (let x = x0 + 1; x < x1 - .9; x += .75) box(x, x + .08, yA + .2, yB - .1, zA + .06, zA + .12, mat('#3a3f45'));   // vertical mullions
    box(x0 - .1, x1 + .1, yb - .1, yb + .35, zO - .2, zO + .1, FAS); box(x0 - .1, x1 + .1, yB - .35, yB + .1, zA + .5, zA + .85, FAS); } }
// Far lake shore (photo 28): grass bank, rows of white two-story townhomes with dark windows and balconies, palms, a dock
{ const WHT = plaster(mat('#f1f0ec'), 1.3), DKW = mat('#25282d'), RF = mat('#cfcdc6');
  box(36, 160, -.2, .05, -128, -111, M.green); 
  for (let i = 0; i < 9; i++) { const x0 = 44 + i * 13.5, z0 = -126, w = 12.5 + (i % 3);
    box(x0, x0 + w, 0, 9.5 + (i % 2) * 1.5, z0, z0 + 8, WHT); roofShell(x0 - .3, x0 + w + .3, z0 + 8.4, z0 - .4, 9.5 + (i % 2) * 1.5, .22, false);
    box(x0 + 1, x0 + w - 1, 1, 4, z0 + 7.9, z0 + 8.1, DKW); box(x0 + 1.5, x0 + w - 1.5, 5.6, 8.4, z0 + 7.9, z0 + 8.1, DKW); box(x0 + 1.5, x0 + w - 1.5, 5.4, 5.6, z0 + 7.9, z0 + 8.8, WHT); }
  for (let i = 0; i < 12; i++) { const px = 46 + i * 10 + (i % 3) * 2, pz = -112 - (i % 2) * 3; const tr = new THREE.Mesh(new THREE.CylinderGeometry(.35, .5, 9 + (i % 3), 6), mat('#8a7a62')); tr.position.set(px, 4.7, pz); scene.add(tr);
    for (let k = 0; k < 6; k++) { const fr = new THREE.Mesh(OI, mat('#3a7a38')); fr.scale.set(3.2, .25, .7); fr.position.set(px + Math.cos(k * 1.05) * 2.4, 9.4 + (i % 3), pz + Math.sin(k * 1.05) * 2.4); fr.rotation.y = -k * 1.05; fr.rotation.z = .3; scene.add(fr); } }
  box(41, 60, .0, .25, -104, -102.5, mat('#7a5a3a')); }
// ===== Exterior seen through the glass: sunny sky, turf lawn, paver walkway + porch, palms, pink bougainvillea, neighbors, street =====
function flat(x0, x1, z0, z1, y, c) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat(c)); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); scene.add(m); }
plane(12.5, 20.2, 50, 66, .012, T.pavers, true, 4);   box(12.5, 12.75, .01, .035, 50, 66, mat('#b9b4a8')); box(19.95, 20.2, .01, .035, 50, 66, mat('#b9b4a8')); for (let z = 50.5; z < 66; z += 2.6) box(12.75, 19.95, .012, .02, z, z + .04, mat('#8d7355'));   // concrete edging + faint paver bands                              // front walkway / porch pavers
// Front strip (photo: Street View): each home has its own concrete driveway apron that slopes down to the street and flares at the curb. Between them sit curved lawn patches, no sidewalk.
{ const ys = z => z < 71.2 ? .012 - .212 * (z - 66) / 5.2 : -.2 + .19 * (z - 71.2) / .8, FL = 2;   // 2.5 in drop over 5 ft, then a gutter pan back up to street level
  const ct = tex(256, 256, (c, w, h) => { c.fillStyle = '#d9d5cb'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${rnd() < .5 ? '90,86,78' : '255,255,250'},${.03 + rnd() * .05})`; const r = 2 + rnd() * 14; c.beginPath(); c.arc(rnd() * w, rnd() * h, r, 0, 7); c.fill(); } c.fillStyle = 'rgba(70,66,60,.35)'; c.fillRect(0, h * .46, w, 2); c.fillRect(w * .5, 0, 2, h); });
  const cmat = new THREE.MeshLambertMaterial({ map: ct }), ap = [[12.4, 20.4], [-14, -6], [32.8, 40.8]];   // x range of each apron at the wall line; ours first
  const edge = (a, b, z) => { const t = (z - 66) / 6; return [a - FL * t, b + FL * t]; };
  for (const [a, b] of ap) { const g = new THREE.PlaneGeometry(1, 6, 1, 20); g.rotateX(-Math.PI / 2); const pa = g.attributes.position;
    for (let k = 0; k < pa.count; k++) { const z = 66 + (pa.getZ(k) + 3), [xl, xr] = edge(a, b, z); pa.setX(k, xl + (pa.getX(k) + .5) * (xr - xl)); pa.setZ(k, z); pa.setY(k, ys(z)); } g.computeVertexNormals(); scene.add(new THREE.Mesh(g, cmat)); }
  const gt = T.grass.clone(); gt.repeat.set(.2, .2); gt.needsUpdate = true; const gm = new THREE.MeshLambertMaterial({ map: gt });
  const stops = [-60, ...ap.slice().sort((p, q) => p[0] - q[0]).flatMap(([a, b]) => [a, b]), 80];
  for (let k = 0; k < stops.length; k += 2) { const xa = stops[k], xb = stops[k + 1], l = k > 0 ? 1 : 0, r = k + 1 < stops.length - 1 ? 1 : 0;
    const sh = new THREE.Shape(); sh.moveTo(xa, 0); sh.lineTo(xb, 0);   // shape y = -z
    if (r) { sh.quadraticCurveTo(xb - .1 + FL * .35, -3.2, xb - FL * 1.0, -6); } else sh.lineTo(xb, -6); sh.lineTo(xa + (l ? FL : 0), -6);
    if (l) sh.quadraticCurveTo(xa + .1 - FL * .35, -3.2, xa, 0); else sh.lineTo(xa, 0);
    const eg = new THREE.ExtrudeGeometry(sh, { depth: .3, bevelEnabled: false }); eg.rotateX(-Math.PI / 2); const m = new THREE.Mesh(eg, gm); m.position.set(0, -.31, 66); scene.add(m); }
  box(8, 44, -.3, -.2, 66, 72, mat('#cfcbc1'));
  const dr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .8), mat('#4a3a30')); dr.rotation.x = -Math.PI / 2; dr.position.set(16.4, ys(68.6) + .01, 68.6); scene.add(dr); }   // iron drain cover
flat(-80, 100, 72, 84, -.01, '#6b6e73');   // street
{ const JT = mat('#a6a299');    // street curb + sidewalk saw-cut joints + driveway expansion joints (photo 17)
  
  // single-lane street: no center line. Far side: 3 ft lawn strip, then a clusia hedge
  box(-80, 100, 0, .45, 84, 84.5, mat('#c4c0b6'));
  flat(-80, 100, 84.5, 87.5, .005, '#6fae45');
  { const HM = [mat('#2f6a36'), mat('#3a7a3c'), mat('#285e30')]; for (let x = -80, k = 0; x < 100; x += 1.5, k++) { for (const [y, sy] of [[2.2, 2.0], [4.2, 1.9]]) { const b = new THREE.Mesh(OI, HM[(k + (y > 3 ? 1 : 0)) % 3]); b.scale.set(1.2, sy, 1.15); b.position.set(x + (k % 3) * .15, y, 88.2 + (k % 2) * .12); b.rotation.y = k; scene.add(b); } } } }
box(11.2, 20.4, 7.1, 7.5, 50, 56, M.white);                                   // covered entry roof: level with the landing inside (y 7.5), so the landing window looks straight out over it
const STUC = plaster(mat('#f3e8cc'), 1.3), FAS = soffit(plaster(mat('#a85c3c'), .6));
plaster(M.wall); plaster(M.teal); boards(M.fence);
box(-24, -.2, 0, 19, -2, .3, STUC); box(-24, -.2, 0, 19, 7.3, 50, STUC); box(-24, -2.2, 0, 19, .3, 7.3, STUC); box(-2.2, -.2, 7.0, 19, .3, 7.3, STUC);   // (left neighbor, with a pocket behind Bedroom 2's recessed nook) box(20.2, 44, 0, 19, -2, 50, STUC);       // neighbor units left and right (white stucco)
for (const [a, b] of [[-24, -.2], [20.2, 44]]) { box(a, b, 9.6, 10.1, 49.5, 52, FAS); box(a, b, 17.0, 17.6, 49.5, 52, FAS); }
roofShell(-24, -.2, 50.5, -.5, 19); roofShell(20.2, 44, 50.5, -.5, 19);
roofShell(0, 20, 50.5, -.5, 19);   // our own unit, same roofline height as the neighbors: two front shed lines with the clerestory band for the loft, one back slope (it had dropped out)
for (const [a, b] of [[-22, -2], [22, 42]]) for (const [y0, y1] of [[1, 7.4], [10, 16.8]]) box(a, b, y0, y1, 49.9, 50.05, mat('#2d3b45'));
{ const FR = mat('#1c1f24'), TEAL = mat('#5f98a0'), BL = mat('#c9c2b0');   // neighbor windows: black frames, vertical mullions, teal glass panes, half-drawn blinds
  for (const [a, b] of [[-22, -2], [22, 42]]) for (const [y0, y1] of [[1, 7.4], [10, 16.8]]) {
    const w = (b - a) / 4; for (let i = 0; i < 4; i++) { const x0 = a + i * w; box(x0 + .1, x0 + w - .1, y0 + .1, y1 - .1, 50.05, 50.08, i % 2 ? TEAL : mat('#3f6f78')); box(x0 + .1, x0 + w - .1, y1 - 2.4, y1 - .1, 50.08, 50.1, BL); }
    box(a, b, y0, y0 + .15, 50.05, 50.15, FR); box(a, b, y1 - .15, y1, 50.05, 50.15, FR); for (let i = 0; i <= 4; i++) box(a + i * w - .08, a + i * w + .08, y0, y1, 50.05, 50.15, FR); } }
// ---- The rest of SW 80th St (owner's satellite view): 5 more units west of the left neighbor, 1 more east, then two 9-unit rows past small tree gaps ----
{ const U = []; for (let k = 0; k < 5; k++) U.push([-44.2 - k * 20, -24.4 - k * 20]); U.push([44.2, 64]);
  for (const [r0, r1, n] of [[82, 257, 9], [277, 450, 9]]) { const w = (r1 - r0) / n; for (let k = 0; k < n; k++) U.push([r0 + k * w + .15, r0 + (k + 1) * w - .15]); }
  const DK = mat('#2d3b45'), FRM = mat('#1c1f24'), CON = mat('#cfcbc1'), DOORS = [mat('#0e0e10'), mat('#f1efe8'), mat('#6b4a32'), mat('#2f4a5c')], ST2 = [STUC, plaster(mat('#ece7dc'), 1.3), plaster(mat('#f6efe0'), 1.3)];
  U.forEach(([a, b], i) => { const m = (a + b) / 2, near = a > -140 && b < 70;
    box(a, b, 0, 19, -2, 50, ST2[i % 3]); box(a, b, 9.6, 10.1, 49.5, 52, FAS); box(a, b, 17.0, 17.6, 49.5, 52, FAS);
    roofShell(a, b, 50.5, -.5, 19, 1, near);
    box(a + 1.2, m - .6, 10.5, 16.3, 49.95, 50.06, DK); box(a + 1.2, m - .6, 10.5, 10.65, 50.06, 50.12, FRM); box(a + 1.2, m - .6, 16.15, 16.3, 50.06, 50.12, FRM);     // upper window
    box(a + 1.2, m - 1.4, 1.2, 7.2, 49.95, 50.06, DK); box(m - .2, m + 2.9, 0, 6.8, 49.95, 50.08, DOORS[i % 4]); box(m + 3.3, b - 1.2, 1.2, 6.8, 49.95, 50.06, DK);   // lower window, front door, garage-side window
    box(m + .2, b - .6, -.06, .02, 50.5, 72, CON); });                                                                                                    // concrete driveway to the street
  for (const [a, b] of [[-140, -60], [80, 470]]) { box(a, b, -1.4, -.05, -18, 72, M.green); box(a, b, -1.4, -.05, 84, 110, M.green); }
  flat(-140, -80, 72, 84, -.01, '#6b6e73'); flat(100, 470, 72, 84, -.01, '#6b6e73'); }
// ---- Snapper Creek Park (10280 SW 80th St), from the owner's map and Google satellite view: about 1,600 ft east of the house past the canal.
// A dry open field (about 235 x 195 ft) ringed by big oaks, a curving concrete walk on the west side, a mulch playground at the south-west corner, benches, SW 80th St on the north and SW 102nd Ave on the east.
const PARK = { x: 1600, z: 330, hx: 117, hz: 97 };
{ const P = PARK, GR = ['#a9a35e', '#b3a866', '#9d9a58', '#8f9a52'];
  flat(P.x - P.hx - 40, P.x + P.hx + 30, P.z - P.hz - 30, P.z + P.hz + 40, .02, '#6f9a45');                                     // mowed grass around the field
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) flat(P.x - P.hx + i * P.hx / 3, P.x - P.hx + (i + 1) * P.hx / 3, P.z - P.hz + j * P.hz * .4, P.z - P.hz + (j + 1) * P.hz * .4, .05 + (i + j) % 2 * .003, GR[(i * 3 + j) % 4]);   // the dry, patchy field
  const FN = mat('#8d8a82'); for (const [a, b, c, d] of [[P.x + P.hx, P.x + P.hx + .25, P.z - P.hz, P.z + P.hz], [P.x - P.hx, P.x + P.hx, P.z + P.hz, P.z + P.hz + .25]]) box(a, b, 0, .3, c, d, FN);   // low edging on the east and south sides
  flat(P.x - P.hx - 60, P.x + P.hx + 80, P.z - P.hz - 62, P.z - P.hz - 38, .03, '#5f6267');                                          // SW 80th St
  box(P.x - P.hx - 60, P.x + P.hx + 80, 0, .35, P.z - P.hz - 38, P.z - P.hz - 32, mat('#cfcbc1'));                                    // sidewalk
  flat(P.x + P.hx + 50, P.x + P.hx + 74, P.z - P.hz - 62, P.z + P.hz + 60, .035, '#5f6267');                                          // SW 102nd Ave
  const WALK = mat('#d6d1c6'); { const pts = []; for (let t = 0; t <= 1.0001; t += .04) pts.push([P.x - P.hx - 18 + Math.sin(t * Math.PI) * 14, P.z - P.hz - 32 + t * (2 * P.hz + 30)]);
    for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), m = new THREE.Mesh(new THREE.BoxGeometry(6, .3, L + .4), WALK); m.position.set((x0 + x1) / 2, .15, (z0 + z1) / 2); m.rotation.y = Math.atan2(x1 - x0, z1 - z0); scene.add(m); } }
  // playground: mulch bed, a green-and-orange play tower with a slide, a swing set, a climbing net; benches facing it
  const PX = P.x - P.hx + 10, PZ = P.z + P.hz - 22; flat(PX - 26, PX + 26, PZ - 20, PZ + 20, .07, '#8a5a3a');
  const GN = mat('#3f9b3a'), OR = mat('#f08a24'), YL = mat('#f4c430'), BL = mat('#2f6fb3'), DK = mat('#3a3a3a');
  for (const [dx, dz] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) box(PX + dx - .25, PX + dx + .25, 0, 9, PZ + dz - .25, PZ + dz + .25, GN);
  box(PX - 5.3, PX + 5.3, 4.5, 4.9, PZ - 4.3, PZ + 4.3, DK); box(PX - 5.6, PX + 5.6, 9, 9.3, PZ - 4.6, PZ + 4.6, GN);
  { const r = new THREE.Mesh(new THREE.ConeGeometry(7.6, 3.4, 4), OR); r.position.set(PX, 11, PZ); r.rotation.y = Math.PI / 4; scene.add(r); }
  { const sl = new THREE.Mesh(new THREE.BoxGeometry(2.6, .25, 11), YL); sl.position.set(PX + 9.5, 2.4, PZ); sl.rotation.x = 0; sl.rotation.z = 0; sl.rotation.y = Math.PI / 2; sl.rotateX(.42); scene.add(sl); }
  for (const dz of [-4, 4]) box(PX - 5.2, PX + 5.2, 1.2, 4.6, PZ + dz - .1, PZ + dz + .1, mat('#7bc043'));                          // panels
  for (let k = 0; k < 6; k++) box(PX - 8.5, PX - 5, k * .8, k * .8 + .2, PZ - 1 + k * 0, PZ + 1, BL);                                 // ladder rungs
  { const SX = PX + 14, SZ = PZ - 12; for (const dx of [-6, 6]) for (const dz of [-2.5, 2.5]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 10.5, 8), GN); l.position.set(SX + dx * .92, 4.9, SZ + dz * .4); l.rotation.x = dz > 0 ? -.28 : .28; scene.add(l); }
    box(SX - 6.4, SX + 6.4, 9.6, 10, SZ - .2, SZ + .2, GN); for (const dx of [-3, 3]) { for (const s2 of [-.6, .6]) box(SX + dx + s2 - .03, SX + dx + s2 + .03, 2, 9.6, SZ - .03, SZ + .03, DK); box(SX + dx - .8, SX + dx + .8, 1.8, 2.05, SZ - .4, SZ + .4, DK); } }
  { const NX = PX - 14, NZ = PZ - 10; const net = new THREE.Mesh(new THREE.ConeGeometry(6, 10, 12, 1, true), new THREE.MeshLambertMaterial({ color: '#e03a2f', wireframe: true })); net.position.set(NX, 5, NZ); scene.add(net); box(NX - .2, NX + .2, 0, 10.5, NZ - .2, NZ + .2, mat('#9aa0a6')); }
  const BW = mat('#5a4030'), BI = mat('#2b2b2b'); for (const [bx, bz, ry] of [[PX + 2, PZ - 24, 0], [PX - 30, PZ - 4, Math.PI / 2], [P.x - P.hx - 25, P.z - 40, Math.PI / 2], [P.x - P.hx - 25, P.z + 20, Math.PI / 2]]) {
    const g = new THREE.Group(); const add = (w, h, d, x, y, z, m) => { const me2 = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me2.position.set(x, y, z); g.add(me2); };
    add(5, .15, 1.4, 0, 1.5, 0, BW); add(5, 1.1, .15, 0, 2.4, -.7, BW); for (const sx of [-2.2, 2.2]) add(.15, 1.5, 1.4, sx, .75, 0, BI); g.position.set(bx, 0, bz); g.rotation.y = ry; scene.add(g); }
  // big live oaks around the edges, thinner on the open south-east
  const TR = mat('#5b4a3a'), LF = [mat('#3d6b30'), mat('#2f5c28'), mat('#4a7a36'), mat('#35612c')];
  const oak = (x, z, sc) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(.9 * sc, 1.3 * sc, 12 * sc, 8), TR); t.position.set(x, 6 * sc, z); scene.add(t);
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, d = rnd() * 9 * sc, m = new THREE.Mesh(OI, LF[i % 4]); m.scale.set((6 + rnd() * 4) * sc, (4 + rnd() * 2) * sc, (6 + rnd() * 4) * sc); m.position.set(x + Math.cos(a) * d, (14 + rnd() * 5) * sc, z + Math.sin(a) * d); scene.add(m); } };
  for (let x = P.x - P.hx - 30; x < P.x + P.hx + 40; x += 22 + rnd() * 14) oak(x, P.z - P.hz - 18 + rnd() * 8, .9 + rnd() * .5);      // along SW 80th
  for (let z = P.z - P.hz; z < P.z + P.hz + 30; z += 24 + rnd() * 12) { oak(P.x - P.hx - 40 + rnd() * 8, z, .9 + rnd() * .5); if (rnd() > .35) oak(P.x + P.hx + 22 + rnd() * 10, z, .8 + rnd() * .5); }   // west and east edges
  for (let x = P.x - P.hx; x < P.x + P.hx; x += 30 + rnd() * 20) oak(x, P.z + P.hz + 18 + rnd() * 10, .8 + rnd() * .5);                   // south edge
  // park sign at the walk entrance
  { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#1f4d2b'; g.fillRect(0, 0, 512, 160); g.fillStyle = '#f4efe1'; g.font = 'bold 54px Georgia, serif'; g.textAlign = 'center'; g.fillText('Snapper Creek', 256, 70); g.font = '36px Georgia, serif'; g.fillText('PARK', 256, 122);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })); sg.position.set(P.x - P.hx - 10, 3.6, P.z - P.hz - 30.5); sg.rotation.y = Math.PI; scene.add(sg);
    const sb = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2), new THREE.MeshBasicMaterial({ map: sg.material.map })); sb.position.set(P.x - P.hx - 10, 3.6, P.z - P.hz - 30.7); scene.add(sb);
    box(P.x - P.hx - 13.4, P.x - P.hx - 6.6, 2.5, 2.6, P.z - P.hz - 30.75, P.z - P.hz - 30.45, mat('#5a4030')); for (const dx of [-13.3, -6.7]) box(P.x - P.hx + dx - .15, P.x - P.hx + dx + .15, 0, 4.8, P.z - P.hz - 30.7, P.z - P.hz - 30.5, mat('#5a4030')); } }
// Flight to the park: climb out of the back yard, follow the canal east behind the street, then turn south over SW 80th St to the park walk
const PARK_FLIGHT = [[13.1, 5.4, -12], [40, 40, -35], [124, 70, -42], [450, 80, -46], [613, 82, -58], [939, 84, -100], [1265, 84, -112], [1440, 80, -110], [1500, 70, 0], [1480, 45, 140], [1475, 20, 205], [1478, 5.4, 225]];
// ---- Back-of-building neighbors: right unit, windows/doors on both back faces, stepped parapets, screen enclosure ----
{ box(20.2, 44, 0, 19, -2, 50, STUC);
  const FR = mat('#f4f1e8'), GL = mat('#3b5760'), GL2 = mat('#4f7480');
  for (const [a, b] of [[-23, -1.5], [21, 43]]) { for (let x = a; x + 4.6 <= b; x += 5.2) { box(x, x + 4.6, 0, 7.2, -2.1, -2.0, FR); box(x + .15, x + 2.25, .2, 7.0, -2.14, -2.1, GL); box(x + 2.35, x + 4.45, .2, 7.0, -2.14, -2.1, GL2); box(x + 2.25, x + 2.35, .2, 7.0, -2.16, -2.1, FR);
      box(x + .3, x + 4.3, 10.4, 16.4, -2.1, -2.0, FR); box(x + .45, x + 2.15, 10.55, 16.25, -2.14, -2.1, GL2); box(x + 2.45, x + 4.15, 10.55, 16.25, -2.14, -2.1, GL); }
    box(a - 1, b + 1.5, 9.55, 10.1, -2.5, -2.0, FAS); box(a - 1, b + 1.5, 16.9, 17.5, -2.5, -2.0, FAS);
  }
  { const BLK = mat('#1b1d20'), SCR = new THREE.MeshBasicMaterial({ color: '#222629', transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide });
    for (let z = -15.4; z <= -2.6; z += 4.2) box(29.9, 30.1, 0, 9.5, z, z + .2, BLK); box(20.4, 30.1, 9.4, 9.6, -15.6, -15.4, BLK); box(20.4, 30.1, 9.4, 9.6, -2.8, -2.6, BLK); box(29.9, 30.1, 9.4, 9.6, -15.6, -2.6, BLK); box(20.4, 20.6, 9.4, 9.6, -15.6, -2.6, BLK);
    const pn = new THREE.Mesh(new THREE.PlaneGeometry(13, 5), SCR); pn.rotation.y = Math.PI / 2; pn.position.set(30, 6.9, -9); scene.add(pn); const pn2 = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 5), SCR); pn2.position.set(25.2, 6.9, -2.7); scene.add(pn2); } }
// Backyard items from photo 18: tall grey storage cabinet by the gate, boat on a trailer under a tarp, tarp-covered grill
{ const CB = mat('#8b867a'), TP = new THREE.MeshLambertMaterial({ color: '#6f7d8a' }), BLK = mat('#161618');
  box(9.0, 10.8, 0, 4.6, -15.4, -14.2, CB); box(8.95, 10.85, 4.6, 4.75, -15.45, -14.15, mat('#a49f93')); box(9.1, 10.7, .2, 4.5, -14.22, -14.18, mat('#7c776c')); col(8.9, 10.9, -15.5, -14.1, 0);
  const el = (px, py, pz, sx, sy, sz, ry = 0) => { const m = new THREE.Mesh(OI, TP); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.rotation.y = ry; scene.add(m); return m; };
  { const gh = gheenoe(); gh.rotation.y = Math.PI; gh.position.set(17.6, 1.1, -.4); scene.add(gh);
    for (const x of [-1.15, 1.15]) box(17.6 + x - .06, 17.6 + x + .06, .75, .9, -13.2, -1.6, BLK);
    box(16.4, 18.8, .75, .9, -9.2, -9.0, BLK); for (const x of [15.95, 19.25]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .3, 18), BLK); w.rotation.z = Math.PI / 2; w.position.set(x, .55, -9.1); scene.add(w); }
    col(15.3, 20, -15.4, -.1, 0); }
  el(1.4, 1.3, -12.6, .95, .85, .95); box(.7, 2.1, 0, .5, -13.2, -12.0, BLK); col(.4, 2.4, -13.5, -11.7, 0); }
// Small rolling hills on the lawn behind the back gate
for (const [x, z, r, h] of [[-18, -30, 14, 2.4], [6, -44, 12, 2.0], [-34, -62, 18, 3.4], [12, -72, 16, 2.8], [-6, -26, 9, 1.4], [22, -52, 10, 1.8], [-48, -34, 12, 2.2]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.green); m.scale.set(r, h, r * .9); m.position.set(x, -.06, z); scene.add(m); }
col(.2, 12.7, 65.7, 66.3, 0); col(-.2, .2, 50, 66, 0); col(19.8, 20.2, 50, 66, 0); for (const x of [.2, 12.7, 19.8]) col(x - .35, x + .35, 65.6, 66.4, 0);   // yard wall colliders
// two black wrought-iron gate leaves, swung open into the yard on each side of the driveway
for (const gx of [13.1, 19.45]) { const IR = mat('#141416');
  for (let z = 62.3; z <= 65.7; z += .42) { const t = (z - 62.35) / 3.4; box(gx - .04, gx + .04, .3, 5.05 + Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * .9, z - .03, z + .03, IR); }   // pickets run up into the arched top rail
  box(gx - .05, gx + .05, .3, .5, 62.3, 65.8, IR); box(gx - .05, gx + .05, 4.9, 5.1, 62.3, 65.8, IR); box(gx - .05, gx + .05, 2.6, 2.7, 62.3, 65.8, IR);
  for (let k = 0; k <= 12; k++) { const t = k / 12, zz = 62.35 + t * 3.4, yy = 5.0 + Math.sin(t * Math.PI) * .9; box(gx - .05, gx + .05, yy, yy + .1, zz - .15, zz + .15, IR); if (k % 4 === 2) box(gx - .05, gx + .05, yy - .5, yy, zz - .05, zz + .05, IR); }   // arched scroll top
  box(gx - .06, gx + .06, 3.5, 4.2, 63.6, 64.4, IR); box(gx - .05, gx + .05, 2.6, 5.9, 63.95, 64.05, IR); box(gx - .05, gx + .05, 4.15, 4.25, 63.2, 64.8, IR); }   // center bar ties the medallion to the rails
box(0, 16, 9.6, 10.1, 50.0, 51.7, FAS); box(0, 20, 17.2, 17.8, 50.0, 51.7, FAS);   // fascia starts at the outer wall face so no orange shows inside
// tall landing window on the front wall (photos 4, 6): roller shade half down
box(13.9, 19.7, 15.7, 16.3, 49.62, 49.8, mat('#f4f1ea')); box(16.6, 16.76, 7.5, 16.3, 49.7, 50.3, mat('#f4f1ea'));   // landing window: shade rolled up, one center divider (window runs from the foyer wall at x 13.65 to the side wall)   // roller shade rolled up into its cassette, so the window is open to the view roofShell(0, 20, 50.5, -.5, TALL); box(15.2, 16.2, 0, TALL, 49.7, 50.9, STUC);   // brown fascia bands, parapet, white pier
// Street-side details from photo 17: limestone rocks at the base of the bougainvillea, a green utility box, a black house-number plaque on the gate pier
{ const RK = mat('#a9a392'), RK2 = mat('#8f8a7a');
  [[3.2, 66.9, .9], [4.4, 67.2, .7], [5.7, 66.9, 1.0], [7.0, 67.3, .6], [8.3, 66.95, .8], [9.5, 67.25, .65], [10.7, 66.9, .75]].forEach(([x, z, s], i) => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s * .6, 0), i % 2 ? RK : RK2); r.position.set(x, s * .3, z); r.scale.y = .65; r.rotation.set(i, i * 2, 0); scene.add(r); });
  box(-1.0, -.5, 0, 2.6, 68, 68.5, mat('#7f9a86')); box(-1.05, -.45, 2.6, 2.7, 67.95, 68.55, mat('#6b8472'));
  box(12.55, 12.9, 4.0, 4.7, 66.36, 66.4, mat('#17171a')); }
// Front yard wall at the sidewalk (z=66): stucco wall with piers and caps, one straight driveway opening (x 12.7-19.8)
{ const WC = plaster(mat('#f8f5ee'), 1.3), CAP = mat('#ebe6da'), PIER = plaster(mat('#f8f5ee'), 1.3);
  box(.2, 12.7, 0, 4.2, 65.8, 66.2, WC); box(.1, 12.8, 4.2, 4.45, 65.7, 66.3, CAP);                      // wall + cap
  for (const x of [.2, 12.7, 19.8]) { box(x - .35, x + .35, 0, 5.2, 65.65, 66.35, PIER); box(x - .45, x + .45, 5.2, 5.45, 65.55, 66.45, CAP); }  // piers
  box(19.8, 20.2, 4.2, 4.45, 50, 66, CAP);                                                                    // cap on the right side wall
  for (let i = 0; i < 6; i++) box(1 + i * 1.9, 1.5 + i * 1.9, 1.2, 3.4, 65.55, 65.65, mat('#e4ddcc'));          // recessed panels
}
{ // sky dome, clouds, sun
  // Sky dome: one shader with a zenith/horizon gradient, haze, a sun glow that goes above 1.0 so it blooms, and drifting noise clouds.
  const SK = { zen: ['#1b66c9', '#4d5497'], mid: ['#3f8fe0', '#d27f9a'], hor: ['#d4e9f7', '#ffb272'], gnd: ['#6aa83e', '#7d8a46'], cloud: ['#ffffff', '#ffb59e'], sun: ['#fff4dc', '#ff8f4a'] };
  const U = { zen: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, gnd: { value: new THREE.Color() }, cloudCol: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, time: { value: 0 }, haze: { value: 0 } };
  const mixc = (a, k) => new THREE.Color(a[0]).lerp(new THREE.Color(a[1]), k);
  const drawSky = k => { for (const n of ['zen', 'mid', 'hor', 'gnd']) U[n].value.copy(mixc(SK[n], k)); U.cloudCol.value.copy(mixc(SK.cloud, k)); U.sunCol.value.copy(mixc(SK.sun, k)); U.haze.value = k; if (MOOD.refs.sun) U.sunDir.value.copy(MOOD.refs.sun.position).normalize(); };
  MOOD.refs.drawSky = drawSky; MOOD.refs.clouds = []; MOOD.refs.skyU = U; drawSky(0);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3600, 48, 24), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 zen, mid, hor, gnd, cloudCol, sunCol, sunDir; uniform float time, haze;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
      void main() {
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(hor, mid, smoothstep(0.0, .22, h)); col = mix(col, zen, smoothstep(.18, .9, h)); col = mix(col, gnd, smoothstep(0.0, -.06, h));
        float sd = max(dot(d, sunDir), 0.0);
        col += sunCol * (pow(sd, 1400.0) * 9.0 + pow(sd, 60.0) * .55 + pow(sd, 7.0) * (.16 + .2 * haze));
        if (h > .005) { vec2 uv = d.xz / (h + .14) * 1.15 + vec2(time * .006, time * .002); float n = fbm(uv * 1.4); float cl = smoothstep(.5, .82, n) * smoothstep(.0, .1, h);
          vec3 cc = cloudCol * (.8 + .3 * pow(sd, 3.0)) * mix(1.0, .78, smoothstep(.55, .85, n)); col = mix(col, cc, cl * .92); }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); dome.renderOrder = -10; scene.add(dome); MOOD.refs.dome = dome;
  const sg = document.createElement('canvas'); sg.width = sg.height = 128; const sc2 = sg.getContext('2d'); const sr = sc2.createRadialGradient(64, 64, 2, 64, 64, 64); sr.addColorStop(0, 'rgba(255,255,240,1)'); sr.addColorStop(.18, 'rgba(255,244,200,.95)'); sr.addColorStop(1, 'rgba(255,230,160,0)'); sc2.fillStyle = sr; sc2.fillRect(0, 0, 128, 128);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sg), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sun.scale.set(150, 150, 1); sun.position.set(190, 330, 700); sun.visible = false; scene.add(sun); MOOD.refs.sun = sun;   // the sky shader draws the sun glow now; the sprite only carries the sun position
  const dl = new THREE.DirectionalLight('#fff7ea', 1.65); dl.position.set(70, 85, 120); dl.target.position.set(8, 0, 30); scene.add(dl, dl.target); MOOD.refs.dl = dl;
  dl.castShadow = true; dl.shadow.mapSize.set(4096, 4096); dl.shadow.bias = -.0006; dl.shadow.normalBias = .03; Object.assign(dl.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 20, far: 320 }); dl.shadow.camera.updateProjectionMatrix();
}
function frondGeo(L, w) { const seg = 14, pos = [], uv = [], idx = []; for (let i = 0; i <= seg; i++) { const u = i / seg, x = u * L, y = -.3 * u * u * L, hw = w * .5 * (Math.sin(Math.PI * Math.min(1, u * 1.04 + .02)) * .9 + .1); pos.push(x, y, -hw, x, y, hw); uv.push(u, 0, u, 1); if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const FROND = frondGeo(7.5, 2.6), FM = new THREE.MeshLambertMaterial({ map: T.frond, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide });
function palm(x, z, h, lean) { const g = new THREE.Group(); g.position.set(x, 0, z); const tt = T.trunk.clone(); tt.needsUpdate = true; tt.repeat.set(2, h / 5); const tm = new THREE.MeshLambertMaterial({ map: tt }); let tx = 0;
  for (let i = 0; i < 8; i++) { const t0 = i / 8, t1 = (i + 1) / 8, x0 = lean * t0 * t0 * h * .18, x1 = lean * t1 * t1 * h * .18; const seg = new THREE.Mesh(new THREE.CylinderGeometry(.42 - t1 * .2, .42 - t0 * .2, h / 8 * 1.02, 20), tm);
    seg.position.set((x0 + x1) / 2, h * (t0 + t1) / 2, 0); seg.rotation.z = Math.atan2(x0 - x1, h / 8); g.add(seg); tx = x1; }
  for (let k = 0; k < 15; k++) { const f = new THREE.Mesh(FROND, FM); f.position.set(tx, h, 0); f.rotation.y = k * Math.PI * 2 / 15 + rnd() * .3; f.rotation.z = (rnd() * .5 - .15); f.scale.setScalar(.85 + rnd() * .3); g.add(f); }
  scene.add(g); }
const PINKS = ['#e8559c', '#f27bb3', '#d63f8e', '#f59fc8', '#ec6aa8'].map(c => mat(c)), LEAVES = ['#3f7d3a', '#4f9140'].map(c => mat(c)), ICO = OI;
const ORANGES = ['#e8542f', '#f0663a', '#d9452a', '#f27a4a'].map(c => mat(c));
// Bougainvillea: a shrubby tree of thin, twisting woody canes that arch out and droop, small oval leaves, and papery bracts in clusters of three
function bougain(x, z, sc, cols = PINKS, over = 0) {
  const zmin = over ? -99 : 67.7, bark = mat('#6e5a48'), bark2 = mat('#857160'), tips = [], V = (a, b, c) => new THREE.Vector3(a, b, c);
  const tube = (pts, r, m) => { const c = new THREE.CatmullRomCurve3(pts); scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 18, r, 5, false), m)); return c; };
  const nC = 7, H = 7.2 * sc;
  for (let i = 0; i < nC; i++) {                                    // main canes from a tight base, each leaning out a different way
    const a = i / nC * 6.28 + rnd() * .6, out = (1.2 + rnd() * 1.6) * sc, h = H * (.7 + rnd() * .4), bx = x + Math.cos(a) * .15, bz = z + Math.sin(a) * .15;
    const P = [V(bx, 0, bz), V(bx + Math.cos(a) * out * .15 + (rnd() - .5) * .3, h * .3, bz + Math.sin(a) * out * .15), V(bx + Math.cos(a) * out * .45 + (rnd() - .5) * .4, h * .62, bz + Math.sin(a) * out * .45),
      V(bx + Math.cos(a) * out * .85, h * .9, bz + Math.sin(a) * out * .85), V(bx + Math.cos(a) * out * 1.25, h * .78, bz + Math.sin(a) * out * 1.25)];
    for (const p of P) p.z = Math.max(zmin + .2, p.z);
    const c = tube(P, (.045 + rnd() * .03) * sc, i % 2 ? bark : bark2);
    for (let t = .35; t <= 1.001; t += .05) tips.push(c.getPoint(t));
    for (let k = 0; k < 4; k++) {                                   // side branches that arch and droop at the ends
      const t0 = .4 + rnd() * .5, p0 = c.getPoint(t0), b = a + (rnd() - .5) * 2.2, L = (1 + rnd() * 1.6) * sc;
      const Q = [p0, V(p0.x + Math.cos(b) * L * .5, p0.y + .35 * sc, p0.z + Math.sin(b) * L * .5), V(p0.x + Math.cos(b) * L, p0.y - .4 * sc, p0.z + Math.sin(b) * L)];
      for (const q of Q) q.z = Math.max(zmin + .2, q.z);
      const cb = tube(Q, .025 * sc, bark); for (let t = .2; t <= 1.001; t += .1) tips.push(cb.getPoint(t)); } }
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const place = (im, i, p, spread, s) => { dummy.position.set(p.x + (rnd() - .5) * spread, p.y + (rnd() - .5) * spread * .8, Math.max(zmin + .15, p.z + (rnd() - .5) * spread)); dummy.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28); dummy.scale.setScalar(s); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); };
  { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(.11, .1, 0, .3); sh.quadraticCurveTo(-.11, .1, 0, 0);        // small pointed oval leaf, about 3.5 in
    const n = Math.round(2200 * sc), im = new THREE.InstancedMesh(new THREE.ShapeGeometry(sh, 3), new THREE.MeshLambertMaterial({ color: '#fff', side: THREE.DoubleSide }), n);
    for (let i = 0; i < n; i++) { place(im, i, tips[Math.floor(rnd() * tips.length)], 1.1 * sc, (.8 + rnd() * .5) * sc); im.setColorAt(i, col.set(['#3d7a35', '#4c8c3e', '#2f6a30', '#5a9a46'][i % 4])); }
    im.frustumCulled = false; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; scene.add(im); }
  { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(.12, .04, .13, .2, 0, .24); sh.bezierCurveTo(-.13, .2, -.12, .04, 0, 0);   // papery bract (the "flower")
    const g = new THREE.ShapeGeometry(sh, 3), n = Math.round(1500 * sc), im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: '#fff', side: THREE.DoubleSide, emissive: '#200010', emissiveIntensity: .25 }), n);
    const outer = tips.filter(p => p.y > H * .45);
    for (let i = 0; i < n; i += 3) { const p = outer[Math.floor(rnd() * outer.length)], cx = p.x + (rnd() - .5) * 1.2 * sc, cy = p.y + (rnd() - .3) * .9 * sc, cz = p.z + (rnd() - .5) * 1.2 * sc, c = cols[Math.floor(rnd() * cols.length)].color;
      for (let k = 0; k < 3 && i + k < n; k++) { dummy.position.set(cx, cy, Math.max(zmin + .15, cz)); dummy.rotation.set(rnd() * .8 - .4 + 1.2, k * 2.09 + rnd() * .3, 0); dummy.scale.setScalar((.6 + rnd() * .3) * sc); dummy.updateMatrix(); im.setMatrixAt(i + k, dummy.matrix); im.setColorAt(i + k, col.copy(c).offsetHSL(0, 0, (rnd() - .5) * .08)); } }
    im.frustumCulled = false; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; scene.add(im); } }
for (const [x, z, h, l] of [ [6, 69.2, 16.8, .25], [46, 72, 16, .5], [-28, 66, 17, .2]]) palm(x, z, h, l);
for (const [x, z, sc] of [[10, 68.8, 1.4]]) bougain(x, z, sc);
// Small eucalyptus in front of the right-hand neighbor: slim pale trunk, drooping blue-grey leaf clusters
{ const EX = 32, EZ = 69.5, TM = mat('#b9ad98'), EL = [mat('#7f9c8c'), mat('#6d8f7d'), mat('#8aa89a'), mat('#5f8472')];
  for (const [dx, lean, h] of [[0, .08, 12], [.35, -.12, 9.5]]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.1, .2, h, 14), TM); t.position.set(EX + dx, h / 2, EZ); t.rotation.z = lean; scene.add(t); }
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = .4 + rnd() * 2.2, y = 6.5 + rnd() * 6, m = new THREE.Mesh(OI, EL[i % 4]); m.scale.set(.5 + rnd() * .4, 1.1 + rnd() * .8, .4 + rnd() * .3); m.position.set(EX + Math.cos(a) * d, y, EZ + Math.sin(a) * d * .8); m.rotation.set((rnd() - .5) * .6, rnd() * 3, (rnd() - .5) * .8); scene.add(m); } }
bougain(-1.2, 58.5, 1.0, ORANGES, 1);   // red-orange one spilling over the neighbor's side wall, between the palms and the rock garden   // outside the yard wall, between the wall and the street
// Inside the wall: a cluster of skinny palms, then a gravel rock garden with potted plants near the porch
// Front-yard palm cluster: 8 slim trunks touching at the base, each with a gentle S-curve, fanning outward as they climb; saplings with green leaves at the foot
function palmC(x, z, h, ang, bend, sway, seed) {
  const g = new THREE.Group(); g.position.set(x, 0, z); const tt = T.trunk.clone(); tt.needsUpdate = true; tt.repeat.set(1.5, h / 9); const tm = new THREE.MeshLambertMaterial({ map: tt });
  const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx, N = 16, pts = [];
  for (let i = 0; i <= N; i++) { const t = i / N, out = bend * h * .3 * Math.pow(t, 1.8), sw = sway * Math.sin(t * Math.PI * 1.4 + seed) * h * .045 * t; pts.push(new THREE.Vector3(dx * out + px * sw, h * t, dz * out + pz * sw)); }
  for (let i = 0; i < N; i++) { const a = pts[i], b = pts[i + 1], d = b.clone().sub(a), len = d.length(), r0 = .27 - .12 * (i / N), r1 = .27 - .12 * ((i + 1) / N);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len * 1.04, 12), tm); seg.position.copy(a).add(b).multiplyScalar(.5); seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(seg); }
  const top = pts[N]; for (let k = 0; k < 15; k++) { const f = new THREE.Mesh(FROND, FM); f.position.copy(top); f.rotation.y = k * Math.PI * 2 / 15 + rnd() * .3; f.rotation.z = (rnd() * .5 - .1); f.scale.setScalar(.7 + rnd() * .25); g.add(f); }
  scene.add(g); }
const PC = [[6.5, 62], [6.5, 62]];
{ const RK = ['#b7ada0', '#8f877c', '#cfc6b8', '#a39a8c', '#7d766d'].map(c => mat(c));   // ring of smooth river rocks around the palm cluster
  for (const [R, n] of [[2.3, 26], [2.75, 30]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R, r = .22 + rnd() * .14, m = new THREE.Mesh(OI, RK[(i + n) % 5]);
    m.scale.set(r * 1.4, r * .65, r); m.position.set(4.5 + Math.cos(a) * (R + (rnd() - .5) * .15), r * .35, 62 + Math.sin(a) * (R + (rnd() - .5) * .15)); m.rotation.y = a + rnd(); scene.add(m); } }
for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + .2, r = .22; palmC(4.5 + Math.cos(a) * r, 62 + Math.sin(a) * r, 11 + ((k * 5) % 7) * .85, a + (k % 2 ? .35 : -.3), .75 + ((k * 3) % 5) * .13, (k % 2 ? 1 : -1) * (.8 + (k % 3) * .3), k * 1.7); }
{ const SL = new THREE.MeshLambertMaterial({ color: '#6d8f45' }), SF = new THREE.MeshLambertMaterial({ map: T.frond, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, color: '#8fd36a' });
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, d = .7 + rnd() * 1.3, bx = 4.5 + Math.cos(a) * d, bz = 62 + Math.sin(a) * d, th = .5 + rnd() * .35; const g = new THREE.Group(); g.position.set(bx, 0, bz); g.rotation.z = (rnd() - .5) * .3;
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.04, .07, th, 6), SL); st.position.y = th / 2; g.add(st);
    for (let k = 0; k < 9; k++) { const f = new THREE.Mesh(FROND, SF); f.position.y = th; f.rotation.y = k * Math.PI * 2 / 9 + rnd() * .4; f.rotation.z = .35 + rnd() * .35; f.scale.setScalar(.2 + rnd() * .06); g.add(f); }
    scene.add(g); } }
{ const g0 = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 4.6), new THREE.MeshLambertMaterial({ color: '#cfc9b8' })); g0.rotation.x = -Math.PI / 2; g0.position.set(5.4, .03, 55.8); scene.add(g0);
  const RKS = [mat('#b4ae9c'), mat('#9a9484'), mat('#c7c1ae'), mat('#8a8576')];
  { const RV = ['#9a968c', '#b8b2a2', '#cfc8b6', '#7d7a72', '#a9a393', '#d8d2c2', '#8b8579', '#c2b9a4'].map(c => mat(c));   // river rocks packing the whole bed, plus one large boulder
    for (let i = 0; i < 520; i++) { const rr = .07 + rnd() * .09, m = new THREE.Mesh(OI, RV[i % 8]); m.scale.set(rr * (1 + rnd() * .5), rr * (.45 + rnd() * .2), rr * (.8 + rnd() * .4)); m.position.set(1.25 + rnd() * 8.3, rr * .3 + rnd() * .04, 53.55 + rnd() * 4.5); m.rotation.y = rnd() * 3.14; scene.add(m); }
    const bo = new THREE.Mesh(lumpy(2, .16), mat('#8f8a7e')); bo.scale.set(.95, .62, .8); bo.position.set(5.4, .4, 55.6); bo.rotation.y = .6; scene.add(bo); }
  const TC = mat('#b5623c'), TC2 = mat('#d9d3c4'), pot = (x, z, w, h, c, plant) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(w, w * .72, h, 14), c); p.position.set(x, h / 2, z); scene.add(p); const rm = new THREE.Mesh(new THREE.CylinderGeometry(w * 1.06, w * 1.06, .12, 14), c); rm.position.set(x, h, z); scene.add(rm);
    if (plant === 'palm') for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(new THREE.ConeGeometry(.12, 1.6 + rnd() * .5, 4), LEAVES[k % 2]); f.position.set(x + Math.cos(k) * .25, h + .75, z + Math.sin(k) * .25); f.rotation.set(Math.sin(k) * .5, 0, -Math.cos(k) * .5); scene.add(f); }
    else if (plant === 'croton') {   // croton: upright bush of long glossy leaves, variegated red, orange, yellow and deep green
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(.16, .25, 0, .75); sh.quadraticCurveTo(-.16, .25, 0, 0); const lg = new THREE.ShapeGeometry(sh, 4);
      const CC = ['#c0392b', '#e8661f', '#f2b32a', '#2f5a2a', '#8e1f2a', '#d9a21b', '#3b6b2e'].map(c => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
      for (let k = 0; k < 46; k++) { const l = new THREE.Mesh(lg, CC[Math.floor(rnd() * 7)]), a = rnd() * 6.28, yy = h + .1 + rnd() * 1.1; l.position.set(x + Math.cos(a) * .12, yy, z + Math.sin(a) * .12); l.rotation.set(0, -a + Math.PI / 2, 0); l.rotateX(0); l.rotateZ(-(.5 + rnd() * .7)); l.scale.setScalar(.8 + rnd() * .5); scene.add(l); } }
    else if (plant === 'yellow') {   // small leafy mound covered in little yellow flowers
      for (let k = 0; k < 7; k++) { const b = new THREE.Mesh(ICO, LEAVES[k % 2]); b.scale.setScalar(.22 + rnd() * .1); b.position.set(x + (rnd() - .5) * .5, h + .25 + rnd() * .3, z + (rnd() - .5) * .5); scene.add(b); }
      const YF = [mat('#f7d21e'), mat('#ffe14d'), mat('#f2c200')]; for (let k = 0; k < 40; k++) { const a = rnd() * 6.28, d = rnd() * .42, f = new THREE.Mesh(ICO, YF[k % 3]); f.scale.setScalar(.045 + rnd() * .025); f.position.set(x + Math.cos(a) * d, h + .3 + rnd() * .38, z + Math.sin(a) * d); scene.add(f); } }
    else for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(ICO, LEAVES[k % 2]); b.scale.setScalar(.28 + rnd() * .12); b.position.set(x + (rnd() - .5) * .5, h + .35 + rnd() * .4, z + (rnd() - .5) * .5); scene.add(b); } };
  pot(3.2, 54.4, .5, 1.0, TC, 'palm'); pot(6.6, 53.6, .45, .9, TC2, 'croton'); pot(8.6, 55.2, .55, 1.1, TC, 'croton'); pot(4.8, 57.0, .4, .8, TC2, 'yellow'); pot(2, 56.6, .4, .8, TC, 'yellow'); pot(7.4, 57.2, .38, .75, TC, 'palm'); }   // 2 crotons, 2 small yellow flowers, no pink
// Raised front porch (6 in) between the house and the rock garden: driveway-style tile, two grey Adirondack chairs with a matching table
{ const PT = mat('#d9d5cc'), PJ = mat('#a6a299'), GR = mat('#686c71'), GR2 = mat('#7a7f84');
  const PB = mat('#9a7a5c');   // porch: same brown brick pavers as the walkway, and it ends where the grass meets the walkway (x 12.5)
  box(1.0, 12.5, 0, .5, 50.2, 53.2, PB); plane(1.0, 12.5, 50.2, 53.2, .505, T.pavers, true, 2.4); box(.9, 12.5, .44, .5, 53.15, 53.3, PB);
  col(1.0, 12.5, 50.2, 53.2, 0);
  const chair = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, .5, z); g.rotation.y = ry; const P = (w, h, d, m, px, py, pz, rx = 0) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(px, py, pz); me.rotation.x = rx; g.add(me); return me; };
    for (const sx of [-1, 1]) { P(.12, 1.0, .12, GR, sx * 1.0, .5, .75); P(.12, 1.0, .12, GR, sx * 1.0, .5, -.7); }                       // legs
    for (let i = 0; i < 6; i++) P(2.0, .07, .3, i % 2 ? GR : GR2, 0, 1.0 - i * .045 + .02, .75 - i * .3, -.2);                              // sloped seat slats
    for (let i = 0; i < 7; i++) P(.26, 2.5, .06, i % 2 ? GR : GR2, -.9 + i * .3, 2.0 + (3 - Math.abs(i - 3)) * .05, -.95 - i * 0 , -.32);   // fanned back slats
    P(2.4, .09, .12, GR2, 0, 3.12, -1.15, -.32);                                                                                              // top rail
    for (const sx of [-1, 1]) { P(.38, .08, 1.9, GR2, sx * 1.1, 1.75, .0); P(.1, .8, .1, GR, sx * 1.05, 1.35, .85); P(.08, .9, .08, GR, sx * 1.05, 1.3, -.7); }   // wide arms and posts
    scene.add(g); };
  chair(4.6, 51.9, 0); chair(9.4, 51.9, 0); col(3.5, 5.7, 50.8, 53, 0);
  box(6.35, 7.65, 1.55, 1.65, 51.3, 52.6, GR2); box(6.5, 7.5, 1.5, 1.55, 51.4, 52.5, GR); for (const [x, z] of [[6.5, 51.4], [7.35, 51.4], [6.5, 52.4], [7.35, 52.4]]) box(x, x + .1, .5, 1.55, z, z + .1, GR);
}
for (const [x, z, r] of []) { const rk = new THREE.Mesh(ICO, mat('#b5ab98')); rk.scale.set(r, r * .6, r * .8); rk.position.set(x, r * .3, z); scene.add(rk); } // coral rocks
// Back wall (7 ft): painted concrete on the left, cream wooden double gate on the right with black hardware
{ col(-.2, 11.3, -16.5, -15.6, 0); col(19.3, 20.3, -16.5, -15.6, 0);   // the wall is solid except the open gate (x 11.3 to 19.3)
  const WH = 7, CW = plaster(mat('#cfcac0'), 1.1), CAP = mat('#e3dfd6'), GC = boards(mat('#eadfc6')), GD = boards(mat('#d6c9ab')), BLK = mat('#161618');
  box(-.2, .2, 0, WH, -16, 0, CW); box(19.8, 20.2, 0, WH, -16, 0, CW);                                      // side walls
  for (const [x0, x1] of [[-.2, 5.5], [5.5, 11.1]]) { box(x0 + .1, x1 - .1, .25, WH - .2, -16.12, -15.9, GC); box(x0 + .1, x1 - .1, 1.1, 1.4, -16.18, -15.84, GD); box(x0 + .1, x1 - .1, 5.4, 5.7, -16.18, -15.84, GD); box(x0 + .1, x1 - .1, WH - .2, WH, -16.2, -15.8, GD); }   // two cream painted wood panels
  for (const x of [-.1, 5.5, 11.1]) box(x - .22, x + .22, 0, WH + .25, -16.28, -15.72, GC);                                          // posts
  box(-.3, 11.4, WH + .25, WH + .4, -16.35, -15.65, GD);                                                                                    // post cap rail
  box(10.9, 11.3, 0, WH + .3, -16.4, -15.7, GC); box(19.3, 19.8, 0, WH + .3, -16.4, -15.7, GC); box(10.85, 11.35, WH + .3, WH + .45, -16.45, -15.65, GD); box(19.25, 19.85, WH + .3, WH + .45, -16.45, -15.65, GD);   // gate posts
  box(11.3, 19.3, 0, .2, -16.2, -15.8, mat('#9c978d'));                                                      // threshold
  // two gate leaves, swung open outward (toward the lawn) about 83 degrees, hinged on the piers; black strap hinges, pulls and latch
  const W = 3.95, leaf = (hx, flip) => { const g = new THREE.Group(); g.position.set(hx, 0, -16); g.rotation.y = flip ? -1.45 : 1.45; if (flip) g.scale.x = -1;
    const gb = (x0, x1, y0, y1, z0, z1, m) => { const me = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m); me.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(me); return me; };
    gb(.05, W, .2, WH - .3, -.12, .1, GC);
    gb(.05, W, .2, .55, -.16, .14, GD); gb(.05, W, WH - .55, WH - .3, -.16, .14, GD); gb(.05, W, 3.3, 3.6, -.16, .14, GD);   // rails
    gb(.05, .35, .2, WH - .3, -.17, .17, GD); gb(W - .3, W, .2, WH - .3, -.17, .17, GD);                       // stiles
    for (const y of [1.2, 3.45, 5.4]) { gb(.05, 1.9, y, y + .22, -.22, -.17, BLK); const pin = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .32, 10), BLK); pin.position.set(0, y + .11, -.05); g.add(pin); gb(.05, 1.9, y, y + .22, .12, .17, BLK); }   // strap hinges both faces
    gb(W - .45, W - .35, 3.0, 3.9, -.24, -.19, BLK); gb(W - .45, W - .35, 3.0, 3.9, .15, .2, BLK);            // pull bars
    gb(W - .7, W - .3, 3.4, 3.55, -.22, -.17, BLK); gb(W - .12, W - .06, .3, 1.5, -.22, -.17, BLK);           // latch + drop bolt
    scene.add(g); };
  leaf(11.35, false); leaf(19.25, true);
  box(11.3, 19.3, 0, .06, -22, -15.8, mat('#b9b4a8'));                                                         // paved apron through the opening
}
// Back-left corner shed: 4 ft wide x 6 ft deep, touching the house and the side wall, cream plaster, slightly slanted asphalt-shingle roof, wooden door facing the patio
{ const CR = plaster(mat('#efe6d0'), 1.1), X0 = .2, X1 = 4.2, ZB = -6, HF = 7.2, HH = 8.0;
  const side = new THREE.Shape(); side.moveTo(ZB, 0); side.lineTo(0, 0); side.lineTo(0, HH); side.lineTo(ZB, HF); side.closePath();
  const sg = new THREE.ExtrudeGeometry(side, { depth: .3, bevelEnabled: false }); const sm = new THREE.Mesh(sg, CR); sm.rotation.y = -Math.PI / 2; sm.position.set(X1 + .3, 0, 0); scene.add(sm);   // right wall (faces the patio), sloped top
  box(X0, X1 + .3, 0, HF, ZB - .3, ZB, CR);                                                              // back wall
  box(X0, X1 + .3, 0, .25, ZB - .35, 0, mat('#b9b4a8'));                                                 // slab
  const sh = tex(128, 128, (g, w, h) => { g.fillStyle = '#4a4a4c'; g.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) { g.fillStyle = shade('#55565a', (rnd() - .5) * 34); g.fillRect(c * 21 + (r % 2) * 10 - 10, r * 16, 20, 15); } g.fillStyle = 'rgba(0,0,0,.35)'; for (let r = 0; r < 8; r++) g.fillRect(0, r * 16 + 14, w, 2); });
  sh.repeat.set(2, 3); sh.wrapS = sh.wrapT = THREE.RepeatWrapping;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(X1 + .3 - X0 + .5, .18, 6.7), new THREE.MeshLambertMaterial({ map: sh })); roof.position.set((X0 + X1 + .3) / 2 + .1, (HF + HH) / 2 + .09, -3.1); roof.rotation.x = -Math.atan2(HH - HF, 6); scene.add(roof);   // asphalt tile roof, high at the house, low at the back
  box(X0, X1 + .6, HF - .15, HF + .05, ZB - .45, ZB - .3, mat('#a8a49a'));                              // drip edge
  const DW = mat('#8a5a33'), DD = mat('#6e4526'), BLK = mat('#161618'), dz0 = -4.4, dz1 = -1.6, dh = 6.3, fx = X1 + .3;                      // door on the patio face
  box(fx, fx + .06, 0, dh + .2, dz0 - .15, dz1 + .15, mat('#e8dfc8'));
  box(fx + .06, fx + .13, .1, dh, dz0, dz1, DW);
  for (let z = dz0 + .35; z < dz1 - .1; z += .35) box(fx + .13, fx + .15, .1, dh, z - .012, z + .012, DD);
  box(fx + .13, fx + .17, 1.0, 1.25, dz0, dz1, DD); box(fx + .13, fx + .17, dh - 1.25, dh - 1.0, dz0, dz1, DD); box(fx + .13, fx + .17, 3.1, 3.3, dz0, dz1, DD);
  for (const y of [1.1, 3.2, 5.2]) box(fx + .17, fx + .2, y, y + .2, dz0, dz0 + 1.2, BLK);
  box(fx + .17, fx + .22, 3.0, 3.9, dz1 - .35, dz1 - .28, BLK); box(fx + .17, fx + .22, 3.3, 3.45, dz1 - .7, dz1 - .1, BLK);
  col(X0, X1 + .6, ZB - .4, 0, 0); }
box(10.5, 19.5, FL2 + 2.9, FL2 + 3.1, -.45, -.35, M.white); for (let x = 10.7; x < 19.5; x += .6) box(x, x + .05, FL2, FL2 + 2.9, -.45, -.4, M.white); // Juliet balcony rail
box(-.2, .2, 0, 5.5, 50, 66, M.wall); box(19.8, 20.2, 0, 5.5, 50, 66, M.wall);

// exterior walls (both floors)
wall('z', 0, 0, 50, 0, TALL, 0, [{ a: .3, b: 7.3, y0: 0, y1: 7.0, kind: 'open' }]);   // left wall, open at Bedroom 2's recessed book nook
wall('z', 20, 0, 50, 0, TALL, 0);
wall('x', 0, 0, 20, 0, TALL, 0, [
  { a: 5, b: 15, y0: 0, y1: 7, kind: 'win', mull: 6, high: [[5, 10.5, 7, TALL]] },      // downstairs bedroom French doors + sidelights (high: leaves the master doors open above)
  { a: 10.5, b: 19.5, y0: FL2 + .2, y1: FL2 + 7.4, kind: 'win', mull: 4, low: [[15, 19.5, 0, FL2 + .2], [10.5, 15, 7, FL2 + .2]] }, // master French doors (low: keeps the downstairs doors open below) + sidelights
]);
wall('x', 50, 0, 20, 0, TALL, 0, [
  { a: .8, b: 15.2, y0: 0, y1: TALL, kind: 'open' },             // living-room glazing (built below)
  { a: 16.2, b: 16.7, y0: 0, y1: 6.8, kind: 'win', mull: 1 },   // sidelight
  { a: 16.7, b: 19.7, y0: 0, y1: 6.8, kind: 'closed', leaf: true, m: mat('#0e0e10') }, // black 8-panel entry door (swings open)
  { a: 19.7, b: 19.9, y0: 0, y1: 6.8, kind: 'win', mull: 1 },   // sidelight
]);

// Living-room front: lower 4-panel sliding glass door + upper 4-panel glass, floor to ceiling
col(.8, 15.2, 49.7, 50.3, 0);
function glazing(x0, x1, y0, y1, n, z, m = M.white) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, .06), M.glass); g.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); scene.add(g);
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; box(x - .08, x + .08, y0, y1, z - .1, z + .1, m); }
  box(x0, x1, y0, y0 + .15, z - .1, z + .1, m); box(x0, x1, y1 - .15, y1, z - .1, z + .1, m);
}
glazing(.8, 15.2, 0, 7.4, 4, 49.98);        // lower: sliding glass door, 4 panels
glazing(.8, 13.65, 10, 16.8, 4, 49.98);     // upper: 4 glass panels, ending at the foyer wall (the landing window starts there)
box(.8, 13.65, 7.4, 10, 49.8, 50.2, M.wall); box(.8, 13.65, 16.8, TALL, 49.8, 50.2, M.wall); box(13.65, 15.2, 7.4, 7.5, 49.8, 50.2, M.wall);
/* ---------- Rooms (floor + ceiling) ---------- */
const ROOMS = {
  living:  { x0: 0, x1: 16, z0: 35, z1: 50, lvl: 1, ch: TALL, slope: { za: 50, ya: TALL, zb: 35, yb: TALL + 3.4 }, floor: 'tileGray', ceil: 'cedar', beams: 'x', frep: 4, floorRects: [[0, 15.2, 35, 50], [15.2, 16, 35, 36]] },
  stairs:  { x0: 16, x1: 20, z0: 35, z1: 50, lvl: 1, ch: TALL, slope: { za: 50, ya: TALL, zb: 35, yb: TALL + 3.4 }, floor: 'tileGray', ceil: 'cedar', floorRects: [[16, 20, 35, 36]] },
  dining:  { x0: 0, x1: 20, z0: 28.5, z1: 35, lvl: 1, floor: 'tileGray', ceil: 'cedar', beams: 'x', every: 3.4 },
  kitchen: { x0: 0, x1: 20, z0: 21.7, z1: 28.5, lvl: 1, floor: 'tileGray', ceil: 'cedar', beams: 'x', every: 3.4, zb: { xs: [], z0: 21.7, z1: 27.9, duct: [27.9, 29.3] } },
  hall1:   { x0: 9.4, x1: 13, z0: 13.5, z1: 21.7, lvl: 1, floor: 'tileGray', ceil: 'whitePlank' },
  closets: { x0: 13, x1: 20, z0: 13.5, z1: 21.7, lvl: 1, floor: 'tileGray', ceil: 'whitePlank' },
  bath1:   { x0: 0, x1: 9.4, z0: 13.5, z1: 21.7, lvl: 1, floor: 'tileBeige', ceil: 'whitePlank' },
  bed1:    { x0: 0, x1: 20, z0: 0, z1: 13.5, lvl: 1, floor: 'tileGray', ceil: 'whitePlank', beams: 'x' },
  master:  { x0: 8.2, x1: 20, z0: 0, z1: 21.7, lvl: 2, slope: { za: 0, ya: TALL, zb: 21.7, yb: TALL + 4.5 }, floor: 'woodDark', ceil: 'whitePlank', beams: 'x', every: 5.4, frep: 5 },
  closet:  { x0: 0, x1: 8.2, z0: 0, z1: 13, lvl: 2, floor: 'woodDark', ceil: 'whitePlank', frep: 5 },
  mbath:   { x0: 0, x1: 8.2, z0: 13, z1: 21.7, lvl: 2, floor: 'tileBlack', ceil: 'whitePlank', frep: 2 },
  loft:    { x0: 0, x1: 14, z0: 21.7, z1: 35, lvl: 2, floor: 'woodDark', ceil: 'whitePlank', frep: 5 },
  hall2:   { x0: 14, x1: 20, z0: 21.7, z1: 35, lvl: 2, floor: 'woodDark', ceil: 'cedar', frep: 5 },
};
Object.values(ROOMS).forEach(room);
// Sunken entry: one 6-inch step down. Steps up toward the sectional (left, x=14) and toward the stairs (z=46).
const SUNK = { x0: 15.2, x1: 20, z0: 36, z1: 50, d: .6 };   // about 7 inches; runs from the front door back to where the stairs start
skipShell(() => { plane(SUNK.x0, SUNK.x1, SUNK.z0, SUNK.z1, -SUNK.d + .01, T.tileGray, true, 4);
box(SUNK.x0 - .08, SUNK.x0, -SUNK.d, 0, SUNK.z0, SUNK.z1, mat('#d8d2c6')); box(SUNK.x0, 20, -SUNK.d, 0, SUNK.z0 - .08, SUNK.z0, mat('#d8d2c6')); });
box(19.8, 20.2, -SUNK.d, 0, SUNK.z0, 50.2, M.wall); box(SUNK.x0, 20, -SUNK.d, 0, 49.8, 50.2, M.wall);
box(15.4, 19.8, -SUNK.d + .01, -SUNK.d + .035, 39.6, 48.4, mat('#e8e2d2'));
{ const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 8.8), cloth(new THREE.MeshLambertMaterial({ map: T.persian }), 1.3)); rug.rotation.x = -Math.PI / 2; rug.position.set(17.6, -SUNK.d + .04, 44); scene.add(rug); } // blue and white Persian rug
// stair-wall color accent: downstairs bedroom walls are teal
box(.2, .3, 0, H1, 7.3, 13.3, M.teal); box(.2, .3, 7.0, H1, .3, 7.3, M.teal);   // left wall, opened for the recessed book nook box(19.7, 19.8, 0, H1, .2, 13.3, M.teal); box(.3, 19.7, 0, H1, .2, .3, M.teal);

{ const TL = M.teal;   // Bedroom 2 teal paint on the other three inner faces (back, right, front), leaving the French doors and the hall door open
  box(.3, 5, 0, H1, .2, .24, TL); box(15, 19.8, 0, H1, .2, .24, TL); box(5, 15, 7, H1, .2, .24, TL);
  box(19.76, 19.8, 0, H1, .2, 13.3, TL);
  box(.3, 10.1, 0, H1, 13.26, 13.3, TL); box(12.7, 19.8, 0, H1, 13.26, 13.3, TL); box(10.1, 12.7, 6.8, H1, 13.26, 13.3, TL); }

{ const FRM = mat('#2a211b'), PIC = [mat('#d9c7a5'), mat('#9fb8b4'), mat('#c98f78')];   // downstairs hallway: three small framed prints and a light switch on the bath wall
  box(9.6, 9.64, 3.9, 4.2, 18.4, 18.6, M.white); }

/* ---------- Interior walls ---------- */
wall('x', 13.5, 0, 20, 0, H1, 1, [{ a: 10.1, b: 12.7, y0: 0, y1: 6.8, kind: 'open' }]);           // bedroom | bath+hall (door from the hall)
wall('z', 9.4, 13.5, 21.7, 0, H1, 1, [{ a: 15.95, b: 18.1, y0: 0, y1: 6.8, kind: 'open' }]);        // bath | hall: door moved toward the closet corner (door z 15.95 to 18.1, short wall 18.1 to 19.2)
wall('z', 13, 13.5, 23.3, 0, H1, 1);                                                               // hall | closets; this wall comes forward into the kitchen
wall('x', 21.7, 0, 9.4, 0, H1, 1);                                                                // bath | kitchen
wall('x', 21.7, 13, 20, 0, H1, 1);                                                                 // closet face (doors on the kitchen side)
wall('x', 32.1, 16, 20, 0, FL2, 1);                                                                 // under upstairs hall
// loft front wall above the kitchen, with a 4-panel black storefront (beige curtain behind) facing the living room
box(0, 14, H1, FL2 + 3, 34.8, 35.2, M.wall); box(0, 14, 17.6, TALL, 34.8, 35.2, M.wall); box(0, 1, FL2 + 3, 17.6, 34.8, 35.2, M.wall); box(13, 14, FL2 + 3, 17.6, 34.8, 35.2, M.wall);
col(0, 14, 34.8, 35.2, 2);
{ const BK = mat('#141416'), y0 = FL2 + 3, y1 = 17.6;
  const gl = new THREE.Mesh(new THREE.BoxGeometry(12, y1 - y0, .04), new THREE.MeshBasicMaterial({ color: '#dfe9ee', transparent: true, opacity: .25 })); gl.position.set(7, (y0 + y1) / 2, 35.02); scene.add(gl);
  for (let i = 0; i <= 4; i++) { const x = 1 + 3 * i, hw = (i === 0 || i === 4) ? .2 : .16; box(x - hw, x + hw, y0, y1, 34.85, 35.2, BK); }   // 4 tall panels: 5 black uprights
  box(1, 13, y0, y0 + .32, 34.85, 35.2, BK); box(1, 13, y1 - .32, y1, 34.85, 35.2, BK);
  const ct = tex(256, 128, (g, w, h) => { for (let x = 0; x < w; x += 8) { g.fillStyle = shade('#d9c9a8', (x / 8 % 2 ? 9 : -9)); g.fillRect(x, 0, 8, h); } });
  const cu = new THREE.Mesh(new THREE.PlaneGeometry(12, y1 - y0), new THREE.MeshLambertMaterial({ map: ct, side: THREE.DoubleSide })); cu.position.set(7, (y0 + y1) / 2, 34.6); scene.add(cu); }
box(14, 16, H1, FL2, 34.8, 35.2, M.wall);
// stairs: flight 1 (lane A) climbs from the kitchen end toward the front door to a landing above the entry.
// Flight 2 (lane B) turns inward and back toward the hall, then a short bridge along the living room joins the upstairs hall.
const AX0 = 16.9, AX1 = 20, BX0 = 14, BX1 = 16.7, TREAD = mat('#a8703f'), DECK = mat('#a8703f');
const SZ = 36.67, TD = (46 - SZ) / 10;   // stairs start 8 in past the sunken edge
const yA = z => -SUNK.d + (z - SZ) * (7.5 + SUNK.d) / 10 / TD, yB = z => 7.5 + (46 - z) * .625;
function slope(x, z0, z1, y0, y1, w, h, m) { const L = Math.hypot(z1 - z0, y1 - y0) || .01, b = new THREE.Mesh(new THREE.BoxGeometry(w, h, L), m);
  b.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2); b.rotation.x = -Math.atan2(y1 - y0, z1 - z0); scene.add(b); }
function rail(x, z0, z1, y0, y1) { slope(x, z0, z1, y0 + 3, y1 + 3, .22, .18, M.wood); slope(x, z0, z1, y0 + 2.85, y1 + 2.85, .12, .08, mat('#a8703f')); slope(x, z0, z1, y0 + .3, y1 + .3, .1, .1, M.black); const n = Math.max(2, Math.round(Math.abs(z1 - z0) / .45));
  for (let i = 0; i <= n; i++) { const t = i / n, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t; box(x - .04, x + .04, y + .1, y + 3, z - .04, z + .04, M.black); } }
const RA = (7.5 + SUNK.d) / 10;
skipShell(() => {
for (let i = 0; i < 10; i++) box(AX0, AX1, -SUNK.d + (i + 1) * RA - .15, -SUNK.d + (i + 1) * RA, SZ + i * TD, SZ + (i + 1) * TD, TREAD);
for (let j = 0; j < 4; j++) box(BX0, BX1, 7.5 + (j + 1) * .625 - .15, 7.5 + (j + 1) * .625, 45 - j, 46 - j, TREAD);
for (let i = 0; i < 10; i++) box(AX0, AX1, -SUNK.d + i * RA, -SUNK.d + (i + 1) * RA - .15, SZ + i * TD, SZ + i * TD + .08, M.white);                       // flight 1 white risers
for (let j = 0; j < 4; j++) box(BX0, BX1, 7.5 + j * .625, 7.5 + (j + 1) * .625 - .15, 45.92 - j, 46 - j, M.white); // flight 2 white risers
box(BX0, 20, 7.1, 7.35, 46, 50, M.white); box(BX0, 20, 7.35, 7.5, 46, 50, TREAD); });   // landing deck, above the entry
// Entry foyer side wall: on the left as you walk in, floor to ceiling, from the front wall back to where the landing ends, parallel to the sofa
for (const [za, zb, top] of [[46, 47.2, TALL + .7], [47.2, 48.5, TALL + .35], [48.5, 49.8, TALL + .1]]) box(13.65, 13.9, 0, top, za, zb, M.wall); col(13.65, 13.9, 46, 49.8, 3);   // pulled in to x 13.9 so it no longer blocks the landing (landing starts at x 14); steps follow the pitched ceiling
skipShell(() => { box(BX0, BX1, 9.2, 9.9, 35, 43, M.white); box(BX0, BX1, 9.9, 10, 35, 43, DECK); });                 // bridge to the upstairs hall
for (const x of [AX0 + .05, AX1 - .05]) slope(x, SZ, 46, -SUNK.d - .1, 7.4, .12, .9, M.white);          // flight 1 stringers
for (const x of [BX0 + .05, BX1 - .05]) slope(x, 42, 46, 9.9, 7.4, .12, .9, M.white);          // flight 2 stringers
rail(16.8, 38, 46, yA(38), yA(46)); rail(16.8, 42, 46, 10, 7.5);                                  // divider between the two flights
rail(14, 42, 46, 10, 7.5); rail(14, 46, 50, 7.5, 7.5); rail(14, 35, 42, 10, 10);                  // open side toward the living room
{ const NS = mat('#8f5a2e');   // tread nosing lips, newel posts, wall sconce + landing light
  for (let i = 0; i < 10; i++) box(AX0, AX1, -SUNK.d + (i + 1) * RA - .17, -SUNK.d + (i + 1) * RA, SZ + i * TD - .1, SZ + i * TD, NS);
  for (let j = 0; j < 4; j++) box(BX0, BX1, 7.5 + (j + 1) * .625 - .17, 7.5 + (j + 1) * .625, 46 - j, 46.1 - j, NS);
  for (const [x, z, y] of [[16.8, 38, yA(38)], [16.8, 46, yA(46)], [14, 42, 10], [14, 46, 7.5], [14, 50, 7.5], [16.8, 42, 10], [16.8, 35, 10], [14, 35, 10]]) { box(x - .13, x + .13, y, y + 3.4, z - .13, z + .13, M.wood); box(x - .17, x + .17, y + 3.4, y + 3.5, z - .17, z + .17, mat('#8f5a2e')); }
  box(14.2, 14.32, FL2 + 5.9, FL2 + 6.55, 32.8, 33.3, M.black); box(14.32, 14.5, FL2 + 5.95, FL2 + 6.4, 32.8, 33.3, M.black); box(14.32, 14.46, FL2 + 4.7, FL2 + 6.0, 33.0, 33.18, mat('#f1efe4', { emissive: '#ffe2a0', emissiveIntensity: .7, transparent: true, opacity: .92 }));   // black backplate with a hanging frosted glass bar (photo 11)
  const pl = new THREE.PointLight('#ffe9c0', .5, 14); pl.position.set(15, FL2 + 5.7, 33); scene.add(pl); }
rail(16.8, 35, 42, 10, 10);
slope(19.78, SZ, 46, -SUNK.d + .3, 7.8, .05, .55, mat('#f4f1ea')); slope(14.9, 42, 46, 10.2, 7.7, .05, .5, mat('#f4f1ea'));   // white skirt boards along the stair walls                                                                       // bridge edge over flight 1
slope(18.4, 35.2, 35.2, 13, 13, 3.1, .18, M.wood); for (let x = 16.9; x <= 20; x += .45) box(x - .04, x + .04, FL2 + .1, FL2 + 3, 35.16, 35.24, M.black); // hall-end rail
// upstairs
wall('z', 8.2, 0, 21.7, FL2, TALL, 2, [{ a: 4, b: 6.7, y0: FL2, y1: FL2 + 6.8, kind: 'open' }, { a: 15.5, b: 18.2, y0: FL2, y1: FL2 + 6.8, kind: 'open' }]); // master | closet,bath
wall('x', 13, 0, 8.2, FL2, TALL, 2);   // closet | bath (solid: the bath opens into the master bedroom)
wall('x', 21.7, 0, 20, FL2, TALL, 2, [{ a: 15, b: 17.7, y0: FL2, y1: FL2 + 6.8, kind: 'open' }, { a: 2.8, b: 5.4, y0: FL2, y1: FL2 + 6.8, kind: 'closed', m: mat('#f6f4ee') }]); // master | loft+hall, plus the white door between the locked loft and the master bath
wall('z', 14, 21.7, 35, FL2, TALL, 2, [{ a: 26.8, b: 29.5, y0: FL2, y1: FL2 + 6.8, kind: 'closed', m: mat('#f6f4ee') }]); // locked loft door
// loft door hardware + lock plate
{ const Y = FL2, FX = 14.2, TR = mat('#f6f4ee'), KB = mat('#141416');   // hall side of the loft door: white-framed double door with frosted glass and black knobs
  box(FX, FX + .08, Y, Y + 6.95, 26.62, 26.82, TR); box(FX, FX + .08, Y, Y + 6.95, 29.48, 29.68, TR); box(FX, FX + .08, Y + 6.8, Y + 7.0, 26.62, 29.68, TR);
  const FG = new THREE.MeshLambertMaterial({ color: '#cdd3d1', emissive: '#aeb7b6', emissiveIntensity: .2, transparent: true, opacity: .95 });   // frosted white glass
  for (const [z0, z1] of [[26.82, 28.15], [28.15, 29.48]]) {   // two leaves: white stiles and rails with a frosted pane inside
    box(FX, FX + .06, Y, Y + 6.8, z0, z0 + .14, TR); box(FX, FX + .06, Y, Y + 6.8, z1 - .14, z1, TR);
    box(FX, FX + .06, Y, Y + .5, z0, z1, TR); box(FX, FX + .06, Y + 6.3, Y + 6.8, z0, z1, TR);
    box(FX, FX + .03, Y + .5, Y + 6.3, z0 + .14, z1 - .14, FG); box(FX, FX + .08, Y + 3.3, Y + 3.42, z0 + .14, z1 - .14, TR); }   // mid rail
  for (const z of [27.93, 28.37]) { const kn = new THREE.Mesh(new THREE.SphereGeometry(.12, 14, 10), KB); kn.position.set(FX + .16, Y + 3.2, z); scene.add(kn); box(FX, FX + .05, Y + 3.0, Y + 3.4, z - .09, z + .09, KB); }
}
box(13.55, 13.7, FL2 + 3, FL2 + 3.25, 27.2, 27.55, M.steel); box(13.5, 13.62, FL2 + 4.2, FL2 + 4.6, 27.2, 27.6, mat('#c0392b'));

/* ---------- Furniture (simple shapes from the photos) ---------- */
// Batch: sheer curtain panels at both ends of the living-room glass, LED strip under the kitchen uppers, grey runner in the downstairs hall, coir welcome mat at the front door
{ const SH = cloth(new THREE.MeshLambertMaterial({ color: '#f3f1ea', transparent: true, opacity: .8 }), 1.4);
  // (the two tall sheer curtains on the living-room glass were removed on request)
  const ls = new THREE.Mesh(new THREE.BoxGeometry(.06, .04, 3.9), new THREE.MeshBasicMaterial({ color: '#fff3c8' })); ls.position.set(19.3, 4.86, 26.75); scene.add(ls);
  box(16.8, 19.6, .028, .06, 50.2, 51.6, mat('#9b7c4e')); for (let z = 50.3; z < 51.6; z += .3) box(16.8, 19.6, .06, .065, z, z + .05, mat('#7a5e36')); }
const DOOR_I0 = scene.children.length - 20;   // door slab was added by the wall() call above
// Front door, outside face (photo 17): green wreath with cream blooms, brass lever and deadbolt, lit doorbell, black house-number plaque on the white pier
{ const BR = mat('#c9a24a'), WX = 18.2, WY = 5.2, WZ = 50.24, R0 = .45;
  const wr = new THREE.Mesh(new THREE.TorusGeometry(R0, .06, 8, 36), mat('#4a3a24')); wr.position.set(WX, WY, WZ); scene.add(wr);               // twig base ring
  const LG = [mat('#2f6a36'), mat('#3f7d3a'), mat('#4f9140'), mat('#245a30')], BERRY = mat('#b8322c'), BLOOM = mat('#f4ead2'), BLOOM2 = mat('#e9d6b0');
  for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2 + (rnd() - .5) * .08, rr = R0 + (rnd() - .5) * .14, lf = new THREE.Mesh(OI, LG[i % 4]);       // leaf sprigs fanned around the ring
    lf.scale.set(.05 + rnd() * .03, .13 + rnd() * .05, .03); lf.position.set(WX + Math.cos(a) * rr, WY + Math.sin(a) * rr, WZ + .03 + rnd() * .08); lf.rotation.set(0, (rnd() - .5) * .6, a + Math.PI / 2 + (i % 2 ? .6 : -.6) + (rnd() - .5) * .5); scene.add(lf); }
  for (let i = 0; i < 30; i++) { const a = rnd() * Math.PI * 2, rr = R0 + (rnd() - .5) * .1, lf = new THREE.Mesh(OI, LG[(i + 1) % 4]); lf.scale.set(.05, .12, .03); lf.position.set(WX + Math.cos(a) * rr, WY + Math.sin(a) * rr, WZ + .1 + rnd() * .04); lf.rotation.set(0, 0, a + (rnd() - .5) * 1.8); scene.add(lf); }
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + .2, bx = WX + Math.cos(a) * R0, by = WY + Math.sin(a) * R0;                                              // cream blooms with a petal ring and a gold center
    for (let q = 0; q < 7; q++) { const pa = q / 7 * Math.PI * 2, pt = new THREE.Mesh(OI, k % 2 ? BLOOM : BLOOM2); pt.scale.set(.045, .06, .025); pt.position.set(bx + Math.cos(pa) * .06, by + Math.sin(pa) * .06, WZ + .16); pt.rotation.z = pa - Math.PI / 2; scene.add(pt); }
    const ct = new THREE.Mesh(OI, BR); ct.scale.setScalar(.03); ct.position.set(bx, by, WZ + .18); scene.add(ct); }
  for (let i = 0; i < 14; i++) { const a = rnd() * Math.PI * 2, bb = new THREE.Mesh(OI, BERRY); bb.scale.setScalar(.025 + rnd() * .01); bb.position.set(WX + Math.cos(a) * (R0 + (rnd() - .5) * .12), WY + Math.sin(a) * (R0 + (rnd() - .5) * .12), WZ + .14); scene.add(bb); }
  box(19.3, 19.55, 3.2, 3.32, 50.2, 50.42, BR); box(19.42, 19.48, 3.0, 3.6, 50.2, 50.3, BR); box(19.15, 19.35, 3.9, 4.2, 50.2, 50.3, BR);
  box(16.35, 16.5, 3.7, 4.0, 50.2, 50.27, mat('#f4f1e8')); box(16.39, 16.46, 3.78, 3.92, 50.27, 50.29, new THREE.MeshBasicMaterial({ color: '#ffd98a' }));
  box(15.4, 16.0, 5.3, 5.7, 50.9, 50.96, mat('#17171a')); for (let k = 0; k < 5; k++) box(15.45 + k * .11, 15.5 + k * .11, 5.4, 5.6, 50.96, 50.98, BR); }
// Entry door, outside face: black with 8 raised square panels (2 across, 4 down)
{ const OP = mat('#2a2a30'); for (let c = 0; c < 2; c++) for (let r = 0; r < 4; r++) box(16.95 + c * 1.3, 18.1 + c * 1.3, .5 + r * 1.55, 1.8 + r * 1.55, 50.2, 50.27, OP); }
// Entry door, inside face: 8 raised panels, brass lever + deadbolt, white casing
{ const DP = mat('#17171a'), BR = mat('#c9a24a');
  for (let c = 0; c < 2; c++) for (let r = 0; r < 4; r++) box(16.95 + c * 1.3, 18.1 + c * 1.3, .5 + r * 1.55, 1.8 + r * 1.55, 49.9, 49.96, DP);
  box(19.3, 19.55, 3.2, 3.32, 49.75, 49.94, BR); box(19.42, 19.48, 3.0, 3.6, 49.85, 49.94, BR); box(19.15, 19.35, 3.9, 4.2, 49.82, 49.94, BR);
  box(16.6, 16.7, 0, 6.9, 49.7, 49.82, M.white); box(19.7, 19.8, 0, 6.9, 49.7, 49.82, M.white); box(16.6, 19.8, 6.8, 6.9, 49.7, 49.82, M.white); }
// Make the entry door swing: gather the slab, panels, wreath and hardware into a group hinged at x 16.7
const doorPivot = new THREE.Group(); doorPivot.position.set(16.7, 0, 50); scene.add(doorPivot);
for (const m of scene.children.slice(0).filter(m => m.isMesh && m.material !== M.white && m.position.x > 16.72 && m.position.x < 19.69 && m.position.z > 49.5 && m.position.z < 50.6 && m.position.y < 6.9 && m.position.y > .2 && !(m.geometry.parameters && m.geometry.parameters.width > 4))) doorPivot.attach(m);
const DOORCOL = { x0: 16.7, x1: 19.7, z0: 49.8, z1: 50.2, y0: -1, y1: 99 }; COL.push(DOORCOL);
let doorAng = 0, doorTarget = 0, fly = null;
{ const CW = mat('#4a2e20'); box(7.88, 8.12, 8.15, 9.45, 49.7, 49.78, CW); box(7.66, 8.34, 8.95, 9.17, 49.7, 49.78, CW); box(7.4, 8.6, 9.58, 9.66, 49.72, 49.78, mat('#c9a14a')); }   // wooden cross and small plaque on the beam over the back windows (photos 5, 6)
// Living room details (from the reference photos): blinds on both window tiers, baseboards, 8-panel door, ceiling fan
// (upper-window blinds removed on request)
box(.9, 15.1, 6.3, 7.4, 49.82, 49.88, mat('#f2efe6')); box(.9, 15.1, 6.2, 6.3, 49.82, 49.9, mat('#d9d4c6'));   // lower roller shade, pulled down a little
box(.2, .3, 0, .5, 35, 50, M.white); box(.2, 16.9, 0, .5, 49.7, 49.8, M.white);
const fans = [];
{ const fi0 = scene.children.length; const g = new THREE.Group(); g.position.set(8, TALL - 3.6, 42); box(7.96, 8.04, TALL - 3.6, TALL, 41.96, 42.04, M.steel);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .4, 16), M.steel); g.add(hub);
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.3, .05, .36), mat('#2b211c')); const a = i * Math.PI * 2 / 7; b.position.set(Math.cos(a) * 1.55, 0, Math.sin(a) * 1.55); b.rotation.set(.06, -a, 0); g.add(b); }   // 7 dark blades on a brushed nickel hub (photos 5, 10)
  { const dr = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .3, 24), new THREE.MeshLambertMaterial({ color: '#f4f1ea', emissive: '#fff2cf', emissiveIntensity: .35 })); dr.position.y = -.35; g.add(dr); const cp = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .1, 18), M.steel); cp.position.y = -.1; g.add(cp); }   // light drum under the hub (photo 1)
  scene.add(g); fans.push(g); for (let k = fi0; k < scene.children.length; k++) scene.children[k].position.y += 3.4 * 8 / 15; }   // rides up with the pitched ceiling
// Living room
// TV stand / bookshelf (from the listing photo): stained wood base with a drawer bank at each end and shaker doors in the middle,
// open bookshelves on both sides of a center TV opening, TV + soundbar.
{ const wt = planks('#6a4629', 16, 10, '#46301a', 3); wt.rotation = Math.PI / 2; wt.center.set(.5, .5);
  const WD = new THREE.MeshLambertMaterial({ map: wt }), WDK = mat('#45301b'), WIN = mat('#563a22'), PULL = mat('#2b2620');
  const z0 = 37.6, z1 = 46.1, za = z0 + 1.8, zb = z1 - 1.8, zc = (za + zb) / 2, XF = 1.9;                       // length along z, front faces +x
  box(.2, 1.95, 0, .25, z0 + .05, z1 - .05, WDK);                                    // plinth
  box(.2, XF, .25, 3, z0, z1, WD);                                                    // base carcass
  box(.2, 2.08, 3, 3.12, z0 - .06, z1 + .06, WDK);                                    // top slab with overhang
  for (const [a, b] of [[z0, za], [zb, z1]]) for (let k = 0; k < 3; k++) {            // two drawer banks, 3 drawers each
    const y0 = .3 + k * .91, y1 = y0 + .87;
    box(XF, XF + .05, y0, y1, a + .04, b - .04, WD); box(XF + .05, XF + .07, y0 + .12, y1 - .12, a + .16, b - .16, WIN);
    box(XF + .07, XF + .15, (y0 + y1) / 2 - .04, (y0 + y1) / 2 + .04, (a + b) / 2 - .32, (a + b) / 2 + .32, PULL); }
  for (let q = 0; q < 4; q++) { const a = za + q * (zb - za) / 4, b = a + (zb - za) / 4;                  // center: four shaker doors
    box(XF, XF + .05, .3, 2.95, a + .04, b - .04, WD); box(XF + .05, XF + .07, .55, 2.7, a + .22, b - .22, WIN);
    const kz = q % 2 ? a + .2 : b - .2; box(XF + .07, XF + .15, 1.5, 1.62, kz - .05, kz + .05, PULL); }
  // hutch
  box(.2, .35, 3.12, 6.4, z0, z1, WDK);                                               // back panel
  box(.2, 1.3, 3.12, 6.4, z0, z0 + .1, WD); box(.2, 1.3, 3.12, 6.4, z1 - .1, z1, WD);  // sides
  box(.2, 1.3, 3.12, 6.4, za - .05, za + .05, WD); box(.2, 1.3, 3.12, 6.4, zb - .05, zb + .05, WD); // dividers
  box(.2, 1.4, 6.4, 6.55, z0 - .05, z1 + .05, WDK);                                   // crown
  for (const [a, b] of [[z0 + .1, za - .05], [zb + .05, z1 - .1]]) for (const y of [4.2, 5.3]) box(.2, 1.3, y, y + .08, a, b, WD); // side shelves
  box(.2, 1.3, 5.85, 5.95, za + .05, zb - .05, WD);                                   // shelf above the TV
  box(.42, .56, 3.55, 5.8, zc - 2.0, zc + 2.0, mat('#0c0c0e'));                              // TV
  box(.6, 1.25, 3.12, 3.5, zc - 1.8, zc + 1.8, mat('#26262a'));                              // soundbar
  const cols = ['#7b4b3a', '#4d5d6e', '#b9a37a', '#5f6f5f', '#cfc8b8', '#6e5d73', '#3a4146', '#9a7a58'];
  for (const [a, b] of [[z0 + .1, za - .05], [zb + .05, z1 - .1]]) for (const yb of [3.12, 4.28, 5.38]) {
    let z = a + .08; while (z < b - .25) { const w = .12 + rnd() * .1, h = .62 + rnd() * .3; if (rnd() < .38) { z += .25; continue; }
      box(.45, 1.1, yb, yb + h, z, z + w, mat(cols[Math.floor(rnd() * cols.length)])); z += w + .01; } }
  box(.5, 1.05, 5.46, 5.56, z0 + .2, z0 + 1.1, mat('#d9d4c7')); box(.55, 1.0, 5.56, 5.9, z0 + .3, z0 + .95, mat('#8a8f93')); // stacked books + a box on a shelf
  col(.2, 2.08, z0 - .06, z1 + .06, 1);
}
// Grey sectional (L): half A parallel to the stairs (back ~4 in from the sunken step), half B along the front sliding glass doors
{ const G = fab('#85837e'), GD = fab('#6f6d69'), OCH = fab('#c9a24a'), STR = fab('#cdc2a2');
  const X1 = 14.85, XA = X1 - 3.2, XB = X1 - 3.2 - 5;                                                              // back x, seat front x of half A, left end of half B
  box(XA, X1, 0, 1.0, 40.4, 49.7, GD); box(XB, XA, 0, 1.0, 46.4, 49.7, GD);                              // base
  for (const [a, b] of [[40.5, 42.5], [42.5, 44.5], [44.5, 46.5]]) box(XA, X1 - .7, 1.0, 1.5, a + .02, b - .02, G); // seat cushions, half A
  box(XA, X1 - .7, 1.0, 1.5, 46.52, 48.98, G);                                                          // corner cushion
  const n = 2, cw = (XA - XB) / n; for (let k = 0; k < n; k++) box(XB + k * cw + .02, XB + (k + 1) * cw - .02, 1.0, 1.5, 46.52, 48.98, G);
  box(X1 - .7, X1, 1.0, 3.0, 40.5, 49.7, GD); box(XB, X1 - .7, 1.0, 3.0, 49.0, 49.7, GD);                // backs (L)
  for (const [a, b] of [[40.5, 42.5], [42.5, 44.5], [44.5, 46.5], [46.5, 49.0]]) box(X1 - 1.05, X1 - .7, 1.5, 2.85, a + .03, b - .03, G);
  for (let k = 0; k < n; k++) box(XB + k * cw + .03, XB + (k + 1) * cw - .03, 1.5, 2.85, 48.65, 49.0, G);
  { const prism = (pts, y0, y1, m) => { const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))); const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, y1, 0); const me = new THREE.Mesh(g, m); scene.add(me); return me; };
    // Kevin Charles 7-seat cuddler sectional. Front-yard end (half B): a square 90 degree end with a full armrest.
    box(XB - .55, XB, 0, 1.0, 46.4, 49.7, GD); box(XB - .55, XB, 1.0, 2.4, 46.4, 49.7, G); box(XB - .5, XB - .05, 2.4, 2.45, 46.45, 49.65, G);
    // Kitchen/dining end (half A): a large cuddler, wider and longer than a normal seat, its end cut at an acute angle toward the room
    const CP = [[X1, 37.3], [X1, 40.45], [XA, 40.45], [XA - 1.5, 38.5]];
    prism(CP, 0, 1.0, GD); prism([[X1 - .7, 37.5], [X1 - .7, 40.5], [XA, 40.5], [XA - 1.3, 38.65]], 1.0, 1.5, G);
    box(X1 - .7, X1, 1.0, 3.0, 37.3, 40.5, GD); box(X1 - 1.05, X1 - .7, 1.5, 2.85, 37.45, 40.45, G);                                    // back and back cushion
    prism([[XA - 1.5, 38.5], [X1, 37.3], [X1, 37.62], [XA - 1.2, 38.72]], 1.0, 2.2, G); }                                                // low rolled arm along the angled edge
  pillowMesh(.7, 1.0, 1.15, OCH, X1 - 1.15, 2.0, 48.2, 0, 0, -.25); pillowMesh(.7, .95, 1.1, STR, X1 - 1.15, 2.0, 44.1, 0, 0, -.25); pillowMesh(.7, .95, 1.0, OCH, XB + .6, 2.0, 48.0, 0, .3, .0);
  col(XA, X1, 40.4, 49.7, 3); col(XA - 1.5, X1, 37.3, 40.5, 3); col(XB - .55, X1, 46.4, 49.7, 3);
}
// Dark wood side table with a blue-and-white ceramic lamp, at the end of the sectional (stairs side)
{ const ST = mat('#3a2518'), sx = 13.3, sz = 36.55, w = 1.4;
  box(sx - w / 2, sx + w / 2, 2.05, 2.18, sz - w / 2, sz + w / 2, ST);                                                    // top
  box(sx - w / 2 + .1, sx + w / 2 - .1, .8, .88, sz - w / 2 + .1, sz + w / 2 - .1, ST);                                   // lower shelf
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(sx + dx * (w / 2 - .1) - .06, sx + dx * (w / 2 - .1) + .06, 0, 2.05, sz + dz * (w / 2 - .1) - .06, sz + dz * (w / 2 - .1) + .06, ST);
  const vb = new THREE.Mesh(new THREE.CylinderGeometry(.32, .26, .9, 16), new THREE.MeshLambertMaterial({ color: '#f4f2ec' })); vb.position.set(sx, 2.63, sz); scene.add(vb);                     // ceramic base
  const bd = new THREE.Mesh(new THREE.CylinderGeometry(.325, .325, .12, 16, 1, true), new THREE.MeshLambertMaterial({ color: '#2f5aa0' })); bd.position.set(sx, 2.55, sz); scene.add(bd);
  const bd2 = bd.clone(); bd2.position.y = 2.85; scene.add(bd2);
  const nk = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .5, 8), new THREE.MeshLambertMaterial({ color: '#b8943f' })); nk.position.set(sx, 3.3, sz); scene.add(nk);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(.42, .55, .6, 20, 1, true), new THREE.MeshLambertMaterial({ color: '#f3ead2', emissive: '#e8d9b0', emissiveIntensity: .5, side: THREE.DoubleSide })); sh.position.set(sx, 3.7, sz); scene.add(sh); lampReg(sh);
  box(sx - .55, sx - .15, 2.18, 2.3, sz + .3, sz + .6, mat('#8a6a44')); box(sx + .2, sx + .55, 2.18, 2.5, sz - .6, sz - .25, mat('#a63d3d'));        // small tray and a book
  col(sx - w / 2, sx + w / 2, sz - w / 2, sz + w / 2, 3); }
// Dark wood coffee table with a lower storage shelf, middle of the room
{ const CW = mat('#3b2619'), cx = 6.6, cz = 43.4, w = 2.0, d = 3.6;
  box(cx - w / 2, cx + w / 2, 1.3, 1.45, cz - d / 2, cz + d / 2, CW);                                    // top
  box(cx - w / 2 + .1, cx + w / 2 - .1, .5, .58, cz - d / 2 + .1, cz + d / 2 - .1, CW);                  // storage shelf
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(cx + sx * (w / 2 - .15) - .08, cx + sx * (w / 2 - .15) + .08, 0, 1.3, cz + sz * (d / 2 - .15) - .08, cz + sz * (d / 2 - .15) + .08, CW);
  box(cx - .3, cx + .3, .58, .78, cz - .6, cz + .6, mat('#a68a5b')); col(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, 1); }
// Large light-blue Persian area rug: touches both sectional arms, stops short of the TV stand
{ const rug = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 12.3), cloth(new THREE.MeshLambertMaterial({ map: T.persianLight }), 1.3)); rug.rotation.x = -Math.PI / 2; rug.rotation.z = Math.PI / 2; rug.position.set(8.65, .05, 44.85); scene.add(rug); } 

{ const LB = mat('#b8943f'), LBASE = mat('#efece4'), LS = new THREE.MeshLambertMaterial({ color: '#f3ead2', emissive: '#e8d9b0', emissiveIntensity: .45 }); // floor lamp at the end of the couch, beside the TV stand
  const lx = 1.35, lz = 47.3;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.5, .55, .12, 24), LBASE); base.position.set(lx, .05, lz); scene.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 4.7, 10), LB); pole.position.set(lx, 2.45, lz); scene.add(pole);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.72, .72, .95, 28, 1, true), new THREE.MeshLambertMaterial({ color: '#f3ead2', emissive: '#e8d9b0', emissiveIntensity: .5, side: THREE.DoubleSide })); shade.position.set(lx, 5.6, lz); scene.add(shade); lampReg(shade);
  col(lx - .5, lx + .5, lz - .5, lz + .5, 1); }
// Dining: table runs along z, near the left wall; fish painting on the left wall centered on it; buffet behind it against the bath wall
{ const TZ = 28.8, TX = 4.6, TL = 5.6, TW = 3.1, CH = mat('#eee9dd'), CS = mat('#7a5a3c');
  const TOP = mat('#3a2418'), LEG = mat('#f1ead9'), CWH = mat('#f4f0e4'), SEAT = mat('#3c2a22');
  // table: dark wood top, cream turned legs, apron; striped runner, pumpkin
  box(TX - TW / 2, TX + TW / 2, 2.45, 2.62, TZ - TL / 2, TZ + TL / 2, TOP);
  box(TX - TW / 2 + .2, TX + TW / 2 - .2, 2.0, 2.45, TZ - TL / 2 + .2, TZ + TL / 2 - .2, TOP);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const lx = TX + sx * (TW / 2 - .3), lz = TZ + sz * (TL / 2 - .3);
    const lg = new THREE.Mesh(new THREE.CylinderGeometry(.17, .22, 2.0, 12), new THREE.MeshLambertMaterial({ color: '#f1ead9' })); lg.position.set(lx, 1.0, lz); scene.add(lg);
    const bl = new THREE.Mesh(new THREE.SphereGeometry(.27, 12, 8), new THREE.MeshLambertMaterial({ color: '#f1ead9' })); bl.position.set(lx, 1.3, lz); bl.scale.y = .7; scene.add(bl);
    for (const [yy, rr] of [[.18, .25], [1.75, .2]]) { const cl = new THREE.Mesh(new THREE.TorusGeometry(rr, .05, 6, 14), new THREE.MeshLambertMaterial({ color: '#e6dcc4' })); cl.rotation.x = Math.PI / 2; cl.position.set(lx, yy, lz); scene.add(cl); }   // turned-leg rings
    const ft = new THREE.Mesh(new THREE.CylinderGeometry(.26, .3, .12, 12), new THREE.MeshLambertMaterial({ color: '#f1ead9' })); ft.position.set(lx, .06, lz); scene.add(ft); }
  col(TX - TW / 2, TX + TW / 2, TZ - TL / 2, TZ + TL / 2, 1);
  { const rt = tex(64, 256, (g, w, h) => { g.fillStyle = '#e8dcc3'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { g.fillStyle = y % 64 ? '#a1583e' : '#2f4a5c'; g.fillRect(0, y, w, 12); } });
    const run = new THREE.Mesh(new THREE.PlaneGeometry(.9, TL - .4), new THREE.MeshLambertMaterial({ map: rt })); run.rotation.x = -Math.PI / 2; run.position.set(TX, 2.64, TZ); scene.add(run);
    const pk = new THREE.Mesh(new THREE.SphereGeometry(.28, 14, 10), new THREE.MeshLambertMaterial({ color: '#e8873a' })); pk.scale.y = .75; pk.position.set(TX, 2.85, TZ - .6); scene.add(pk); }
  // 6 white ladder-back chairs with dark seat cushions: two on each long side, one at each end
  { const chair = (cx, cz, bx, bz) => {   // (bx, bz): unit vector from the seat toward its back
      const B = (a0, a1, y0, y1, c0, c1, m) => bx ? box(cx + a0, cx + a1, y0, y1, cz + c0, cz + c1, m) : box(cx + c0, cx + c1, y0, y1, cz + a0, cz + a1, m);
      const o = (bx || bz) * .62;
      for (const [dx, dz] of [[-.55, -.55], [.55, -.55], [-.55, .55], [.55, .55]]) box(cx + dx - .06, cx + dx + .06, 0, 1.5, cz + dz - .06, cz + dz + .06, CWH);
      box(cx - .62, cx + .62, 1.5, 1.62, cz - .62, cz + .62, CWH); box(cx - .55, cx + .55, 1.62, 1.78, cz - .55, cz + .55, SEAT);
      for (const dc of [-.55, .55]) B(o - .06, o + .06, 1.6, 3.4, dc - .06, dc + .06, CWH);   // back posts
      for (const y of [2.3, 2.75, 3.15]) B(o - .04, o + .04, y, y + .13, -.55, .55, CWH);     // ladder slats
      B(o - .06, o + .06, 3.3, 3.45, -.62, .62, CWH); };
    for (const z of [TZ - .9, TZ + .9]) for (const sx of [-1, 1]) chair(TX + sx * (TW / 2 + .75), z, sx, 0);
    for (const sz of [-1, 1]) chair(TX, TZ + sz * (TL / 2 + .75), 0, sz); }
  // buffet: dark wood, drawers over two doors, turned legs, decor on top
  { const BD = mat('#33201a'), BDL = mat('#4a2f24'), bx = 4.7, bz = 22.7;
    box(bx - 2.3, bx + 2.3, 1.1, 2.8, bz - .8, bz + .8, BD); box(bx - 2.4, bx + 2.4, 2.8, 2.95, bz - .85, bz + .85, BDL);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(bx + sx * 2.1 - .1, bx + sx * 2.1 + .1, 0, 1.1, bz + sz * .6 - .1, bz + sz * .6 + .1, BD);
    box(bx - 2.2, bx + 2.2, .3, 1.1, bz - .75, bz + .75, BD);
    for (const [a, b] of [[-2.1, -.75], [-.7, .7], [.75, 2.1]]) { box(bx + a, bx + b, 2.2, 2.7, bz + .8, bz + .86, BDL); box(bx + (a + b) / 2 - .08, bx + (a + b) / 2 + .08, 2.4, 2.5, bz + .86, bz + .94, M.steel); }   // drawers
    for (const [a, b] of [[-2.1, -.05], [.05, 2.1]]) { box(bx + a, bx + b, 1.2, 2.1, bz + .8, bz + .86, BDL); box(bx + (a + b) / 2 - .06, bx + (a + b) / 2 + .06, 1.7, 1.85, bz + .86, bz + .94, M.steel); }  // doors
    const bk = new THREE.Mesh(new THREE.CylinderGeometry(.35, .3, .5, 12), new THREE.MeshLambertMaterial({ color: '#c9a068' })); bk.position.set(bx - 1.5, 3.2, bz); scene.add(bk);       // basket
    const fb = new THREE.Mesh(new THREE.SphereGeometry(.3, 12, 8), new THREE.MeshLambertMaterial({ color: '#e8873a' })); fb.position.set(bx - 1.5, 3.55, bz); scene.add(fb);
    const bw = new THREE.Mesh(new THREE.SphereGeometry(.5, 14, 8, 0, 6.3, 0, 1.2), new THREE.MeshLambertMaterial({ color: '#efe8d8', side: THREE.DoubleSide })); bw.rotation.x = Math.PI; bw.position.set(bx + .3, 3.15, bz); scene.add(bw);   // bowl
    box(bx + 1.5, bx + 1.9, 2.95, 3.5, bz - .2, bz + .2, mat('#6d5a3f')); col(bx - 2.3, bx + 2.3, bz - .8, bz + .8, 1); }
  // dining details: six woven placemats with white napkins, a white vase with greenery and a pillar candle on the runner
  { const PM = mat('#c9b38a'), NP = mat('#f6f4ee');
    for (const dx of [-.85, .85]) for (const dz of [-1.5, 0, 1.5]) { box(TX + dx - .3, TX + dx + .3, 2.645, 2.66, TZ + dz - .45, TZ + dz + .45, PM); box(TX + dx - (dx < 0 ? .28 : -.1), TX + dx + (dx < 0 ? -.1 : .28), 2.66, 2.675, TZ + dz - .3, TZ + dz + .3, NP); }
    const vs = new THREE.Mesh(new THREE.CylinderGeometry(.1, .14, .5, 12), mat('#f1efe8')); vs.position.set(TX, 2.89, TZ + 1.1); scene.add(vs);
    for (let k = 0; k < 7; k++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(.12, 6, 5), mat('#4f7a4a')); lf.position.set(TX + Math.cos(k) * .18, 3.24 + (k % 3) * .06, TZ + 1.1 + Math.sin(k) * .18); scene.add(lf); }
    const cd = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .4, 10), mat('#f6efdc')); cd.position.set(TX, 2.84, TZ - 1.0); scene.add(cd); }
  // crystal chandelier over the table
  { const cg = new THREE.Group(); cg.position.set(TX, 0, TZ);
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, H1 - 6.6, 6), new THREE.MeshBasicMaterial({ color: '#222' })); ch.position.y = (H1 + 6.6) / 2; cg.add(ch);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(.45, .35, .3, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#22252a', side: THREE.DoubleSide })); ring.position.y = 6.75; cg.add(ring);
    for (let i = 0; i < 30; i++) { const a = i * Math.PI * 2 / 30, r = .3 + (i % 2) * .14, d = new THREE.Mesh(new THREE.OctahedronGeometry(.08), new THREE.MeshBasicMaterial({ color: '#eaf3f6', transparent: true, opacity: .85 })); d.scale.y = 1.8; d.position.set(Math.cos(a) * r, 6.35 - (i % 3) * .18, Math.sin(a) * r); cg.add(d); }
    const gl = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe6a8' })); gl.position.y = 6.75; cg.add(gl); scene.add(cg); }
  // baseboards along the dining walls
  box(.2, .3, 0, .5, 21.9, 35, M.white); box(.2, 9.4, 0, .5, 21.9, 22, M.white);
  const c = document.createElement('canvas'); c.width = 800; c.height = 500; const g = c.getContext('2d');
  // large still life: cubist-style colour blocks behind a table with calla lilies in a glass vase, an orange basket, grapes, and a blue bowl holding a fish
  const blocks = [['#3b2a4a', 0, 0, 260, 300], ['#6b2f34', 260, 0, 200, 300], ['#c98a4b', 460, 0, 190, 300], ['#2f3f5c', 650, 0, 150, 300], ['#8a5a3a', 0, 300, 800, 200]];
  for (const [col, x, y, w, h] of blocks) { g.fillStyle = col; g.fillRect(x, y, w, h); }
  g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(330, 0); g.lineTo(0, 210); g.fill(); g.fillStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.moveTo(800, 0); g.lineTo(520, 300); g.lineTo(800, 300); g.fill();
  g.fillStyle = '#d9b27a'; g.beginPath(); g.moveTo(40, 500); g.lineTo(130, 330); g.lineTo(740, 340); g.lineTo(800, 500); g.closePath(); g.fill();               // table top
  g.fillStyle = '#e8cfa0'; g.beginPath(); g.moveTo(130, 330); g.lineTo(740, 340); g.lineTo(700, 380); g.lineTo(170, 372); g.closePath(); g.fill();
  g.fillStyle = '#6a4b2a'; g.beginPath(); g.ellipse(160, 345, 85, 30, 0, 0, 7); g.fill(); g.fillStyle = '#9b7040'; g.beginPath(); g.ellipse(160, 335, 85, 24, 0, 0, 7); g.fill();   // basket
  for (const [x, y] of [[120, 305], [165, 295], [205, 310], [145, 322], [185, 325]]) { g.fillStyle = '#e8892e'; g.beginPath(); g.arc(x, y, 24, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(x - 7, y - 8, 7, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(375, 330); g.lineTo(400, 175); g.lineTo(450, 175); g.lineTo(470, 330); g.closePath(); g.fill();                    // glass vase
  g.strokeStyle = '#4f7a3c'; g.lineWidth = 6; for (const dx of [-60, -10, 40]) { g.beginPath(); g.moveTo(425, 250); g.quadraticCurveTo(425 + dx / 2, 170, 425 + dx * 1.4, 95); g.stroke(); }
  for (const [x, y, r] of [[360, 95, 1], [430, 70, 1.15], [510, 105, 1]]) { g.fillStyle = '#f7f3e6'; g.beginPath(); g.moveTo(x, y + 45 * r); g.quadraticCurveTo(x - 38 * r, y - 10, x - 6 * r, y - 40 * r); g.quadraticCurveTo(x + 32 * r, y - 20, x + 36 * r, y + 10); g.quadraticCurveTo(x + 24 * r, y + 46 * r, x, y + 45 * r); g.fill(); g.fillStyle = '#e6c242'; g.beginPath(); g.ellipse(x + 2, y - 2, 5, 18 * r, .2, 0, 7); g.fill(); }
  g.fillStyle = '#2f5aa0'; g.beginPath(); g.ellipse(470, 390, 190, 55, -.05, 0, 3.15); g.fill(); g.fillStyle = '#c9dcef'; g.beginPath(); g.ellipse(470, 385, 185, 36, -.05, 0, 7); g.fill();   // blue bowl
  g.fillStyle = '#8fa4b8'; g.beginPath(); g.ellipse(465, 383, 120, 20, -.05, 0, 7); g.fill();                                                                                               // fish in the bowl
  g.beginPath(); g.moveTo(580, 383); g.lineTo(625, 362); g.lineTo(618, 392); g.lineTo(625, 410); g.closePath(); g.fill(); g.fillStyle = '#e07a2a'; g.beginPath(); g.ellipse(430, 380, 45, 10, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(360, 382, 5, 0, 7); g.fill();
  for (const [x, y] of [[650, 335], [690, 330], [672, 352], [712, 350], [655, 372], [696, 375], [676, 396]]) { g.fillStyle = '#5a2d6e'; g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(x - 5, y - 6, 5, 0, 7); g.fill(); }  // grapes
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(2, 2, 796, 496);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; PH.fish = t;
  box(.15, .3, 3.9, 8.2, TZ - 3.15, TZ + 3.15, mat('#2a1c12'));                                           // frame
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.75), new THREE.MeshBasicMaterial({ map: t })); pic.rotation.y = Math.PI / 2; pic.position.set(.31, 6.05, TZ); scene.add(pic);
  // two small portrait still lifes by the same artist (same teal ground, white wave lines, orange/gold palette), one flower each
  const still = (flower, flower2, variant) => { const k = document.createElement('canvas'); k.width = 256; k.height = 352; const q = k.getContext('2d');   // white mat, dark ground, white pitcher with pink/red flowers
    q.fillStyle = '#f4f0e4'; q.fillRect(0, 0, 256, 352); q.fillStyle = '#1d1b1f'; q.fillRect(28, 28, 200, 296);
    const bg = q.createLinearGradient(32, 32, 224, 320); bg.addColorStop(0, '#2a2f45'); bg.addColorStop(.6, '#3d3550'); bg.addColorStop(1, '#241f2e'); q.fillStyle = bg; q.fillRect(32, 32, 192, 288);
    q.fillStyle = '#7b4b32'; q.fillRect(32, 250, 192, 70); q.fillStyle = '#9c6a45'; q.beginPath(); q.moveTo(32, 250); q.lineTo(224, 250); q.lineTo(224, 262); q.lineTo(32, 262); q.fill();                       // table
    q.fillStyle = 'rgba(255,255,255,.07)'; q.beginPath(); q.moveTo(32, 32); q.lineTo(150, 32); q.lineTo(32, 160); q.fill();                                                                            // block of light
    q.fillStyle = '#2f7a46'; for (const [x, y, rx, a] of [[88, 168, 44, -.6], [172, 160, 44, .6], [128, 130, 34, 1.5], [70, 205, 36, -.2], [186, 205, 36, .2]]) { q.beginPath(); q.ellipse(x, y, rx, 13, a, 0, 7); q.fill(); }   // leaves
    for (const [x, y, r, c] of [[128, 118, 24, flower], [88, 142, 20, flower2], [170, 138, 21, flower], [108, 172, 18, flower2], [150, 176, 19, flower], [128, 156, 17, flower2]]) {
      for (let n = 0; n < 7; n++) { const an = n * Math.PI * 2 / 7; q.fillStyle = c; q.beginPath(); q.arc(x + Math.cos(an) * r * .55, y + Math.sin(an) * r * .55, r * .5, 0, 7); q.fill(); }
      q.fillStyle = '#f6d36a'; q.beginPath(); q.arc(x, y, r * .26, 0, 7); q.fill(); }                                                                                                              // blossoms
    q.fillStyle = '#f7f3ea'; q.beginPath(); q.moveTo(98, 196); q.lineTo(158, 196); q.quadraticCurveTo(176, 232, 160, 262); q.lineTo(96, 262); q.quadraticCurveTo(80, 232, 98, 196); q.fill();                  // pitcher body
    q.fillStyle = '#e9e3d4'; q.beginPath(); q.ellipse(128, 196, 30, 7, 0, 0, 7); q.fill(); q.strokeStyle = '#f7f3ea'; q.lineWidth = 8; q.beginPath(); q.arc(168, 226, 18, -1.2, 1.3); q.stroke();         // rim + handle
    q.strokeStyle = variant ? '#2f5aa0' : '#3f6bb0'; q.lineWidth = 3; for (const y of [214, 232, 250]) { q.beginPath(); q.moveTo(100 - (y - 214) * .1, y); q.quadraticCurveTo(128, y + 8, 156 + (y - 214) * .1, y); q.stroke(); }    // blue bands
    q.fillStyle = '#c9a068'; q.beginPath(); q.ellipse(196, 262, 18, 8, 0, 0, 7); q.fill(); q.fillStyle = variant ? '#e8873a' : '#d9d34a'; q.beginPath(); q.arc(196, 252, 11, 0, 7); q.fill();                      // fruit
    const t2 = new THREE.CanvasTexture(k); t2.colorSpace = THREE.SRGBColorSpace; t2.anisotropy = 8; PH.stills.push(t2); return t2; };
  const SW = 1.9, SH = 2.6, SY = 6.0, fm = mat('#2a1c12');
  box(.15, .28, SY - SH / 2 - .15, SY + SH / 2 + .15, 33.75 - SW / 2 - .15, 33.75 + SW / 2 + .15, fm);                                           // left of the fish
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: still('#d9467a', '#f08aae', 0) })); p2.rotation.y = Math.PI / 2; p2.position.set(.29, SY, 33.75); scene.add(p2);
  box(4.7 - SW / 2 - .15, 4.7 + SW / 2 + .15, 5.55 - SH / 2 - .15 + .8, 5.55 + SH / 2 + .15 + .8, 21.9, 22.06, fm);                                // above the buffet
  const p3 = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: still('#e8559c', '#f6b0cc', 1) })); p3.position.set(4.7, 5.55 + .8, 22.07); scene.add(p3); }
// Kitchen (rotated per the owner): sink, dishwasher and fridge run along the RIGHT wall (x=20); the bar/peninsula runs parallel to it.
const KN = mat('#3a3633'), PANEL = mat('#f9f7f1'), STEEL2 = mat('#9ea2a6');
function fronts(x0, x1, zf, dz, y0, y1, w) { // door fronts on a face at z=zf (run along x)
  const n = Math.max(1, Math.round((x1 - x0) / w)), cw = (x1 - x0) / n;
  for (let i = 0; i < n; i++) { const a = x0 + i * cw + .03, b = a + cw - .06, zz = zf + dz * .02;
    box(a, b, y0 + .03, y1 - .03, Math.min(zf, zz + dz * .04), Math.max(zf, zz + dz * .04), M.cab);
    box(a + .17, b - .17, y0 + .2, y1 - .2, Math.min(zz + dz * .04, zz + dz * .075), Math.max(zz + dz * .04, zz + dz * .075), PANEL);
    const kx = i % 2 ? a + .18 : b - .18; box(kx - .05, kx + .05, y1 - .45, y1 - .35, zz + dz * .075, zz + dz * .15, KN); }
}
function frontsZ(z0, z1, xf, dx, y0, y1, w) { // door fronts on a face at x=xf (run along z)
  const n = Math.max(1, Math.round((z1 - z0) / w)), cw = (z1 - z0) / n;
  for (let i = 0; i < n; i++) { const a = z0 + i * cw + .03, b = a + cw - .06, xx = xf + dx * .02;
    box(Math.min(xf, xx + dx * .04), Math.max(xf, xx + dx * .04), y0 + .03, y1 - .03, a, b, M.cab);
    box(Math.min(xx + dx * .04, xx + dx * .075), Math.max(xx + dx * .04, xx + dx * .075), y0 + .2, y1 - .2, a + .17, b - .17, PANEL);
    { const x0m = Math.min(xx + dx * .075, xx + dx * .105), x1m = Math.max(xx + dx * .075, xx + dx * .105), ya = y0 + .16, yb = y1 - .16, m = .1, t = .035;   // raised molding: arched top (stepped) like the photo 5 cabinets
      box(x0m, x1m, ya, ya + t, a + m, b - m, M.cab); box(x0m, x1m, ya, yb - .1, a + m, a + m + t, M.cab); box(x0m, x1m, ya, yb - .1, b - m - t, b - m, M.cab);
      const mid = (a + b) / 2, hw = (b - a) / 2 - m; for (const [f, dy] of [[1, 0], [.8, .05], [.55, .1], [.25, .14]]) box(x0m, x1m, yb - .1 + dy - t, yb - .1 + dy, mid - hw * f, mid + hw * f, M.cab); }
    const kz = i % 2 ? a + .18 : b - .18; box(xx + dx * .075 - (dx < 0 ? .08 : 0), xx + dx * .075 + (dx > 0 ? .08 : 0), y1 - .45, y1 - .35, kz - .05, kz + .05, KN); }
}
// run along the right wall: starts at z 24.7, 30 in clear in front of the pantry and laundry doors (z 22.2)
box(17.8, 19.8, 0, 3, 24.7, 31.5, M.cab); col(17.8, 19.8, 24.7, 31.5, 1); box(17.7, 19.8, 3, 3.12, 24.7, 31.5, M.top);
frontsZ(24.7, 28.8, 17.8, -1, 0, 3, 1.4);
box(18.1, 19.5, 3.1, 3.14, 25.4, 27.0, mat('#6e7276')); box(18.3, 19.3, 3.12, 3.16, 25.55, 26.85, mat('#8d9195'));          // sink basin
box(19.4, 19.5, 3.1, 4.5, 26.15, 26.25, M.steel); box(18.8, 19.5, 4.45, 4.55, 26.15, 26.25, M.steel);                   // faucet
box(17.72, 17.8, .1, 2.9, 26.8, 28.8, STEEL2); box(17.62, 17.72, 2.55, 2.62, 26.9, 28.7, M.steel);                      // dishwasher front + handle
{ const bs = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.75), new THREE.MeshLambertMaterial({ map: T.splash })); bs.rotation.y = -Math.PI / 2; bs.position.set(19.78, 4.0, 26.75); scene.add(bs); }
{ const CT = 3.12;   // counter clutter (photo 5): dish rack on an orange mat, black kettle, toaster, paper towel, knife block, wine glasses under the uppers, wall clock
  // (dish drying rack removed on request)
  box(18.5, 19.1, CT, CT + .75, 24.8, 25.25, mat('#1c1d20')); box(18.6, 19.0, CT, CT + .55, 24.8, 25.15, mat('#c9ced2'));
  { const c = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .5, 10), mat('#f1f1ef')); c.position.set(19.55, CT + .25, 27.9); scene.add(c); }
  box(19.1, 19.6, CT, CT + .8, 28.05, 28.5, mat('#2b2724'));
  for (let i = 0; i < 6; i++) { const z = 25.0 + i * .55; box(18.95, 19.0, 4.55, 4.9, z, z + .03, M.glass); box(18.85, 19.1, 4.3, 4.55, z - .1, z + .13, M.glass); }
  { const cl = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .08, 24), mat('#6f6f6c')); cl.rotation.z = Math.PI / 2; cl.position.set(19.75, 8.2, 26.75); scene.add(cl);
    const fc = new THREE.Mesh(new THREE.CylinderGeometry(.52, .52, .02, 24), mat('#f4f1e8')); fc.rotation.z = Math.PI / 2; fc.position.set(19.69, 8.2, 26.75); scene.add(fc); box(19.65, 19.68, 8.2, 8.7, 26.72, 26.78, M.black); box(19.65, 19.68, 8.17, 8.23, 26.75, 27.1, M.black); } }
box(18.8, 19.8, 4.9, 7.5, 24.7, 28.8, M.cab); frontsZ(24.7, 28.8, 18.8, -1, 4.9, 7.5, 1.35);                              // upper cabinets
// Samsung 4-door French-door stainless fridge (faces -x): two upper doors, two lower drawers, tall bar handles, dark display panel
{ const SS = mat('#7d8388'), SSD = mat('#5f6468'), SSL = mat('#9aa0a5'), BL = mat('#16171a'), z0 = 28.9, z1 = 31.9, zm = (z0 + z1) / 2, xf = 17.2;
  box(xf, 19.8, 0, 6.1, z0, z1, SSD); col(xf, 19.8, z0, z1, 1);                                          // cabinet / sides
  box(xf - .1, xf, .12, 6.05, z0 + .02, z1 - .02, SS);                                                    // door slab
  box(xf - .11, xf - .1, 3.0, 3.04, z0 + .02, z1 - .02, BL);                                              // door / drawer seam
  for (const k of [0, 1]) { const a = z0 + .02 + k * (z1 - z0 - .04) / 2; box(xf - .12, xf - .1, 3.04, 6.05, a + (k ? .02 : 0), a + (z1 - z0 - .04) / 2 - (k ? 0 : .02), SSL); }   // upper door sheen
  box(xf - .12, xf - .1, 3.04, 6.05, zm - .015, zm + .015, BL);                                           // French-door gap
  box(xf - .12, xf - .1, 1.55, 1.59, z0 + .02, z1 - .02, BL);                                             // drawer seam
  for (const z of [zm - .16, zm + .16]) box(xf - .25, xf - .1, 3.3, 5.5, z - .05, z + .05, SSL);          // upper bar handles (center)
  box(xf - .22, xf - .1, 1.75, 2.8, z0 + .35, z0 + .42, SSL); box(xf - .22, xf - .1, 1.75, 2.8, z1 - .42, z1 - .35, SSL);  // lower drawer handles
  box(xf - .22, xf - .1, .35, .42, z0 + .3, z1 - .3, SSL);                                                // bottom drawer pull
  box(xf - .125, xf - .1, 4.6, 5.05, zm - .45, zm - .05, BL); box(xf - .13, xf - .125, 4.75, 4.9, zm - .4, zm - .2, mat('#5fa8e0'));                 // display panel
  box(xf - .12, xf - .1, 5.85, 5.95, zm - .3, zm + .3, SSL);                                              // badge strip (Samsung)
  box(xf - .1, xf, 0, .12, z0, z1, BL);                                                                   // kick plate
}
box(18.6, 19.8, 6.7, 7.5, 28.9, 31.9, M.cab);                                                                            // cabinet over fridge
// bar / peninsula (parallel to the right wall), range in it, raised bar toward the dining side (no stools)
const __isl0 = scene.children.length;   // built at z 24-31.5, then slid 2.3 ft toward the living room (36 in clear between it and the end of the hall wall, z 23.3) and 1.5 ft toward the dining room for more room in front of the fridge
box(12.3, 14.5, 0, 3, 24, 31.5, M.cab); frontsZ(24, 31.5, 14.5, 1, 0, 3, 1.5);
box(12.2, 14.6, 3, 3.12, 23.9, 31.6, M.top); box(12.2, 12.5, 3.12, 3.7, 23.9, 31.6, M.cab); box(11.2, 12.6, 3.65, 3.8, 23.9, 31.6, M.top);
/* bar support post removed: the real bar has no leg */                                                                              // bar support post
box(14.5, 14.58, .1, 2.9, 26.5, 29.5, M.steel); box(14.55, 14.6, 1, 2.2, 26.8, 29.2, M.black); box(14.55, 14.65, 2.35, 2.45, 26.6, 29.4, M.steel);
for (let i = 0; i < 4; i++) box(14.5, 14.62, 2.6, 2.8, 26.8 + i * .75, 27.1 + i * .75, M.black);                         // range knobs
box(12.7, 14.4, 3.12, 3.16, 26.7, 29.3, M.black);                                                                        // glass cooktop
for (const [cx, cz] of [[13.2, 27.3], [13.2, 28.7], [14, 27.3], [14, 28.7]]) { const r = new THREE.Mesh(new THREE.RingGeometry(.22, .3, 24), new THREE.MeshBasicMaterial({ color: '#5a5a60', side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.set(cx, 3.18, cz); scene.add(r); }
// soffits + pendants over the bar
box(11.8, 21.5, H1 - 1, H1, 22.3, 32.2, M.white); box(11.6, 12.4, H1 - .9, H1, 22.3, 32.2, M.white);
for (const z of [25, 27.5, 30]) { box(13.38, 13.42, 6.3, H1, z - .02, z + .02, M.black);
  const g = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .8, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#d7e6e4', transparent: true, opacity: .55, side: THREE.DoubleSide })); g.position.set(13.4, 6.1, z); scene.add(g);
  const bu = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd98a' })); bu.position.set(13.4, 6.1, z); scene.add(bu); 
  { const cp = new THREE.Mesh(new THREE.CylinderGeometry(.1, .24, .14, 12), M.black); cp.position.set(13.4, 6.58, z); scene.add(cp); const rg = new THREE.Mesh(new THREE.TorusGeometry(.22, .015, 6, 18), M.steel); rg.rotation.x = Math.PI / 2; rg.position.set(13.4, 5.65, z); scene.add(rg); } }
xformFrom(__isl0, new THREE.Matrix4().makeTranslation(-1.5, 0, 2.3)); col(10.8, 13.0, 26.3, 33.8, 1);   // soffit built to x 21.5 so it still reaches the right wall after the slide
{ const l = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .12, 24), new THREE.MeshLambertMaterial({ color: '#fffaf0', emissive: '#fff1d0', emissiveIntensity: .6 })); l.position.set(15.5, H1 - 1 - .06, 25.4); scene.add(l); }   // one round flush light in the soffit, between the sink and the bar
const LAUNDRY = { groups: [], set: () => {}, t: 0, target: 0 };
// Closets on the kitchen back wall, right to left: pantry, 6 in wall, washer/dryer (double-wide slatted bifold), then the wall that comes forward with a slim white storage tower. The hallway is left of that wall.
{ const WH = mat('#f6f4ee'), SEAM = mat('#b9b4a6');
  const bifold = (x0, x1, leaves) => { const w = (x1 - x0) / leaves; box(x0, x1, 0, 6.9, 21.9, 22.2, WH);
    for (let k = 0; k < leaves; k++) louverLeaf('+z', 22.2, x0 + k * w + .02, x0 + (k + 1) * w - .02, .05, 6.85);
    for (let k = 0; k <= leaves; k++) box(x0 + k * w - .015, x0 + k * w + .015, 0, 6.9, 22.2, 22.27, SEAM);
    for (let k = 0; k < leaves; k += 2) box(x0 + (k + 1) * w - .17, x0 + (k + 1) * w - .06, 3.2, 3.45, 22.27, 22.35, KN); };
  bifold(17.5, 19.9, 2);                                   // pantry
  { box(9.55, 9.65, 0, 6.9, 19.3, 21.3, WH); for (let k = 0; k < 2; k++) louverLeaf('+x', 9.65, 19.32 + k, 20.28 + k, .05, 6.85); box(9.6, 9.72, 6.85, 7.0, 19.25, 21.35, WH); }   // small closet: slatted bifold opens to the HALLWAY 2 ft wide, 3 ft deep (its white corner pokes into the bathroom), starts at the hall French door and runs toward the bathroom
  box(16.9, 17.5, 0, 9, 21.9, 22.2, WH);                   // 6 in wall between them
  { // washer / dryer closet: 4 slatted bifold leaves in two folding pairs that open on a click (tag "Washer & Dryer"); stacked front-load washer and dryer inside
    const w = (16.9 - 14.0) / 4, take = i0 => scene.children.slice(i0).filter(m => m.isMesh);
    const into = (g, ms, px, pz) => { for (const m of ms) { m.position.x -= px; m.position.z -= pz; g.add(m); } };
    const leaf = (k) => { const i0 = scene.children.length; louverLeaf('+z', 22.2, 14.0 + k * w + .02, 14.0 + (k + 1) * w - .02, .05, 6.85); return take(i0); };
    const A = new THREE.Group(), B = new THREE.Group(), D = new THREE.Group(), C = new THREE.Group();
    A.position.set(14.0, 0, 22.2); B.position.set(w, 0, 0); A.add(B); D.position.set(16.9, 0, 22.2); C.position.set(-w, 0, 0); D.add(C);
    into(A, leaf(0), 14.0, 22.2); into(B, leaf(1), 14.0 + w, 22.2); into(C, leaf(2), 16.9 - w, 22.2); into(D, leaf(3), 16.9, 22.2);
    { const i0 = scene.children.length; box(14.0 + w - .17, 14.0 + w - .06, 3.2, 3.45, 22.27, 22.35, KN); into(A, take(i0), 14.0, 22.2); }
    { const i0 = scene.children.length; box(14.0 + 3 * w - .17 + .23, 14.0 + 3 * w - .06 + .23, 3.2, 3.45, 22.27, 22.35, KN); into(D, take(i0), 16.9, 22.2); }
    scene.add(A, D); LAUNDRY.groups.push(A, D);
    LAUNDRY.set = t => { const th = t * 1.35; A.rotation.y = -th; B.rotation.y = 2 * th; D.rotation.y = th; C.rotation.y = -2 * th; };
    // closet inside: liner walls, shelf, stacked washer (bottom) and dryer (top)
    const LN = mat('#ecebe6'), WM = mat('#f4f4f2'), DK = mat('#2b2e33'), CHR = mat('#c3c7cc'), GLS = new THREE.MeshLambertMaterial({ color: '#3a4652' });
    box(14.0, 16.9, 0, 7.0, 19.1, 19.3, LN); box(13.85, 14.0, 0, 7.0, 19.1, 21.9, LN); box(16.9, 17.05, 0, 7.0, 19.1, 21.9, LN); box(13.85, 17.05, 7.0, 7.15, 19.1, 21.9, LN);
    box(14.0, 16.9, 0, .02, 19.3, 21.9, mat('#bdb8ad'));
    box(14.2, 16.7, 0, 2.95, 19.5, 21.6, WM); box(14.2, 16.7, 3.0, 5.95, 19.5, 21.6, WM);                                    // washer, dryer
    for (const [cy, d] of [[1.35, 1], [4.3, 0]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.72, .09, 10, 32), CHR); ring.position.set(15.45, cy, 21.63); scene.add(ring);
      const gl = new THREE.Mesh(new THREE.CircleGeometry(.66, 32), d ? GLS : DK); gl.position.set(15.45, cy, 21.62); scene.add(gl); }
    box(14.25, 16.65, 2.45, 2.85, 21.6, 21.64, mat('#e2e2df')); box(14.4, 15.0, 2.55, 2.75, 21.64, 21.66, DK); { const kb = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .08, 16), CHR); kb.rotation.x = Math.PI / 2; kb.position.set(16.25, 2.65, 21.66); scene.add(kb); }
    box(14.25, 16.65, 5.4, 5.85, 21.6, 21.64, mat('#e2e2df')); box(14.4, 15.0, 5.5, 5.7, 21.64, 21.66, DK); { const kb = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .08, 16), CHR); kb.rotation.x = Math.PI / 2; kb.position.set(16.25, 5.6, 21.66); scene.add(kb); }
    box(14.0, 16.9, 6.3, 6.38, 19.3, 20.6, LN); box(14.3, 14.9, 6.38, 6.9, 19.5, 20.2, mat('#3d7fb8')); box(15.1, 15.5, 6.38, 6.75, 19.5, 19.9, mat('#f2f0ea')); }
  box(13.2, 13.9, 0, 6.9, 21.9, 22.6, WH); box(13.2, 13.9, 6.9, 7.0, 21.9, 22.6, SEAM);   // slim white storage tower
  for (let y = .4; y < 6.8; y += 1.15) box(13.5, 13.7, y, y + .04, 22.6, 22.64, SEAM);
  col(13.2, 13.9, 21.9, 22.6, 1);
  // 4 white storage doors above the pantry and laundry closets (2 over each), black knobs
  for (const [x0, x1] of [[17.5, 19.9], [14.0, 16.9]]) { const n = 2, w = (x1 - x0) / n;
    for (let k = 0; k < n; k++) { const a = x0 + k * w + .03, b = x0 + (k + 1) * w - .03;
      box(a, b, 7.0, 8.9, 21.9, 22.2, WH); box(a + .15, b - .15, 7.15, 8.75, 22.2, 22.26, mat('#ece8de'));
      const kx = k === 0 ? b - .2 : a + .2; box(kx - .06, kx + .06, 7.2, 7.4, 22.26, 22.4, KN); } }
}
// Downstairs bedroom (photos 12, 13): teal walls, queen bed along the right wall with a striped bench at the foot, guitar, white bifold closet, window-seat nook, woven rug, ceiling fan
{ const WH = mat('#f6f4ee'), DK = mat('#2a2522'), WOODD = mat('#4a2f22'), BEI = mat('#e8e3d6');
  // bed (turned 90 degrees): long side along x, pillows against the right wall; black platform frame, white mattress, sage quilt, folded throw
  box(13.0, 19.8, 0, .9, 4.9, 10.1, DK); box(13.1, 19.7, .9, 1.6, 5.0, 10.0, fab('#f2f0ea'));
  const qt = tex(128, 128, (g, w, h) => { g.fillStyle = '#c3cfc9'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(80,100,95,.35)'; g.lineWidth = 2; for (let i = -h; i < w + h; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); } });
  qt.repeat.set(3, 2); const qm = cloth(new THREE.MeshLambertMaterial({ map: qt }));
  box(13.0, 18.3, 1.6, 1.85, 4.95, 10.05, qm); box(13.0, 13.1, .95, 1.85, 4.9, 10.1, qm); box(13.0, 18.3, .95, 1.85, 4.9, 5.0, qm); box(13.0, 18.3, .95, 1.85, 10.0, 10.1, qm);
  box(13.2, 14.4, 1.85, 1.95, 5.1, 9.9, fab('#b9503c'));
  col(13.0, 19.8, 4.9, 10.1, 1);
  // striped bench at the foot
  { const bt = tex(32, 128, (g, w, h) => { g.fillStyle = '#efe9da'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { g.fillStyle = '#26262a'; g.fillRect(0, y, w, 14); } });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, .35, 4.4), cloth(new THREE.MeshLambertMaterial({ map: bt }))); seat.position.set(11.9, 1.55, 7.5); scene.add(seat);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(.05, .035, 1.4, 8), new THREE.MeshLambertMaterial({ color: '#6b3f26' })); lg.position.set(11.9 + dx * .45, .7, 7.5 + dz * 2.0); lg.rotation.x = dz * .1; scene.add(lg); }
    col(11.2, 12.6, 5.2, 9.8, 3); }
  // photo 13 details: patterned throw draped over the armchair, a small cushion in the corner, second row of plump pillows leaning on the first
  { const th = tex(64, 64, (g, w, h) => { g.fillStyle = '#2f6f7a'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8793a'; for (let y = 6; y < h; y += 16) g.fillRect(0, y, w, 5); g.fillStyle = '#efe6cf'; for (let y = 12; y < h; y += 16) g.fillRect(0, y, w, 2); });
    const tm = new THREE.Mesh(new THREE.BoxGeometry(1.9, .06, 2.0), cloth(new THREE.MeshLambertMaterial({ map: th }))); tm.position.set(18.45, 1.62, 3.0); tm.rotation.y = .25; scene.add(tm);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(.08, 1.0, 1.9), cloth(new THREE.MeshLambertMaterial({ map: th }))); tb.position.set(17.28, 1.1, 3.0); scene.add(tb);
    for (const z of [5.95, 8.05]) { sleepPillow(1.5, 2.0, .5, fab('#fbfaf6'), 19.05, 2.3, z, .03 * (z > 7 ? -1 : 1), .5);   // two standard pillows propped on the headboard wall
      sleepPillow(1.3, 1.9, .42, fab('#f3f0e8'), 18.15, 1.95, z, .03, .0); }                                         // and two lying flat in front of them
    sleepPillow(1.1, 1.1, .32, fab('#e9e3d2'), 19.0, 2.15, 3.0, .4, .4); }
  // nightstand against the right wall, beside the bed, with lamp; guitar on the wall over the bed; hanging plant in the back corner
  box(18.4, 19.9, 0, 1.9, 10.4, 13.25, WOODD); box(18.3, 20, 1.9, 2.0, 10.35, 13.28, WOODD); box(18.35, 18.4, .3, 1.6, 10.5, 11.75, mat('#3a2418')); box(18.35, 18.4, .3, 1.6, 11.9, 13.15, mat('#3a2418')); col(18.3, 20, 10.35, 13.28, 1);   // nightstand widened toward the kitchen wall (to the wall at z 13.3), two drawers
  { const lb = new THREE.Mesh(new THREE.CylinderGeometry(.22, .18, .6, 12), new THREE.MeshLambertMaterial({ color: '#d9d4c7' })); lb.position.set(19.3, 2.35, 11.8); scene.add(lb);
    const ls = new THREE.Mesh(new THREE.CylinderGeometry(.35, .45, .5, 16, 1, true), new THREE.MeshLambertMaterial({ color: '#f3ead2', emissive: '#e8d9b0', emissiveIntensity: .4, side: THREE.DoubleSide })); ls.position.set(19.3, 2.95, 11.8); scene.add(ls); lampReg(ls); }
  // closet on the left wall: two pairs of white 2-panel bifold doors in a white frame
  box(.2, .35, 0, 7.1, 7.4, 13.3, WH); box(.2, .4, 6.9, 7.2, 7.4, 13.3, WH);
  for (let k = 0; k < 4; k++) { const z0 = 7.6 + k * 1.4; box(.3, .42, .1, 6.8, z0 + .02, z0 + 1.38, WH); louverLeaf('+x', .42, z0 + .02, z0 + 1.38, .12, 6.78); }
  for (const z of [9.25, 9.55, 11.95, 12.25]) { const kb = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), mat('#ddd')); kb.position.set(.5, 3.2, z); scene.add(kb); }
  { const GAP = mat('#2a2825'), HG = mat('#b8bcc0');   // bifold details (photo 12): top track, dark fold gaps, hinge pins, floor guide, stepped arch on each upper panel
    box(.28, .46, 6.85, 6.95, 7.45, 13.25, HG); box(.28, .46, 0, .05, 7.45, 13.25, HG);
    for (let k = 0; k <= 4; k++) { const z = 7.6 + k * 1.4; box(.4, .43, .1, 6.8, z - .012, z + .012, GAP); if (k % 2 === 0 && k < 4) for (const y of [1.0, 3.4, 5.8]) box(.42, .5, y, y + .35, z - .03, z + .03, HG); }
  }
  col(.2, 1.2, 7.4, 13.3, 1);
  // recessed book nook (the old closet space): opening flush with the closet doors, 2 ft deep into the wall; window-seat storage bench, shelves with books, plush toy
  { const TEAL2 = plaster(mat('#a3cfca')), NW = plaster(mat('#e8efe9'));
    box(-2.05, -2.0, 0, 7.0, .3, 7.3, TEAL2);                                                 // back of the recess
    box(-2.0, .2, 0, .02, .3, 7.3, mat('#d9d3c6'));                                          // recess floor
    box(-2.0, .2, 6.98, 7.0, .3, 7.3, WH);                                                    // recess ceiling
    box(-2.0, .2, 0, 7.0, .25, .3, NW); box(-2.0, .2, 0, 7.0, 7.3, 7.35, NW);                // recess side walls
    box(.2, .46, 0, 7.1, 7.3, 7.55, WH); box(.2, .46, 6.9, 7.2, .3, 7.55, WH);   // white trim frame, same plane as the closet doors
    // four white cubbies under the nook, each 1.75 ft wide: a flat-front drawer on top, open storage below, no hardware
    { const CW = 7.0 / 4, CUB = mat('#f6f4ee'), INN = mat('#e6e2d8');
      box(-1.95, 0.12, 0, .08, .3, 7.3, WH); box(-1.95, 0.12, 1.5, 1.55, .3, 7.3, WH);                // base plinth and top panel
      for (let k = 0; k <= 4; k++) box(-1.95, .12, .08, 1.5, .3 + k * CW - .04, .3 + k * CW + .04, CUB);    // dividers
      box(-1.95, -1.9, .08, 1.5, .3, 7.3, INN);                                                       // back panel
      for (let k = 0; k < 4; k++) { const z0 = .3 + k * CW + .04, z1 = .3 + (k + 1) * CW - .04;
        box(.04, .16, 1.0, 1.5, z0, z1, CUB); box(.12, .16, 1.0, 1.015, z0, z1, mat('#d9d5c8'));   // drawer front, hairline shadow gap, no pull
        box(-1.9, .12, .08, .98, z0, z1, k % 2 ? INN : mat('#efece6')); box(-1.9, .0, .08, 1.0, z0 + .02, z0 + .04, mat('#d9d5c8')); }
      box(-1.95, .16, 1.55, 1.8, .3, 7.3, mat('#efece4')); }                                          // seat cushion across the full width
    box(-1.9, -1.1, 1.8, 2.7, 3.9, 4.9, BEI); box(-1.9, -1.1, 1.8, 2.7, 1.2, 2.2, BEI); { const BR = mat('#d9b9a0'), BD = mat('#a8825f'); const mk = (r, c, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), c); m.position.set(x, y, z); scene.add(m); };   // teddy bear: body, head, ears, snout, arms
      mk(.28, BR, -1.2, 2.1, 6.2); mk(.2, BR, -1.2, 2.55, 6.2); mk(.08, BD, -1.2, 2.72, 6.02); mk(.08, BD, -1.2, 2.72, 6.38); mk(.09, BD, -1.02, 2.5, 6.2); mk(.07, BD, -1.1, 2.1, 5.95); mk(.07, BD, -1.1, 2.1, 6.45); mk(.1, BR, -1.05, 1.9, 6.05); mk(.1, BR, -1.05, 1.9, 6.35); }
    for (const y of [4.4, 5.7]) { box(-2.0, -1.45, y, y + .1, .4, 7.2, WH); for (let z = .6; z < 6.9; z += .5) box(-1.9, -1.55, y + .1, y + .5 + (z * 7 % 3) * .08, z, z + .22, mat(['#b9503c', '#3d6ea8', '#d9b24a', '#4f7a5c'][Math.floor(z * 3) % 4])); }
    col(.2, .5, .3, 7.4, 1); }
  // (photo 12 clutter near the closet, a cardboard box and a black floor fan, removed on request)
  // (map on the back wall left of the French doors removed on request)
  // (kids play table and chairs removed on request)
  // woven rug: cream field with a tan lattice and brown cross motifs, tan border with small crosses, fringe at both ends
  { const rg = tex(768, 576, (g, w, h) => { g.fillStyle = '#b79b6a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ece2ca'; g.fillRect(14, 14, w - 28, h - 28); g.fillStyle = '#c9ae7c'; g.fillRect(34, 34, w - 68, h - 68); g.fillStyle = '#efe6d0'; g.fillRect(48, 48, w - 96, h - 96);
      const cross = (cx, cy, r, c) => { g.fillStyle = c; g.fillRect(cx - r * .3, cy - r, r * .6, r * 2); g.fillRect(cx - r, cy - r * .3, r * 2, r * .6); };
      for (let x = 24; x < w - 20; x += 36) { cross(x, 24, 8, '#7a5a30'); cross(x, h - 24, 8, '#7a5a30'); } for (let y = 24; y < h - 20; y += 36) { cross(24, y, 8, '#7a5a30'); cross(w - 24, y, 8, '#7a5a30'); }
      for (let y = 66, row = 0; y < h - 60; y += 60, row++) for (let x = 66 + (row % 2) * 36; x < w - 60; x += 72) { g.fillStyle = (row + x / 72 | 0) % 2 ? '#e3d3b0' : '#d6c298'; g.fillRect(x - 28, y - 22, 56, 44); cross(x, y, 13, '#8a6a3a'); g.fillStyle = '#efe6d0'; g.fillRect(x - 3, y - 3, 6, 6); }
      g.strokeStyle = 'rgba(120,95,55,.25)'; g.lineWidth = 1; for (let y = 0; y < h; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
    rg.anisotropy = 8; const r = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), new THREE.MeshLambertMaterial({ map: rg })); r.rotation.x = -Math.PI / 2; r.position.set(7.5, .07, 7.4); scene.add(r);
    for (const x of [3.35, 11.5]) box(x, x + .15, .045, .055, 4.45, 10.35, mat('#e8dcc0'));
    box(3.5, 11.5, .04, .05, 4.4, 10.4, mat('#a68a5b')); }
  // leather armchair to the left of the bed (toward the backyard), in the back-right corner
  // master French doors: muntin grid on the two fixed panes and on both open leaves (3 across, 6 down on the panes)
  { const Y = FL2 + .2, x0 = 10.5, pw = 2.25, W = M.white;
    for (const k of [0, 3]) { const a = x0 + k * pw, b = a + pw; for (let i = 1; i < 3; i++) { const x = a + pw * i / 3; box(x - .025, x + .025, Y + .65, Y + 6.4, -.05, .07, W); }
      for (let j = 1; j < 6; j++) { const y = Y + .65 + 5.75 * j / 6; box(a + .04, b - .04, y - .025, y + .025, -.05, .07, W); } }
    for (const [hx, d] of [[x0 + pw, 1], [x0 + 3 * pw, -1]]) { const lx0 = d > 0 ? hx + .1 : hx - .22, lx1 = lx0 + .12, z0 = .3, z1 = 2.5;
      box(lx0 + .02, lx1 - .02, Y + .5, Y + 6.7, (z0 + z1) / 2 - .025, (z0 + z1) / 2 + .025, W);
      for (let j = 1; j < 6; j++) { const y = Y + .5 + 6.2 * j / 6; if (Math.abs(y - (Y + 3.42)) > .12) box(lx0 + .02, lx1 - .02, y - .025, y + .025, z0 + .2, z1 - .2, W); } } }
  { const LE = mat('#7d3f26'), LE2 = mat('#93502f');
    box(17.2, 19.8, 0, 1.2, 1.7, 4.3, LE); box(17.35, 19.5, 1.2, 1.55, 1.85, 4.15, LE2); box(19.2, 19.8, 1.2, 3.3, 1.7, 4.3, LE); box(19.1, 19.2, 1.5, 3.0, 1.9, 4.1, LE2);
    box(17.2, 19.8, 1.2, 2.2, 1.7, 2.1, LE); box(17.2, 19.8, 1.2, 2.2, 3.9, 4.3, LE); box(17.15, 19.85, 2.2, 2.3, 1.65, 2.15, LE2); box(17.15, 19.85, 2.2, 2.3, 3.85, 4.35, LE2);
    for (const z of [1.9, 4.1]) { box(17.3, 17.45, 0, .2, z - .1, z + .1, mat('#3a2418')); box(19.5, 19.65, 0, .2, z - .1, z + .1, mat('#3a2418')); } col(17.1, 19.9, 1.6, 4.4, 1); }
  // Queen bedroom French doors (back wall, 10 ft opening): two wide fixed panels at the ends, the middle two doors held open into the room.
  // White frames with a muntin grid on every pane. The doorway between the open leaves is a walk-through (see shell.json colliders and surfaces()).
  { const W = M.white, BRS = mat('#c9a14a'), GL = new THREE.MeshLambertMaterial({ color: '#dff0ff', transparent: true, opacity: .2, depthWrite: false });
    box(4.9, 5.1, 0, 7.05, -.12, .14, W); box(14.9, 15.1, 0, 7.05, -.12, .14, W); box(4.9, 15.1, 6.85, 7.05, -.12, .14, W);            // jambs and head
    for (const [a, b] of [[5, 8], [12, 15]]) {                                                                                        // fixed panels, 3 ft wide
      box(a, a + .1, 0, 6.85, -.08, .1, W); box(b - .1, b, 0, 6.85, -.08, .1, W); box(a, b, 0, .14, -.08, .1, W); box(a, b, 6.7, 6.85, -.08, .1, W);
      for (let i = 1; i < 3; i++) { const x = a + (b - a) * i / 3; box(x - .025, x + .025, .14, 6.7, -.05, .07, W); }
      for (let j = 1; j < 6; j++) { const y = .14 + (6.7 - .14) * j / 6; box(a, b, y - .025, y + .025, -.05, .07, W); } }
    box(7.95, 8.1, 0, 6.85, -.08, .1, W); box(11.9, 12.05, 0, 6.85, -.08, .1, W);                                                    // hinge-side jambs of the open doors
    for (const [hx, d] of [[8.0, 1], [12.0, -1]]) {                                                                                   // each 2 ft leaf swung all the way open, folded flat against the inside of its fixed panel
      const xa = d > 0 ? hx - 2 : hx, xb = xa + 2, z0 = .22, z1 = .34;
      box(xa, xa + .16, 0, 6.8, z0, z1, W); box(xb - .16, xb, 0, 6.8, z0, z1, W); box(xa, xb, 0, .5, z0, z1, W); box(xa, xb, 6.4, 6.8, z0, z1, W);
      box(xa + .16, xb - .16, .5, 6.4, z0 + .03, z1 - .03, GL);
      box((xa + xb) / 2 - .025, (xa + xb) / 2 + .025, .5, 6.4, z0 + .02, z1 - .02, W);
      for (let j = 1; j < 6; j++) { const y = .5 + 5.9 * j / 6; box(xa + .16, xb - .16, y - .025, y + .025, z0 + .02, z1 - .02, W); }
      const kx = d > 0 ? xa + .3 : xb - .3; box(kx - .05, kx + .05, 3.0, 3.1, z1, z1 + .08, BRS); } }
  // roller shades on the French doors
  box(5.1, 14.9, 6.5, 7.0, .2, .3, mat('#eeebe2')); box(5.1, 14.9, 6.45, 6.5, .2, .32, mat('#d9d4c6'));   // shades rolled up at the top so the backyard shows
  // modern ceiling fan: brushed hub with light drum, three dark blades
  { const g = new THREE.Group(); g.position.set(10, H1 - .9, 6.8); const hub = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .35, 20), M.steel); g.add(hub);
    for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(2.6, .04, .5), mat('#2a2a2e')); bl.position.set(1.55, 0, 0); const pv = new THREE.Group(); pv.rotation.y = i * Math.PI * 2 / 3; pv.add(bl); g.add(pv); }
    const dm = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .25, 20), new THREE.MeshBasicMaterial({ color: '#f6f2e4' })); dm.position.y = -.28; scene.add(dm); dm.position.set(10, H1 - 1.28, 6.8);
    box(9.97, 10.03, H1 - .8, H1, 6.77, 6.83, M.steel); scene.add(g); fans.push(g); }
}
// Bath 1 (photos 14-16): beige tile wainscot, floating wood shelves behind the toilet, navy vanity with white top + mosaic strip, ornate bronze mirror, white shower curtain with a grey band
{ const TB = mat('#cdbf9f'), TC = mat('#b9a982'), CH = mat('#c4c8cc'), SHF = mat('#a8773d');
  box(.2, .26, 0, 3.6, 13.7, 21.5, TB); box(.2, .3, 3.6, 3.7, 13.7, 21.5, TC);                      // left wall wainscot
  box(.2, 9.2, 0, 3.6, 13.7, 13.76, TB); box(.2, 9.2, 3.6, 3.7, 13.7, 13.78, TC);                   // wall behind the toilet
  { const GR = mat('#9c8e70');   // 1.2 ft tile grout lines on the wainscot
    for (const y of [1.2, 2.4]) { box(.2, .28, y - .02, y + .02, 13.7, 21.5, GR); box(.2, 9.2, y - .02, y + .02, 13.7, 13.78, GR); }
    for (let z = 14.9; z < 21.5; z += 1.2) box(.2, .28, 0, 3.6, z - .02, z + .02, GR);
    for (let x = 1.4; x < 9.2; x += 1.2) box(x - .02, x + .02, 0, 3.6, 13.7, 13.78, GR); }
  { const PG = plaster(mat('#dcdedd')); box(.2, .24, 3.7, H1, 13.7, 21.5, PG); box(.2, 9.2, 3.7, H1, 13.7, 13.74, PG); }   // pale grey paint above the tile (photo 14)
  const __sh0 = scene.children.length;   // shower stall: built facing the old corner, then turned 180 degrees onto the back wall next to the toilet
  { const ST = mat('#d3c7a8'), MB = ['#6e6552', '#a89c84', '#cfc6b0', '#4d4638'].map(c => mat(c)), SG = mat('#9c8e70'), SS = mat('#b8bcc0');   // shower stall (photo 16): beige tile walls, mosaic band, rain head + hand shower, corner shelves with bottles
    box(4.5, 9.2, 0, 7.2, 21.44, 21.5, ST); box(9.14, 9.2, 0, 7.2, 19.5, 21.5, ST);
    for (let y = 1.2; y < 7; y += 1.2) { box(4.5, 9.2, y - .015, y + .015, 21.42, 21.45, SG); box(9.12, 9.15, y - .015, y + .015, 19.5, 21.5, SG); }
    for (let i = 0; i < 47; i++) box(4.5 + i * .1, 4.6 + i * .1, 4.5, 4.65, 21.41, 21.45, MB[i * 3 % 4]); for (let i = 0; i < 20; i++) box(9.11, 9.15, 4.5, 4.65, 19.5 + i * .1, 19.6 + i * .1, MB[i * 5 % 4]);
    box(8.6, 9.15, 3.9, 3.98, 20.4, 21.1, mat('#f4f1e8')); box(8.9, 9.1, 3.98, 4.8, 20.55, 20.75, mat('#1c1c20')); box(8.9, 9.1, 3.98, 4.5, 20.8, 21.0, mat('#e3b53a'));
    box(8.6, 9.15, 2.5, 2.58, 20.4, 21.1, mat('#f4f1e8')); box(8.85, 9.1, 2.58, 3.5, 20.6, 20.85, mat('#1c1c20')); box(8.85, 9.1, 2.58, 3.3, 20.9, 21.05, mat('#f1ecf0')); }
  xformFrom(__sh0, new THREE.Matrix4().makeTranslation(13.7, 0, 35.2).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  { const PW = plaster(mat('#dcdedd')); box(4.2, 4.5, 0, 7.2, 13.5, 15.7, PW); box(4.5, 9.2, 7.2, 7.3, 13.5, 15.7, PW); col(4.2, 9.2, 13.5, 15.8, 1); box(4.5, 9.2, 0, .42, 15.55, 15.85, mat('#ece8df')); box(4.5, 9.2, .42, .45, 15.53, 15.87, mat('#f6f3ec'));
    box(9.14, 9.2, 0, 7.2, 13.76, 15.55, mat('#d3c7a8')); for (let y = 1.2; y < 7; y += 1.2) box(9.12, 9.15, y - .015, y + .015, 13.76, 15.55, mat('#9c8e70')); for (let i = 0; i < 18; i++) box(9.11, 9.15, 4.5, 4.65, 13.76 + i * .1, 13.86 + i * .1, mat(['#6e6552', '#a89c84', '#cfc6b0', '#4d4638'][i * 5 % 4])); }   // stall runs all the way to the hall wall (x 9.2): curb across the front, tile skin with grout + mosaic band on the hall wall   // the shower now sits right of the door, entrance curb (footer) at x 7.7 to 7.95   // divider wall between the toilet and the shower, tile skin faces the shower
  box(9.14, 9.2, 0, 3.6, 18.1, 19.2, TB);                                                   // the short wall beside the door, ends at the closet corner
  furn(3, 15, 1.4, 2, 1.4, M.white);                                                                 // toilet
  box(2.3, 3.7, 1.4, 2.5, 13.9, 14.5, M.white); box(2.1, 3.9, 2.5, 2.62, 13.8, 14.55, M.white);     // tank + lid
  for (const y of [4.6, 5.7]) box(1.6, 4.4, y, y + .14, 13.7, 14.3, SHF);                           // two floating wood shelves
  { const pl = new THREE.Mesh(new THREE.SphereGeometry(.32, 10, 8), mat('#3f6b3a')); pl.position.set(2.0, 5.3, 14.0); scene.add(pl); box(1.85, 2.15, 4.74, 5.0, 13.85, 14.15, mat('#e8e4dc'));
    for (const x of [2.8, 3.3]) { const j = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .3, 10), mat('#ddd')); j.position.set(x, 4.9, 14.0); scene.add(j); }
    box(2.2, 2.6, 5.84, 6.1, 13.85, 14.2, mat('#2f2f33')); box(3.4, 3.9, 5.84, 6.0, 13.85, 14.2, mat('#f4f1e8')); }
  // vanity: navy cabinet, white top and basin, mosaic strip, ornate bronze frame mirror, faucet
  furn(3.85, 20.9, 7.1, 1.7, 2.9, mat('#232a39')); box(.2, 7.4, 2.9, 3.05, 20.0, 21.6, mat('#f4f3ef'));   // vanity ends at the closet corner (x 7.4)
  { const PWc = plaster(mat('#f4f2ec')); box(7.4, 9.2, 0, H1, 19.2, 21.5, PWc); col(7.4, 9.2, 19.2, 21.7, 1); }   // white corner of the 2 ft x 3 ft closet that opens to the kitchen
  box(1.5, 3.1, 3.05, 3.08, 20.35, 21.2, mat('#e4e2dc')); box(2.1, 2.2, 3.05, 3.5, 21.28, 21.38, CH); box(2.1, 2.4, 3.45, 3.5, 21.1, 21.38, CH);
  box(.2, 7.4, 3.05, 3.5, 21.45, 21.5, mat('#8f8574'));
  { const mt = tex(2048, 104, (g, w, h) => { const C = ['#6e6552', '#a89c84', '#cfc6b0', '#4d4638', '#8c8470', '#e0d8c4'], cw = w / 88, ch = h / 3; g.fillStyle = '#7d7566'; g.fillRect(0, 0, w, h);   // mosaic strip: small mixed glass tiles in 3 rows, grout between
      for (let i = 0; i < 88; i++) for (let r = 0; r < 3; r++) { const gr = g.createLinearGradient(i * cw, r * ch, (i + 1) * cw, (r + 1) * ch); const c = C[(i * 7 + r * 3 + (i % 3)) % 6]; gr.addColorStop(0, c); gr.addColorStop(1, C[(i * 5 + r) % 6]); g.fillStyle = gr; g.fillRect(i * cw + 1.5, r * ch + 1.5, cw - 3, ch - 3); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(i * cw + 2, r * ch + 2, cw - 4, 2); } });
    mt.colorSpace = THREE.SRGBColorSpace; mt.anisotropy = 8; const mp = new THREE.Mesh(new THREE.PlaneGeometry(7.2, .45), new THREE.MeshLambertMaterial({ map: mt })); mp.position.set(3.8, 3.275, 21.425); mp.rotation.y = Math.PI; scene.add(mp); }
  { const BZ = mat('#7a5a2c'), BZ2 = mat('#a07c3e');   // ornate bronze frame: gilt inner lip and carved corner blocks
    box(1.05, 5.35, 4.4, 4.5, 21.36, 21.4, BZ2); box(1.05, 5.35, 6.9, 7.0, 21.36, 21.4, BZ2); box(1.0, 1.1, 4.4, 7.0, 21.36, 21.4, BZ2); box(5.3, 5.4, 4.4, 7.0, 21.36, 21.4, BZ2);
    for (const [x, y] of [[.8, 4.2], [5.3, 4.2], [.8, 6.7], [5.3, 6.7]]) box(x, x + .3, y, y + .5, 21.35, 21.42, BZ); }
  box(.8, 5.6, 4.2, 7.2, 21.42, 21.5, mat('#5b3d22')); box(1.05, 5.35, 4.45, 6.95, 21.38, 21.42, mat('#aebcc1'));
  for (let i = 0; i < 8; i++) box(1.1 + i * .8, 1.45 + i * .8, 1.2 + (i % 2) * .8, 2.7 - (i % 2) * .8, 19.98, 20.0, mat('#3a4150'));
  // shower head + hand shower on the stall wall that borders the toilet (x 4.56), toward the front of the stall
  { const SS = mat('#b8bcc0'); box(4.56, 4.66, 6.0, 6.9, 15.05, 15.15, SS); box(4.56, 5.2, 6.85, 6.95, 15.05, 15.15, SS);
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .06, 20), SS); hd.position.set(5.2, 6.84, 15.1); scene.add(hd);
    box(4.56, 4.62, 3.0, 4.3, 15.32, 15.38, SS); box(4.56, 4.95, 4.2, 4.3, 15.3, 15.4, SS); }
  // shower curtain: white fabric in soft folds with a grey band at the bottom, hung from the rod across the stall entrance, pulled mostly closed
  { const CW = cloth(new THREE.MeshLambertMaterial({ color: '#f5f4ef', side: THREE.DoubleSide }), 1.4), BND = new THREE.MeshLambertMaterial({ color: '#aab6bd', side: THREE.DoubleSide });
    const z0 = 4.62, z1 = 9.1, n = 30, sh = new THREE.Shape(); sh.moveTo(0, 0);
    for (let i = 1; i <= n * 4; i++) { const t = i / (n * 4); sh.lineTo(t * (z1 - z0), Math.sin(t * n * Math.PI * 2) * .07); } for (let i = n * 4; i >= 0; i--) { const t = i / (n * 4); sh.lineTo(t * (z1 - z0), Math.sin(t * n * Math.PI * 2) * .07 + .02); }
    for (const [y0, y1, m] of [[.55, 1.9, BND], [1.9, 6.75, CW]]) { const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); const me = new THREE.Mesh(g, m); me.position.set(z0, y0, 15.62); scene.add(me); }
    for (let k = 0; k < 10; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.06, .012, 6, 12), mat('#c9cdd1')); r.position.set(z0 + k * (z1 - z0) / 9, 6.85, 15.62); scene.add(r); } }
  // rod, towel bar
  box(4.56, 9.14, 6.8, 6.9, 15.59, 15.65, CH); const __cu0 = scene.children.length;   // rod across the front of the stall, over the inner edge of the curb
  xformFrom(__cu0, new THREE.Matrix4().makeTranslation(13.7, 0, 35.2).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  box(.2, .35, 4.2, 4.3, 16, 17.6, CH); box(.22, .3, 2.6, 4.2, 16.2, 17.4, mat('#a9c9cf'));
  { const SSL = mat('#b8bcc0');   // photo 14/15 accessories: toilet paper holder + roll, folding step stool, nickel towel ring with a blue hand towel, toilet seat ring and bowl shadow
    box(3.85, 4.15, 2.2, 2.26, 13.76, 13.95, SSL); { const tp = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .35, 14), mat('#f7f6f1')); tp.rotation.z = Math.PI / 2; tp.position.set(4.0, 2.3, 13.95); scene.add(tp); }
    // (step stool removed on request)
    { const rg = new THREE.Mesh(new THREE.TorusGeometry(.28, .03, 8, 20), SSL); rg.rotation.y = Math.PI / 2; rg.position.set(9.1, 3.6, 18.65); scene.add(rg); }
    box(9.0, 9.12, 2.0, 3.6, 18.4, 18.9, mat('#a9c9cf')); box(9.0, 9.12, 1.9, 2.2, 18.45, 18.85, mat('#9bbcc3'));
    { const sr = new THREE.Mesh(new THREE.TorusGeometry(.55, .06, 8, 24), fab('#fbfaf6')); sr.rotation.x = Math.PI / 2; sr.position.set(3, 1.45, 15); scene.add(sr); } }
  { const dsk = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .02, 18), new THREE.MeshBasicMaterial({ color: '#fffbe8' })); dsk.position.set(4.5, H1 - .03, 17.5); scene.add(dsk); }   // recessed light
}
// Interior French door at the hall entrance (x 9.4 to 13, z 21.7), dining-room side: one white single door with glass panes, hinged on the left jamb and shown open; header and casing
{ const WH2 = mat('#f4f1ea'), GL = new THREE.MeshLambertMaterial({ color: '#dff0ff', transparent: true, opacity: .25, depthWrite: false }), BR = mat('#c9a14a'), DH = 6.8, W = 3.5;
  box(9.3, 13.1, DH, DH + .25, 21.55, 21.85, WH2); box(9.3, 9.45, 0, DH, 21.55, 21.85, WH2); box(12.95, 13.1, 0, DH, 21.55, 21.85, WH2);   // header + casing
  const leaf = (hx, flip) => { const g = new THREE.Group(); g.position.set(hx, 0, 21.7); g.rotation.y = flip ? 1.35 : -1.35; if (flip) g.scale.x = -1;
    const gb = (x0, x1, y0, y1, z0, z1, m) => { const me = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m); me.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(me); };
    gb(.05, .3, .1, DH - .1, -.08, .08, WH2); gb(W - .3, W, .1, DH - .1, -.08, .08, WH2); gb(.05, W, .1, .6, -.08, .08, WH2); gb(.05, W, DH - .4, DH - .1, -.08, .08, WH2);
    gb(.3, W - .3, .6, DH - .4, -.02, .02, GL);
    for (let r = 1; r < 4; r++) gb(.3, W - .3, .6 + r * (DH - 1.0) / 4 - .03, .6 + r * (DH - 1.0) / 4 + .03, -.05, .05, WH2);
    for (let c = 1; c < 3; c++) gb(.3 + c * (W - .6) / 3 - .03, .3 + c * (W - .6) / 3 + .03, .6, DH - .4, -.05, .05, WH2);
    gb(W - .22, W - .14, 3.0, 3.1, -.14, -.1, BR); gb(W - .26, W - .1, 2.9, 3.2, -.1, -.08, BR);
    scene.add(g); };
  leaf(9.45, false); }   // one leaf fills the whole 3.5 ft opening
// Hallway polish: baseboards, one flush ceiling light centered in the downstairs hall, small framed prints
{ const BB = mat('#f4f1ea');
  box(9.6, 9.68, 0, .45, 13.7, 21.7, BB); box(12.72, 12.8, 0, .45, 13.7, 21.7, BB);                       // downstairs hall baseboards
  for (const [x, y, z] of [[11.2, H1 - .05, 17.6]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .12, 18), new THREE.MeshLambertMaterial({ color: '#fffaf0', emissive: '#fff1d0', emissiveIntensity: .5 })); l.position.set(x, y - .06, z); scene.add(l); }
  box(19.72, 19.8, FL2, FL2 + .45, 23, 33.5, BB);       // upstairs hall baseboards
 }
// Upstairs hall closets (right wall), from photos 8, 9 and 11: a pair of white louvered bifolds by the bedroom, a plaster pier with the thermostat and a double switch, then a bank of 6 bifold leaves toward the stairs. Round white wood knobs.
{ const WH = mat('#f6f4ee'), SEAM = mat('#b9b4a6'), RK = mat('#f3f0e8'), Z0 = 23, ZP0 = 25.3, ZP1 = 26.7, Z1 = 33.5, H = 6.9;
  const bank = (a, b, n) => { const w = (b - a) / n; box(19.5, 19.9, FL2, FL2 + H, a, b, WH);
    for (let k = 0; k < n; k++) { louverLeaf('-x', 19.5, a + k * w + .02, a + (k + 1) * w - .02, FL2 + .05, FL2 + H - .05, undefined, true); }
    for (let k = 0; k <= n; k++) box(19.4, 19.5, FL2, FL2 + H, a + k * w - .015, a + k * w + .015, SEAM);
    for (let k = 0; k < n; k += 2) { const z = a + (k + 1) * w; for (const d of [-.16, .16]) { box(19.3, 19.4, FL2 + 3.25, FL2 + 3.5, z + d - .125, z + d + .125, RK); } }   // one knob each side of every closing seam
    box(19.38, 19.5, FL2 + H, FL2 + H + .1, a - .05, b + .05, WH); };
  bank(Z0, ZP0, 2); bank(ZP1, Z1, 6);
  box(19.5, 19.6, FL2, FL2 + H + .1, ZP0, ZP1, mat('#e9e3d4'));                                                                       // plaster pier
  box(19.4, 19.5, FL2 + 4.3, FL2 + 5.4, 25.62, 26.38, mat('#f4f1ea')); { const d = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .14, 24), mat('#aeb3b8')); d.rotation.z = Math.PI / 2; d.position.set(19.33, FL2 + 4.85, 26); scene.add(d);
    const dsp = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .02, 24), mat('#3a8dff', { emissive: '#2f7dff', emissiveIntensity: 1.2 })); dsp.rotation.z = Math.PI / 2; dsp.position.set(19.255, FL2 + 4.85, 26); scene.add(dsp); }   // round thermostat with a blue display
  box(19.4, 19.46, FL2 + 3.35, FL2 + 4.0, 25.72, 26.28, mat('#f4f1ea')); box(19.36, 19.4, FL2 + 3.5, FL2 + 3.85, 25.78, 25.98, mat('#e2ddd0')); box(19.36, 19.4, FL2 + 3.5, FL2 + 3.85, 26.02, 26.22, mat('#e2ddd0')); }   // double light switch
// Master French doors (back wall): white, 4 panels. The outer two stay fixed, the middle two are held open into the room (white frames, glass panes, brass lever handles)
{ const BR = mat('#c9a14a'), Y = FL2 + .2, x0 = 10.5, pw = 2.25, GLS = new THREE.MeshLambertMaterial({ color: '#dff0ff', transparent: true, opacity: .22, depthWrite: false });
  for (const k of [0, 3]) { const a = x0 + k * pw; box(a + .04, a + pw - .04, Y + 3.4, Y + 3.55, .1, .2, M.white); box(a + .04, a + pw - .04, Y + .5, Y + .65, .1, .2, M.white); box(a + .04, a + pw - .04, Y + 6.4, Y + 6.55, .1, .2, M.white); }
  for (const [hx, d] of [[x0 + pw, 1], [x0 + 3 * pw, -1]]) {   // hinge x and which way the leaf sits; leaf plane is nearly square to the wall, 2.2 ft deep
    const lx0 = d > 0 ? hx + .1 : hx - .22, lx1 = lx0 + .12, z0 = .3, z1 = 2.5;
    box(lx0, lx1, Y, Y + 7.2, z0, z0 + .2, M.white); box(lx0, lx1, Y, Y + 7.2, z1 - .2, z1, M.white);                       // stiles
    for (const [ya, yb] of [[0, .5], [3.35, 3.5], [6.7, 7.2]]) box(lx0, lx1, Y + ya, Y + yb, z0, z1, M.white);               // rails
    for (const [ya, yb] of [[.5, 3.35], [3.5, 6.7]]) box(lx0 + .04, lx1 - .04, Y + ya, Y + yb, z0 + .2, z1 - .2, GLS);       // glass panes
    const kx = d > 0 ? lx1 : lx0; box(kx - (d > 0 ? 0 : .05), kx + (d > 0 ? .05 : 0), Y + 3.15, Y + 3.9, z1 - .3, z1 - .22, BR); box(kx - .02 + d * .04, kx + .02 + d * .4, Y + 3.5, Y + 3.6, z1 - .3, z1 - .22, BR); } }
// Master bedroom (photos 2-4): king bed (dark teal frame, striped duvet) with black slat headboard on the right wall, lamp nightstands, dresser, armoire, desk with monitors by the back doors, fan
{ const FR = mat('#2f5a5c'), WD2 = mat('#4a2f22'), HONEY = mat('#a9763d'), Y = FL2;
  const dv = tex(128, 128, (g, w, h) => { g.fillStyle = '#efe9da'; g.fillRect(0, 0, w, h); for (let y = 4; y < h; y += 32) { g.fillStyle = '#2f2f33'; g.fillRect(0, y, w, 9); g.fillStyle = '#3a3a3e'; for (let k = 1; k < 4; k++) g.fillRect(0, y + 9 + k * 5, w, 1.5); } });
  dv.repeat.set(1, 1); const DM = new THREE.MeshLambertMaterial({ map: dv });
  box(13.2, 19.8, Y, Y + 1.0, 7.5, 13.9, FR); box(13.3, 19.7, Y + 1.0, Y + 1.7, 7.6, 13.8, mat('#f3f0e8'));        // frame + mattress
  box(13.15, 19.7, Y + 1.7, Y + 1.95, 7.55, 13.85, DM); box(13.15, 13.4, Y + 1.0, Y + 1.95, 7.55, 13.85, DM); box(13.15, 19.7, Y + 1.0, Y + 1.95, 7.5, 7.7, DM); box(13.15, 19.7, Y + 1.0, Y + 1.95, 13.7, 13.9, DM);   // duvet + drops
  for (const z of [8.5, 10.7, 12.9]) { pillowMesh(1.2, .85, 2.3, cloth(new THREE.MeshLambertMaterial({ map: dv })), 19.0, Y + 2.2, z, 0, .04, 0); }
  box(19.75, 19.95, Y + 1.0, Y + 4.4, 7.3, 14.1, mat('#1d1d22')); for (let k = 0; k < 4; k++) box(19.7, 19.75, Y + 1.5 + k * .7, Y + 1.65 + k * .7, 7.3, 14.1, mat('#33333a'));   // slat headboard
  col(13.2, 19.8, 7.5, 13.9, 2);
  for (const z0 of [5.4, 14.3]) { box(18.4, 19.9, Y, Y + 2.1, z0, z0 + 1.7, HONEY); box(18.3, 20, Y + 2.1, Y + 2.2, z0 - .05, z0 + 1.75, WD2); box(18.4, 18.5, Y + .3, Y + 1.6, z0 + .1, z0 + 1.6, mat('#8f6030')); col(18.3, 20, z0 - .05, z0 + 1.75, 2);   // nightstand
    const lb = new THREE.Mesh(new THREE.CylinderGeometry(.24, .2, .65, 12), mat('#5c9a96')); lb.position.set(19.2, Y + 2.55, z0 + .85); scene.add(lb);
    const ls = new THREE.Mesh(new THREE.CylinderGeometry(.35, .5, .55, 18, 1, true), new THREE.MeshLambertMaterial({ color: '#efe8d4', emissive: '#e0d3a8', emissiveIntensity: .4, side: THREE.DoubleSide })); ls.position.set(19.2, Y + 3.2, z0 + .85); scene.add(ls); lampReg(ls); }
  // chest of drawers on the right wall by the door (honey oak): plinth, 5 drawer rows x 2 columns with brass pulls, overhanging top, decor
  { const HC = mat('#a9763d'), HD = mat('#b98448'), HT = mat('#8f6030'), BRS = mat('#c9a14a');
    box(18.3, 19.9, Y, Y + .25, 16.5, 20.5, HT); box(18.2, 19.9, Y + .25, Y + 3.0, 16.4, 20.6, HC);
    box(18.0, 20.0, Y + 3.0, Y + 3.14, 16.3, 20.7, HT);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) { const z0 = 16.5 + c * 2.0, yy = Y + .32 + r * .52;
      box(18.12, 18.2, yy, yy + .46, z0, z0 + 1.9, HD); box(18.1, 18.12, yy + .08, yy + .38, z0 + .1, z0 + 1.8, HC);
      box(18.04, 18.1, yy + .2, yy + .26, z0 + .75, z0 + 1.15, BRS); }
    col(18.0, 20, 16.3, 20.7, 2);
    { const pl = new THREE.Mesh(new THREE.SphereGeometry(.35, 10, 8), mat('#3f7a40')); pl.position.set(19.3, Y + 3.7, 17.2); scene.add(pl); box(19.15, 19.45, Y + 3.14, Y + 3.45, 17.05, 17.35, mat('#e8e4dc'));
      box(18.9, 19.6, Y + 3.14, Y + 3.3, 18.7, 19.8, mat('#d8c9a8')); box(19.1, 19.4, Y + 3.3, Y + 4.1, 19.9, 20.3, fab('#4a6a8a')); } }
  // long dark dresser on the left (bathroom) wall, facing the bed: dark walnut, 3 small drawers over 3 wide ones, brass pulls, plant + basket on top, two wall candle sconces
  { const DW = mat('#4a2c1a'), DT = mat('#3a2012'), BRS = mat('#c9a14a'), X0 = 8.2, X1 = 10.1, Z0 = 8.6, Z1 = 14.4;
    box(X0 + .1, X1 - .1, Y, Y + .3, Z0 + .1, Z1 - .1, DT); box(X0, X1, Y + .3, Y + 3.0, Z0, Z1, DW); box(X0, X1 + .1, Y + 3.0, Y + 3.15, Z0 - .1, Z1 + .1, DT);
    const w = (Z1 - Z0) / 3; const ring = (x, y, z) => { const t = new THREE.Mesh(new THREE.TorusGeometry(.1, .022, 6, 12), BRS); t.rotation.y = Math.PI / 2; t.position.set(x, y, z); scene.add(t); };
    for (let c = 0; c < 3; c++) { const a = Z0 + c * w + .08, bz = Z0 + (c + 1) * w - .08; box(X1, X1 + .05, Y + 2.3, Y + 2.9, a, bz, DT); ring(X1 + .08, Y + 2.55, (a + bz) / 2); }
    for (let r = 0; r < 3; r++) { const yy = Y + .4 + r * .62; box(X1, X1 + .05, yy, yy + .56, Z0 + .08, Z1 - .08, DT); for (const f of [.3, .7]) ring(X1 + .08, yy + .27, Z0 + (Z1 - Z0) * f); box(X1 + .05, X1 + .06, yy + .05, yy + .51, Z0 + .18, Z1 - .18, DW); }
    col(X0 - .1, X1 + .1, Z0 - .1, Z1 + .1, 2);
    if (!BLENDER) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(.22, .17, .3, 10), mat('#d9d4c6')); pot.position.set(9.0, Y + 3.3, 9.3); scene.add(pot); for (let i = 0; i < 6; i++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(.2, 8, 6), mat('#3f8f46')); lf.scale.set(1, 1.2, 1); lf.position.set(9.0 + Math.cos(i) * .22, Y + 3.7 + (i % 3) * .12, 9.3 + Math.sin(i) * .22); scene.add(lf); }
      const bk = new THREE.Mesh(new THREE.CylinderGeometry(.55, .45, .4, 12), mat('#d6c7a4')); bk.position.set(9.1, Y + 3.35, 11.4); scene.add(bk); const bg = new THREE.Mesh(new THREE.SphereGeometry(.5, 10, 8), mat('#c9b98e')); bg.scale.set(1, .6, 1); bg.position.set(9.1, Y + 3.7, 11.4); scene.add(bg); }
    for (const z of [9.6, 13.2]) { box(8.2, 8.4, Y + 4.9, Y + 5.3, z - .22, z + .22, mat('#d9cfb8')); box(8.4, 8.5, Y + 5.3, Y + 5.7, z - .05, z + .05, mat('#f3ecd8')); box(8.2, 8.55, Y + 4.7, Y + 4.9, z - .15, z + .15, mat('#8a6a3a')); }
    box(8.2, 8.3, Y + 5.0, Y + 6.0, 11.2, 12.0, mat('#2a2a2e')); }
  // armoire (honey wood) beside the bath door
  box(8.6, 10.4, Y, Y + 5.6, 19.2, 21.5, HONEY); for (const z of [19.9, 20.8]) box(8.55, 8.62, Y + 3.1, Y + 5.4, z - .4, z + .4, mat('#b98448')); for (let r = 0; r < 3; r++) box(8.55, 8.62, Y + .3 + r * .9, Y + 1.1 + r * .9, 19.3, 21.4, mat('#98672f')); col(8.5, 10.4, 19.2, 21.5, 2);
  // desk with two monitors and a laptop, task chair, by the back doors
  // desk turned 90 degrees: runs along z, chair against the left wall facing it, monitors face the chair
  box(10.5, 12.7, Y + 2.5, Y + 2.62, .4, 4.6, mat('#d9b987')); for (const z of [.5, 4.5]) box(10.6, 10.74, Y, Y + 2.5, z - .08, z + .08, mat('#f1f1ee')); for (const z of [.5, 4.5]) box(12.45, 12.6, Y, Y + 2.5, z - .08, z + .08, mat('#f1f1ee')); box(10.6, 12.6, Y + 2.3, Y + 2.4, .5, 4.5, mat('#f1f1ee'));
  for (const z of [.9, 2.35]) { box(10.95, 11.02, Y + 3.0, Y + 4.1, z, z + 1.2, mat('#101114')); box(10.98, 11.1, Y + 2.62, Y + 3.0, z + .55, z + .65, mat('#333')); }
  box(11.3, 12.2, Y + 2.62, Y + 2.68, 2.6, 3.7, mat('#2b2b2f')); box(11.4, 12.1, Y + 2.62, Y + 2.66, 3.9, 4.2, mat('#d4d4d6'));
  { const cs = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .15, 14), mat('#1d2d4f')); cs.position.set(9.5, Y + 1.7, 2.7); scene.add(cs); box(8.95, 9.1, Y + 1.8, Y + 3.5, 2.35, 3.05, mat('#1d2d4f')); box(9.47, 9.53, Y, Y + 1.6, 2.67, 2.73, mat('#222')); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; box(9.5 + Math.cos(a) * .35 - .03, 9.5 + Math.cos(a) * .35 + .03, Y, Y + .12, 2.7 + Math.sin(a) * .35 - .03, 2.7 + Math.sin(a) * .35 + .03, mat('#222')); } }
  col(10.5, 12.7, .4, 4.6, 2); col(8.9, 10.1, 2.1, 3.3, 2);
  // reading armchair
  box(17.6, 19.2, Y, Y + 1.0, .8, 2.4, mat('#cfc3ae')); box(17.6, 19.2, Y + 1.0, Y + 2.6, .6, 1.1, mat('#cfc3ae')); box(17.5, 17.8, Y, Y + 1.8, .8, 2.4, mat('#cfc3ae')); col(17.5, 19.2, .6, 2.4, 2);
  // striped pillow shams and a fold-back throw on the bed, nightstand clutter (photos 2-4)
  { const sp = tex(64, 64, (g, w, h) => { g.fillStyle = '#f1ece0'; g.fillRect(0, 0, w, h); for (let y = 4; y < h; y += 9) { g.fillStyle = '#3a3a3e'; g.fillRect(0, y, w, 2); } }); const SM = cloth(new THREE.MeshLambertMaterial({ map: sp }));
    for (const z of [8.7, 11.1, 12.9]) { pillowMesh(.9, .7, 1.55, SM, 19.05, Y + 2.5, z, 0, .05, -.25); }
    box(13.15, 14.3, Y + 1.96, Y + 2.04, 7.6, 13.8, fab('#d9d4c8'));
    box(18.6, 19.3, Y + 2.2, Y + 2.35, 5.5, 6.1, fab('#4a6a8a')); box(18.65, 19.2, Y + 2.35, Y + 2.48, 5.55, 6.05, fab('#c8b48a')); box(18.7, 18.95, Y + 2.2, Y + 2.5, 15.0, 15.4, mat('#222')); box(18.9, 19.3, Y + 2.2, Y + 2.3, 15.6, 16.1, mat('#e8e4dc'));
    const ck = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .08, 14), mat('#2a2a2a')); ck.rotation.z = Math.PI / 2; ck.position.set(18.7, Y + 2.35, 6.9); scene.add(ck); }
  // roller shades half down on the French doors, crucifix over the headboard, black ladder bookshelf by the armchair (photo 2)
  { const SH = mat('#efe6d2'); box(10.6, 19.4, Y + 6.75, Y + 7.15, .28, .32, SH); box(10.6, 19.4, Y + 6.7, Y + 6.75, .26, .34, mat('#d6cbb2')); box(10.55, 19.45, Y + 7.15, Y + 7.3, .24, .4, mat('#e8e0cc'));
    box(19.74, 19.8, Y + 5.6, Y + 6.5, 10.65, 10.75, mat('#3a2a22')); box(19.74, 19.8, Y + 6.0, Y + 6.1, 10.5, 10.9, mat('#3a2a22'));
    const BK = mat('#1b1b1e'); box(19.7, 19.8, Y, Y + 5.2, 2.7, 3.7, BK); box(19.3, 19.8, Y, Y + 5.2, 2.7, 2.78, BK); box(19.3, 19.8, Y, Y + 5.2, 3.62, 3.7, BK); for (let k = 0; k < 6; k++) box(19.3, 19.8, Y + .1 + k * .98, Y + .16 + k * .98, 2.7, 3.7, mat('#2c2c32'));
    const BC = ['#8a3a2a', '#3e6a8a', '#c8b48a', '#4a7a4a', '#d8d2c0', '#a8663a', '#2e3f6a']; for (let k = 0; k < 5; k++) { let z = 2.82; for (let n = 0; n < 6; n++) { const w = .09 + ((n * 7 + k * 3) % 4) * .025, h = .55 + ((n + k) % 3) * .12; box(19.42, 19.72, Y + .16 + k * .98, Y + .16 + k * .98 + h, z, z + w, mat(BC[(n + k * 2) % 7])); z += w + .01; if (z > 3.45) break; } }
    col(19.2, 19.9, 2.6, 3.8, 2); }
  const fi0 = scene.children.length;   // the fan rides up with the pitched ceiling
  // modern ceiling fan
  { const g = new THREE.Group(); g.position.set(14.2, TALL - 1.0, 10.7); const hub = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .3, 20), mat('#222226')); g.add(hub);
    for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(2.6, .04, .5), mat('#303034')); bl.position.set(1.55, 0, 0); const pv = new THREE.Group(); pv.rotation.y = i * Math.PI * 2 / 3; pv.add(bl); g.add(pv); }
    const dm = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .22, 20), new THREE.MeshBasicMaterial({ color: '#f6f2e4' })); dm.position.set(14.2, TALL - 1.25, 10.7); scene.add(dm);
    box(14.17, 14.23, TALL - .9, TALL, 10.67, 10.73, mat('#222')); box(13.7, 14.7, TALL - .06, TALL, 10.2, 11.2, mat('#e9e6df')); const bw = new THREE.Mesh(new THREE.SphereGeometry(.42, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#f4f0e0', emissive: '#f0e4c0', emissiveIntensity: .5 })); bw.position.set(14.2, TALL - 1.2, 10.7); scene.add(bw); box(14.19, 14.21, TALL - 1.4, TALL - 1.2, 10.5, 10.9, mat('#222')); for (let i = 0; i < 3; i++) { const ir = new THREE.Mesh(new THREE.BoxGeometry(.5, .05, .16), mat('#17171a')); const pv = new THREE.Group(); pv.rotation.y = i * Math.PI * 2 / 3; ir.position.set(.55, .0, 0); pv.add(ir); g.add(pv); } scene.add(g); fans.push(g); }
  for (let k = fi0; k < scene.children.length; k++) scene.children[k].position.y += 4.5 * 10.7 / 21.7;
}
function xformFrom(i0, M) { // move every mesh added since index i0 by the matrix M (used to re-place a built-up fixture)
  for (const m of scene.children.slice(i0)) { if (!m.isMesh) continue; m.geometry = m.geometry.clone(); m.updateMatrix(); m.matrix.premultiply(M); m.matrix.decompose(m.position, m.quaternion, m.scale); } }
function bathGroup(i0) { // turn the vanity set (built along the front wall) 90 degrees onto the left wall, shortened to 3.6 ft
  const g = new THREE.Group(); g.scale.set(.6, 1, 1); g.rotation.y = -Math.PI / 2; g.position.set(21.7, 0, 17.78); g.updateMatrix();
  for (const m of scene.children.slice(i0)) { if (!m.isMesh) continue; m.geometry = m.geometry.clone(); m.updateMatrix(); m.matrix.premultiply(g.matrix); m.matrix.decompose(m.position, m.quaternion, m.scale); } }
{ const BK = mat('#141416'); for (const z0 of [21.28, 21.9]) { box(4.95, 5.2, FL2 + 3.0, FL2 + 3.25, z0, z0 + .22, BK); const kn = new THREE.Mesh(new THREE.SphereGeometry(.15, 10, 8), BK); kn.position.set(5.08, FL2 + 3.12, z0 === 21.28 ? 21.22 : 22.18); scene.add(kn); }
  box(2.7, 2.8, FL2, FL2 + 6.9, 21.4, 21.55, M.white); box(5.4, 5.5, FL2, FL2 + 6.9, 21.4, 21.55, M.white); box(2.7, 5.5, FL2 + 6.8, FL2 + 6.9, 21.4, 21.55, M.white); }   // loft side: white door, black knob, casing
// Master bath (photo 9): navy vanity with white marble top, arched black-frame mirror with vanity light, glass shower on black arabesque tile with a wood bench, orange mat, toilet
const __vs = scene.children.length;
box(.2, 6.2, FL2, FL2 + 2.9, 19.7, 21.5, mat('#232a39')); { const mt = tex(256, 128, (g, w, h) => { g.fillStyle = '#eceae6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 22; i++) { g.strokeStyle = 'rgba(' + (95 + rnd() * 40 | 0) + ',' + (98 + rnd() * 40 | 0) + ',' + (105 + rnd() * 40 | 0) + ',' + (.25 + rnd() * .3) + ')'; g.lineWidth = .6 + rnd() * 1.6; g.beginPath(); let x = rnd() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (rnd() - .35) * 22; y += 8 + rnd() * 10; g.lineTo(x, y); } g.stroke(); } });
  const MM = new THREE.MeshLambertMaterial({ map: mt }); box(.2, 6.2, FL2 + 2.9, FL2 + 3.05, 19.5, 21.6, MM); box(.2, 6.2, FL2 + 3.05, FL2 + 3.35, 21.5, 21.6, MM);   // veined carrara top + backsplash
  { const NV = mat('#1a2030'), SL = mat('#b5b8bc'); for (let c = 0; c < 4; c++) { const x0 = .4 + c * 1.45; box(x0, x0 + 1.35, FL2 + .3, FL2 + 2.8, 19.62, 19.7, NV); box(x0 + .1, x0 + 1.25, FL2 + .4, FL2 + 2.7, 19.6, 19.62, mat('#252d42')); box(x0 + .5, x0 + .85, FL2 + 2.4, FL2 + 2.46, 19.56, 19.6, SL); }
    box(.2, 6.2, FL2, FL2 + .3, 19.6, 21.5, mat('#10131c')); } } col(.2, 2.3, 17.8, 21.6, 2);
{ const Y = FL2, BLK = mat('#16161a'), CHR = mat('#c4c8cc');
  box(1.3, 3.6, Y + 3.05, Y + 3.1, 20.0, 21.2, mat('#eeeceA')); box(2.3, 2.45, Y + 3.1, Y + 3.7, 21.15, 21.3, CHR);                                                     // sink + faucet
  { const rr = (x0, x1, y0, y1, r) => { const sh = new THREE.Shape(); sh.moveTo(x0 + r, y0); sh.lineTo(x1 - r, y0); sh.quadraticCurveTo(x1, y0, x1, y0 + r); sh.lineTo(x1, y1 - r); sh.quadraticCurveTo(x1, y1, x1 - r, y1); sh.lineTo(x0 + r, y1); sh.quadraticCurveTo(x0, y1, x0, y1 - r); sh.lineTo(x0, y0 + r); sh.quadraticCurveTo(x0, y0, x0 + r, y0); return new THREE.ShapeGeometry(sh, 10); };
    const fr = new THREE.Mesh(rr(1.0, 5.6, Y + 4.4, Y + 7.8, 1.1), new THREE.MeshBasicMaterial({ color: '#16161a', side: THREE.DoubleSide })); fr.rotation.y = Math.PI; fr.position.set(6.6, 0, 21.45); scene.add(fr);
    const mi = new THREE.Mesh(rr(1.2, 5.4, Y + 4.6, Y + 7.6, .95), new THREE.MeshBasicMaterial({ color: '#b6cbd2', side: THREE.DoubleSide })); mi.rotation.y = Math.PI; mi.position.set(6.6, 0, 21.42); scene.add(mi); } { const mt2 = tex(128, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#dfeaee'); gr.addColorStop(.45, '#9fb3ba'); gr.addColorStop(.6, '#e8f0f2'); gr.addColorStop(1, '#8fa5ad'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
   }                                                      // arched-frame mirror (rectangle with dark frame)
  for (const x of [1.8, 3.3, 4.8]) { box(x - .05, x + .05, Y + 8.1, Y + 8.3, 21.3, 21.5, BLK); const gb = new THREE.Mesh(new THREE.SphereGeometry(.16, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe9b0' })); gb.position.set(x, Y + 7.95, 21.25); scene.add(gb); const gs = new THREE.Mesh(new THREE.CylinderGeometry(.22, .17, .5, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#f3efe0', transparent: true, opacity: .35, side: THREE.DoubleSide })); gs.position.set(x, Y + 7.95, 21.25); scene.add(gs); box(x - .06, x + .06, Y + 7.65, Y + 7.72, 21.2, 21.3, mat('#8a6a3a')); }
  bathGroup(__vs);
  // glass shower at the far end (back wall), shower head on the left wall, wood bench against the right wall. Moved 3 ft right so it touches the right wall (seen from the loft door).
  const __ms0 = scene.children.length;
  for (const [x0, x1, z0, z1] of [[.4, 5.0, 16.1, 16.2]]) box(x0, x1, Y, Y + 6.8, z0, z1, new THREE.MeshBasicMaterial({ color: '#cfe6ee', transparent: true, opacity: .22, depthWrite: false })); box(3.1, 3.25, Y + 3.0, Y + 4.3, 16.05, 16.3, CHR); box(4.95, 5.05, Y + .12, Y + 6.8, 14, 16.2, mat('#ecebe6'));
  box(.4, 5.0, Y + .02, Y + .12, 14, 16.2, mat('#1c1c20')); box(.4, 5.0, Y + .12, Y + 6.8, 13.9, 14, mat('#ecebe6')); box(.2, .4, Y + .12, Y + 6.8, 14, 16.2, mat('#ecebe6'));
  box(.4, 1.4, Y + 6.4, Y + 6.5, 14.8, 15.1, CHR); box(.4, .5, Y + 6.5, Y + 6.75, 14.9, 15.0, CHR);                                                                   // rain head + arm
  box(3.9, 4.9, Y + 1.45, Y + 1.6, 14.3, 15.9, mat('#9a6a3a')); for (const bz of [14.4, 15.7]) box(4.0, 4.1, Y + .12, Y + 1.45, bz, bz + .1, mat('#9a6a3a')), box(4.7, 4.8, Y + .12, Y + 1.45, bz, bz + .1, mat('#9a6a3a')); // wood bench
  col(3.4, 8.1, 13.4, 15.6, 2);
  { const GR = mat('#c9c8c2'), Y = FL2, CHR = mat('#c4c8cc'); for (let y = .7; y < 6.8; y += .7) { box(.4, 5.0, Y + y, Y + y + .03, 14.0, 14.03, GR); box(.4, .43, Y + y, Y + y + .03, 14, 16.2, GR); }   // subway tile grid, niche, valve
    for (let x = .8; x < 5.0; x += .7) box(x, x + .03, Y + .12, Y + 6.8, 14.0, 14.03, GR); for (let z = 14.5; z < 16.2; z += .7) box(.4, .43, Y + .12, Y + 6.8, z, z + .03, GR);
    box(1.0, 1.9, Y + 3.0, Y + 4.4, 14.0, 14.04, mat('#a9a8a2')); box(1.05, 1.85, Y + 3.05, Y + 4.35, 14.04, 14.06, mat('#e8e6e0')); box(1.05, 1.85, Y + 3.7, Y + 3.74, 14.04, 14.08, GR);
    box(.4, .55, Y + 3.2, Y + 3.8, 15.5, 15.65, CHR); box(.4, .65, Y + 3.6, Y + 3.7, 15.45, 15.7, CHR); }
  xformFrom(__ms0, new THREE.Matrix4().makeTranslation(3.0, 0, -.6));
  furn(1.5, 17, 1.3, 1.6, 1.3, M.white, { y: Y, c: false }); box(.4, .9, Y, Y + 1.3, 16.3, 17.7, M.white); box(.9, 1.0, Y + 1.3, Y + 1.9, 16.3, 17.7, M.white); col(.3, 2.2, 16.2, 17.8, 2);   // toilet
  box(2.4, 4.0, Y + .02, Y + .06, 16.4, 17.9, mat('#d98a2a'));                                                                                                          // orange bath mat
  box(7.9, 8.0, Y + 4.0, Y + 4.1, 16.5, 17.7, CHR); box(7.88, 7.96, Y + 2.2, Y + 4.0, 16.6, 17.6, mat('#f4f1e8')); }
// White baseboards in the master bedroom and upstairs hall (inner wall faces), skipping door openings
{ const BB = mat('#f4f1ea'), Y = FL2, h = .45;
  for (const [a, b] of [[.2, 4], [6.7, 15.5], [18.2, 21.5]]) box(8.4, 8.47, Y, Y + h, a, b, BB);              // left wall
  for (const [a, b] of [[8.4, 15], [17.7, 19.8]]) box(a, b, Y, Y + h, 21.43, 21.5, BB);                        // wall to loft/hall
  box(8.4, 10.5, Y, Y + h, .2, .27, BB); box(19.73, 19.8, Y, Y + h, .2, 7.3, BB); box(19.73, 19.8, Y, Y + h, 14.1, 21.5, BB);
  box(14.2, 14.27, Y, Y + h, 21.9, 26.62, BB); box(14.2, 14.27, Y, Y + h, 29.68, 35, BB); }
// Master bath vanity dressing (photo 10): wicker baskets under the drawers, rug in front of the vanity, counter clutter, gooseneck faucet, paper holder
const __vs2 = scene.children.length;
{ const Y = FL2, WK = mat('#a9783f'), CHR = mat('#c4c8cc');
  box(1.6, 4.8, Y + .02, Y + .05, 17.9, 19.3, mat('#d98a2a'));
  for (let i = 0; i < 3; i++) { box(1.2 + i * 1.5, 2.4 + i * 1.5, Y + .3, Y + .85, 19.2, 19.7, WK); box(1.3 + i * 1.5, 2.3 + i * 1.5, Y + .75, Y + .9, 19.3, 19.65, mat(['#e8e3d4', '#c9a878', '#f0ece0'][i])); }
  box(2.25, 2.4, Y + 3.1, Y + 3.8, 21.2, 21.3, CHR); box(2.25, 2.4, Y + 3.7, Y + 3.8, 20.8, 21.3, CHR);
  for (const [x, h, c] of [[4.6, .8, '#2a5a9a'], [4.85, .55, '#f0f0f0'], [5.1, .45, '#2a9a7a'], [3.9, .4, '#d9d4c6']]) box(x, x + .22, Y + 3.05, Y + 3.05 + h, 21.1, 21.32, mat(c));
  const mr = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .04, 16), mat('#222')); mr.rotation.x = Math.PI / 2; mr.position.set(5.5, Y + 3.7, 21.3); scene.add(mr);
  }
bathGroup(__vs2);
// Round 3 polish: flush stair light, framed prints on the upstairs hall, wall AC vent, closet ceiling light and basket
{ const Y = FL2, FRM = mat('#2a211b');
  { const SB = mat('#17171a'), SG = mat('#f1efe4', { emissive: '#ffe2a0', emissiveIntensity: .7, transparent: true, opacity: .92 });   // matching sconce at the foot of the stairs (no ceiling lights in the stairwell)
    box(18.15, 18.65, 5.9, 6.55, 32.4, 32.52, SB); box(18.15, 18.65, 5.95, 6.4, 32.52, 32.7, SB); box(18.32, 18.5, 4.7, 6.0, 32.52, 32.66, SG);
    const pl2 = new THREE.PointLight('#ffe9c0', .5, 12); pl2.position.set(18.4, 5.6, 33.2); scene.add(pl2); }
  box(21.42, 21.5, Y + 7.3, Y + 8.1, 17.9, 19.2, mat('#e9e6df')); for (let k = 0; k < 5; k++) box(21.38, 21.42, Y + 7.4 + k * .14, Y + 7.48 + k * .14, 18.0, 19.1, mat('#b9b6ae'));
  const cl = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .12, 20), new THREE.MeshLambertMaterial({ color: '#fffaf0', emissive: '#fff4d8', emissiveIntensity: .8 })); cl.position.set(4, TALL - .08, 8); scene.add(cl);
  }
// Master closet (photo 11): white wire shelves, luggage, a black safe, a white drawer tower, a laundry basket
{ const GW = plaster(mat('#e3e6e8')), Y = FL2;   // cool grey-white liner on the closet walls (photo 11), wire shelves with front rails and brackets
  box(.2, .24, Y, Y + 9, .2, 12.8, GW); box(.2, 8.0, Y, Y + 9, .2, .24, GW); box(7.96, 8.0, Y, Y + 9, .2, 4, GW); box(7.96, 8.0, Y, Y + 9, 6.7, 12.8, GW); box(.2, 8.0, Y, Y + 9, 12.76, 12.8, GW);
  for (let z = .35; z < 12.7; z += .45) box(.24, 1.3, Y + 6.3, Y + 6.34, z, z + .03, M.white); box(1.27, 1.3, Y + 6.28, Y + 6.38, .3, 12.7, M.white);   // upper wire shelf
  for (const y of [3.2, 6.3]) { box(1.2, 1.28, Y + y - .02, Y + y + .1, .3, 12.7, M.white); box(.24, .3, Y + y, Y + y + .1, .3, 12.7, M.white);
    for (let z = 1; z < 12.6; z += 2.4) box(.24, .3, Y + y - .7, Y + y, z, z + .06, M.white); }          // front rail, back rail, brackets
  for (let z = .4; z < 12.7; z += .45) box(.24, 1.2, Y + 3.2, Y + 3.25, z, z + .03, M.white);             // lower wire shelf bars
  box(.24, 1.2, Y + 3.2, Y + 3.24, .3, 12.7, mat('#dfe3e6', { transparent: true, opacity: .5 })); }
col(.2, 1.2, .3, 12.7, 2);

/* ---------- Rooms menu + photos ---------- */
const P = n => `photos/${String(n).padStart(2, '0')}.jpg`;
const SPOTS = [
  { id: 'living', name: 'Living room', grp: 'Downstairs', at: [13.5, 48.3, 0.75, 1], photos: [1, 8] },
  { id: 'kitchen', name: 'Kitchen', grp: 'Downstairs', at: [9.0, 31, Math.PI / 2 + .35, 1], photos: [5, 6] },
  { id: 'dining', name: 'Dining', grp: 'Downstairs', at: [14.5, 33, 1.25, 1], photos: [7] },
  { id: 'bed1', name: 'Bedroom 2 · queen', grp: 'Downstairs', at: [9, 11, -.5, 1], photos: [12, 13] },
  { id: 'bath1', name: 'Bathroom 2', grp: 'Downstairs', at: [7.6, 18.4, Math.PI - .35, 1], photos: [14, 15, 16] },
  { id: 'landing', name: 'Upstairs landing', grp: 'Upstairs', at: [18, 33, .0, 2], photos: [8] },
  { id: 'loft', name: 'Locked loft door', grp: 'Upstairs', at: [17.5, 28.2, Math.PI / 2, 2], photos: [] },
  { id: 'master', name: 'Master bedroom · king', grp: 'Upstairs', at: [15.5, 19, -.15, 2], photos: [2, 3, 4] },
  { id: 'mbath', name: 'Master bath', grp: 'Upstairs', at: [4.1, 20.3, .12, 2], photos: [9, 10] },
  { id: 'closet', name: 'Master closet', grp: 'Upstairs', at: [5, 9, Math.PI / 2, 2], photos: [11] },
  { id: 'backyard', name: 'Back gate, oaks & lake', grp: 'Around', at: [13.1, -12, 0.15, 1], photos: [28, 29] },
  { id: 'street', name: 'Front of house (street)', grp: 'Around', at: [10, 84, 0, 1], photos: [30, 17] },
  { id: 'walkway', name: 'Front walkway & door', grp: 'Around', at: [16.2, 63, 0.05, 1], photos: [17] },
  { id: 'park', name: 'Snapper Creek Park ✈', grp: 'Around', at: [1478, 225, -2.6, 1], photos: [] },
  { id: 'outside', name: 'Outside & community', grp: 'Around', at: [14, 48, Math.PI, 1], photos: [17, 18, 30, 31, 28, 29, 32] },
];
const REGIONS = [ // for the "where am I" label
  ['park', 1400, 1800, 160, 470, 0],
  ['living', 0, 16, 35, 50, 1], ['stairs', 16, 20, 35, 50, 0], ['dining', 0, 20, 31.5, 35, 1], ['kitchen', 0, 20, 21.7, 31.5, 1],   // kitchen label runs to z 31.5 so the Kitchen spot (z 31) reads Kitchen
 
  ['bath1', 0, 9.4, 13.5, 21.7, 1], ['hall1', 9.4, 13, 13.5, 21.7, 1], ['closets', 13, 20, 13.5, 21.7, 1], ['bed1', 0, 20, 0, 13.5, 1],
  ['master', 8.2, 20, 0, 21.7, 2], ['closet', 0, 8.2, 0, 13, 2], ['mbath', 0, 8.2, 13, 21.7, 2], ['loft', 0, 14, 21.7, 35, 2], ['hall2', 14, 20, 21.7, 35, 2],
];
const LABEL = { living: 'Living room', stairs: 'Stairs', dining: 'Dining', kitchen: 'Kitchen', bath1: 'Bathroom 2', hall1: 'Hallway', bed1: 'Bedroom 2', master: 'Master bedroom', closet: 'Master closet', mbath: 'Master bath', loft: 'Loft', hall2: 'Upstairs hallway', park: 'Snapper Creek Park' };
const SPOT_OF = { park: 'park', living: 'living', stairs: 'landing', dining: 'dining', kitchen: 'kitchen', bath1: 'bath1', hall1: 'bed1', bed1: 'bed1', master: 'master', closet: 'closet', mbath: 'mbath', loft: 'loft', hall2: 'landing' };

/* ---------- Player ---------- */
const me = { x: 11, z: 47.5, yaw: 1.0, pitch: 0, lvl: 1, y: 0 };
const UP = Object.values(ROOMS).filter(r => r.lvl === 2);
function surfaces(x, z) { // every floor height the player could stand on at (x,z)
  const out = [];
  if (z >= 50.5 && z < 104 && x > -30 && x < 50) out.push(0);
  if (x > .4 && x < 19.6 && z > -14.2 && z <= .4) out.push(0);
  if (x > -40 && x < 28 && z > -95 && z <= -14.2) out.push(0);                   // the lawn and oaks past the back gate, up to the lake edge                    // back yard, reached through the open queen-bedroom doors
  if (x > PARK.x - PARK.hx - 70 && x < PARK.x + PARK.hx + 80 && z > PARK.z - PARK.hz - 62 && z < PARK.z + PARK.hz + 40) out.push(0);   // Snapper Creek Park
  if (COMM.walk(x, z)) { out.push(0); const cu = COMM.up(x, z); if (cu !== null) out.push(cu); }                                              // Pool & Clubhouse compound                       // outdoors: front yard, sidewalk, street
  const sunk = x >= SUNK.x0 && z >= SUNK.z0;
  if (x > .4 && x < 19.6 && z > .4 && z < 49.8 && !(x > AX0 && z > 37.5 && z < 46)) out.push(sunk ? -SUNK.d : 0);
  for (const r of UP) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) { out.push(FL2); break; }
  if (x >= AX0 && x <= AX1 && z >= SZ && z <= 46) out.push(yA(z));
  if (x >= BX0 && x <= AX1 && z > 46 && z <= 49.8) out.push(7.5);
  if (x >= BX0 && x <= BX1 && z >= 42 && z <= 46) out.push(yB(z));
  if (x >= BX0 && x <= BX1 && z >= 35 && z < 42) out.push(FL2);
  return out;
}
function pickY(x, z, cy) { let best = null; for (const h of surfaces(x, z)) if (h <= cy + 1.25 && h >= cy - 1) if (best === null || h > best) best = h; return best; }
function blocked(x, z, y) {
  for (const r of COL) { if (!(r.y0 < y + 5.2 && r.y1 > y + .9)) continue; const cx = Math.max(r.x0, Math.min(x, r.x1)), cz = Math.max(r.z0, Math.min(z, r.z1)); if ((x - cx) ** 2 + (z - cz) ** 2 < RAD * RAD) return true; }
  return false;
}
function pen(x, z, y) { let m = 0; for (const r of COL) { if (!(r.y0 < y + 5.2 && r.y1 > y + .9)) continue; const cx = Math.max(r.x0, Math.min(x, r.x1)), cz = Math.max(r.z0, Math.min(z, r.z1)); const d = Math.hypot(x - cx, z - cz); if (d < RAD) m = Math.max(m, RAD - d); } return m; }
function tryMove(nx, nz) { const y = pickY(nx, nz, me.y); if (y === null) return false;
  if (blocked(nx, nz, y)) { if (!blocked(me.x, me.z, me.y) || pen(nx, nz, y) >= pen(me.x, me.z, me.y) - 1e-4) return false; }   // already inside something: any move that backs out is allowed
  me.x = nx; me.z = nz; me.y = y; return true; }
// Never leave the player trapped: find the nearest spot with room to stand (rings out to 6 ft), else the nearest hotspot node
function unstick() { for (let r = .25; r <= 6; r += .25) for (let a = 0; a < 24; a++) { const x = me.x + r * Math.cos(a * Math.PI / 12), z = me.z + r * Math.sin(a * Math.PI / 12), y = pickY(x, z, me.y); if (y !== null && !blocked(x, z, y)) { me.x = x; me.z = z; me.y = y; return true; } }
  const n = nearestNode(); if (n) { [me.x, me.z, me.y] = NODES[n]; return true; } return false; }
let stuckT = 0, toastT = 0;
function toast(msg) { let d = document.getElementById('toast'); if (!d) { d = document.createElement('div'); d.id = 'toast'; d.setAttribute('role', 'status'); d.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:rgba(30,28,26,.88);color:#fff;padding:9px 16px;border-radius:20px;font:500 14px system-ui,sans-serif;z-index:30;pointer-events:none;transition:opacity .3s'; document.body.append(d); } d.textContent = msg; d.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => d.style.opacity = 0, 2600); }
function place() {
  me.lvl = me.y > 9.5 ? 2 : 1;
  camera.position.set(me.x, me.y + EYE, me.z);
  camera.rotation.set(me.pitch, me.yaw, 0);
  lamp.position.set(me.x, me.y + 7, me.z);
}
function teleport(s) { glide = null; const [x, z, yaw, l] = s.at; Object.assign(me, { x, z, yaw, pitch: 0, y: l === 2 ? FL2 : l === 3 ? 10.3 : 0 }); const py = pickY(x, z, me.y); if (py !== null) me.y = py; place(); updateWhere(); }
function updateWhere() {
  let name = 'Outside';
  const up = me.y > 9.5;
  if (me.y > .8 && me.y < 9.5 && !COMM.walk(me.x, me.z)) { name = 'Stairs'; cur = 'living'; }
  else if (up && me.z > 35 && me.x >= BX0) { name = LABEL.hall2; cur = 'landing'; }
  else for (const [id, x0, x1, z0, z1, l] of REGIONS) if (me.x >= x0 && me.x <= x1 && me.z >= z0 && me.z <= z1 && (!l || l === (up ? 2 : 1))) { name = LABEL[id]; cur = SPOT_OF[id]; break; }
  document.getElementById('where').textContent = name + (up && name !== 'Outside' ? ' · upstairs' : '');
}
let cur = 'living';

/* ---------- Input ---------- */
const keys = new Set(); const padk = new Set();
addEventListener('keydown', e => { if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !flight && !fly) { glide = null; if (unstick()) toast('Moved to the nearest free spot'); }   // R: unstick
  keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); hideHelp(); });
addEventListener('keyup', e => keys.delete(e.code));
let drag = null;
const cv = renderer.domElement;
let downAt = null, moved = 0;
cv.addEventListener('pointerdown', e => { if (flight) finishFlight(); if (fly) { fly = null; Object.assign(me, { x: 10, z: 88, y: 0, pitch: .06 }); refreshHots(true); } if (glide && glide.intro) { glide = null; refreshHots(true); } drag = { x: e.clientX, y: e.clientY }; downAt = { x: e.clientX, y: e.clientY }; moved = 0; cv.setPointerCapture(e.pointerId); hideHelp(); });
cv.addEventListener('pointermove', e => { if (!drag) { if (typeof pickHot === 'function') { const h = pickHot(e); cv.style.cursor = h ? 'pointer' : 'grab'; } return; } moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y); me.yaw += (e.clientX - drag.x) * .005; me.pitch = Math.max(-1.2, Math.min(1.2, me.pitch + (e.clientY - drag.y) * .005)); /* inverted on request */ drag = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointerup', e => { if (drag && moved < 6) { const h = pickHot(e); if (h) goTo(h); } drag = null; }); cv.addEventListener('pointercancel', () => drag = null);
document.querySelectorAll('#pad button').forEach(b => {
  const k = b.dataset.k; const on = e => { e.preventDefault(); padk.add(k); b.classList.add('on'); hideHelp(); }; const off = () => { padk.delete(k); b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, off));
});
let helpGone = false; function hideHelp() { if (helpGone) return; helpGone = true; document.getElementById('help').style.opacity = 0; }

/* ---------- Walk-through hotspots: click a white circle to glide there ---------- */
const NODES = {
  st: [10, 84, 0], wk: [16.2, 63, 0], dr: [18.1, 53, 0], en: [17.8, 47.8, -SUNK.d], e2: [16.25, 47.3, -SUNK.d],
  sk: [16.1, 42.5, -SUNK.d], sn: [16.1, 37.2, -SUNK.d], sb: [18.4, 36.8, yA(36.8)], s1: [18.4, 41, yA(41)], s2: [18.4, 45, yA(45)], ld: [17, 48, 7.5],
  f1: [15.3, 45, yB(45)], f2: [15.3, 42.8, yB(42.8)], br: [15.3, 38, FL2], h2: [17.5, 31, FL2],
  lv: [9, 44, 0], dn: [11, 32, 0], kt: [11, 25.5, 0], h1: [11.2, 16.3, 0], bd: [11.4, 11.6, 0], b2: [4.6, 11, 0], b3: [4.6, 3, 0], ba: [6.5, 18.3, 0],
  yd: [13.1, -6, 0], by: [13.1, -12, 0], by2: [13.1, -22, 0], by3: [24, -30, 0], by4: [3, -20, 0],
  st2: [16, 76, 0], pr: [14.5, 57, 0], yf: [6, 58, 0], yv: [13.5, 55.5, 0], dv: [19, 68.6, 0], lw: [4.2, 41, 0], lvg: [3.05, 45.2, 0], lvf: [3.05, 48.0, 0], dd: [8, 31, 0], kd: [15.85, 33.4, 0], kf: [15.85, 26, 0], b6: [15, 11.8, 0], nk: [8, 5, 0],
  h3: [17.5, 25.5, FL2], lf: [16.3, 28.3, FL2], ml: [11, 13.5, FL2], m3: [11.2, 9.5, FL2],
  ms: [15.5, 17, FL2], md: [9.6, 16.85, FL2], mb: [6.9, 16.85, FL2], mb2: [5, 19.3, FL2], mq: [11.2, 7.4, FL2], mk: [9.8, 5.4, FL2], mc: [4.6, 5.4, FL2],
};
const EDGES = [['st', 'wk'], ['wk', 'dr'], ['dr', 'en'], ['en', 'e2'], ['e2', 'sk'], ['sk', 'sn'], ['sn', 'dn'], ['sn', 'sb'], ['sb', 's1'], ['s1', 's2'], ['s2', 'ld'], ['ld', 'f1'], ['f1', 'f2'], ['f2', 'br'], ['br', 'h2'],
  ['dn', 'lv'], ['dn', 'kt'], ['kt', 'h1'], ['h1', 'bd'], ['h1', 'ba'], ['bd', 'b2'], ['b2', 'b3'], ['b3', 'yd'], ['yd', 'by'], ['h2', 'ms'], ['ms', 'md'], ['md', 'mb'], ['dv', 'wk'], ['dv', 'st2'], ['yv', 'pr'], ['yv', 'yf'], ['lw', 'lvg'], ['lvg', 'lvf'], ['m3', 'mq'], ['mq', 'mk'], ['mk', 'mc'], ['mb', 'mb2'], ['by', 'by2'], ['by2', 'by3'], ['by2', 'by4'], ['st', 'st2'], ['st2', 'wk'], ['wk', 'pr'], ['pr', 'dr'], ['pr', 'yf'], ['kd', 'lw'], ['dn', 'dd'], ['dn', 'kd'], ['kd', 'kf'], ['bd', 'b6'], ['b3', 'nk'], ['h2', 'h3'], ['h2', 'lf'], ['ms', 'ml'], ['ml', 'm3']];
// ===== Pool & Clubhouse (built in Blender: blender/build_community.py -> community.glb + community.json) =====
// The clubhouse is 0.25 miles from the house, across the lake. Guests fly there from the Rooms menu.
const COMM = await (async () => {
  const data = await (await fetch('community.json')).json();
  const gltf = await new GLTFLoader().loadAsync('community.glb');
  const TRANS = { water: .72, glass: .35, net: .5 };
  gltf.scene.traverse(o => { if (!o.isMesh) return; const m = o.material, n = m.name;
    const L = new THREE.MeshLambertMaterial({ color: m.color.clone(), map: m.map || null, emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0), emissiveIntensity: m.emissiveIntensity ?? 1 });
    if (m.map) m.map.anisotropy = 4;
    if (TRANS[n]) { L.transparent = true; L.opacity = TRANS[n]; L.depthWrite = false; o.renderOrder = 2; }
    L.side = (n === 'thatch' || TRANS[n]) ? THREE.DoubleSide : THREE.FrontSide;
    if (n === 'clere') { if (!CLG) CLG = mkCLG(); o.material = CLG; o.castShadow = o.receiveShadow = false; return; }   // community roofs: the same clear clerestory glass as the street
    o.material = n === 'lake' ? waterMat() : L; o.castShadow = false; o.receiveShadow = false; });
  scene.add(gltf.scene);
  for (const [x0, x1, z0, z1] of data.cols) COL.push({ x0, x1, z0, z1, y0: -1, y1: 99 });
  for (const [x0, x1, z0, z1] of data.cols2 || []) COL.push({ x0, x1, z0, z1, y0: 10.2, y1: 20 });                    // 2nd-floor furniture (billiards room)
  for (const [x0, x1, z0, z1, y0, y1] of data.colsy || []) COL.push({ x0, x1, z0, z1, y0, y1 });                       // lobby stairs, seen from the ground floor only
  for (const [x, z, h, lean] of data.palms) palm(x, z, h, lean);
  const [bx0, bx1, bz0, bz1] = data.bounds;
  data.walk = (x, z) => x > bx0 && x < bx1 && z > bz0 && z < bz1;
  // clubhouse 2nd floor (billiards room, floor at y 10.3) and its lobby stairs (x 14 to 28, z 86 to 90, rising toward +x), in world coordinates
  const OXc = 485, OZc = -1191, inR = (x, z, a, b, c, d) => x >= a + OXc && x <= b + OXc && z >= c + OZc && z <= d + OZc;
  data.up = (x, z) => { if (inR(x, z, 14, 28, 86, 90)) return (x - OXc - 14) * 10.3 / 14; if (inR(x, z, 10.7, 54.3, 84.7, 113.3) && !inR(x, z, 12, 28, 86, 90)) return 10.3; return null; };
  return data;
})();
Object.assign(NODES, Object.fromEntries(Object.entries(COMM.nodes).map(([k, [x, z, y]]) => [k, [x, z, y || 0]])));
EDGES.push(...COMM.edges);
for (const s of COMM.spots) SPOTS.push({ id: s.id, name: s.id === 'cpool' ? 'Pool & Clubhouse ✈' : s.name, grp: 'Community center', at: [s.at[0], s.at[1], s.at[2], s.at[3] || 1], photos: s.photos });
for (const r of COMM.regions) REGIONS.unshift(r.length > 5 ? r : [...r, 0]);
Object.assign(LABEL, { cpool: 'Pool', ctennis: 'Tennis courts', cbil: 'Billiards room', cgame: 'Game room', clobby: 'Clubhouse lobby' });
Object.assign(SPOT_OF, { cpool: 'cpool', ctennis: 'ctennis', cbil: 'cbil', cgame: 'cgame', clobby: 'cbil' });
// Flight over the lake: from the back yard to the pool deck
let flight = null;
function startFlight(spot, path = COMM.flight, label = 'Flying over the lake') {
  const pts = path.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  flight = { curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), t0: performance.now(), T: 17000, spot };
  glide = null; fly = null; menu.classList.remove('open'); gal.classList.remove('open');
  for (const k in HOTS) HOTS[k].vis.visible = false;
  document.getElementById('where').textContent = label;
}
function finishFlight() { const s = flight.spot; flight = null; teleport(s); cur = s.id; refreshHots(true); }
function stepFlight() {
  const u = Math.min(1, (performance.now() - flight.t0) / flight.T), e = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
  const p = flight.curve.getPointAt(e), q = flight.curve.getPointAt(Math.min(1, e + .012));
  me.x = p.x; me.z = p.z; me.y = p.y - EYE;
  let yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z)); const hd = Math.hypot(q.x - p.x, q.z - p.z) || 1;
  let pitch = Math.max(-.5, Math.min(.2, Math.atan2(q.y - p.y, hd) - .1));
  const k = Math.max(0, (u - .8) / .2), kk = k * k * (3 - 2 * k), tgt = flight.spot.at[2];
  yaw += (((tgt - yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * kk; pitch *= 1 - kk;
  me.yaw = yaw; me.pitch = pitch;
  if (u >= 1) finishFlight();
}
const ADJ = {}; for (const k in NODES) ADJ[k] = [];
for (const [a, b] of EDGES) { ADJ[a].push(b); ADJ[b].push(a); }
// Round 8 polish: toilet lid and paper holder, hall transition strip and floor vent, dock posts and boat, patio umbrella, master door threshold and pendant lantern
{ const Y = FL2, WHT = mat('#f4f1ea'), CHR = mat('#c4c8cc');
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, .08, 20), WHT); lid.scale.set(.75, 1, 1); lid.position.set(1.65, Y + 1.34, 17.0); scene.add(lid); box(.45, 1.0, Y + 1.9, Y + 2.0, 16.25, 17.75, WHT); box(.9, 1.0, Y + 1.5, Y + 1.6, 16.9, 17.1, CHR);
  const tp = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .3, 12), mat('#f7f7f4')); tp.rotation.x = Math.PI / 2; tp.position.set(.5, Y + 2.6, 16.4); scene.add(tp); box(.2, .45, Y + 2.5, Y + 2.54, 16.2, 16.7, CHR);
  box(16.9, 20, Y, Y + .02, 35.02, 35.12, mat('#c9a14a')); box(18.2, 19.4, Y, Y + .02, 22.8, 23.5, mat('#e9e6df')); for (let k = 0; k < 4; k++) box(18.25, 19.35, Y + .02, Y + .04, 22.9 + k * .15, 22.95 + k * .15, mat('#9a968d'));
  box(10.4, 19.6, Y, Y + .12, .1, .7, WHT); box(10.4, 19.6, Y + .12, Y + .16, .1, .7, mat('#c9a14a'));
  { const lx = 10.3, lz = 1.3; box(lx - .01, lx + .01, TALL - 3.2, TALL, lz - .01, lz + .01, mat('#222')); box(lx - .25, lx + .25, TALL - 4.2, TALL - 3.4, lz - .25, lz + .25, new THREE.MeshLambertMaterial({ color: '#f5e7b8', emissive: '#e8cf86', emissiveIntensity: .5 })); box(lx - .3, lx + .3, TALL - 3.4, TALL - 3.2, lz - .3, lz + .3, mat('#17171a')); box(lx - .3, lx + .3, TALL - 4.3, TALL - 4.2, lz - .3, lz + .3, mat('#17171a')); } }
{ const DK = mat('#6a4b2f'); for (let i = 0; i < 9; i++) box(41 + i * 2.3, 41.25 + i * 2.3, -.3, 1.2, -104.1, -103.85, DK), box(41 + i * 2.3, 41.25 + i * 2.3, -.3, 1.2, -102.65, -102.4, DK);
  box(41, 60, 1.15, 1.25, -104.15, -103.8, DK); box(41, 60, 1.15, 1.25, -102.7, -102.35, DK);
  { const gd = gheenoe(); gd.rotation.y = Math.PI / 2; gd.position.set(44.5, -.12, -100.5); scene.add(gd); }
  }
// 15 ft blue gheenoe: flat-bottom poling skiff with a pointed bow, wide square stern, low flared sides, bench seats and a small tiller outboard. Local: stern at z=0, bow at z=15, x across, y up.
function gheenoe() {
  const g = new THREE.Group(), N = 30, L = 15, BEAM = 2.2, hull = mat('#2a62b5'), inner = mat('#c8ccd0'), rim = mat('#e9ecef');
  const prof = i => { const t = i / N, wt = BEAM * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), .5) * (.72 + .28 * Math.min(1, t * 5)), yb = .3 * Math.pow(t, 4), top = yb + 1.25 + .5 * Math.pow(t, 3); return { z: t * L, wt: Math.max(wt, .02), wb: Math.max(wt * .62, .015), yb, top }; };
  const P = [], I = [], idx = [], nP = []; const sec = [];
  for (let i = 0; i <= N; i++) { const q = prof(i); sec.push(q); }
  const outer = q => [[-q.wt, q.top], [-q.wb, q.yb], [q.wb, q.yb], [q.wt, q.top]], innr = q => [[-q.wt + .1, q.top], [-q.wb + .1, q.yb + .1], [q.wb - .1, q.yb + .1], [q.wt - .1, q.top]];
  const build = (fn, m, flip) => { const pos = [], id = []; sec.forEach(q => fn(q).forEach(([x, y]) => pos.push(x, y, q.z))); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 1, c = a + 4, d = c + 1; if (flip) id.push(a, b, c, b, d, c); else id.push(a, c, b, b, c, d); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(id); ge.computeVertexNormals(); const me = new THREE.Mesh(ge, new THREE.MeshLambertMaterial({ color: m.color, side: THREE.DoubleSide })); g.add(me); };
  build(outer, hull, false); build(innr, inner, true);
  { const pos = [], id = []; sec.forEach(q => pos.push(-q.wt, q.top, q.z, -q.wt + .1, q.top, q.z, q.wt - .1, q.top, q.z, q.wt, q.top, q.z)); for (let i = 0; i < N; i++) for (const k of [0, 2]) { const a = i * 4 + k, b = a + 1, c = a + 4, d = c + 1; id.push(a, c, b, b, c, d); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(id); ge.computeVertexNormals(); g.add(new THREE.Mesh(ge, new THREE.MeshLambertMaterial({ color: rim.color, side: THREE.DoubleSide }))); }
  const tr = new THREE.Mesh(new THREE.BoxGeometry(BEAM * 1.44, 1.2, .12), hull); tr.position.set(0, .8, 0); g.add(tr);          // transom
  for (const z of [4.2, 9.0]) { const b = new THREE.Mesh(new THREE.BoxGeometry(BEAM * 1.7 * (z > 8 ? .8 : 1), .1, .75), mat('#aeb4ba')); b.position.set(0, .95, z); g.add(b); }   // bench seats
  const ob = new THREE.Mesh(new THREE.BoxGeometry(.7, 1.2, .8), mat('#202328')); ob.position.set(0, 1.9, -.4); g.add(ob);            // outboard cowl
  const lg = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 1.6, 8), mat('#2a2d32')); lg.position.set(0, .8, -.5); g.add(lg);
  const th = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 2.6, 6), mat('#2a2d32')); th.rotation.x = Math.PI / 2 - .25; th.position.set(0, 2.2, 1.0); g.add(th);   // tiller
  return g; }
// Round 9 backyard: AC moved out of the gate lane (with collider), stepping stones past the gate, patio rug, wall lanterns, ivy on the concrete wall, hose reel, lawn sprinklers
{ col(.3, 2.7, -11.0, -9.2);
  for (let i = 0; i < 7; i++) box(14.6 + (i % 2) * .5, 15.9 + (i % 2) * .5, 0, .06, -17.2 - i * 1.5, -16.1 - i * 1.5, mat(i % 2 ? '#bdb8ac' : '#aca79b'));
  box(4.6, 8.4, .02, .05, -6.9, -3.1, mat('#6f7a80')); for (let k = 0; k < 6; k++) box(4.6, 8.4, .05, .06, -6.9 + k * .62, -6.6 + k * .62, fab('#d9d4c8'));
  for (const x of [3, 9]) { box(x - .15, x + .15, 4.6, 4.7, -15.78, -15.45, mat('#161618')); box(x - .22, x + .22, 4.7, 5.5, -15.7, -15.35, new THREE.MeshLambertMaterial({ color: '#f5e7b8', emissive: '#e8cf86', emissiveIntensity: .45 })); box(x - .27, x + .27, 5.5, 5.6, -15.75, -15.3, mat('#161618')); }
  { const iv = [mat('#2f7a34'), mat('#3f9444'), mat('#256a2c')]; for (let i = 0; i < 38; i++) { const lf = new THREE.Mesh(OI, iv[i % 3]); lf.scale.set(.32, .24, .12); lf.position.set(.6 + i * .27 + (i % 3) * .05, 6.6 - (i % 5) * .35 - (i % 7 === 0 ? .9 : 0), -15.74); lf.rotation.z = i; scene.add(lf); } }
  { const hr = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .3, 16), mat('#2f7a34')); hr.rotation.x = Math.PI / 2; hr.position.set(1.3, 1.6, -15.6); scene.add(hr); box(1.1, 1.5, 0, 1.2, -15.75, -15.65, mat('#555')); }
  for (const [x, z] of [[5, -22], [14, -24], [22, -22], [-6, -23]]) box(x - .08, x + .08, 0, .12, z - .08, z + .08, mat('#222')); }
/* ---------- Performance: merge static opaque meshes that share a look into one mesh each (fewer draw calls) ---------- */
function mergeStatic() {
  scene.updateMatrixWorld(true);
  const groups = new Map(), skip = new Set([...fans, doorPivot, ...LAUNDRY.groups]);
  const walk = o => { if (skip.has(o)) return; if (o.isMesh && !o.isInstancedMesh) { const m = o.material;
      if (o.visible && !Array.isArray(m) && !m.transparent && m.visible !== false && !o.renderOrder && !Object.keys(o.userData).length && o.geometry.attributes.position && o.geometry.attributes.normal && o.geometry.attributes.uv && o.parent !== null) {
        let hid = false; for (let p = o.parent; p; p = p.parent) if (!p.visible) hid = true;
        if (!hid) { const key = [m.type, m.color ? m.color.getHex() : '', m.emissive ? m.emissive.getHex() : '', m.emissiveIntensity, m.map ? m.map.uuid : '', m.customProgramCacheKey ? m.customProgramCacheKey() : '', m.side, m.fog, m.opacity].join('|'); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(o); } } }
    for (const c of [...o.children]) walk(c); };
  walk(scene);
  for (const list of groups.values()) { if (list.length < 2) continue;
    const gs = list.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); return g; });
    let n = 0; for (const g of gs) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let i3 = 0, i2 = 0;
    for (const g of gs) { pos.set(g.attributes.position.array, i3); nor.set(g.attributes.normal.array, i3); uv.set(g.attributes.uv.array, i2); i3 += g.attributes.position.count * 3; i2 += g.attributes.position.count * 2; g.dispose(); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mg.computeBoundingSphere(); const mm = new THREE.Mesh(mg, list[0].material); mm.frustumCulled = false; scene.add(mm);
    for (const o of list) { o.parent.remove(o); o.geometry.dispose(); } }
}
// Phase 3: ?export=1 gathers the furniture (before mergeStatic) so a browser script can save it for Blender to use as shadow casters.
if (new URLSearchParams(location.search).get('export')) {
  scene.updateMatrixWorld(true);
  const out = new THREE.Group(), lim = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(22, 19, 52)), bb = new THREE.Box3(), sz = new THREE.Vector3(), ct = new THREE.Vector3();
  scene.traverse(o => { if (!o.isMesh || !o.visible || Array.isArray(o.material) || o.material.transparent || o.material.visible === false) return;
    for (let p = o.parent; p; p = p.parent) if (!p.visible) return;
    bb.setFromObject(o); bb.getSize(sz); bb.getCenter(ct);
    if (!lim.containsPoint(ct) || Math.max(sz.x, sz.y, sz.z) > 22 || o.userData.node) return;
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const m = new THREE.Mesh(g, o.material); out.add(m); });
  window.__furn = out;
  window.__lamps = MOOD.lamps.map(l => { const v = new THREE.Vector3(); l.m.getWorldPosition(v); return [v.x, v.y, v.z]; });
}
mergeStatic();
if (BLENDER) {   // Phase 0: the house shell and collision come from Blender
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('./vendor/addons/loaders/GLTFLoader.js'), import('./vendor/addons/libs/meshopt_decoder.module.js')]);
  const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
  const file = new URLSearchParams(location.search).get('file') || 'house.min.glb';   // meshopt + webp, 0.9 MB. Use ?file=house.glb for the uncompressed export.
  window.__glbT0 = performance.now();
  const [gltf, cj] = await Promise.all([gl.loadAsync(file), fetch('collision.json').then(r => r.json())]);
  window.__glbMs = Math.round(performance.now() - window.__glbT0);
  gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  scene.add(gltf.scene);
  if (BAKE) {   // Phase 3: lightmaps baked in Blender (blender/bake.py), one per mood, on the second UV set
    const meta = await (await fetch('lightmaps/meta.json')).json(), tl = new THREE.TextureLoader(), lm = {};
    for (const k of ['day', 'golden']) { const t = await tl.loadAsync('lightmaps/' + k + '.webp'); t.flipY = false; t.channel = 1; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; lm[k] = t; }
    const mats = new Set(); gltf.scene.traverse(o => { if (o.isMesh && !(o.material.transparent)) mats.add(o.material); });
    const WALLK = +(new URLSearchParams(location.search).get('wallk') || 1.95); for (const x of mats) if (x.name === 'wall') x.color.setRGB(WALLK, WALLK * .99, WALLK * .94);   // interior walls are eggshell white: lift the plaster texture
    window.__bakeUpdate = k => { const m = k > .5 ? 'golden' : 'day'; for (const x of mats) { if (x.lightMap !== lm[m]) { x.lightMap = lm[m]; x.needsUpdate = true; } x.lightMapIntensity = meta[m] * BAKE_GAIN; } };
    window.__bake = { meta, lm, mats, setGain: g => { BAKE_GAIN = g; window.__bakeUpdate(MOOD.k); } };
    window.__bakeUpdate(MOOD.k);
  }
  COL.length = 0; COL.push(...cj.rects);
  // Phase 2: CC0 models from Poly Haven replace code-built props. Model units are meters, the tour uses feet.
  const put = async (name, x, y, z, ft, ry = 0) => {
    const g = (await gl.loadAsync('models/' + name + '.glb?v=2')).scene;
    const box = new THREE.Box3().setFromObject(g), h = box.max.y - box.min.y;
    g.scale.setScalar(ft / h); g.position.set(x, y, z); g.rotation.y = ry;
    g.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(g); g.position.y += y - b2.min.y;   // sit on the surface
    g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = 4; } });
    scene.add(g); return g;
  };
  window.__put = put;
  for (const [x, z, sc] of OAKS) await put('island_tree_01', x, 0, z, 30 * sc, (x * 7 + z) % 6.28);   // oaks, about 30 ft tall
  await put('potted_plant_01', 9.0, FL2 + 3.3, 9.3, 2.2, 0.6);   // master dresser, left of the mirror
}
const hotTex = tex(128, 128, (g, w, h) => { const r = w / 2; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.arc(r, r, r * .86, 0, 7); g.fill();   // ring and dot hotspot
  g.lineWidth = w * .075; g.strokeStyle = 'rgba(255,255,255,.96)'; g.beginPath(); g.arc(r, r, r * .72, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.98)'; g.beginPath(); g.arc(r, r, r * .22, 0, 7); g.fill(); });
const HOTS = {};
for (const k in NODES) { const [x, z, y] = NODES[k];
  const m = new THREE.Mesh(new THREE.CircleGeometry(.75, 32), new THREE.MeshBasicMaterial({ map: hotTex, transparent: true, depthWrite: false, opacity: .9, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + .09, z); m.renderOrder = 5; m.visible = false; m.userData.node = k; scene.add(m);
  const hit = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16), new THREE.MeshBasicMaterial({ visible: false })); hit.rotation.x = -Math.PI / 2; hit.position.set(x, y + .1, z); hit.userData.node = k; hit.userData.hot = m; scene.add(hit);
  HOTS[k] = { vis: m, hit }; }
function nearestNode() { let best = null, bd = 1e9; for (const k in NODES) { const [x, z, y] = NODES[k]; if (Math.abs(y - me.y) > 2.6) continue; const d = (x - me.x) ** 2 + (z - me.z) ** 2; if (d < bd) { bd = d; best = k; } } return best; }
let glide = null, hotShown = '', hoverNode = null;
const losClear = (ax, az, bx, bz, y) => { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / .5); for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; for (const r of COL) if (r.y0 < y + 5.2 && r.y1 > y + 1 && x > r.x0 - .1 && x < r.x1 + .1 && z > r.z0 - .1 && z < r.z1 + .1) return false; } return true; };
const seesNode = (n, k) => { const A = NODES[n], B = NODES[k]; return Math.abs(A[2] - B[2]) < 1 && A[2] > -1 && Math.hypot(A[0] - B[0], A[1] - B[1]) < 20 && losClear(A[0], A[1], B[0], B[1], A[2]) && !(A[1] < 0 || B[1] < 0 || A[1] > 52 || B[1] > 52 ? (A[1] < 0) !== (B[1] < 0) : false); };
// White on-screen button at the foot of the stairs: one tap glides up to the landing (and back down from the top)
const stairBtn = (() => { const b = document.createElement('button'); b.id = 'stairbtn'; b.className = 'float pill';
  b.style.cssText = 'position:fixed;left:50%;bottom:120px;transform:translateX(-50%);display:none;background:#fff;color:#1d1b19;font:600 15px system-ui,sans-serif;padding:11px 20px;border-radius:24px;border:0;box-shadow:0 4px 18px rgba(0,0,0,.25);z-index:25;cursor:pointer';
  b.onclick = () => { goTo(b.dataset.to); b.style.display = 'none'; }; document.body.append(b); return b; })();
function updateStairBtn() { if (glide || flight) { stairBtn.style.display = 'none'; return; }
  const foot = me.y < 1 && me.x > 14.5 && me.x < 20 && me.z > 34 && me.z < 39.5, top = Math.abs(me.y - 7.5) < .6 && me.x > 14 && me.z > 46;
  if (foot) { stairBtn.textContent = '↑ Up to the landing'; stairBtn.dataset.to = 'ld'; stairBtn.style.display = 'block'; }
  else if (top) { stairBtn.textContent = '↓ Down the stairs'; stairBtn.dataset.to = 'sn'; stairBtn.style.display = 'block'; }
  else stairBtn.style.display = 'none'; }
function refreshHots(force) {
  const n = glide ? null : nearestNode(); const key = n || ''; if (!force && key === hotShown) return; hotShown = key;
  for (const k in HOTS) HOTS[k].vis.visible = false;
  if (n) { let cnt = 0; for (const k in NODES) if (k !== n && (ADJ[n].includes(k) || seesNode(n, k))) { HOTS[k].vis.visible = true; cnt++; }
    if (cnt < 3) for (const k in NODES) if (k !== n && Math.abs(NODES[k][2] - NODES[n][2]) < 2.6 && Math.hypot(NODES[k][0] - NODES[n][0], NODES[k][1] - NODES[n][1]) < 30) HOTS[k].vis.visible = true;   // boxed in by furniture: show every circle nearby, line of sight or not
    HOTS[n].vis.visible = false; }
  if (n && NODES[n][2] > -1 && NODES[n][2] < 5 && NODES[n][1] > 34.5 && NODES[n][1] < 50 && NODES[n][0] < 16.5) HOTS.yv.vis.visible = true, HOTS.dv.vis.visible = true;   // front-yard circle shows through the glass from anywhere in the living room
  if (n && NODES[n][1] > 50.5 && NODES[n][2] > -1) HOTS.lvf.vis.visible = true;   // from the front yard and porch, the living-room floor circle shows through the glass
}
function goTo(id) {
  const from = nearestNode(); if (!from) return; let path;
  if (from !== id && HOTS[id] && seesNode(from, id)) path = [id];
  else { const prev = { [from]: null }, q = [from];
    while (q.length) { const c = q.shift(); if (c === id) break; for (const nb of ADJ[c]) if (!(nb in prev)) { prev[nb] = c; q.push(nb); } }
    if (!(id in prev)) return; path = []; for (let c = id; c; c = prev[c]) path.unshift(c); if (path[0] === from) path.shift(); }
  const pts = [[me.x, me.z, me.y], ...path.map(k => NODES[k])]; let total = 0; for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  if (path.includes('dr') || path.includes('en') || id === 'dr' || from === 'dr') doorTarget = 1.5;
  glide = { pts, i: 0, d: 0, total, done: 0, t0: performance.now() }; hideHelp(); refreshHots(true);
}
function stepGlide(dt) {
  const g = glide, a = g.pts[g.i], b = g.pts[g.i + 1]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || .01;
  const ramp = Math.min(1, .25 + (performance.now() - g.t0) / 1400), brake = Math.min(1, .3 + (g.total - g.done - g.d) / 5), sp = 10 * ramp * brake;
  const step = sp * dt; g.d += step; g.done += 0; const t = Math.min(1, g.d / len); me.x = a[0] + (b[0] - a[0]) * t; me.z = a[1] + (b[1] - a[1]) * t; me.y = a[2] + (b[2] - a[2]) * t;
  const last = g.face !== undefined && g.i === g.pts.length - 2 && t > .35;   // intro: turn to face a set direction while finishing the last leg
  if (len > .6 || last) { const ty = last ? g.face : Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); let dy = ty - me.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); me.yaw += dy * Math.min(1, 3.2 * dt); }
  me.pitch += (-.03 - me.pitch) * Math.min(1, 3 * dt);
  if (t >= 1) { g.done += len; g.i++; g.d = 0; if (g.i >= g.pts.length - 1) { glide = null; refreshHots(true); } }
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pickHot(e) { const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(Object.keys(HOTS).filter(k => HOTS[k].vis.visible).map(k => HOTS[k].hit), false); return hits.length ? hits[0].object.userData.node : null; }

/* ---------- UI ---------- */
const menu = document.getElementById('menu');
let grp = '';
for (const s of SPOTS) {
  if (s.grp !== grp) { grp = s.grp; const h = document.createElement('div'); h.className = 'grp'; h.textContent = grp; menu.append(h); }
  const b = document.createElement('button'); b.dataset.spot = s.id; b.setAttribute('aria-label', s.name); b.innerHTML = `<img src="${s.photos.length ? P(s.photos[0]) : P(8)}" alt=""><span>${s.name}</span>`;
  b.onclick = () => { if (s.id === 'park' && me.x < 1300) { startFlight(s, PARK_FLIGHT, 'Flying over the canal'); return; }
    if (s.id[0] === 'c' && SPOT_OF[s.id] === s.id && !COMM.walk(me.x, me.z)) { startFlight(s); return; } teleport(s); cur = s.id; menu.classList.remove('open'); };
  menu.append(b);
}
document.getElementById('mbtn').onclick = () => menu.classList.toggle('open');
const gal = document.getElementById('gal'), gi = document.getElementById('gi'), gc = document.getElementById('gc');
let gl = [], gx = 0;
function showG() { gi.src = P(gl[gx]); gc.textContent = `Listing photo ${gx + 1} of ${gl.length}`; }
document.getElementById('pbtn').onclick = () => {
  const s = SPOTS.find(s => s.id === cur) || SPOTS[0]; gl = s.photos.length ? s.photos : [8];
  gx = 0; showG(); gal.classList.add('open'); menu.classList.remove('open');
};
document.getElementById('gx').onclick = () => gal.classList.remove('open');
document.getElementById('gp').onclick = () => { gx = (gx + gl.length - 1) % gl.length; showG(); };
document.getElementById('gn').onclick = () => { gx = (gx + 1) % gl.length; showG(); };
addEventListener('keydown', e => { if (e.code === 'Escape') gal.classList.remove('open'); });

/* ---------- Loop ---------- */
// Bloom (UnrealBloomPass on a half-float target, then tone mapping). It is off on touch phones unless ?bloom=1, and off with ?bloom=0.
const BLOOM = (() => { const q = new URLSearchParams(location.search).get('bloom'); return q === '1' || (q !== '0' && !matchMedia('(pointer: coarse)').matches); })();
let composer = null, bloomPass = null;
if (BLOOM) {
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([import('./vendor/addons/postprocessing/EffectComposer.js'), import('./vendor/addons/postprocessing/RenderPass.js'), import('./vendor/addons/postprocessing/UnrealBloomPass.js'), import('./vendor/addons/postprocessing/OutputPass.js')]);
  composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), .32, .55, 1.0); composer.addPass(bloomPass); composer.addPass(new OutputPass());
}
function draw() { if (composer) composer.render(); else renderer.render(scene, camera); }
function resize() { renderer.setSize(innerWidth, innerHeight); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); } camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let last = performance.now(), tick = 0;
// Day / golden hour mood: sky, sun, ambient light and the house lamps blend with MOOD.k (0 = day, 1 = golden hour)
const MC = { amb: ['#ffffff', '#ffc9ac'], hs: ['#f4f8ff', '#ff9d8c'], hg: ['#c9b79c', '#7c5a60'], sun: ['#fff7ea', '#ff8f4a'], cl: ['#ffffff', '#ffb59e'] }, _c = new THREE.Color();
const mix = (a, b, k) => _c.set(a).lerp(new THREE.Color(b), k);
// Real sun path for Miami (lat 25.8 N, mid-January sun, solar time). The house faces: back yard = north (-z), front yard = south (+z), kitchen side = east (+x), dining side = west (-x).
const SUN_HOURS = [12.5, 16.2];   // day = 12:30 solar, golden hour = 4:12 pm solar (same two times are used in blender/bake.py)
function sunVec(hour) { const phi = 25.8 * Math.PI / 180, dec = -21 * Math.PI / 180, H = (hour - 12) * 15 * Math.PI / 180;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));   // from south, toward west
  return new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); }
window.__sunVec = sunVec;
function applyMood(k) { const R = MOOD.refs, L = (a, b) => a + (b - a) * k;
  AMB.color.copy(mix(...MC.amb, k)); AMB.intensity = L(.9, .5); HEMI.color.copy(mix(...MC.hs, k)); HEMI.groundColor.copy(mix(...MC.hg, k)); HEMI.intensity = L(.95, .6);
  R.dl.color.copy(mix(...MC.sun, k)); R.dl.intensity = L(1.65, 1.5); { const sv = sunVec(L(SUN_HOURS[0], SUN_HOURS[1])); R.dl.position.copy(R.dl.target.position).addScaledVector(sv, 165); R.sun.position.copy(sv).multiplyScalar(720); }
  R.sun.material.color.set(mix('#ffffff', '#ff7a3c', k)); R.sun.scale.setScalar(L(150, 260));
  R.drawSky(k);
  lamp.intensity = L(28, 14);
  for (const o of MOOD.lamps) { o.l.intensity = L(0, 11); o.m.material.emissive.copy(o.e0).lerp(_c.set('#ffb25e'), k); o.m.material.emissiveIntensity = L(o.i0, 1.5); }
  if (BAKE) { AMB.intensity *= .3; HEMI.intensity *= .3; for (const o of MOOD.lamps) o.l.intensity *= .4; /* the golden lightmap already holds the lamp light */ window.__bakeUpdate && window.__bakeUpdate(k); }
  document.body.classList.toggle('golden', k > .5); }
MOOD.target = localStorage.getItem('tourMood') !== 'day' ? 1 : 0; MOOD.k = MOOD.target; applyMood(MOOD.k);
{ const b = document.createElement('button'); b.id = 'mood'; b.className = 'float pill'; b.setAttribute('aria-label', 'Toggle daytime or golden hour');
  const SUN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="#f6b73c" stroke="#e08a1e"/><path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>';
  const SET = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 16a5.5 5.5 0 0 1 11 0z" fill="#ff7e4a" stroke="#d9482e"/><path d="M12 5v2.6M4.2 9.2l1.7 1.7M19.8 9.2l-1.7 1.7M2.5 16h2M19.5 16h2M4 20h16M7 22.5h10" stroke="#d9482e"/></svg>';
  const paint = () => { b.innerHTML = MOOD.target ? SET : SUN; b.title = MOOD.target ? 'Golden hour (click for daytime)' : 'Daytime (click for golden hour)'; };
  b.onclick = () => { MOOD.target = MOOD.target ? 0 : 1; localStorage.setItem('tourMood', MOOD.target ? 'golden' : 'day'); paint(); }; paint(); document.body.appendChild(b); }
// Place toggle: townhome <-> clubhouse. Shows where the next tap goes.
{ const b = document.createElement('button'); b.id = 'place'; b.className = 'float pill';
  const paint = () => { const inC = COMM.walk(me.x, me.z) || me.x > 1300; b.textContent = inC ? '🏠 Townhome' : '🏊 Clubhouse'; b.setAttribute('aria-label', inC ? 'Go to the townhome' : 'Fly to the clubhouse'); };
  b.onclick = () => { if (flight) return; if (COMM.walk(me.x, me.z) || me.x > 1300) { const s = SPOTS.find(q => q.id === 'living'); teleport(s); cur = s.id; } else startFlight(SPOTS.find(q => q.id === 'cpool')); paint(); menu.classList.remove('open'); };
  setInterval(paint, 300); paint(); document.body.appendChild(b); }
// "Washer & Dryer" tag over the laundry closet: shows in the kitchen, click to open or close the bifold doors
const ldTag = document.createElement('button'); ldTag.className = 'float pill'; ldTag.textContent = 'Washer & Dryer';
Object.assign(ldTag.style, { position: 'fixed', transform: 'translate(-50%, -50%)', display: 'none', zIndex: 5, fontSize: '13px', padding: '6px 12px' });
ldTag.onclick = () => { LAUNDRY.target = LAUNDRY.target ? 0 : 1; ldTag.textContent = LAUNDRY.target ? 'Close laundry' : 'Washer & Dryer'; }; document.body.appendChild(ldTag);
const _ldv = new THREE.Vector3();
function updateLaundry(dt) {
  if (LAUNDRY.t !== LAUNDRY.target) { LAUNDRY.t += Math.sign(LAUNDRY.target - LAUNDRY.t) * Math.min(Math.abs(LAUNDRY.target - LAUNDRY.t), dt * 1.4); LAUNDRY.set(LAUNDRY.t * LAUNDRY.t * (3 - 2 * LAUNDRY.t)); }
  const near = me.y < 5 && me.x > 0 && me.x < 20 && me.z > 21.7 && me.z < 50 && !flight && !fly;
  _ldv.set(15.45, 4.6, 22.6).project(camera);
  if (!near || _ldv.z > 1 || Math.abs(_ldv.x) > .95 || Math.abs(_ldv.y) > .95) { ldTag.style.display = 'none'; return; }
  const r = renderer.domElement.getBoundingClientRect(); ldTag.style.display = 'block'; ldTag.style.left = (r.left + (_ldv.x + 1) / 2 * r.width) + 'px'; ldTag.style.top = (r.top + (1 - _ldv.y) / 2 * r.height) + 'px'; }
function frame(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  const k = c => keys.has(c);
  let f = (k('KeyW') || k('ArrowUp') || padk.has('f') ? 1 : 0) - (k('KeyS') || k('ArrowDown') || padk.has('b') ? 1 : 0);
  let s = (k('KeyD') || padk.has('r') ? 1 : 0) - (k('KeyA') || padk.has('l') ? 1 : 0);
  me.yaw += ((k('ArrowLeft') ? 1 : 0) - (k('ArrowRight') ? 1 : 0)) * 1.8 * dt;
  if ((f || s) && fly) { fly = null; Object.assign(me, { x: 10, z: 88, y: 0, pitch: .06 }); refreshHots(true); }
  if ((f || s) && flight) finishFlight();
  if ((f || s) && glide) { glide = null; refreshHots(true); }
  if (fly) { const u = Math.max(0, Math.min(1, (performance.now() - fly.t0) / fly.T)), e = 1 - Math.pow(1 - u, 2.4), ex = e * e * (3 - 2 * e) * .35 + e * .65;
    me.x = -26 + (10 + 26) * ex; me.z = 108 + (88 - 108) * ex; me.y = 24 * Math.pow(1 - e, 1.6);
    const tx = 11, tz = 52, ty = 7, ddx = tx - me.x, ddz = tz - me.z, dist = Math.hypot(ddx, ddz), camY = me.y + EYE;
    me.yaw = Math.atan2(-ddx, -ddz); me.pitch = -Math.atan2(camY - ty * (1 - e) - 4 * e, dist) * (1 - e) + .06 * e;
    for (const k in HOTS) HOTS[k].vis.visible = false;
    if (u >= 1) { fly = null; Object.assign(me, { x: 10, z: 88, y: 0 }); refreshHots(true); goTo('lv'); if (glide) { glide.intro = true; glide.face = 0; } } }   // end facing the dining room and kitchen (yaw 0 = toward the back)
  if (flight) stepFlight(); else if (glide) stepGlide(dt);
  updateLaundry(dt);
  { const dd = Math.hypot(me.x - 18.2, me.z - 50.2); if (dd < 3.2 && !glide) doorTarget = 1.5; else if (dd > 9 && !glide) doorTarget = 0;
    doorAng += (doorTarget - doorAng) * Math.min(1, dt * 4); doorPivot.rotation.y = doorAng; DOORCOL.x1 = doorAng > .7 ? DOORCOL.x0 : 19.7; }
  if (f || s) {
    const sp = 5 * dt, fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
    const dx = (fx * f + rx * s) * sp, dz = (fz * f + rz * s) * sp;
    const m1 = tryMove(me.x + dx, me.z), m2 = tryMove(me.x, me.z + dz);
    if (m1 || m2) stuckT = 0; else { stuckT += dt; if (stuckT > 1.1 && !glide && !flight) { stuckT = 0; if (unstick()) toast('Freed you. Press R any time to step to the nearest free spot.'); } }
  }
  if (!glide && !flight && blocked(me.x, me.z, me.y) && (tick % 6) === 0) unstick();
  for (const f of fans) f.rotation.y += dt * 2.2;
  if (MOOD.k !== MOOD.target) { MOOD.k += Math.sign(MOOD.target - MOOD.k) * Math.min(Math.abs(MOOD.target - MOOD.k), dt * .9); applyMood(MOOD.k); }
  MOOD.refs.dome.position.set(camera.position.x, 0, camera.position.z);
  place(); if ((tick++ % 10) === 0 && !flight) { updateWhere(); refreshHots(); updateStairBtn(); }
  { const pu = 1 + .09 * Math.sin(t / 380); for (const k in HOTS) if (HOTS[k].vis.visible) HOTS[k].vis.scale.set(pu, pu, 1); }
  if (MOOD.refs.skyU) MOOD.refs.skyU.time.value = performance.now() / 1000;
  WATER_U.uTime.value = t / 1000; { const R = MOOD.refs; if (R && R.dl) { WATER_U.uSun.value.copy(R.dl.position).sub(R.dl.target.position).normalize(); WATER_U.uSunCol.value.copy(R.dl.color); } } WATER_U.uSky.value.set(MOOD.k > .5 ? '#e9c9a4' : '#a9cde8');
  draw(); requestAnimationFrame(frame);
}
scene.traverse(o => { if (!o.isMesh || o.userData.node || o.userData.hot || o.material.transparent || o.material.visible === false || o.isSprite) return; if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere(); const big = o.geometry.boundingSphere.radius > 150; o.castShadow = !big; o.receiveShadow = true; if (o.material.side !== undefined) o.material.shadowSide = THREE.DoubleSide; });
// Real photo detail from the listing photos (crops in photos/crops): artwork replaced by the photographed pieces, tile and rug get the real surface variation blended on top
{ const load = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const paint = (tx, im, fn) => { if (!tx || !im) return; const cv = tx.image, g = cv.getContext('2d'); fn(g, cv.width, cv.height, im); tx.needsUpdate = true; };
  Promise.all(['fish', 'portrait1', 'portrait2', 'tile2', 'rug2'].map(n => load('photos/crops/' + n + '.jpg'))).then(([fish, p1, p2, tile2, rug2]) => {
    paint(PH.fish, fish, (g, w, h, im) => { g.drawImage(im, 4, 4, im.width - 8, im.height - 8, 0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); });
    const inner = (im, ins) => (g, w, h) => g.drawImage(im, im.width * ins, im.height * ins, im.width * (1 - 2 * ins), im.height * (1 - 2 * ins), 0, 0, w, h);
    if (p1) paint(PH.stills[0], p1, (g, w, h, im) => inner(im, .12)(g, w, h));
    if (p2) paint(PH.stills[1], p2, (g, w, h, im) => inner(im, .1)(g, w, h));
    paint(T.tileGray, tile2, (g, w, h, im) => { g.save(); g.globalCompositeOperation = 'soft-light'; const n = 2, sz = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.save(); g.globalAlpha = .85; g.translate(i * sz + sz / 2, j * sz + sz / 2); g.rotate(((i * 3 + j * 5) % 4) * Math.PI / 2); g.scale(((i + j) % 2) ? -1 : 1, 1); g.drawImage(im, -sz / 2 + 8, -sz / 2 + 8, sz - 16, sz - 16); g.restore(); } g.restore(); });
    paint(T.persianLight, rug2, (g, w, h, im) => { g.save(); g.globalAlpha = .3; g.globalCompositeOperation = 'soft-light'; g.drawImage(im, 0, 0, w, h); g.restore(); });
  }); }
Object.assign(me, { x: -26, z: 108, y: 24, yaw: 0, pitch: -.3 }); place(); updateWhere();
fly = { t0: performance.now() + 1100, T: 5200 };   // opening flight: swoop in from the front at an angle, come down to the street, then glide inside
requestAnimationFrame(frame);
window.__tour = { LABEL, SPOT_OF, getCur: () => cur, goSpot: id => { const s = SPOTS.find(x => x.id === id); if (s) { teleport(s); cur = id; } }, T, ROOMS, SUNK, H1, FL2, TALL, scene, camera, renderer, THREE, me, teleport, SPOTS, COL, blocked, tryMove, NODES, EDGES, goTo, pickY, HOTS, MOOD, pivot: doorPivot, snap: (type = "image/png", q) => { draw(); return renderer.domElement.toDataURL(type, q); }, setDoor: v => { doorAng = doorTarget = v; doorPivot.rotation.y = v; }, door: () => ({ ang: doorAng, target: doorTarget, n: doorPivot.children.length }) };
setTimeout(() => { const l = document.getElementById('load'); l.style.opacity = 0; setTimeout(() => l.remove(), 600); }, 400);
