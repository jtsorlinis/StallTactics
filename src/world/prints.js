// What is printed and put up on the walls: posters, bills and what they have on them. Each is drawn once, on a canvas as wide as 512 of its own dots.
import * as THREE from 'three';
import { canvasTexture } from '../core/textures.js';
import { cached } from '../core/sdf.js';
import { box, drawMan, FONT, plane, std } from './kit.js';
import { fit } from './fittings.js';

const type = (c, px, weight = 900) => { c.font = `${weight} ${px}px ${FONT}`; };
/** Words set to fill `wide`, however many letters they have. */
function set(c, text, x, y, wide, { weight = 900, most = 1e3 } = {}) { type(c, 100, weight); const px = Math.min(most, (100 * wide) / c.measureText(text).width); type(c, px, weight); c.fillText(text, x, y); return px; }
const seeded = (n) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
/** Ink that missed the paper here and there, and paper that has been handled. */
function worn(c, w, h, ink, amount, seed) {
  const r = seeded(seed); c.save(); c.fillStyle = ink; for (let i = 0; i < 900 * amount; i++) { c.globalAlpha = 0.25 + 0.5 * r(); const s = 0.6 + 2.2 * r() ** 4; c.fillRect(r() * w, r() * h, s * (1 + r()), s); }
  c.globalAlpha = 1; for (const [x, y, dx, dy] of [[0, h * 0.503, w, 0], [w * 0.497, 0, 0, h]]) { c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x, y, dx || 2, dy || 2); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(x + (dy ? 2 : 0), y + (dx ? 2 : 0), dx || 1.6, dy || 1.6); } // it came folded in four
  c.restore();
}

