// Phase 4: controls, labels and accessibility. Loaded after main.js, works through window.__tour.
const $ = id => document.getElementById(id);
const ready = new Promise(res => { const t = setInterval(() => { if (window.__tour && window.__tour.HOTS && Object.keys(window.__tour.HOTS).length) { clearInterval(t); res(window.__tour); } }, 200); });
const tour = await ready;
const { THREE, camera, renderer, HOTS, SPOTS, me } = tour;

// ---- labels on the buttons that had none
const label = (el, text) => el && el.setAttribute('aria-label', text);
label($('mbtn'), 'Open the room list'); label($('pbtn'), 'Show listing photos of this room'); label($('book'), 'Book on Furnished Finder, opens a new tab');
label($('gx'), 'Close photos'); label($('gp'), 'Previous photo'); label($('gn'), 'Next photo');
for (const [k, t] of [['f', 'Walk forward'], ['l', 'Turn left'], ['r', 'Turn right'], ['b', 'Walk back']]) label(document.querySelector(`#pad [data-k=${k}]`), t);
$('pad').setAttribute('role', 'group'); label($('pad'), 'Walking pad');
const menu = $('menu'), gal = $('gal');
menu.setAttribute('role', 'dialog'); label(menu, 'Rooms'); gal.setAttribute('role', 'dialog'); label(gal, 'Listing photos'); gal.setAttribute('aria-modal', 'true');
$('where').setAttribute('role', 'status'); $('where').setAttribute('aria-live', 'polite');
const mbtn = $('mbtn'); mbtn.setAttribute('aria-expanded', 'false'); mbtn.setAttribute('aria-haspopup', 'dialog');
new MutationObserver(() => mbtn.setAttribute('aria-expanded', String(menu.classList.contains('open')))).observe(menu, { attributes: true, attributeFilter: ['class'] });
addEventListener('keydown', e => { if (e.key === 'Escape') { menu.classList.remove('open'); card.classList.remove('open'); help.classList.remove('open'); } });

// ---- icon buttons: reset view and fullscreen at the bottom right, "?" and "i" at the top left
const mk = (id, text, aria, cls = '') => { const b = document.createElement('button'); b.id = id; b.className = 'float pill icon ' + cls; b.textContent = text; b.setAttribute('aria-label', aria); b.title = aria; document.body.appendChild(b); return b; };
const reset = mk('resetv', '⟲', 'Back to the street view');
reset.onclick = () => tour.goSpot('street');
const full = mk('fsbtn', '⛶', 'Full screen');
full.onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); };
if (!document.documentElement.requestFullscreen) full.remove();
const q = mk('helpbtn', '?', 'How to move around');
const info = mk('infobtn', 'i', 'About this model');

// ---- help card (shown once on first load)
const help = document.createElement('div'); help.id = 'helpcard'; help.setAttribute('role', 'dialog'); help.setAttribute('aria-label', 'How to move around');
help.innerHTML = `<b>How to move around</b><ol><li><span>Drag</span> to look around.</li><li><span>W A S D</span> or the pad to walk.</li><li><span>Tap a white ring</span> on the floor to go there.</li><li><span>Esc</span> closes any menu.</li></ol><button class="pill" id="helpok">Got it</button>`;
document.body.appendChild(help);
const toggleHelp = open => { help.classList.toggle('open', open); q.setAttribute('aria-expanded', String(help.classList.contains('open'))); if (!help.classList.contains('open')) localStorage.setItem('tourHelpSeen', '1'); };
q.onclick = () => toggleHelp(); $('helpok').onclick = () => toggleHelp(false);
if (!localStorage.getItem('tourHelpSeen')) setTimeout(() => toggleHelp(true), 1200);
info.onclick = () => $('note').classList.toggle('show');

// ---- ring hotspot labels: shown on hover and for any ring within 6 ft
const tip = document.createElement('div'); tip.id = 'ringtip'; document.body.appendChild(tip);
const ray = new THREE.Raycaster(), v = new THREE.Vector3(), mouse = new THREE.Vector2(); let hover = null;
renderer.domElement.addEventListener('pointermove', e => { mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera);
  const vis = Object.keys(HOTS).filter(k => HOTS[k].vis.visible); const hits = ray.intersectObjects(vis.map(k => HOTS[k].hit), false); hover = hits.length ? hits[0].object.userData.node : null; renderer.domElement.style.cursor = hover ? 'pointer' : ''; });
const nameOf = k => tour.LABEL[k] || k;
function tipFrame() {
  let best = null, bd = 1e9; for (const k in HOTS) { const h = HOTS[k]; if (!h.vis.visible) continue; const d = Math.hypot(h.vis.position.x - me.x, h.vis.position.z - me.z); if (d < bd) { bd = d; best = k; } }
  const k = hover || (bd < 6 ? best : null);
  if (k && HOTS[k].vis.visible) { v.copy(HOTS[k].vis.position); v.y += .6; v.project(camera); if (v.z < 1) { tip.textContent = nameOf(k); tip.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px, ${(-v.y * .5 + .5) * innerHeight}px) translate(-50%, -100%)`; tip.classList.add('on'); } else tip.classList.remove('on'); } else tip.classList.remove('on');
  requestAnimationFrame(tipFrame); }
tipFrame();

// ---- highlight the current room in the menu and scroll to it
let lastCur = null, seen = null, steady = 0;
setInterval(() => { const cur = tour.getCur && tour.getCur(); if (!cur) return; if (cur !== seen) { seen = cur; steady = 0; return; } if (++steady < 2 || cur === lastCur) return; lastCur = cur; const id = tour.SPOT_OF[cur] || cur;
  menu.querySelectorAll('button').forEach(b => { const on = b.dataset.spot === id; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  const a = menu.querySelector('button.active'); if (a && menu.classList.contains('open')) a.scrollIntoView({ block: 'nearest' });
  showCard(id); }, 400);
mbtn.addEventListener('click', () => setTimeout(() => { const a = menu.querySelector('button.active'); if (a) a.scrollIntoView({ block: 'nearest' }); }, 30));

// ---- info cards: short facts taken from the listing, one per main room
const FACTS = {
  living: ['Living room', 'High ceilings. Open to the kitchen and dining room.'],
  kitchen: ['Kitchen', 'Full-size fridge, dishwasher, stovetop and microwave.'],
  dining: ['Dining', 'Dining table next to the kitchen.'],
  bed1: ['Queen bedroom', 'Queen bed with its own full bath.'],
  master: ['Master bedroom', 'King bed with its own full bath, upstairs.'],
  backyard: ['Fenced yard', 'Fenced yard behind the townhome.'],
  cpool: ['Pool and clubhouse', 'Pool, gym and hot tub are shared with the community.'],
};
const card = document.createElement('div'); card.id = 'infocard'; card.setAttribute('role', 'dialog'); document.body.appendChild(card);
let shownFor = new Set();
function showCard(id) { const f = FACTS[id]; if (!f || shownFor.has(id)) { return; } shownFor.add(id); const s = SPOTS.find(x => x.id === id); const img = s && s.photos.length ? `photos/${String(s.photos[0]).padStart(2, '0')}.jpg` : '';
  card.setAttribute('aria-label', f[0]); card.innerHTML = `${img ? `<img src="${img}" alt="">` : ''}<div><b>${f[0]}</b><p>${f[1]}</p></div><button aria-label="Close" id="cardx">✕</button>`; card.classList.add('open'); $('cardx').onclick = () => card.classList.remove('open'); clearTimeout(card._t); card._t = setTimeout(() => card.classList.remove('open'), 7000); }
