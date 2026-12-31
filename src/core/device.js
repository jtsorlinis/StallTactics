// What it's being played on, settled once, since everything is built to suit. A phone shows the same room a few centimetres across, from a battery and with no fan,
// so there the shapes are made of less (sdf.js, cloth.js, forge.js, hair.js, far.js), and drawn with less (TIERS in engine.js, and the shadows in lights.js). It's also held sideways.
const is = (query) => globalThis.matchMedia?.(query).matches ?? false, small = () => Math.min(screen.width, screen.height) < 600;
/** A phone or a tablet: something you touch, with no mouse. */
export const TOUCH = is('(pointer: coarse)');
export const PHONE = TOUCH && small();
/** Whether a phone is being held upright. That goes by the window, since not every app turns with the phone, and by the screen too, since half of one that's sideways, beside another app, can be taller than it is wide. */
export const upright = () => PHONE && small() && innerHeight > innerWidth && !screen.orientation?.type.startsWith('landscape');
/** On Android a game that has the whole screen may say which way up it goes. That's sideways on a phone, and any way at all on something bigger, whatever the manifest says. Anywhere else there's a cover: see ui/turn.js. */
export const keepSideways = async () => { if (TOUCH) try { await screen.orientation.lock(PHONE ? 'landscape' : 'any'); } catch { /* it may not */ } };
/** How many of something round to make where a laptop has `n`, and never fewer than `least`. */
export const fewer = (n, least = 1) => (PHONE ? Math.min(n, Math.max(least, Math.round(n * 0.55))) : n);