/** The firm's idea of encouragement. Two colleagues see the sun up from either end of the horizon. */
export function teamwork(c, w, h) {
  const line = h * 0.7, sky = c.createLinearGradient(0, 0, 0, line); sky.addColorStop(0, '#f7b437'); sky.addColorStop(1, '#ffd978'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  c.save(); c.beginPath(); c.rect(0, 0, w, line); c.clip(); c.fillStyle = 'rgba(255,240,190,.34)'; for (let i = 0; i < 11; i++) { const a = Math.PI + ((i + 0.24) / 11) * Math.PI, b = a + (Math.PI / 11) * 0.5; c.beginPath(); c.moveTo(w / 2, line); c.lineTo(w / 2 + 900 * Math.cos(a), line + 900 * Math.sin(a)); c.lineTo(w / 2 + 900 * Math.cos(b), line + 900 * Math.sin(b)); c.fill(); }
  const sun = c.createLinearGradient(0, line - w * 0.27, 0, line); sun.addColorStop(0, '#ef7a2f'); sun.addColorStop(1, '#e4552b'); c.fillStyle = sun; c.beginPath(); c.arc(w / 2, line, w * 0.265, 0, 7); c.fill(); c.restore();
  c.fillStyle = '#173a6b'; c.fillRect(0, line, w, h - line); drawMan(c, w * 0.145, line - h * 0.176, h * 0.36, '#173a6b'); drawMan(c, w * 0.855, line - h * 0.176, h * 0.36, '#173a6b');
  const y = line - h * 0.1, l = w * 0.3, r = w * 0.7; c.strokeStyle = c.fillStyle = '#fff6df'; c.lineWidth = 9; c.beginPath(); c.moveTo(l + 14, y); c.lineTo(r - 14, y); c.stroke(); for (const [x, s] of [[l, 1], [r, -1]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * 30, y - 19); c.lineTo(x + s * 30, y + 19); c.fill(); }
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#173a6b'; set(c, 'TEAMWORK', w / 2, h * 0.185, w * 0.84); c.fillStyle = '#fff6df'; set(c, 'starts with', w / 2, h * 0.795, w * 0.3, { weight: 700 }); set(c, 'personal space', w / 2, h * 0.895, w * 0.72, { weight: 800 });
}

/** The hero on a better day, as the firm's photographer caught him: tie straight, and in no hurry at all. */
export function employee(c, w, h) {
  const disc = (x, y, rx, ry, fill, a = 0) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); }, shade = (x, y, r0, r1, ...stops) => { const g = c.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([at, col]) => g.addColorStop(at, col)); return g; }, shape = (fill, ...p) => { c.fillStyle = fill; c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.fill(); };
  c.fillStyle = '#f5f0e3'; c.fillRect(0, 0, w, h); c.fillStyle = '#173a6b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 82px ${FONT}`; c.fillText('EMPLOYEE', w / 2, 66); c.font = `900 50px ${FONT}`; c.fillText('OF THE MONTH', w / 2, 124);
  const X = w / 2, Y = 300, R = 112, L = 44, T = 160, B = 556; c.save(); c.beginPath(); c.rect(L, T, w - 2 * L, B - T); c.clip(); c.fillStyle = shade(X - 30, Y - 10, 30, 330, [0, '#c4e0ee'], [0.5, '#7fb2d0'], [1, '#35658f']); c.fillRect(0, T, w, B - T);
  c.fillStyle = shade(X - 60, B - 80, 20, 250, [0, '#ffcf1f'], [0.6, '#f5ad06'], [1, '#cf7d02']); c.beginPath(); c.moveTo(X - 178, B); c.bezierCurveTo(X - 172, B - 78, X - 120, B - 96, X - 52, B - 106); c.lineTo(X + 52, B - 106); c.bezierCurveTo(X + 120, B - 96, X + 172, B - 78, X + 178, B); c.fill();
  shape('#e5ded2', [X - 38, B - 124], [X + 38, B - 124], [X + 38, B - 100], [X - 38, B - 100]);
  c.save(); c.beginPath(); c.moveTo(X - 15, B - 100); c.lineTo(X + 15, B - 100); c.lineTo(X + 34, B); c.lineTo(X - 34, B); c.clip(); c.fillStyle = '#1c3a86'; c.fillRect(X - 40, B - 110, 80, 120); for (let i = 0; i < 6; i++) { c.save(); c.translate(X, B - 104 + i * 25); c.rotate(-0.55); c.fillStyle = i % 2 ? '#e8b43a' : '#eef2f7'; c.fillRect(-60, 0, 120, 7); c.restore(); } c.restore();
  shape('#16306f', [X - 19, B - 122], [X + 19, B - 122], [X + 12, B - 94], [X - 12, B - 94]); shape('#fbfaf6', [X - 38, B - 124], [X - 3, B - 112], [X - 30, B - 78], [X - 64, B - 104]); shape('#ece9e0', [X + 38, B - 124], [X + 3, B - 112], [X + 30, B - 78], [X + 64, B - 104]);
  disc(X, Y, R, R, shade(X - 34, Y - 44, 6, R * 1.62, [0, '#ffe55c'], [0.42, '#ffcb14'], [0.78, '#f6a406'], [1, '#d97a02'])); for (const s of [-1, 1]) disc(X + s * 62, Y + 24, 30, 24, shade(X + s * 62, Y + 24, 0, 30, [0, 'rgba(245,86,20,.55)'], [1, 'rgba(245,86,20,0)'])); disc(X - 42, Y - 62, 24, 13, 'rgba(255,255,255,.85)', -0.6); disc(X - 2, Y - 84, 8, 5, 'rgba(255,255,255,.8)', -0.1);
  c.strokeStyle = c.fillStyle = '#140b08'; c.lineCap = 'round'; c.lineWidth = 8; for (const s of [-1, 1]) { disc(X + s * 34, Y - 8, 12, 18, '#140b08'); disc(X + s * 34 - 4, Y - 15, 5, 6, '#fff'); disc(X + s * 34 + 4, Y + 1, 2.4, 3, '#fff'); c.beginPath(); c.moveTo(X + s * 20, Y - 42); c.quadraticCurveTo(X + s * 36, Y - 56, X + s * 54, Y - 44); c.stroke(); }
  const grin = () => { c.beginPath(); c.moveTo(X - 36, Y + 34); c.quadraticCurveTo(X, Y + 48, X + 36, Y + 34); c.quadraticCurveTo(X + 26, Y + 76, X, Y + 76); c.quadraticCurveTo(X - 26, Y + 76, X - 36, Y + 34); c.closePath(); }; c.fillStyle = '#5a1212'; grin(); c.fill(); c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(X - 40, Y + 30, 80, 22); disc(X, Y + 80, 22, 16, '#ec5a4c'); c.restore(); c.lineWidth = 6; c.lineJoin = 'round'; grin(); c.stroke(); c.restore();
  const brass = c.createLinearGradient(90, 0, w - 90, 0); [['#b98a35', 0], ['#f3dd9a', 0.3], ['#cfa24a', 0.55], ['#ecd18a', 0.8], ['#a97c2c', 1]].forEach(([col, at]) => brass.addColorStop(at, col)); c.fillStyle = brass; c.fillRect(82, h - 86, w - 164, 56); c.fillStyle = '#7a5518'; for (const x of [96, w - 96]) disc(x, h - 58, 5, 5, '#7a5518'); c.fillStyle = '#3d2a0c'; c.font = `800 31px ${FONT}`; c.fillText('HOLDS IT TOGETHER', w / 2, h - 56);
}

