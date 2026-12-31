import '@fontsource-variable/overpass/wght.css';
import './ui/style.css';
import { Engine, PLAY, REST, STILL } from './core/engine.js';
import { PHONE, TOUCH, view } from './core/device.js';
import { Audio } from './core/audio.js';
import { Scores } from './core/scores.js';
import { LightRig } from './world/lights.js';
import { VenueCache } from './world/stage.js';
import { Effects } from './world/fx.js';
import { Character, randomLook, agitate } from './world/character.js';
import { UI } from './ui/ui.js';
import { loading } from './ui/boot.js';
import { CameraRig } from './game/camera.js';
import { Game } from './game/game.js';
import { makeRng } from './game/rules.js';

const KEY = 'stall-tactics-v1';
// Which washrooms a save's progress was earned in: 2 is ten rounds each, where there were five. Raise it when they change so much that old stars shouldn't stand.
const CAMPAIGN = 2, fresh = () => ({ unlocked: 0, stars: [], known: [], best: 0 });
const save = { ...fresh(), muted: false, settings: { music: 1, sfx: 1, saver: false } };
try {
  const s = JSON.parse(localStorage.getItem(KEY));
  // The volumes used to start at 60 and 90, and were saved along with everything else. Whoever still has both of those never chose them, so once, they get the new ones.
  if (s && !s.full && s.settings?.music === 0.6 && s.settings.sfx === 0.9) s.settings.music = s.settings.sfx = 1;
  // There used to be a choice of Auto, High and Low, and now there's only whether to save the battery, which is what Low has become. What the machine could manage was counted from High, so it's found out again.
  if (s?.settings && 'quality' in s.settings) { s.settings.saver = s.settings.quality === 'low'; delete s.settings.quality; delete s.eased; }
  // A save from other washrooms starts them again. It keeps what they didn't change: the settings, the name, and what was done in Endless.
  if (s) { Object.assign(save, s, { settings: { ...save.settings, ...s.settings } }); if (s.campaign !== CAMPAIGN) Object.assign(save, fresh()); }
} catch { /* storage may be unavailable */ }
save.campaign = CAMPAIGN; save.full = true;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* play on without saving */ } };

const canvas = document.getElementById('view'), root = document.getElementById('ui');
// What loading does, in order, and about how many milliseconds each part took on the laptop it was timed on: setting up, each of the
// thirty regulars and the loose cannon, and the game. Most of a crowd is quick, being made of parts someone before them needed too.
const COSTS = [53, 219, 99, 93, 19, 54, 91, 54, 5, 22, 51, 65, 52, 61, 63, 87, 45, 26, 21, 29, 3, 21, 1, 1, 8, 1, 30, 10, 12, 1, 1, 57, 56];
// Then the graphics: the title screen's washroom and its reflections, the shaders, whatever else was put off, the rehearsal and the first frame. A phone is slower at those than its pace through the
// rest says, above all on a first visit, when every shader is new to it. The loading screen fills at this pace until it has seen how this machine does, and a machine that has loaded
// the game before goes by its own times. The game says what they were in the console when run with `npm run dev`.
const GRAPHICS = TOUCH ? [700, 2400, 350, 900, 600] : [249, 330, 230, 100, 90], costs = [...COSTS, ...GRAPHICS];
const WORDS = ['Mopping the floors', 'Polishing the porcelain', 'Seating the regulars', 'Delaying the flights', 'Filling the stands', 'Stacking the chips', 'Sealing the airlock', 'Refilling the soap', 'Holding the door'];
const audio = new Audio(), ui = new UI(root, audio), boot = loading(root, costs, WORDS, GRAPHICS.length);

async function main() {
  await boot.step();
  await Promise.race([document.fonts.load('900 40px "Overpass Variable"'), new Promise((r) => setTimeout(r, 2500))]);
  let engine;
  try { engine = new Engine(canvas); } catch (e) { console.error(e); boot.fail('This game needs WebGL 2, which this browser has turned off or doesn’t support.'); return; }
  const rig = new LightRig(engine.scene, PHONE ? 1024 : 2048), venues = new VenueCache(engine), fx = new Effects(engine.scene, engine.camera, engine.renderer), cam = new CameraRig(engine);
  // Everyone is made now, so that no washroom waits for its crowd later. It is the slow part of loading, so each of them is a step of it.
  const rng = makeRng(7);
  for (const v of ['office', 'bar', 'airport', 'stadium', 'casino', 'orbital']) for (let i = 0; i < 5; i++) { await boot.step(); new Character(randomLook(v, rng)); }
  await boot.step();
  new Character(agitate({ ...randomLook('casino', rng), alien: false }));
  await boot.step();
  const game = new Game({ engine, rig, venues, fx, ui, audio, cam, save, persist, scores: new Scores(save, persist) });
  game.applyVolume(); game.applyQuality();
  ui.onTool = (a) => game.tool(a);
  await boot.step();
  await game.toTitle();
  for (let part = 0; part < 3; part++) { await boot.step(); while (!engine.warmed(true) && engine.readiness < part + 1) { boot.reached(engine.readiness - part); await new Promise((r) => setTimeout(r, 8)); } }
  await boot.step(); while (!engine.warmed()) await new Promise((r) => setTimeout(r, 8));
  engine.updaters.push((dt, t, real) => game.update(dt, t, real)); engine.step(0.016);
  // Full speed in play, while anything is being touched and just after a change of scene. Otherwise save power: soon on a phone, and on a computer once nobody has touched it for a minute, since there anyone can see the title slow down.
  let phase = null, busyTill = 0; const busy = (ms) => { busyTill = Math.max(busyTill, performance.now() + (TOUCH ? ms : 60000)); };
  for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, () => busy(1200), { passive: true });
  engine.pace = (now) => {
    if (game.phase !== phase) { phase = game.phase; busy(phase === 'result' ? 7000 : 4000); }
    if (game.paused || ui.covered(now)) return STILL;
    return (phase === 'title' || phase === 'menu' || (PHONE && phase === 'result')) && now > busyTill ? REST : PLAY;
  };
  await boot.finish();
  // Most browsers keep a page silent until it has been touched. Asking for that touch here means the title screen always opens with its song.
  const quiet = () => audio.held && !save.muted && save.settings.music > 0;
  if (quiet()) await boot.enter(() => !quiet());
  engine.start(); ui.reenter(); boot.done(); // the title comes in as the loading screen goes up, whether or not it had to wait

  const ndc = (e) => [(e.clientX / view.w) * 2 - 1, 1 - (e.clientY / view.h) * 2];
  const cancel = (e) => {
    if (e.isPrimary === false) return;
    game.pointerCancel();
  };
  addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return;
    game.pointerMove(...ndc(e), e.target === canvas);
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || game.paused) return;
    audio.unlock();
    game.pointerDown(e.pointerId, ...ndc(e));
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.isPrimary && e.button === 0) game.pointerUp(e.pointerId, ...ndc(e));
  });
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('pointerleave', cancel);
  addEventListener('blur', cancel);
  addEventListener('keydown', (e) => { audio.unlock(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (!e.repeat || e.key.startsWith('Arrow')) game.key(e); }); // changing tabs with Cmd+1 isn't choosing the first urinal
  addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input')) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && game.phase === 'choose' && game.autoPause !== false) game.pause(); });
  engine.onResize = () => game.resized(); engine.onLost = () => game.lost(); engine.onBack = () => game.back();
  if (import.meta.env.DEV) (await import('./dev.js')).devtools(game, engine);
}
main().catch((e) => { console.error(e); boot.fail('Something went wrong on the way in. Loading the page again may help.'); });
