// What it's being played on, settled once, since everything is built to suit. A phone shows the same room a few centimetres across, from a battery and with no fan,
// so there the shapes are made of less (sdf.js, cloth.js, forge.js, hair.js, far.js), and drawn with less (TIERS in engine.js, and the shadows in lights.js). It's also held upright.
const is = (query) => globalThis.matchMedia?.(query).matches ?? false, small = () => Math.min(screen.width, screen.height) < 600;
/** A phone or a tablet: something you touch, with no mouse. */
export const TOUCH = is('(pointer: coarse)');
export const PHONE = TOUCH && small();
/**
 * Which way a phone has been turned on its side: -1 with its top to the left, 1 with it to the right, 0 when it's upright. That goes by the screen, since a keyboard can leave an upright
 * window wider than it is tall, and by the window too, since not every app turns with the phone. A screen that's wide without having been turned is a games console's, and is left alone.
 */
export const sideways = () => {
  if (!PHONE || !small() || innerWidth <= innerHeight) return 0;
  const angle = screen.orientation?.angle ?? globalThis.orientation ?? 0; return angle % 180 ? (angle === 90 ? -1 : 1) : 0;
};
/** On Android a game that has the whole screen may say which way up it goes. That's upright on a phone, and any way at all on something bigger, whatever the manifest says. Anywhere else there's a cover: see ui/upright.js. */
export const keepUpright = async () => { if (TOUCH) try { const o = screen.orientation; await o.lock(PHONE && o.type.startsWith('portrait') === !(o.angle % 180) ? 'portrait' : 'any'); } catch { /* it may not */ } };
/** How many of something round to make where a laptop has `n`, and never fewer than `least`. */
export const fewer = (n, least = 1) => (PHONE ? Math.min(n, Math.max(least, Math.round(n * 0.55))) : n);