/** A band that gets louder by the letter. */
export function loudBand(c, w, h) {
  const X = w * 0.5, Y = h * 0.47, ink = '#1a1210', red = '#c9301f'; c.fillStyle = '#f3c83a'; c.fillRect(0, 0, w, h); c.fillStyle = '#f0a51f'; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.1, b = a + Math.PI / 14; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + 900 * Math.cos(a), Y + 900 * Math.sin(a)); c.lineTo(X + 900 * Math.cos(b), Y + 900 * Math.sin(b)); c.fill(); }
  c.textBaseline = 'alphabetic'; c.fillStyle = ink; c.textAlign = 'center'; set(c, 'ONE NIGHT ONLY, PROBABLY', X, h * 0.083, w * 0.84, { weight: 800 });
  // all of it on one line, each letter as much bigger than the last
  const word = [...'LOUD'], big = [118, 158, 212, 286], wide = word.map((l, i) => { type(c, big[i]); return c.measureText(l).width; }), k = (w * 0.9) / wide.reduce((a, b) => a + b, 0); let x = w * 0.05; c.textAlign = 'left'; word.forEach((l, i) => { type(c, big[i] * k); c.fillStyle = 'rgba(201,48,31,.9)'; c.fillText(l, x + 7, h * 0.44 + 7); c.fillStyle = ink; c.fillText(l, x, h * 0.44); x += wide[i] * k; });
  c.textAlign = 'center'; c.fillStyle = red; set(c, 'BAND', X, h * 0.685, w * 0.9); c.fillStyle = ink; c.fillRect(0, h * 0.735, w, h * 0.128); c.fillStyle = '#f8dc86'; set(c, 'FRIDAY 9PM', X, h * 0.828, w * 0.76); c.fillStyle = ink; set(c, 'with THE QUIETER ONES', X, h * 0.938, w * 0.8, { weight: 800 }); worn(c, w, h, '#f6d873', 1, 7);
}

/** Tuesdays. A microphone of the old sort, in its own spotlight. */
export function openMic(c, w, h) {
  const X = w / 2, Y = h * 0.37, cream = '#f4e6c6', dark = '#15262b'; c.fillStyle = dark; c.fillRect(0, 0, w, h); c.fillStyle = '#1d343a'; c.beginPath(); c.moveTo(X - 40, 0); c.lineTo(X + 40, 0); c.lineTo(w * 0.98, h * 0.7); c.lineTo(w * 0.02, h * 0.7); c.fill(); c.fillStyle = '#d2452e'; c.beginPath(); c.arc(X, Y, w * 0.36, 0, 7); c.fill();
  c.fillStyle = cream; c.beginPath(); c.roundRect(X - 13, Y + 90, 26, h * 0.7 - Y - 100, 6); c.fill(); c.beginPath(); c.roundRect(X - 88, h * 0.685, 176, 18, 9); c.fill(); // its stand
  c.lineWidth = 15; c.strokeStyle = cream; c.beginPath(); c.moveTo(X - 92, Y - 4); c.lineTo(X - 92, Y + 40); c.quadraticCurveTo(X - 92, Y + 118, X, Y + 118); c.quadraticCurveTo(X + 92, Y + 118, X + 92, Y + 40); c.lineTo(X + 92, Y - 4); c.stroke();
  const head = () => { c.beginPath(); c.moveTo(X - 70, Y + 34); c.lineTo(X - 70, Y - 62); c.bezierCurveTo(X - 70, Y - 142, X + 70, Y - 142, X + 70, Y - 62); c.lineTo(X + 70, Y + 34); c.bezierCurveTo(X + 66, Y + 104, X - 66, Y + 104, X - 70, Y + 34); c.closePath(); }; c.fillStyle = cream; head(); c.fill(); c.save(); head(); c.clip(); c.fillStyle = dark; for (const x of [-46, -23, 0, 23, 46]) { c.beginPath(); c.roundRect(X + x - 6, Y - 130, 12, 104, 6); c.fill(); c.beginPath(); c.roundRect(X + x - 6, Y + 14, 12, 90, 6); c.fill(); } c.fillRect(X - 90, Y - 17, 180, 5); c.fillRect(X - 90, Y + 1, 180, 5); c.restore();
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = cream; set(c, 'OPEN MIC', X, h * 0.845, w * 0.86); c.fillStyle = '#f2b13a'; set(c, 'ANYONE CAN. FEW SHOULD.', X, h * 0.92, w * 0.8, { weight: 800 });
}

