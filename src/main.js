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
// Which washrooms a save's progress was earned in: 2 is ten rounds each, where there were five. Raise it when they change so much that old stars shouldn't stand.
const CAMPAIGN = 2, fresh = () => ({ unlocked: 0, stars: [], known: [], best: 0 });
const save = { ...fresh(), muted: false, settings: { music: 0.6, sfx: 0.9, quality: 'auto' } };
try {
  const s = JSON.parse(localStorage.getItem(KEY));
  // A save from other washrooms starts them again. It keeps what they didn't change: the settings, the name, and what was done in Endless.
  if (s) { Object.assign(save, s, { settings: { ...save.settings, ...s.settings } }); if (s.campaign !== CAMPAIGN) Object.assign(save, fresh()); }
} catch { /* storage may be unavailable */ }
save.campaign = CAMPAIGN;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* play on without saving */ } };

const canvas = document.getElementById('view'), root = document.getElementById('ui');
// What loading does, in order: what the screen says meanwhile, and about how many milliseconds that part took on the laptop it was timed on.
// The loading screen fills at that pace, then at this machine's own once it has seen how the first parts went.
const STAGES = [['Mopping the floors', 30], ['Polishing the porcelain', 590], ['Seating the regulars', 740], ['Delaying the flights', 175], ['Filling the stands', 155], ['Stacking the chips', 140], ['Sealing the airlock', 480], ['Refilling the soap', 420], ['Holding the door', 220]];
const audio = new Audio(), ui = new UI(root, audio), boot = ui.boot(STAGES);

async function main() {
  await boot.next();
  await Promise.race([document.fonts.load('900 40px "Overpass Variable"'), new Promise((r) => setTimeout(r, 2500))]);
  let engine;
  try { engine = new Engine(canvas); } catch (e) { console.error(e); boot.fail('This game needs WebGL 2, which this browser has turned off or doesn’t support.'); return; }
  const rig = new LightRig(engine.scene, 2048), venues = new VenueCache(engine), fx = new Effects(engine.scene), cam = new CameraRig(engine);
  // Everyone is made now, so that no washroom waits for its crowd later. It is the slow part of loading, so each crowd is a stage of its own.
  const rng = makeRng(7);
  for (const v of ['office', 'bar', 'airport', 'stadium', 'casino', 'orbital']) { await boot.next(); for (let i = 0; i < 5; i++) new Character(randomLook(v, rng)); }
  new Character(agitate({ ...randomLook('casino', rng), alien: false }));
  await boot.next();
  const game = new Game({ engine, rig, venues, fx, ui, audio, cam, save, persist, scores: new Scores(save, persist) });
  game.applyVolume(); game.applyQuality();
  ui.onTool = (a) => game.tool(a);
  await game.toTitle();
  await boot.next();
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
  await boot.next();
  // Most browsers keep a page silent until it has been touched. Asking for that touch here means the title screen always opens with its song.
  const quiet = () => audio.held && !save.muted && save.settings.music > 0;
  if (quiet()) await boot.enter(() => !quiet());
  engine.start(); boot.done();

  const ndc = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
  addEventListener('pointermove', (e) => game.pointerMove(...ndc(e)));
  canvas.addEventListener('pointerdown', (e) => { audio.unlock(); game.pointerMove(...ndc(e)); });
  canvas.addEventListener('pointerup', (e) => game.tap(...ndc(e)));
  addEventListener('keydown', (e) => { audio.unlock(); if (!e.repeat || e.key.startsWith('Arrow')) game.key(e); });
  addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input')) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && game.phase === 'choose' && game.autoPause !== false) game.pause(); });
  engine.onResize = () => cam.refit();
  if (import.meta.env.DEV) (await import('./dev.js')).devtools(game, engine);
}
main();
