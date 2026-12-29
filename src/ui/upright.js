// A phone held sideways. A row that goes right across it would be a few millimetres tall, so the game is played upright. A phone that can be told to stay that way is told. One that
// can't, which is every iPhone and any page in a browser, gets this over everything until it's turned back, and the game waits behind it.
import { keepUpright, sideways } from '../core/device.js';
import { ICON } from './icons.js';

export function upright(behind) {
  const c = document.createElement('div'), me = { on: false, onTurn() {} }; c.className = 'aside'; c.setAttribute('role', 'alert'); behind.after(c);
  const look = () => {
    const way = sideways(), on = way !== 0; if (on) c.style.setProperty('--way', `${way * 90}deg`); if (on === me.on) return;
    if (on) c.innerHTML = `<i>${ICON.man}</i><b>Turn your phone upright</b><p>This is best done standing up.</p>`;
    me.on = on; c.classList.toggle('on', on); behind.inert = on; me.onTurn(on);
  };
  keepUpright(); look();
  for (const e of ['resize', 'orientationchange']) addEventListener(e, look); screen.orientation?.addEventListener?.('change', look); // they come in a different order on every phone, and the last one is right
  return me;
}