/** A print in a frame. */
export function poster(g, draw, w, h, x, y, { frame = 0x1b1b1d, px = 512, z = 0.02, tilt = 0 } = {}) {
  g.shade?.wall(x, y, w + 0.045, h + 0.045, 0.014, 0.069);
  const p = new THREE.Group(); box(p, std(frame, 0.45), w + 0.06, h + 0.06, 0.03, 0, 0, 0, { r: 0.006 }); plane(p, std(0xffffff, 0.5, 0, { map: canvasTexture(px, Math.round(px * h / w), draw) }), w, h, 0, 0, 0.0165); p.position.set(x, y, z); p.rotation.z = tilt; g.add(p); return p;
}
/** A bill stuck straight on the bricks by somebody in a hurry: two of its corners have come away, and somebody has had a bit of the third. */
export function bill(g, draw, w, h, x, y, { tilt = 0, px = 512 } = {}) {
  g.shade?.wall(x, y, w - 0.01, h - 0.01, 0.004, 0.03);
  const sheet = cached(`bill${w},${h}`, () => {
    const q = new THREE.PlaneGeometry(w, h, 18, 24), p = q.attributes.position; for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w + 0.5, v = p.getY(i) / h + 0.5, low = Math.max(0, (u - v - 0.72) / 0.28), high = Math.max(0, (v - u - 0.83) / 0.17); // how far into each loose corner
      p.setXYZ(i, p.getX(i) - 0.03 * low * low + 0.008 * high * high, p.getY(i) + 0.03 * low * low - 0.008 * high * high, 0.0045 + 0.0012 * Math.sin(u * 9 + v * 4) * Math.sin(v * 13) + 0.062 * low ** 1.7 + 0.022 * high ** 1.7);
    } q.computeVertexNormals(); return q;
  });
  const map = canvasTexture(px, Math.round((px * h) / w), (c, W, H) => { draw(c, W, H); const r = seeded(23); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(-2, H + 2); c.lineTo(-2, H - 66); for (let i = 0; i <= 9; i++) c.lineTo(6 + i * 9.5 + r() * 8, H - 60 + i * 6.6 + (r() - 0.5) * 10); c.lineTo(104, H + 2); c.fill(); c.globalCompositeOperation = 'source-over'; });
  const m = fit(g, sheet, std(0xffffff, 0.8, 0, { map, side: THREE.DoubleSide, alphaTest: 0.5 }), x, y, 0.002); m.rotation.z = tilt; m.receiveShadow = true; return m;
}

