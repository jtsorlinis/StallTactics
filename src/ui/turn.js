// A phone held upright. A row is all width, and on an upright phone ten places would be a few millimetres each, so the game is played sideways. A phone that can be told to stay that way is
// told. One that can't, which is every iPhone and any page in a browser, gets this over everything until it's turned, and the game waits behind it.
import { keepSideways, upright } from '../core/device.js';
import { ICON } from './icons.js';
import { full } from './ui.js';

export function sidewaysOnly(behind) {
  const c = document.createElement('div'), me = { on: false, onTurn() {} }; c.className = 'aside'; c.setAttribute('role', 'alert'); behind.after(c);
  const look = () => {
    const on = upright(); if (on === me.on) return;
    if (on) {
      // Android turns a page that has the whole screen, even with its rotation locked. Anywhere else a lock has to come off by hand.
      const can = full.can() && !full.on && !!screen.orientation?.lock;
      c.innerHTML = `<i>${ICON.man}</i><b>Turn your phone sideways</b><p>It’s a long row. ${can ? 'Or let the game do it:' : 'If nothing turns, switch off your phone’s rotation lock.'}</p>${can ? '<button class="btn">Go full screen</button>' : ''}`;
      if (can) c.querySelector('button').onclick = () => full.set(true);
    }
    me.on = on; c.classList.toggle('on', on); behind.inert = on; me.onTurn(on);
  };
  keepSideways(); look();
  for (const e of ['resize', 'orientationchange']) addEventListener(e, look); screen.orientation?.addEventListener?.('change', look); // they come in a different order on every phone, and the last one is right
  return me;
}
