// Signage pictograms and the little row diagrams used on rule cards.
const MAN = (x, h, fill, extra = '') => `<g transform="translate(${x} ${130 - h}) scale(${h / 100})" fill="${fill}" ${extra}><circle cx="0" cy="9" r="9"/><path d="M-10 21h20a10 10 0 0 1 10 10v25a4.2 4.2 0 0 1-8.5 0V34h-1v61a5 5 0 0 1-10 0V61h-1v34a5 5 0 0 1-10 0V34h-1v22a4.2 4.2 0 0 1-8.5 0V31a10 10 0 0 1 10-10z"/></g>`;
const STANCE = '<circle cx="0" cy="9" r="9"/><path d="M-10 21h20q4 0 7 3l15 17q3 4 0 8L21 62a4.200 4.200 0 0 1-7-5l7.500-11.500-9-9.500-1 22 14.500 35a5 5 0 0 1-9.200 4L0 63l-16.800 35a5 5 0 0 1-9.200-4l14.500-35-1-22-9 9.500L-14 57a4.200 4.200 0 0 1-7 5l-11-13q-3-4 0-8l15-17q3-3 7-3z"/>'; // same man, feet apart, hands on hips
const SPARKS = 'M-17 8l-8-5 2-7-8-6M17 8l8-5-2-7 8-6M1-6l-4-6 7-4-4-7'; // fizzing with rage
// ---- the little room on a rule card, drawn with the game's own things. The wall and floor go on past the picture on every side, so it fills whatever shape it's put in.
const FEET = 134, SKIRT = 113, DEFS = `<defs>
<linearGradient id="d-china" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#edf1f5"/><stop offset="1" stop-color="#aebccb"/></linearGradient>
<linearGradient id="d-bowl" x1=".25" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="#7488a0"/><stop offset=".55" stop-color="#b7c4d2"/><stop offset="1" stop-color="#e4eaf1"/></linearGradient>
<linearGradient id="d-steel" x1="0" x2="1"><stop offset="0" stop-color="#eef2f6"/><stop offset=".5" stop-color="#97a4b3"/><stop offset="1" stop-color="#d5dce4"/></linearGradient>
<linearGradient id="d-bag" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#56616f"/><stop offset=".4" stop-color="#2b333f"/><stop offset="1" stop-color="#151a22"/></linearGradient>
<linearGradient id="d-hero" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#ffe04d"/><stop offset=".5" stop-color="#ffc60a"/><stop offset="1" stop-color="#f09a00"/></linearGradient>
<linearGradient id="d-yes" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1fc46a" stop-opacity=".62"/><stop offset="1" stop-color="#1fc46a" stop-opacity=".12"/></linearGradient>
<linearGradient id="d-no" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0453a" stop-opacity=".62"/><stop offset="1" stop-color="#f0453a" stop-opacity=".12"/></linearGradient>
<linearGradient id="d-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3a52"/><stop offset="1" stop-color="#1c2739"/></linearGradient>
<radialGradient id="d-puff"><stop offset="0" stop-color="#eef2f6" stop-opacity=".95"/><stop offset=".6" stop-color="#d3dbe4" stop-opacity=".72"/><stop offset="1" stop-color="#c3cdd8" stop-opacity="0"/></radialGradient>
<radialGradient id="d-torch"><stop offset="0" stop-color="#000"/><stop offset=".72" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient>
<pattern id="d-tile" width="25" height="25" y="13" patternUnits="userSpaceOnUse"><rect width="25" height="25" fill="#17324a"/><rect x="1" y="1" width="23" height="23" rx="1.500" fill="#1d3c58"/><path d="M2.500 22V3.500q0-1 1-1H22" fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="1.400"/></pattern>
<pattern id="d-tape" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="10" height="10" fill="#ffc400"/><rect width="4.800" height="10" fill="#14171c"/></pattern></defs>`;
const BODY = '<circle cx="0" cy="9" r="9"/><path d="M-10 21h20a10 10 0 0 1 10 10v25a4.200 4.200 0 0 1-8.500 0V34h-1v61a5 5 0 0 1-10 0V61h-1v34a5 5 0 0 1-10 0V34h-1v22a4.200 4.200 0 0 1-8.500 0V31a10 10 0 0 1 10-10z"/>';
const stood = (x, h, body, attrs = 'fill="#fff"') => `<ellipse cx="${x}" cy="${FEET - 0.5}" rx="${h * 0.21}" ry="3.200" fill="#08101c" opacity=".5"/><g transform="translate(${x} ${FEET - h}) scale(${h / 100})" stroke="#13233a" stroke-width="5" paint-order="stroke" stroke-linejoin="round" ${attrs}>${body}</g>`;
/** One as it hangs in the game: valve, china, bowl, and something to aim at. */
const urinal = (x, k = 1) => `<g transform="translate(${x} ${k < 1 ? 66 : 44}) scale(${k})"><path d="M-14 60q14 9 30 2l6-3 1-24-8-18z" fill="#08101c" opacity=".3"/><path d="M-2.600 1v-8h-3.200v-6.500q0-4.500 5.800-4.500t5.800 4.500V-7H2.600v8z" fill="url(#d-steel)"/><path d="M5.500-12.500h9" stroke="#cfd7e0" stroke-width="2.800" stroke-linecap="round"/><path d="M-16 5q0-6 6-6h20q6 0 6 6v14c0 8 5 12 5 22 0 13-9.500 20-21 20s-21-7-21-20c0-10 5-14 5-22z" fill="url(#d-china)"/><path d="M0 8c7.500 0 10 6 11 14 1 7 3.500 10 3.500 17 0 8-6.500 13-14.500 13s-14.500-5-14.500-13c0-7 2.500-10 3.500-17 1-8 3.500-14 11-14z" fill="url(#d-bowl)"/><ellipse cy="45" rx="5.200" ry="2.300" fill="#ff5fa2"/><path d="M-12.300 6q-.7 6-.7 12" stroke="#fff" stroke-width="2.400" stroke-linecap="round" fill="none"/></g>`;
/** The one with its head in a bin bag. */
const bagged = (x) => `<g transform="translate(${x} 44)"><path d="M-7-17q3.500 3 7 .5 4 2.500 7-1l-3.500 11c11 2.500 17 10 18.500 23 1 11 3.500 22 .5 33q-3 11-11 12t-13-1q-7 2-12-1-8-3-8.500-13c-.5-12 0-21 1-31 1.500-13 6.500-19.500 17-22z" fill="url(#d-bag)"/><path d="M-3.500-5q-9 8-11 22m18-22q8 9 9 21M-1-3q-2 9-.5 16M-15 44q3 9 1 15m15-17q1 9-1 17m13-18q2 8 0 15" stroke="#8d9bad" stroke-width="1.700" stroke-linecap="round" fill="none" opacity=".62"/><path d="M-5-6.500q5 2 10 0" stroke="#ffc400" stroke-width="2.600" fill="none"/><path d="M-30 21l61-9v7.500l-61 9zM-30 42l60 5v7.500l-60-5z" fill="url(#d-tape)"/><path d="M-11 25l21-1.500 1 14.500-21 1.500z" fill="#f7f4ea"/><path d="M-7.500 29.500l14-1m-13.700 5l14-1" stroke="#d0342c" stroke-width="2.400"/></g>`;
/** Him, seen from the back, with his tie where he put it to keep it dry. */
const HERO = `<g stroke="#13233a" stroke-width="5" paint-order="stroke" stroke-linejoin="round" fill="url(#d-hero)"><circle cy="9" r="13.500"/><path d="M-9 28h18a10 10 0 0 1 10 10v20a4.200 4.200 0 0 1-8.500 0V41h-1v54a5 5 0 0 1-9.700 0V63h-.6v32a5 5 0 0 1-9.700 0V41h-1v17a4.200 4.200 0 0 1-8.500 0V38a10 10 0 0 1 11-10z"/></g><ellipse cx="-4.500" cy="4" rx="3.200" ry="2.200" fill="#fff" opacity=".8" transform="rotate(-30 -4.500 4)"/><path d="M-10.500 94h10.200v3.500q0 3-3 3h-6q-3 0-2.500-3zM.3 94h10.200l1.300 3.500q.5 3-2.500 3h-6q-3 0-3-3z" fill="#22479e"/><path d="M-8.500 27.500q8.500 5 17 0v4q-8.500 4.500-17 0z" fill="#fff"/><path d="M-3 31.500h6l3 27-6 7-6-7z" fill="#22479e"/><path d="M-3.600 40l7.600-3m-8.400 11l9.300-3.700m-10 11l11-4.500" stroke="#fff" stroke-width="1.800"/>`;
const badge = (x, ok) => `<circle cx="${x}" cy="13" r="12.500" fill="${ok ? '#18a957' : '#e5352b'}" stroke="#fff" stroke-width="2.600"/><path d="${ok ? `M${x - 5.6} 13.400l4 4.200 7.200-8.600` : `M${x - 4.6} 8.400l9.200 9.200m0-9.200l-9.200 9.200`}" fill="none" stroke="#fff" stroke-width="3.800" stroke-linecap="round" stroke-linejoin="round"/>`;
const says = (x, fill, inside) => `<path d="M${x - 21}-1h42q6 0 6 6v17q0 6-6 6h-14l-7 8-7-8h-14q-6 0-6-6V5q0-6 6-6z" fill="${fill}" stroke="#fff" stroke-width="2.600" stroke-linejoin="round"/>${inside}`;
const tiny = (x) => `<g transform="translate(${x} 2.500) scale(.22)" fill="#fff">${BODY}</g>`, arrow = (x) => `<path d="M${x} 13.500h13m-5-5l5 5-5 5" fill="none" stroke="#fff" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/>`;
const HAIR = 'M-10 9L-17 6l5.500-4-5-6.500 8 1-.5-8.500L-2.500-6 1-14l3.500 7.500L11-12l-1 8.500 8-1L12.500 2 18 6l-8 3q-10-9-20 0z';

