import { view } from '../core/device.js';

/** How far apart the places in a row are, in metres. */
export const SLOT = 0.96;
/** How far from the wall an upright screen's camera is. */
export const BACK = 17;
/** Where the row and the door go. An upright phone hasn't the width for them as they are, so there the places move together until everyone in the row can be seen at a good size, or until it'd be hard to tell who's standing at which. */
export function layOut(n, upright) {
  const pitch = upright ? Math.min(SLOT, Math.max(0.68, (view.w / 100 - 0.9) / n)) : SLOT;
  return { pitch, row: n * pitch, toDoor: (n * pitch) / 2 + (upright ? 0.7 : 1) };
}
