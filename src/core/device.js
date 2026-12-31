// What it's being played on, settled once, since everything is built to suit. A phone shows the same room a few centimetres across, from a battery and with no fan,
// so there the shapes are made of less (sdf.js, cloth.js, forge.js, hair.js, far.js), and drawn with less (TIERS in engine.js, and the shadows in lights.js). It can be held either way up.
const is = (query) => globalThis.matchMedia?.(query).matches ?? false, small = () => Math.min(screen.width, screen.height) < 600;
/** A phone or a tablet: something you touch, with no mouse. */
export const TOUCH = is('(pointer: coarse)');
export const PHONE = TOUCH && small();
/**
 * How big the picture is, in CSS pixels. The engine measures it, and everything that has to fit goes by this and not by `innerWidth` and `innerHeight`, which around a turn
 * an iPhone can be late with.
 */
export const view = { w: globalThis.innerWidth, h: globalThis.innerHeight };
/** How many of something round to make where a laptop has `n`, and never fewer than `least`. */
export const fewer = (n, least = 1) => (PHONE ? Math.min(n, Math.max(least, Math.round(n * 0.55))) : n);
