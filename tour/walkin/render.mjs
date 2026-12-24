// Renders the living-room walk-in film from the 3D tour. Usage: serve tour/ on :8765, then node render.mjs <out-dir>
import { chromium } from 'playwright-core';
import fs from 'fs';
const out = process.argv[2], FPS = 25, DUR = 6;
// keyframes: t (s), x, z, yaw, pitch. Street -> front door -> entry -> living room, ending on the view back to dining + kitchen
const K = [[0, 18.6, 63, 0, .04], [1.5, 18.5, 56, 0, .02], [2.8, 18.95, 50.3, 0, 0], [3.7, 18.55, 47.6, .35, -.01], [4.6, 16.6, 46.0, .72, -.02], [5.4, 16.1, 43.6, .8, -.03], [6.0, 15.9, 42.4, .78, -.03]];
const cr = (p0, p1, p2, p3, u) => .5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
function pose(t) { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const u = Math.min(1, Math.max(0, (t - K[i][0]) / (K[i + 1][0] - K[i][0]))), g = j => K[Math.max(0, Math.min(K.length - 1, j))];
  return [1, 2, 3, 4].map(c => cr(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], u)); }
const ss = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:8765/index.html');
await p.waitForFunction(() => window.__tour, null, { timeout: 60000 });
await p.waitForTimeout(16000);
await p.addStyleTag({ content: 'body > *:not(canvas){display:none!important} canvas{display:block!important}' });
const N = FPS * DUR + 1;
for (let f = 0; f < N; f++) {
  const t = f / FPS, [x, z, yaw, pitch] = pose(t), door = 1.5 * ss(.4, 1.7, t);
  const url = await p.evaluate(async ([x, z, yaw, pitch, door]) => { const T = window.__tour; const y = T.pickY(x, z, T.me.y) ?? 0; Object.assign(T.me, { x, z, y, yaw, pitch }); T.setDoor(door);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    T.setDoor(door); T.camera.position.set(x, y + 5.4, z); T.camera.rotation.set(pitch, yaw, 0); for (const k in T.HOTS) T.HOTS[k].vis.visible = false; return T.snap('image/jpeg', .93); }, [x, z, yaw, pitch, door]);
  fs.writeFileSync(`${out}/f${String(f).padStart(4, '0')}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
}
console.log('frames', N); await b.close();