/**
 * row: array of tokens. 'm' man, '.' empty, 'x' out of order, 'p' puddle,
 * 'k' kids, 'w' the loose cannon, 's' smoker (smoke to the right), '~' in smoke,
 * 'l' leaving, 'a' arriving. Suffix '!' marks the right answer, '?' a trap.
 * '|' between tokens draws a divider. `dark` is how it looks with the lights out.
 */
export function diagram(row, { door = null, dark = false } = {}) {
  const n = row.filter((tok) => tok !== '|').length, W = Math.max(70, Math.min(96, 430 / n)), start = door ? 74 : 8; let x = start + W / 2, back = '', out = '', over = '', torch = 0, i = 0;
  if (door) out += `<g class="t" style="--i:0"><path d="M8 ${SKIRT}V24q0-3 3-3h44q3 0 3 3v${SKIRT - 24}z" fill="#dfe6ee"/><path d="M14 ${SKIRT}V27h38v${SKIRT - 27}z" fill="#8a5f3c"/><path d="M18 31h30v26H18zM18 64h30v${SKIRT - 71}H18z" fill="none" stroke="#6c4627" stroke-width="2"/><rect x="43" y="58" width="5" height="17" rx="2" fill="url(#d-steel)"/><rect x="15" y="1" width="36" height="16" rx="3" fill="#0f9d4c" stroke="#0b6b36" stroke-width="1.500"/><text x="33" y="13.400" text-anchor="middle" font-size="12" font-weight="900" fill="#fff">EXIT</text></g>`;
  for (const tok of row) {
    i++; const k = tok[0], good = tok.endsWith('!'), bad = tok.endsWith('?'), at = (s) => `<g class="t" style="--i:${i}">${s}</g>`;
    if (k === '|') { const l = x - W / 2; out += at(`<path d="M${l - 4} 34q0-3 3-3h3q3 0 3 3v84h-9z" fill="#ffc400"/><path d="M${l + 1.5} 31.500h.5q3 0 3 3v83.500h-3.500z" fill="#c98f00"/><path d="M${l - 1.5} 118h4v9h-4z" fill="url(#d-steel)"/><ellipse cx="${l + 0.5}" cy="127.500" rx="7" ry="2.200" fill="#cfd7e0"/>`); continue; }
    if (good || bad) back += `<rect class="m ${good ? 'good' : 'bad'}" x="${x - 31}" y="-3" width="62" height="144" rx="9" fill="url(#${good ? 'd-yes' : 'd-no'})"/>`;
    let s = k === 'x' ? bagged(x) : urinal(x, k === 'k' ? 0.68 : 1);
    if (k === 'p') s += `<path d="M${x - 33} 130q-1-6 12-7.500 7-3.500 18-2 16-3 25 2 13 1 10 7-4 6-18 5-9 4-22 1.500-23 1-25-6z" fill="#e9c23c"/><path d="M${x - 22} 128.500q8-4.500 21-3.500m10 6q9 .5 12-2" stroke="#fff6cf" stroke-width="2.200" stroke-linecap="round" fill="none"/>`;
    if (k === 'm') s += stood(x, 97, BODY);
    if (k === 'w') s += stood(x, 97, `${STANCE}<path d="${HAIR}" fill="#ff7a2f" stroke-width="4"/>`) + `<path d="M${x - 21} 46l-9-5 2.500-7-9-6M${x + 21} 46l9-5-2.500-7 9-6" fill="none" stroke="#ff6a4d" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (k === 's') s += stood(x, 97, BODY) + `<path d="M${x + 13} 88l14-5" stroke="#8a4f2a" stroke-width="5" stroke-linecap="round"/><circle cx="${x + 28.5}" cy="82.500" r="3.400" fill="#ff5a2c"/><g fill="url(#d-puff)"><circle cx="${x + 34}" cy="72" r="11"/><circle cx="${x + 44}" cy="60" r="16"/></g>`;
    if (k === '~') s += `<g fill="url(#d-puff)">${[[-26, 66, 25], [-6, 50, 28], [18, 60, 29], [-14, 84, 27], [12, 90, 29], [32, 82, 24]].map(([dx, y, r]) => `<circle cx="${x + dx}" cy="${y}" r="${r}"/>`).join('')}</g>`;
    if (k === 'l') { s += `<g opacity=".5">${stood(x, 97, BODY)}</g>`; over += at(says(x, '#18a957', tiny(x - 11) + arrow(x - 2))); }
    if (k === 'a') { s += `<ellipse cx="${x}" cy="129" rx="25" ry="7.500" fill="#e5352b" stroke="#fff" stroke-width="2"/><rect x="${x - 14}" y="126.800" width="28" height="4.400" rx="1.500" fill="#fff"/>`; over += at(says(x, '#e5352b', arrow(x - 14) + tiny(x + 11))); }
    out += at(s);
    if (good) { torch = x; over += `<g class="m good"><ellipse cx="${x}" cy="${FEET - 0.5}" rx="20" ry="3.200" fill="#08101c" opacity=".5"/><g transform="translate(${x} ${FEET - 93}) scale(.93)">${HERO}</g>${badge(x, true)}</g>`; }
    if (bad) over += `<g class="m bad">${badge(x, false)}</g>`;
    x += W;
  }
  const night = dark ? `<mask id="d-beam"><rect x="-900" y="-900" width="2800" height="2000" fill="#fff"/><circle cx="${torch}" cy="80" r="70" fill="url(#d-torch)"/></mask><rect x="-900" y="-900" width="2800" height="2000" fill="#02050b" opacity=".84" mask="url(#d-beam)"/><circle cx="${torch}" cy="80" r="64" fill="#fff3c4" opacity=".1"/>` : '';
  return `<div class="scene"><svg class="diagram" viewBox="0 -4 ${x - W / 2 + 8} 148" aria-hidden="true">${DEFS}<rect x="-900" y="-812" width="2800" height="${812 + SKIRT}" fill="url(#d-tile)"/><rect x="-900" y="${SKIRT}" width="2800" height="900" fill="url(#d-floor)"/><rect x="-900" y="${SKIRT - 7}" width="2800" height="7" fill="#dfe6ee"/><rect x="-900" y="${SKIRT}" width="2800" height="3" fill="#08101c" opacity=".45"/>${back}${out}${night}${over}</svg></div>`;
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
  blackout: { title: 'The lights are on a timer', text: 'When they cut out, your pointer is a torch. Remember what you saw.', row: ['m', '.', '.!', '.', 'm'], dark: true, where: 'Orbital Station 9' },
};