// ------------------------------------------------------------- on the floor
/** Paint that a few thousand people have walked over: specks of it gone all over, and more of it where they walk most. */
function trodden(c, w, h, seed, amount = 1) {
  const r = seeded(seed); c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
  for (let i = 0; i < 2600 * amount; i++) { const s = 0.7 + 5 * r() ** 5; c.globalAlpha = 0.25 + 0.7 * r(); c.beginPath(); c.ellipse(r() * w, r() * h, s * (1 + 1.4 * r()), s, r() * 3, 0, 7); c.fill(); }
  for (let i = 0; i < 26 * amount; i++) { const x = r() * w, y = r() * h, R = (0.1 + 0.24 * r()) * h, g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(0,0,0,${0.16 + 0.3 * r()})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - R, y - R, 2 * R, 2 * R); }
  c.lineCap = 'round'; for (let i = 0; i < 34 * amount; i++) { const x = r() * w, y = r() * h, l = 14 + 70 * r(), a = (r() - 0.5) * 0.9; c.globalAlpha = 0.2 + 0.4 * r(); c.lineWidth = 0.8 + 2.4 * r() ** 2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * 0.5, y + 6 * r(), x + l * Math.cos(a), y + l * Math.sin(a)); c.stroke(); }
  c.restore();
}
const painted = (map) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.56, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
/** Words sprayed on a floor through a stencil, and an arrow after them, or before them if `dir` is to the left. Like the ones on a road they're drawn out to nearly twice their height, since they're only ever read from a long way off along the floor. */
export function stencil(g, c, text, x, z, w, { dir = 1, color = '#f2eddd', px = 1400 } = {}) {
  const k = 0.19, map = canvasTexture(px, Math.round(px * k), (d, W, H) => {
    d.globalAlpha = 0.012; d.fillStyle = color; d.fillRect(0, 0, W, H); d.globalAlpha = 1; // so that the edges fade to the paint and not to black
    type(d, 100); const arrow = H * 1.12, gap = H * 0.3, size = (100 * (W - arrow - gap - 20)) / d.measureText(text).width; type(d, size); d.textAlign = 'left'; d.textBaseline = 'middle'; const from = dir < 0 ? arrow + gap + 10 : 10; d.fillText(text, from, H / 2 + size * 0.045);
    let at = from; for (const l of text) { const wide = d.measureText(l).width; if ('AOQRBDP'.includes(l)) d.clearRect(at + wide * 0.5 - size * 0.022, 0, size * 0.044, H); at += wide; } // what held the middles of the letters in
    d.save(); if (dir < 0) d.translate(10, 0); else { d.translate(W - 10, 0); d.scale(-1, 1); } const y = H / 2, t = H * 0.125; d.beginPath(); [[0, y], [H * 0.5, H * 0.1], [H * 0.5, y - t], [arrow, y - t], [arrow, y + t], [H * 0.5, y + t], [H * 0.5, H * 0.9]].forEach(([a, b], i) => d[i ? 'lineTo' : 'moveTo'](a, b)); d.fill(); d.restore(); d.clearRect(dir < 0 ? 10 + H * 0.56 : W - 10 - H * 0.6, 0, H * 0.04, H);
    trodden(d, W, H, 11);
  });
  const p = plane(g, painted(map), w, w * k * 1.9, x, 0.0035, z); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; c.noReflect(p); return p;
}
/** A line across a floor, from `a` to `b`, that somebody meant people to stay behind. */
export function floorLine(g, c, a, b, z, { color = '#f2eddd', wide = 0.095 } = {}) {
  const p = plane(g, painted(canvasTexture(2048, 24, (d, W, H) => { d.fillStyle = color; d.fillRect(0, 1, W, H - 2); trodden(d, W, H, 29, 0.32); })), b - a, wide, (a + b) / 2, 0.003, z); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; c.noReflect(p); return p;
}
/** Ticket stubs, dropped where they were last needed. Each of `at` is [x, z, turn]. */
export function stubs(g, at, club = '#16315f', other = '#ffd23b') {
  const geo = cached('stub', () => { const q = new THREE.PlaneGeometry(0.128, 0.058, 10, 1), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.128; p.setZ(i, 0.001 + 0.05 * Math.max(0, u - 0.12) ** 2 + 0.03 * Math.max(0, -u - 0.3) ** 1.6); } q.rotateX(-Math.PI / 2); q.computeVertexNormals(); return q; });
  const map = canvasTexture(256, 116, (d, W, H) => {
    d.fillStyle = '#f4efe0'; d.fillRect(0, 0, W, H); d.fillStyle = club; d.fillRect(0, 0, W, 30); d.fillStyle = other; d.fillRect(0, 30, W, 5); d.textBaseline = 'middle'; d.textAlign = 'left'; d.fillStyle = '#f4efe0'; type(d, 21); d.fillText('NORTH STAND', 10, 17);
    d.fillStyle = club; type(d, 15, 800); d.fillText('ROW', 12, 56); d.fillText('SEAT', 72, 56); type(d, 34); d.fillText('P', 12, 86); d.fillText('1', 72, 86); for (let i = 0; i < 19; i++) d.fillRect(150 + i * 5, 48, i % 3 ? 2 : 3.4, 56);
    d.globalCompositeOperation = 'destination-out'; const r = seeded(3); d.beginPath(); d.moveTo(W + 2, -2); for (let i = 0; i <= 12; i++) d.lineTo(W - 3 - 6 * r(), (i / 12) * H); d.lineTo(W + 2, H + 2); d.fill();
  });
  const m = new THREE.InstancedMesh(geo, std(0xffffff, 0.75, 0, { map, side: THREE.DoubleSide, alphaTest: 0.5 }), at.length), o = new THREE.Object3D(); at.forEach(([x, z, turn], i) => { o.position.set(x, 0.002, z); o.rotation.set(0, turn, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; g.add(m); return m;
}
