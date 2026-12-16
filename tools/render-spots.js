// Paste into the page console (or the Chrome javascript tool) on a tour page that exposes window.__tour.
// Saves one PNG per tour spot through tools/receiver.py.
// Set OUT to the target folder, for example 'screenshots/phase1/golden'. Set MOOD to 'day' or 'golden'.
const OUT = 'screenshots/phase1/golden', MOOD = 'golden', PORT = 8796;
const wait = ms => new Promise(r => setTimeout(r, ms));
const t = window.__tour; t.MOOD.target = MOOD === 'day' ? 0 : 1; await wait(2500);
const done = [];
for (const s of t.SPOTS) {
  t.teleport(s); await wait(700); t.snap();
  const blob = await new Promise(r => document.querySelector('canvas').toBlob(r, 'image/png'));
  const r = await fetch(`http://127.0.0.1:${PORT}/${OUT}/${s.id}.png`, { method: 'POST', body: blob });
  done.push(s.id + ':' + r.status);
}
done.join(' | ');
