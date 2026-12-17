import '@fontsource-variable/overpass/wght.css';
import './ui/style.css';
import { Engine, PLAY, REST, STILL } from './core/engine.js';
import { Audio } from './core/audio.js';
import { Scores } from './core/scores.js';
import { LightRig } from './world/lights.js';
import { VenueCache } from './world/stage.js';
import { Effects } from './world/fx.js';
import { Character, randomLook, agitate } from './world/character.js';
import { UI } from './ui/ui.js';
import { CameraRig } from './game/camera.js';
import { Game } from './game/game.js';
import { makeRng } from './game/rules.js';

const KEY = 'stall-tactics-v1';
const save = { unlocked: 0, stars: [], known: [], best: 0, muted: false, settings: { music: 0.6, sfx: 0.9, quality: 'auto' } };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { Object.assign(save, s, { settings: { ...save.settings, ...s.settings } }); } } catch { /* storage may be unavailable */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* play on without saving */ } };

const canvas = document.getElementById('view'), root = document.getElementById('ui');
const audio = new Audio(), ui = new UI(root, audio), boot = ui.boot();

async function main() {
  await boot.step(0.2, 'Mopping the floors');
  await Promise.race([document.fonts.load('900 40px "Overpass Variable"'), new Promise((r) => setTimeout(r, 2500))]);
  let engine;
  try { engine = new Engine(canvas); } catch (e) { console.error(e); await boot.step(0, 'This game needs WebGL 2, which this browser has turned off or doesn’t support.'); return; }
  const rig = new LightRig(engine.scene, 2048), venues = new VenueCache(engine), fx = new Effects(engine.scene), cam = new CameraRig(engine);
  await boot.step(0.4, 'Polishing the porcelain');
  const rng = makeRng(7);
  for (const v of ['office', 'bar', 'airport']) for (let i = 0; i < 5; i++) new Character(randomLook(v, rng));
  await boot.step(0.6, 'Seating the regulars');
  for (const v of ['stadium', 'casino', 'orbital']) for (let i = 0; i < 5; i++) new Character(randomLook(v, rng));
  new Character(agitate({ ...randomLook('casino', rng), alien: false }));
  await boot.step(0.8, 'Refilling the soap');
  const game = new Game({ engine, rig, venues, fx, ui, audio, cam, save, persist, scores: new Scores(save, persist) });
  game.applyVolume(); game.applyQuality();
  ui.onTool = (a) => game.tool(a);
  await game.toTitle();
  engine.updaters.push((dt, t, real) => game.update(dt, t, real));
  engine.step(0.016);
  // Full speed in play, while anything is being touched and just after a change of scene. Otherwise save power.
  let phase = null, busyTill = 0; const busy = (ms) => { busyTill = Math.max(busyTill, performance.now() + ms); };
  for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, () => busy(1200), { passive: true });
  engine.pace = (now) => {
    if (game.phase !== phase) { phase = game.phase; busy(4000); }
    if (ui.covered(now)) return STILL;
    return (phase === 'title' || phase === 'menu') && now > busyTill ? REST : PLAY;
  };
  await boot.step(1);
  engine.start(); boot.done();

  const ndc = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
  addEventListener('pointermove', (e) => game.pointerMove(...ndc(e)));
  canvas.addEventListener('pointerdown', (e) => { audio.unlock(); game.pointerMove(...ndc(e)); });
  canvas.addEventListener('pointerup', (e) => game.tap(...ndc(e)));
  addEventListener('keydown', (e) => { audio.unlock(); if (!e.repeat || e.key.startsWith('Arrow')) game.key(e); });
  addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input')) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (game.phase === 'choose' && game.autoPause !== false) game.pause(); audio.pauseAll(true); } else audio.pauseAll(false); });
  engine.onResize = () => cam.refit();
  if (import.meta.env.DEV) (await import('./dev.js')).devtools(game, engine);
}
main();
