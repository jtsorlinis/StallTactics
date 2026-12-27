// Signage pictograms and the little row diagrams used on rule cards.
const MAN = (x, h, fill, extra = '') => `<g transform="translate(${x} ${130 - h}) scale(${h / 100})" fill="${fill}" ${extra}><circle cx="0" cy="9" r="9"/><path d="M-10 21h20a10 10 0 0 1 10 10v25a4.2 4.2 0 0 1-8.5 0V34h-1v61a5 5 0 0 1-10 0V61h-1v34a5 5 0 0 1-10 0V34h-1v22a4.2 4.2 0 0 1-8.5 0V31a10 10 0 0 1 10-10z"/></g>`;
const STANCE = '<circle cx="0" cy="9" r="9"/><path d="M-10 21h20q4 0 7 3l15 17q3 4 0 8L21 62a4.200 4.200 0 0 1-7-5l7.500-11.500-9-9.500-1 22 14.500 35a5 5 0 0 1-9.200 4L0 63l-16.800 35a5 5 0 0 1-9.200-4l14.500-35-1-22-9 9.500L-14 57a4.200 4.200 0 0 1-7 5l-11-13q-3-4 0-8l15-17q3-3 7-3z"/>'; // same man, feet apart, hands on hips
const SPARKS = 'M-17 8l-8-5 2-7-8-6M17 8l8-5-2-7 8-6M1-6l-4-6 7-4-4-7'; // fizzing with rage
const URINAL = (x, c, k = 1) => `<g transform="translate(${x} ${k < 1 ? 96 : 84}) scale(${k})" fill="none" stroke="${c}" stroke-width="4.5" stroke-linejoin="round"><path d="M-17-38q0-8 8-8H9q8 0 8 8v34q0 20-17 20t-17-20z"/><path d="M-9-28q0-7 9-7t9 7v20q0 9-9 9t-9-9z" stroke-width="3.5"/></g>`;

/**
 * row: array of tokens. 'm' man, '.' empty, 'x' out of order, 'p' puddle,
 * 'k' kids, 'w' the loose cannon, 's' smoker (smoke to the right), '~' in smoke,
 * 'l' leaving, 'a' arriving. Suffix '!' marks the right answer, '?' a trap.
 * '|' between tokens draws a divider.
 */
export function diagram(row, { fg = '#fff', door = null } = {}) {
  const W = 62; let x = door === 'left' ? 78 : 34, out = '', defs = '';
  const put = (s) => { out += s; };
  if (door === 'left') put(`<g fill="none" stroke="${fg}" stroke-width="4.5"><path d="M8 130V30h40v100"/></g><circle cx="40" cy="84" r="3.5" fill="${fg}"/>`);
  let i = 0;
  for (const tok of row) {
    i++; put(`<g class="t" style="--i:${i}">`); let mark = '';
    if (tok === '|') { put(`<rect x="${x - W / 2 - 4}" y="26" width="8" height="104" rx="4" fill="#ffc400"/></g>`); continue; }
    const k = tok[0], good = tok.endsWith('!'), bad = tok.endsWith('?');
    if (good || bad) defs += `<rect class="m ${good ? 'good' : 'bad'}" x="${x - 27}" y="6" width="54" height="126" rx="9" fill="${good ? '#18a957' : '#e5352b'}"/>`;
    if (!'mws'.includes(k)) put(k === 'k' ? URINAL(x, fg, 0.62) : `<g opacity="${'la'.includes(k) ? 0.45 : 1}">${URINAL(x, fg)}</g>`);
    if (k === 'x') put(`<path d="M${x - 20} 48l40 46m0-46l-40 46" stroke="#ffc400" stroke-width="7" stroke-linecap="round"/>`);
    if (k === 'p') put(`<path d="M${x - 24} 124q0-9 14-9t16-2 18 8-14 9-18 1-16-6z" fill="#ffc400"/>`);
    if (k === 'm') put(MAN(x, 100, fg));
    if (k === 'w') put(`<g transform="translate(${x} 30)" fill="#ffc400">${STANCE}<path d="${SPARKS}" fill="none" stroke="#ff6a4d" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>`);
    if (k === 's') put(MAN(x, 100, fg) + `<path d="M${x + 14} 78h14" stroke="#ffc400" stroke-width="5" stroke-linecap="round"/>`);
    if (k === '~') put(`<g fill="${fg}" opacity=".5"><circle cx="${x - 14}" cy="78" r="15"/><circle cx="${x + 6}" cy="66" r="18"/><circle cx="${x + 18}" cy="84" r="13"/><circle cx="${x - 2}" cy="92" r="14"/></g>`);
    if (k === 'l') put(MAN(x, 92, '#2fd47c') + `<path d="M${x - 13} 18h26m-10-10l10 10-10 10" fill="none" stroke="#2fd47c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`);
    if (k === 'a') put(MAN(x, 92, '#ff6a4d') + `<path d="M${x} 6v24m-10-10l10 10 10-10" fill="none" stroke="#ff6a4d" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`);
    if (good) mark = `<path class="m good" d="M${x - 11} 22l8 8 14-16" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    put(`</g>${mark}`); x += W;
  }
  return `<svg class="diagram" viewBox="0 0 ${x - W / 2 + 4} 138" aria-hidden="true">${defs}${out}</svg>`;
}

const svg = (body, vb = '0 0 64 64') => `<svg viewBox="${vb}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const mini = (x, h = 46) => `<g transform="translate(${x} ${58 - h}) scale(${h / 100})" fill="currentColor" stroke="none"><circle cx="0" cy="9" r="9"/><path d="M-10 21h20a10 10 0 0 1 10 10v25a4.2 4.2 0 0 1-8.5 0V34h-1v61a5 5 0 0 1-10 0V61h-1v34a5 5 0 0 1-10 0V34h-1v22a4.2 4.2 0 0 1-8.5 0V31a10 10 0 0 1 10-10z"/></g>`;
export const ICON = {
  man: `<svg viewBox="-22 0 44 100" fill="currentColor" aria-hidden="true"><circle cx="0" cy="9" r="9"/><path d="M-10 21h20a10 10 0 0 1 10 10v25a4.2 4.2 0 0 1-8.5 0V34h-1v61a5 5 0 0 1-10 0V61h-1v34a5 5 0 0 1-10 0V34h-1v22a4.2 4.2 0 0 1-8.5 0V31a10 10 0 0 1 10-10z"/></svg>`,
  gap: svg(`${mini(12)}${mini(52)}<path d="M25 34h14m-14 0l5-5m-5 5l5 5m9-5l-5-5m5 5l-5 5" stroke-width="4"/>`),
  door: svg('<path d="M14 56V10h26v46M8 56h48"/><circle cx="33" cy="34" r="1.6"/><path d="M48 34h10m-5-5l5 5-5 5" stroke-width="4"/>'),
  broken: svg('<circle cx="32" cy="32" r="23"/><path d="M16 48L48 16"/>'),
  puddle: svg('<path d="M32 8c9 12 13 18 13 25a13 13 0 0 1-26 0c0-7 4-13 13-25z"/><path d="M10 56h44"/>'),
  divider: svg(`<path d="M32 8v48" stroke-width="7"/>${mini(13, 42)}${mini(51, 42)}`),
  junior: svg(`${mini(22, 32)}<path d="M46 54V18m-8 8l8-8 8 8"/>`),
  leaver: svg(`${mini(18)}<path d="M32 32h24m-9-9l9 9-9 9"/>`),
  incoming: svg(`${mini(46)}<path d="M8 32h22m-9-9l9 9-9 9"/>`),
  stance: svg(`<g transform="translate(32 16) scale(.45)" fill="currentColor" stroke="none">${STANCE}<path d="${SPARKS}" fill="none" stroke="currentColor" stroke-width="7"/></g>`),
  cloud: svg('<path d="M18 48a11 11 0 0 1-1-22 16 16 0 0 1 30-3 12.500 12.500 0 0 1-1 25z"/>'),
  blackout: svg('<path d="M23 44a17 17 0 1 1 18 0v5H23zM26 57h12"/><path d="M10 10l44 44" stroke-width="5"/>'),
  pause: svg('<path d="M22 14v36M42 14v36" stroke-width="9"/>'),
  book: svg('<path d="M32 16C26 11 18 10 9 11v38c9-1 17 0 23 5 6-5 14-6 23-5V11c-9-1-17 0-23 5zm0 0v38"/>'),
  sound: svg('<path d="M10 25v14h10l14 11V14L20 25z"/><path d="M44 24a11 11 0 0 1 0 16M51 16a22 22 0 0 1 0 32"/>'),
  mute: svg('<path d="M10 25v14h10l14 11V14L20 25z"/><path d="M44 25l14 14m0-14L44 39"/>'),
  gear: svg('<path d="M10 18h26M46 18h8M10 46h8M28 46h26"/><circle cx="41" cy="18" r="6"/><circle cx="23" cy="46" r="6"/>'),
  star: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4l8.500 18.300 20 2.500-14.800 13.700 3.900 19.800L32 48.500 14.400 58.300l3.900-19.800L3.500 24.800l20-2.500z" fill="currentColor"/></svg>',
  lock: svg('<rect x="14" y="28" width="36" height="28" rx="5"/><path d="M22 28v-8a10 10 0 0 1 20 0v8"/>'),
  drop: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5c13 17 19 26 19 36a19 19 0 0 1-38 0c0-10 6-19 19-36z" fill="currentColor"/></svg>',
  tick: svg('<path d="M12 34l14 14 26-30" stroke-width="9"/>'),
  dash: svg('<path d="M16 32h32" stroke-width="9"/>'),
  cross: svg('<path d="M17 17l30 30m0-30L17 47" stroke-width="9"/>'),
  map: svg('<rect x="8" y="10" width="20" height="18" rx="3"/><rect x="36" y="10" width="20" height="18" rx="3"/><rect x="8" y="36" width="20" height="18" rx="3"/><rect x="36" y="36" width="20" height="18" rx="3"/>'),
  cup: svg('<path d="M20 10h24v15a12 12 0 0 1-24 0zM20 14h-9c0 9 3 14 10 15m23-15h9c0 9-3 14-10 15M32 37v10m-11 8h22m-18 0c0-5 3-8 7-8s7 3 7 8"/>'),
  inf: svg('<path d="M32 32c-5-8-10-12-16-12a12 12 0 0 0 0 24c6 0 11-4 16-12s10-12 16-12a12 12 0 0 1 0 24c-6 0-11-4-16-12z"/>'),
};

/** The one rule nobody needs a card for: two men, and a word that ought not to have been said. */
export const HUSH = `<svg class="diagram" viewBox="0 0 190 138" aria-hidden="true">${MAN(34, 100, 'currentColor')}${MAN(156, 100, 'currentColor')}<path d="M68 20h54q10 0 10 10v28q0 10-10 10H92L74 86V68h-6q-10 0-10-10V30q0-10 10-10z" fill="currentColor"/><path d="M74 29l42 32m0-32L74 61" stroke="#e5352b" stroke-width="9" stroke-linecap="round"/></svg>`;
export const RULES = {
  gap: { title: 'Leave a gap', text: 'Never stand next to someone if you can avoid it. The further from the nearest man, the better.', row: ['m', '.?', '.', '.!'], where: 'Head Office' },
  door: { title: 'Keep away from the door', text: 'When two spots are equally spaced, take the one further from the door.', row: ['.?', '.', '.', '.!'], door: 'left', where: 'Head Office' },
  broken: { title: 'Out of order is out of play', text: 'You can’t use it, but it still counts as distance between you and the next man.', row: ['m', '.', 'x', '.!'], where: 'The Rusty Tap' },
  puddle: { title: 'Mind the puddle', text: 'A dry spot with one gap beats a wet spot with two.', row: ['m', '.', '.!', 'p?'], where: 'The Rusty Tap' },
  divider: { title: 'A divider is worth one gap', text: 'A panel between you and the next man counts the same as an extra empty urinal.', row: ['m', '|', '.!', '.?', 'm'], where: 'Terminal 4' },
  junior: { title: 'The low one is for kids', text: 'Take a full-size urinal, even if it puts you a little closer to someone.', row: ['m', '.', '.', '.!', 'k?'], where: 'Terminal 4' },
  leaver: { title: 'Ignore a man who’s leaving', text: 'A green bubble means he’s done. Plan as if he’s gone. His urinal is free to use.', row: ['m', '.', 'l', '.!'], where: 'North Stand' },
  incoming: { title: 'He already called it', text: 'A red bubble means a man is on his way to the red marker. Plan as if he’s standing there.', row: ['m', '.', '.!', '.', 'a'], where: 'North Stand' },
  stance: { title: 'Give the loose cannon room', text: 'Wild hair, muttering, feet planted wide: he’s taking up two spots. Leave him an extra gap.', row: ['w', '.', '.?', '.!', '.', 'm'], where: 'The Golden Flush' },
  cloud: { title: 'Stay out of the smoke', text: 'A cigar clouds the next two urinals on one side. The other side is fine.', row: ['s', '~', '~?', '.!'], where: 'The Golden Flush' },
  blackout: { title: 'The lights are on a timer', text: 'When they cut out, your pointer is a torch. Remember what you saw.', row: ['m', '.', '.!', '.', 'm'], where: 'Orbital Station 9' },
};
