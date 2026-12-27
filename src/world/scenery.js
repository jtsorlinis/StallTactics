// What goes by outside the train, and hangs outside the space station. Each place is a picture in depth: a sky, then rows of things at
// their true distances, which is what makes the far ones creep while the near ones fly. All of it is worked out where it's seen, from
// two small textures: strips of trees and buildings, and a patch of noise that serves for cloud, rock and water.
import * as THREE from 'three';
import { silhouettes, noiseMap, massif } from './silhouettes.js';
import { atlas } from './atlas.js';

const PLACES = ['country', 'alpine', 'city', 'coast', 'badlands', null];

const COMMON = /* glsl */`
  varying vec3 w; varying vec2 l;
  uniform float t, d, y0, yh, flash, hue, pace, sunX; uniform vec3 top, band, hor, far, mid, near, lite, glow; uniform sampler2D N, S, M; uniform vec2 inv;
  float C, HZ, RUN = 0.; // how far off the glass we are, where on it the horizon comes, and how far things are drawn out up and down, which is what water does to them
  float sq(float v){ return v * v; } // pow() of anything below nought is undefined, and on some phones it draws a hole
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec4 nk(vec2 p, float k){ vec2 s = p * 256. + .5, i = floor(s), f = s - i; f = f * f * (3. - 2. * f); return textureGrad(N, (i + f - .5) / 256., vec2(k, 0.), vec2(0., k)); } // where you already know how far it is from one pixel to the next. In a loop that skips anything you have to, as nothing else can tell there
  vec4 ns(vec2 p){ vec2 s = p * 256. + .5, i = floor(s), f = s - i; f = f * f * (3. - 2. * f); return textureGrad(N, (i + f - .5) / 256., dFdx(p), dFdy(p)); }
  float ra(float D){ return C / (C + D); } // a metre of something D away is this much on the glass
  float at(float D){ return cameraPosition.x + (w.x - cameraPosition.x) / ra(D) + d; } // and this is how far along the line we're looking there
  // A row off the strip, D away and standing at height g on the glass, made k times bigger. Smeared by however far it moves while the shutter's open.
  vec4 row(float D, float y, float g, float off, float k){
    vec2 q = vec2((at(D) + off) * inv.x, (y - g) / ra(D) * inv.y) / k, gx = dFdx(q), gy = dFdy(q); gx.x = max(abs(gx.x), pace * (1. + .8 * (1. - smoothstep(70., 250., D))) * inv.x / k); if (RUN > 0.) { gx.y = gy.x = 0.; gy.y = max(abs(gy.y), RUN); }
    return textureGrad(S, vec2(q.x, max(q.y, .002)), gx, gy) * (1. - smoothstep(.97, 1., q.y)) * step(-.0001, q.y);
  }
  // Lights a row and lays it over the picture: air is what the distance fills up with.
  vec3 lay(vec3 c, vec4 s, vec3 dark, vec3 lit, vec3 air, float haze, vec3 lamp){ vec3 q = s.rgb / max(s.a, .004); return mix(c, mix(mix(dark, lit, q.r), air, haze) + lamp * q.b, min(s.a, 1.)); }
  float under(float y, float e){ float a = max(fwidth(y - e), .0006); return smoothstep(a, -a, y - e); }
  vec3 spin(vec3 c, float a){ vec3 k = vec3(.57735); return c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1. - cos(a)); }
  // Most stars are faint and a few are not.
  vec3 stars(vec2 p, float n, float some){ vec2 q = p * n, id = floor(q), f = q - id - .5, o = (vec2(h(id + 3.1), h(id + 7.7)) - .5) * .86; float r = h(id * 1.7 + .3), b = pow(h(id + 11.3), 11.), px = fwidth(q.y), s = length(f - o) / (px * (.74 + b * .62));
    return mix(vec3(.72, .84, 1.), vec3(1., .86, .7), h(id + 5.9)) * step(1. - some, r) * exp(-s * s) * (.07 + .3 * h(id + 2.3) * h(id + 9.1) + 1.7 * b) * (1. - .25 * sin(t * (1.3 + r * 4.) + r * 50.) * b); }
  // The mountains, so tall from foot to top, and coming round again every so wide. Their feet are left out: something always stands in front.
  vec4 peaks(float x, float y, float tall, float wide){ return texture(M, vec2(x / wide, .16 + max(y, -.02) / tall * .84)) * step(y, tall); }
  // Telegraph wires dip and rise from pole to pole, and the poles go by too fast to count: each is smeared over all the ground it covers in a frame, and is that much fainter.
  vec3 wires(vec3 c, float y, vec3 ink){
    float X = at(5.5) / 46., u = fract(X) - .5, r = ra(5.5); for (float i = 0.; i < 3.; i++) { float e = .33 + i * .062 + u * u * .62 * (1. + i * .12), a = max(fwidth(y), .001); c = mix(c, ink, .62 * smoothstep(a * 1.7, a * .4, abs(y - e))); }
    float p = (.5 - abs(u)) * 46. * r, wide = .22 * r, run = pace * 1.83 * r + .001, ramp = min(wide, run) * .5 + .002; return mix(c, ink, .9 * min(1., wide / run) * smoothstep(ramp, -ramp, p - (wide + run) * .5)); }
`;

const SCENE = [
/* the last of the sun, over a lake */ `
  float cl(vec2 q){ return ns(q).r * .66 + ns(q * 3.1 + .37).g * .34; }
  vec3 beyond(vec2 p, float far1, float far2){
    float e = max(p.y, 0.) / .5, s = length((p - vec2(sunX, .07)) * vec2(1., 1.1)), g = exp(-s * 1.35), z = 1. / (max(p.y, 0.) + .13);
    vec3 c = mix(mix(hor, band, smoothstep(0., .4, e)), top, smoothstep(.22, 1.05, e)) + glow * (g * .5 + exp(-s * 5.5) * .75);
    vec2 q = vec2(p.x * z * .055 + t * .0007 + d * .000004, z * .062); float a = cl(q), b = cl(q + vec2((sunX - p.x) * .008, .02)), k = smoothstep(.47, .66, a) * smoothstep(0., .1, p.y), li = clamp(.42 + (a - b) * 8., 0., 1.);
    c = mix(c, mix(mix(top, band, .45) * .8, glow * (.85 + 1.1 * g), li), k * .88); c = mix(c, vec3(2.7, 1.7, .66), (1. - smoothstep(.049, .054, s)) * (1. - k * .9));
    c = mix(c, mix(far, hor, .5) + glow * g * .22, under(p.y, far1)); return mix(c, mix(far * .82, hor, .2) + glow * g * .1, under(p.y, far2));
  }
  // Leaves with the light behind them: green gone nearly black, or the brown of a copper beech, and fire along the top edges.
  vec3 wood(vec3 c, vec4 s, float haze, vec3 rim, float lamp){ vec3 q = s.rgb / max(s.a, .004); vec3 leaf = mix(vec3(.028, .036, .024), vec3(.092, .044, .024), smoothstep(.3, .75, q.g)) * (.35 + 1.5 * q.r) + rim * sq(max(q.r - .16, 0.) * 1.25) * 1.35; return mix(c, mix(leaf, mix(hor, band, .55) * .7, haze) + lite * q.b * lamp, min(s.a, 1.)); }
  vec3 scene(float x, float y){
    float a = x + d * .0006, b = x + d * .0016, f1 = .03 + .23 * ns(vec2(a * .055, .13)).r * smoothstep(.2, .7, ns(vec2(a * .021, .77)).g) + .012 * ns(vec2(a * .6, .4)).g, f2 = -.02 + .16 * ns(vec2(b * .085, .53)).g + .008 * ns(vec2(b * 1.7, .2)).a;
    vec3 c = beyond(vec2(x, y), f1, f2);
    // the lake: what's across it upside down, in pieces, and a path of light coming over from the sun
    float z = 13. / max(-y, .002), sea = under(y, 0.); vec2 W = vec2((w.x - cameraPosition.x) * z + d, z * C); vec4 n = ns(W * vec2(.0042, .0016) + t * vec2(.0016, .003)), m = ns(W * vec2(.013, .0046) - t * vec2(.002, .006)); vec2 tip = vec2(n.r + .6 * m.g - .8, n.g + .6 * m.r - .8);
    vec2 up = vec2(x + tip.x * .1, max(-y * 1.15 + tip.y * .075, .001)); vec3 q = beyond(up, f1 * .92 + tip.y * .03, f2 * .92 + tip.y * .03) ; vec4 fine = ns(W * vec2(.021, .0115) + t * vec2(.003, -.008)); RUN = .13; vec4 bank = row(1500., -y * 1.1 + tip.y * .02, -.004, 40. + (tip.x * 16. + (fine.r - .5) * 30.) * smoothstep(.0, .05, -y), 1.5); RUN = 0.; q = wood(q, bank * (.94 - 1.5 * smoothstep(.45, .8, fine.g) * smoothstep(.01, .1, -y)) * step(.0, 1.), .46, vec3(0.), 1.3) * vec3(.68, .7, .78);
    q += vec3(2.6, 1.35, .45) * smoothstep(.56, .8, m.a * .6 + n.b * .45) * exp(-sq((x - sunX) / (.05 - y * .9))) * 1.5; c = mix(c, q, sea); c *= 1. - .3 * (1. - smoothstep(.0, .0035, abs(y + .0025)));
    c = wood(c, row(1500., y, -.004, 40., 1.5), .52, glow * .2, 1.2);
    // This side of it: meadows that run down to the water, woods, and a village. The sun is behind them, so it only catches their edges, and their shadows come towards us.
    float G = at(330.), g = -.15 + .15 * ns(vec2(G * .00062, .31)).r + .004 * ns(vec2(G * .011, .6)).r, r2 = -.215 + .13 * ns(vec2(at(120.) * .0016, .9)).g, dn = max(g - y, 0.); vec4 f = ns(vec2(G * .0016 + dn * .8, y * 2.6 + .1)), tuft = ns(vec2(G * .012, dn * 21.));
    float low = exp(-abs(x - sunX) * .55), fence = (1. - smoothstep(.0, .0035, abs(dn - .034 - .012 * f.g))) + .7 * (1. - smoothstep(.0, .004, abs(dn - .083 + .02 * f.g))); vec3 field = mix(vec3(.075, .062, .038), vec3(.17, .098, .045), smoothstep(.34, .62, f.r)) * (.7 + .6 * tuft.a) + glow * (.07 + .16 * low) * ((1. - smoothstep(.0, .09, dn)) + .35 * tuft.g);
    float fan = dn * 2.6; vec4 gloom = row(330., g + dn * .9, g, -(x - sunX) * fan / (1. + fan) / ra(330.), 1.25); field = mix(field * (1. - .5 * fence), vec3(.03, .024, .04), min(gloom.a, 1.) * .74 * (1. - smoothstep(.0, .13, dn))); c = mix(c, field, under(y, g));
    vec4 s = row(330., y, g - .003, 0., 1.25); c = wood(c, s, .19, glow * (.3 + .5 * low), 1.7);
    vec4 b2 = ns(vec2(at(120.) * .006, y * 4.)); c = mix(c, mix(vec3(.022, .019, .02), vec3(.062, .04, .026), b2.g) + glow * .06 * smoothstep(-.02, 0., y - r2) * b2.a, under(y, r2)); s = row(120., y, r2 - .004, 210., .34); c = wood(c, s, .03, glow * (.12 + .26 * low), .9);
    return wires(c, y, near * .8);
  }`,
/* moonlight on snow */ `
  vec3 scene(float x, float y){
    float s = length(vec2(x - sunX, y - .34)), halo = exp(-s * 3.4), e = max(y, 0.) / .5; vec3 c = mix(mix(hor, band, smoothstep(0., .5, e)), top, smoothstep(.3, 1.1, e)) + glow * (halo * .34 + exp(-s * 13.) * .5);
    c += (stars(vec2(x + d * .00002, y), 23., .3) + stars(vec2(x + 40. + d * .00002, y + 9.), 41., .3) * .6) * smoothstep(.04, .3, y) * (1. - halo * .8) * 1.5;
    vec2 mp = vec2(x - sunX, y - .34) / .062; float lm = length(mp), sea = smoothstep(.42, .62, ns(mp * .09 + .23).r); c = mix(c, vec3(1.5, 1.52, 1.46) * (1. - .38 * sea) * (.8 + .2 * sqrt(max(0., 1. - lm * lm))), (1. - smoothstep(.97, 1.02, lm)));
    float z = 1. / (max(y, 0.) + .16), k = smoothstep(.55, .78, ns(vec2(x * z * .05 + t * .0009, z * .05 + .3)).r) * smoothstep(.03, .2, y); c = mix(c, mix(band, glow, .16 + halo * .7), k * .5);
    // two ranges, one behind the other, with mist lying in between
    for (float i = 0.; i < 2.; i++) { float tall = .37 - .13 * i, base = -.03 - .012 * i; vec4 m = peaks(x + d * (.0005 + i * .0009) + i * 3.3, y - base, tall, 7.6 - 1.3 * i); vec3 snow = mix(far * .27, mix(far, glow, .62) * 1.16, m.r), rock = mix(near * 1.5 + far * .05, far * .52, m.r * .9);
      float mist = (.3 - .2 * i) * (.5 + .5 * m.b) + .62 * smoothstep(.13, -.02, y - ns(vec2(x * .12 + d * .0006 + t * .0006, .21 + i * .3)).r * .1 + .03); c = mix(c, mix(mix(snow, rock, m.g * .9), mix(hor, band, .35), min(mist, .86)), m.a); }
    float G = at(700.), g = -.06 + .15 * ns(vec2(G * .00036, .31)).r, G2 = at(260.), g2 = -.215 + .17 * ns(vec2(G2 * .0008, .77)).g, G3 = at(30.), g3 = -.235 + .075 * ns(vec2(G3 * .009, .2)).r + .012 * ns(vec2(G3 * .06, .4)).g;
    vec3 snowy = mix(far * .3, mix(far, glow, .5) * .9, .35 + .5 * ns(vec2(G * .0011, y * 1.3)).r); c = mix(c, snowy, under(y, g)); float dn = max(g - y, 0.), fan = dn / max(-g, .03); c = mix(c, mix(near, far, .26), under(y, g) * .5 * (1. - smoothstep(.0, .12, dn)) * min(row(700., g + dn * 2.6, g, -(x - sunX) * fan / (1. + fan) / ra(700.), 1.6).a, 1.)); vec4 r = row(700., y, g - .002, 0., 1.6); float w1 = r.g / max(r.a, .004); c = lay(c, r, near * .8, mix(mix(mid, far, .4), mix(far, glow, .6) * 1.1, w1), hor, .3, lite * 1.6);
    c = mix(c, mix(far * .26, mix(far, glow, .45) * .85, .2 + .75 * ns(vec2(G2 * .0024, y * 1.6)).r), under(y, g2)); dn = max(g2 - y, 0.); fan = dn / max(-g2, .05); c = mix(c, mix(near, far, .2), under(y, g2) * .6 * (1. - smoothstep(.0, .17, dn)) * min(row(260., g2 + dn * 3.4, g2, -(x - sunX) * fan / (1. + fan) / ra(260.), 1.).a, 1.)); r = row(260., y, g2 - .003, 0., 1.); w1 = r.g / max(r.a, .004); c = lay(c, r, near * .55, mix(mid, mix(far, glow, .65) * 1.25, w1), hor, .06, lite * 2.2);
    c = mix(c, mix(far * .2, mix(far, glow, .3) * .74, (1. - smoothstep(.0, .075, g3 - y)) * (.35 + .8 * ns(vec2(G3 * .02, y * 2.)).r)), under(y, g3)); return wires(c, y, near * .7);
  }`,
/* a city that doesn't sleep */ `
  vec3 neon(float q){ vec3 c = mix(vec3(1., .5, .16), vec3(1., .8, .52), smoothstep(.0, .11, q)); c = mix(c, vec3(.74, .88, 1.), smoothstep(.14, .22, q)); c = mix(c, vec3(.12, .8, 1.), smoothstep(.28, .38, q)); c = mix(c, vec3(1., .14, .6), smoothstep(.46, .58, q)); return mix(c, vec3(1., .07, .05), smoothstep(.68, .78, q)); }
  // One of the strip's two rows of buildings: the waterfront is its bottom third and the towers are the rest. run draws it out up and down, the way water does.
  vec4 blocks(float D, float y, float g, float off, float k, float lo, float hi, float run){
    vec2 q = vec2((at(D) + off) * inv.x, (y - g) / ra(D) * inv.y) / k, gx = dFdx(q), gy = dFdy(q); gx = vec2(max(abs(gx.x), pace * inv.x / k), 0.); gy = vec2(0., max(abs(gy.y), run));
    return textureGrad(S, vec2(q.x, lo + clamp(q.y, .0025, hi - lo - .004)), gx, gy) * smoothstep(hi - lo, (hi - lo) * .97, q.y) * step(-.0001, q.y); }
  vec3 built(vec3 c, vec4 s, vec3 dark, vec3 lit, float haze, float k){ vec3 q = s.rgb / max(s.a, .004); vec3 l = neon(q.g / max(q.b, .02)); return mix(c, mix(mix(dark, lit, q.r * q.r * 1.3), hor * .9, haze) + mix(l, vec3(1.), .25 * smoothstep(.7, 1., q.b)) * q.b * (.35 + .65 * q.b) * k, min(s.a, 1.)); }
  vec3 scene(float x, float y){
    float sea = -.105, wet = step(y, sea), deep = 9. / max(-y, .03); // the river is nine metres down, and this times C is how far off this bit of it is
    vec2 W = vec2((w.x - cameraPosition.x) * deep + d, deep * C); vec4 r1 = ns(vec2(W.x * .0052, W.y * .021 + t * .012)), r2 = ns(vec2(W.x * .013 + t * .004, W.y * .052 - t * .02)); float rip = r1.r * .6 + r2.a * .4 - .5, calm = smoothstep(.0, .05, sea - y);
    float Y = mix(y, sea + (sea - y) * 1.5 + rip * .05 * (.3 + calm), wet), X = x + wet * (r2.g - .5) * .012 * calm, e = max(Y, 0.) / .5;
    vec3 c = mix(mix(hor, band, smoothstep(0., .4, e)), top, smoothstep(.26, 1.05, e)); float z = 1. / (max(Y, 0.) + .17); vec4 n = ns(vec2(X * z * .06 + t * .001, z * .07)), n2 = ns(vec2(X * z * .15 + n.r * .2 + t * .0016, z * .16)); c = mix(c, mix(hor, glow, .3) * .9, smoothstep(.42, .8, n.r * .7 + n2.g * .3) * .62 * (1. - smoothstep(.1, 1.3, e))); // cloud, lit from underneath
    c += stars(vec2(X, Y), 30., .06) * .5 * smoothstep(.2, .5, y);
    for (float i = 0.; i < 2.; i++) { float a = sin(t * (.16 + .07 * i) + i * 2.) * .55, o = sunX + 1.2 + i * 2.6 - d * .0005, k = abs(x - mod(o + 5., 10.) + 5. - tan(a) * (y + .02)) / (.012 + (y + .02) * .1); c += band * .5 * (1. - smoothstep(0., 1., k)) * exp(-y * 3.) * step(-.02, y); } // searchlights
    // three rows of it, with the glow of the streets lying in between them
    float run = wet * .085, up = 1. + wet * 1.5; vec4 s = blocks(3600., Y, -.02, 420., 1.55, .3334, 1., run * .7); c = built(c, s, far * .55, far * 1.15, .58, .5 * up); c = mix(c, mix(hor, glow, .16) * 1.02, .62 * exp(-max(Y + .02, 0.) * 9.));
    s = blocks(1750., Y, -.06, 1130., 1.04, .3334, 1., run); c = built(c, s, mid * .7, mix(far, hor, .3), .2, 1.2 * up); c = mix(c, mix(hor, glow, .3) * .8, .56 * exp(-max(Y + .06, 0.) * 12.));
    s = blocks(760., Y, sea, 0., .92, 0., .3334, run); c = built(c, s, near * 1.1, mix(mid, far, .75) * 1.25, .05, 1.35 * up); c += vec3(1., .5, .2) * .1 * exp(-abs(Y - sea) * 26.);
    // the river lets go of the shapes and keeps the lights, drawn down towards us and broken up by whatever wind there is
    vec3 deepc = mix(near * 1.6, band * .4, .4 + .3 * r1.g); c = mix(c, mix(deepc, c * vec3(.62, .64, .78), clamp(.52 + rip * 2.1 - .2 * calm, .06, .95)) + hor * .06 * smoothstep(.12, .3, rip), wet); c *= 1. - .6 * wet * (1. - smoothstep(.0, .0045, sea - y));
    // an elevated road between us and it, with everybody on it
    float D = at(48.), deck = under(y, -.2) * (1. - under(y, -.226)); c = mix(c, near * 1.4 + band * .12 + hor * .1 * smoothstep(-.2045, -.201, y), deck); float leg = abs(fract(D / 22.) - .5) * 22. * ra(48.); c = mix(c, near, smoothstep(.05 + pace * .1, 0., leg) * under(y, -.21) * .8);
    for (float i = 0.; i < 2.; i++) { float X = D / 7. + t * (i < .5 ? 3.1 : -3.4), id = floor(X), u = (fract(X) - .5) * 7., on = step(.38, h(vec2(id, i + 2.))), r = length(vec2(u * ra(48.) / (1. + pace * 3.), (y + .192 - i * .008) * 1.6)); c += (i < .5 ? vec3(1., .93, .78) : vec3(1., .07, .03)) * on * (exp(-r * r * 9000.) * 2.4 + exp(-r * 38.) * .22); }
    float lamp = abs(fract(D / 34. + .2) - .5) * 34. * ra(48.), lr = length(vec2(lamp / (1. + pace * 2.), y + .125)); c += vec3(1., .62, .26) * (exp(-lr * lr * 7000.) * 2.2 + exp(-lr * 24.) * .2);
    c = mix(c, near * .6, under(y, -.275 + .03 * ns(vec2(at(14.) * .02, .4)).r)); return c;
  }`,
/* a storm, and the sea in it */ `
  vec3 scene0(float x, float y){
    float e = max(y, 0.) / .5, z = 1. / (max(y, 0.) + .15); vec2 q = vec2(x * z * .05 + t * .006 + d * .00001, z * .06 - t * .0016); vec4 a = ns(q), b = ns(q * 2.3 + vec2(t * .004, .4) + (a.rg - .5) * .1); float n = a.r * .62 + b.g * .38, li = clamp(.45 + (n - ns(q + vec2(.004, .02)).r * .62 - ns(q * 2.3 + vec2(t * .004 + .008, .44) + (a.rg - .5) * .1).g * .38) * 7., 0., 1.);
    vec3 c = mix(mix(hor, band, smoothstep(0., .22, e)), top, smoothstep(.1, .9, e)); c = mix(c, mix(top * .55, mix(band, hor, .55), li), smoothstep(.3, .7, n) * smoothstep(.0, .13, y));
    float bx = sunX - .9, zig = bx + (ns(vec2(y * .5, floor(t * .3) * .37)).r - .5) * .42 + (ns(vec2(y * 2.6, .7)).a - .5) * .07, fork = bx + .05 + (.26 - y) * .5 + (ns(vec2(y * 1.7, .2)).a - .5) * .1, up = smoothstep(-.01, .02, y) * (1. - smoothstep(.42, .5, y)); // where it strikes
    c += vec3(.7, .84, 1.) * flash * ((.25 + .9 * n) * (.35 + exp(-abs(x - bx) * 1.1)) + up * (5. * (1. - smoothstep(.0, .007, abs(x - zig))) + .8 * exp(-abs(x - zig) * 26.) + step(y, .26) * 2.4 * (1. - smoothstep(.0, .0045, abs(x - fork)))));
    // the lighthouse: it stays put while we go by, and its beam comes round every few seconds
    float X = mod(x - sunX + d * .0011 + 3., 9.) - 3., cape = .03 + .035 * ns(vec2(X * .09 + .1, .4)).r + .012 * ns(vec2(X * .9, .6)).a - .09 * smoothstep(.16, .9, abs(X - .1)); vec2 L = vec2(X, y - .152); float turn = t * 1.1, facing = pow(max(0., cos(turn)), 24.), arm = sin(turn), shaft = L.x * sign(arm);
    c += mix(lite, vec3(1.), .3) * step(0., shaft) * abs(arm) * .5 * exp(-shaft * 1.5) * smoothstep(.012 + shaft * .1, 0., abs(L.y)) + lite * (exp(-length(L) * 60.) * 1.6 + exp(-length(L) * 9.) * .5 * facing + exp(-dot(L, L) * 9000.) * (1. + 5. * facing));
    c = mix(c, mid * .8, under(y, cape) * step(0., y + .004)); float tw = .0085 + (.15 - y) * .035; c = mix(c, mix(far, hor, .5) * (.6 + .5 * smoothstep(-tw, tw, L.x)), step(abs(L.x), tw) * step(.04, y) * step(y, .142)); c = mix(c, near, step(abs(L.x), .0125) * step(abs(y - .143), .0025) + step(abs(L.x), .008) * step(abs(y - .165), .003));
    // Seas running in. We are hardly higher than they are, so each is a ridge of water with the next one behind it: dark in the trough, clear green where the light comes through the top, and white where the wind takes it off.
    vec3 sea = mix(hor, band, .25) * .9; float D = 5200., top_ = y; c = mix(c, sea, under(y, .0));
    for (float i = 0.; i < 15.; i++) {
      float r = ra(D), X = at(D), size = 2.6 * r * (1. + .4 * sin(i * 2.4)); vec4 a = ns(vec2(X * .0021 + t * (.011 + .003 * sin(i)), i * .137 + t * .0045)), e = ns(vec2(X * .013 - t * .02, i * .31 + t * .02)); float up = (a.r - .5) * 2.6 + (e.g - .5) * .55, crest = -7. * r + up * size, u = (crest - y) / (size * 2.1), white = smoothstep(.18, .75, up + (e.r - .5) * 1.1);
      vec3 face = mix(mix(mid, hor, .34) + vec3(.0, .035, .03), near * 2.1, smoothstep(0., .8, u)) * (.72 + .56 * e.a); face = mix(face, mix(hor, vec3(.86, .95, .96), .55), white * smoothstep(.34 * e.g + .1, .0, u) * .92); face = mix(face, mix(hor, vec3(.8), .3), .2 * smoothstep(.58, .74, ns(vec2(X * .006 + u * .1, u * .42 + i * .2)).a) * step(u, 1.5));
      face += vec3(.5, .62, .75) * flash * (.12 + .5 * max(up, 0.)) + lite * facing * .2 * exp(-abs(L.x) * 3.) * max(up, .1); c = mix(c, mix(face, hor * .92, smoothstep(500., 5200., D) * .72), under(y, crest)); D *= .815;
    }
    return c;
  }
  // Water on the pane. Each of these says which way the surface leans, and then how much water there is. First the beads that sit where they are until something carries them off.
  vec3 beads(vec2 p, float n, float some, float who){
    vec2 q = p * n, id = floor(q), f = q - id - .5; float r = h(id + who), b = h(id * 1.31 + who + 7.1), life = fract(t * (.03 + .05 * b) + r * 9.), R = (.09 + .3 * b * b * b) * smoothstep(0., .12, life) * (1. - smoothstep(.93, 1., life)) * step(1. - some, r);
    vec2 o = f - (vec2(h(id + who + 1.7), h(id + who + 4.3)) - .5) * (.96 - 2. * R); float a = atan(o.y, o.x), z = length(o * vec2(1., 1.12)) / max(R * (1. + .15 * sin(a * 2. + r * 20.) + .09 * sin(a * 3. + b * 30.)), .001), k = (1. - smoothstep(.78, 1., z)); return vec3(o / max(R, .02) * k, k); }
  // Then the big ones, which the wind runs along the glass: they stick, gather, and go, wandering a little, and leave a thread of water behind them that draws thin and breaks up into beads.
  vec3 runner(vec2 p, float who){
    vec2 q = vec2(dot(p, vec2(-.968, -.25)), dot(p, vec2(.25, -.968))); float lane = floor(q.y / .092 + who), r = h(vec2(lane, who)), s = q.x / 1.7 + r * 7., cell = floor(s), r2 = h(vec2(lane + 5., cell + who)), T = fract(t * (.13 + .13 * r) + r2 * 5.), go = (T + .035 * sin(T * 31.) + .02 * sin(T * 74.)) * 1.5 - .1, back = (go - fract(s)) * 1.7;
    float v = (fract(q.y / .092 + who) - .5) * .092 - .011 * sin(q.x * 11. + r * 20.) - .005 * sin(q.x * 31. + r2 * 9.), R = (.0085 + .0075 * r2) * step(.3, r2), z = length(vec2(back * .7, v)) / max(R, .001), head = (1. - smoothstep(.76, 1., z)), tail = step(.0, back) * (1. - smoothstep(.0, .62, back));
    float film = (1. - smoothstep(.5, 1., abs(v) / max(R * (.16 + .55 * tail * tail), .0004))) * smoothstep(.0, .3, tail) * (1. - smoothstep(.1, .34, back)); vec2 c = vec2(fract(q.x * 58. + r2 * 5.) - .5, v * 58.); float B = (.16 + .34 * h(vec2(floor(q.x * 58. + r2 * 5.), lane))) * (.35 + .65 * tail) * step(.09, back) * step(.02, tail) * step(.001, R), bead = smoothstep(B, B * .7, length(c));
    vec2 n = vec2(back * .7, v) / max(R, .001) * head; n = mix(n, vec2(0., v / max(R * .5, .001)), film * (1. - head)); n = mix(n, c / max(B, .02), bead * (1. - head)); return vec3(n.x * .968 + n.y * .25, n.x * .25 - n.y * .968, max(head, max(film * .7, bead))); }
  vec3 scene(float x, float y){
    float who = floor((w.x - l.x) * 7. + .5) * .37; vec3 a = beads(l, 11., .5, who), b = beads(l + 3.3, 26., .4, who + 9.), e = beads(l + 7.7, 58., .34, who + 23.), r = runner(l, who + 2.), r2 = runner(l * 1.45 + 5., who + 31.);
    vec3 wet = mix(e * vec3(1., 1., .7), b, b.z); wet = mix(wet, a, a.z); wet = mix(wet, r2, r2.z); wet = mix(wet, r, r.z); vec2 bend = -wet.xy * .3 * wet.z; vec3 c = scene0(x + bend.x, y + bend.y); // each drop holds the whole of outside, upside down
    float G = at(150.), g2 = -.2 + .15 * ns(vec2(G * .0011, .77)).g; c = mix(c, mix(near, mid, .3 + .5 * ns(vec2(G * .004, y * 2.)).r) + flash * .06, under(y + bend.y, g2)); c = lay(c, row(150., y + bend.y, g2 - .004, 60., .82), near * .6, mix(near, mix(mid, hor, .35), .7) + flash * .12, hor, .03, lite * 1.7);
    c = wires(c, y + bend.y, near * .5); float rim = smoothstep(.45, 1., length(wet.xy)) * wet.z; c *= 1. - .42 * rim * smoothstep(-.3, .7, wet.y); c += mix(hor, vec3(1.), .35) * (wet.z * .035 + rim * .3 * smoothstep(.1, -.8, wet.y) + 1.1 * (1. - smoothstep(.1, .3, length(wet.xy - vec2(-.3, .5)))) * wet.z);
    float veil = ns(vec2(x * .5 + y * .24 + t * 1.3, y * 2.2 + x * .5)).a * ns(vec2(x * .2 + t * .5, y * .4 + .3)).r; return c + mix(hor, vec3(.7), .3) * (veil - .2) * .15;
  }`,
/* somewhere hot */ `
  float crust(vec2 p, float k){ vec4 a = ns(p), b = ns(p * 2.6 + a.rg * .3 + k); return abs(a.r * .6 + b.g * .4 - .5); }
  vec3 scene(float x, float y){
    float e = max(y, 0.) / .5, z = 1. / (max(y, 0.) + .16); vec2 q = vec2(x * z * .05 + t * .0016, z * .055 - t * .002); vec4 a = ns(q), b = ns(q * 2.4 + (a.rg - .5) * .16 + vec2(0., -t * .003)); float n = a.r * .6 + b.g * .4, li = clamp(.4 + (n - ns(q + vec2(0., .03)).r * .6 - ns(q * 2.4 + (a.rg - .5) * .16 + vec2(0., .06 - t * .003)).g * .4) * 6., 0., 1.);
    vec3 c = mix(mix(hor, band, smoothstep(0., .4, e)), top, smoothstep(.2, 1., e)); c = mix(c, mix(top * .6, mix(band, glow, .42), li * (1. - .5 * e)), smoothstep(.36, .66, n) * .92);
    // the mountain, with its lid off
    float X = mod(x - sunX + d * .0009 + 4., 11.) - 4., vent = .315 + .02 * ns(vec2(X * .6, .3)).r, cone = min(vent, .36 * exp(-abs(X) * 1.25) + .015 + .05 * ns(vec2(X * .3, .9)).b - .02), pl = X - (y - .3) * .16 - (ns(vec2(y * .5 - t * .02, .2)).r - .5) * .22 * smoothstep(.3, .6, y), plume = smoothstep(.07 + (y - .3) * .5, .0, abs(pl)) * smoothstep(.29, .36, y);
    c = mix(c, mix(top, glow * 1.3, exp(-max(y - .31, 0.) * 9.) * (.4 + n)), plume * .85); c += glow * (exp(-length(vec2(X, y - .33)) * 7.) * 1.1);
    for (float i = 0.; i < 14.; i++) { float s = fract(t * .42 + h(vec2(i, 1.))), v0 = .5 + .5 * h(vec2(i, 2.)); vec2 p = vec2(X - (h(vec2(i, 3.)) - .5) * .5 * s, y - .32 - v0 * s * .42 + s * s * .46); c += lite * exp(-dot(p, p) * 26000.) * 3.4 * (1. - s); }
    float rk = ns(vec2(X * .5 + y * .3, y * .8)).b; vec3 rock = mix(mid, far, rk * .8) * (.7 + .5 * smoothstep(-.3, .3, X)); float run = abs(X + .02 + (ns(vec2(y * .9, .33)).r - .5) * .3 * (.36 - y) * 3.) - .004 - (.33 - y) * .02, run2 = abs(X - .05 - (.33 - y) * .55 + (ns(vec2(y * 1.1, .81)).r - .5) * .16) - .003; float hot = (1. - smoothstep(0., .012, min(run, run2))) * (.6 + .8 * ns(vec2(X * 2., y * 1.4 + t * .02)).a); rock += lite * hot * 1.7 + glow * exp(-max(min(run, run2), 0.) * 24.) * .34; c = mix(c, mix(rock, hor, .22 * (1. - smoothstep(0., .2, y))), under(y, cone));
    float b2 = x + d * .0022, f2 = -.03 + .15 * pow(ns(vec2(b2 * .09, .53)).b, 1.6) + .02 * ns(vec2(b2 * .9, .2)).b; c = mix(c, mix(mid, hor, .1) + glow * .12 * smoothstep(.06, -.02, y), under(y, f2));
    // it has come down the slope towards us, and there's a crust on it: dark plates adrift, and light where they part
    float s = 1. / max(-y + .055, .02); vec2 W = vec2((w.x - cameraPosition.x) * s * 1.1 + d * .055, s * 1.5 - t * .035), Q = W * .062; vec4 wa = ns(Q * .8 + .3); vec2 P = Q * 7. + (wa.rg - .5) * 3.4, id = floor(P), fr = P - id; float d1 = 9., d2 = 9.; vec2 who = id;
    for (float j = -1.; j < 2.; j++) for (float i = -1.; i < 2.; i++) { vec2 q = vec2(i, j), o = q + .5 + (vec2(h(id + q), h(id + q + 17.3)) - .5) * .86 - fr; float m = dot(o, o); if (m < d1) { d2 = d1; d1 = m; who = id + q; } else d2 = min(d2, m); }
    float gap = sqrt(d2) - sqrt(d1), thin = .05 + .12 * ns(Q * 1.7 + t * .002).g, wd = thin + fwidth(P.y) * 1.5, heat = smoothstep(wd, thin * .25, gap) * mix(1., thin / wd, .55), warm = (1. - smoothstep(.0, .62, gap)), cool = h(who + 4.), pool = smoothstep(.6, .72, ns(Q * .55 + .77).r); heat = max(heat, pool * .85);
    vec3 crust = mix(near * 1.3, mid * 1.5, ns(Q * 5. + cool).a) * (.6 + .7 * cool) + glow * .34 * warm * warm * (.3 + .7 * cool) + hor * .1 * smoothstep(.5, .8, ns(Q * 9.).b); vec3 lava = mix(crust, mix(glow * 1.5, lite * 2.1, smoothstep(.55, 1., heat) * (.55 + .45 * sin(t * .8 + cool * 20.) * .3 + .2)), heat); lava = mix(lava, hor * .9 + glow * .1, .72 * smoothstep(-.075, -.008, y)); c = mix(c, lava, under(y, -.008));
    float G = at(210.), g2 = -.21 + .13 * ns(vec2(G * .0012, .77)).g, jag = ns(vec2(G * .011, .31)).b * .016 + ns(vec2(G * .034, .67)).a * .012 + ns(vec2(G * .1, .2)).a * .005 - .014, edge = g2 + jag, dn = edge - y;
    vec4 crag = row(210., y, g2 - .034, 0., 1.15); crag *= smoothstep(.2, .8, crag.a) / max(crag.a, .004); c = lay(c, crag, near * .55, mix(mid * 1.6, glow, .3), hor, .05, mix(glow, lite, .3) * 1.3);
    vec4 cl = ns(vec2(G * .012, y * 5.)), cm = ns(vec2(G * .036, y * 15.)); float lump = cl.b * .6 + cm.a * .4, vein = (1. - smoothstep(.0, .035, abs(ns(vec2(G * .009 + cm.r * .05, y * 3.4 + cl.g * .1)).r - .5))) * smoothstep(.42, .7, ns(vec2(G * .003, .5)).g);
    vec3 bank = mix(near * .8, mid * 1.5, lump * lump) + glow * (.5 * exp(-max(dn, 0.) * 70.) * (.35 + lump) + .1 * smoothstep(.5, .9, lump) * exp(-max(dn, 0.) * 14.)) + mix(glow, lite, .5) * vein * (.5 + .4 * sin(t * 1.3 + G * .05)) * smoothstep(.0, .02, dn); c = mix(c, bank, under(y, edge));
    crag = row(60., y, -.29, 320., .42); crag *= smoothstep(.2, .8, crag.a) / max(crag.a, .004); c = lay(c, crag, near * .35, near * 1.4 + glow * .12, hor, 0., glow * .8);
    for (float i = 0.; i < 3.; i++) { vec2 p = vec2(x * (4. + i * 2.6) + d * .05 * (i + 1.) + sin(t * .9 + y * 11. + i) * .22, y * (5. + i * 2.) - t * (.42 + i * .2)), id = floor(p), f = p - id - .5 - (vec2(h(id + 2.), h(id + 6.)) - .5) * .6; c += lite * step(.8, h(id + i * 9.)) * exp(-dot(f, f) * 260.) * 2.6 * (.5 + .5 * sin(t * 6. + h(id) * 40.)); } // embers
    return c;
  }`,
/* past the end of the line */ `
  vec3 scene(float x, float y){
    vec2 p = vec2(x + d * .00025, y); vec4 a = ns(p * .11 + .1), b = ns(p * .19 + (a.rg - .5) * .16 + .4), e = ns(p * .5 + (b.rg - .5) * .1); float n = a.r * .5 + b.g * .35 + e.a * .15, lane = exp(-sq((y - .1 - (a.g - .5) * .5 + x * .03) * 4.2));
    vec3 c = top + mix(far, glow, b.r) * pow(n, 2.6) * (.5 + 2.4 * lane) + mid * pow(b.g, 4.5) * 1.5 * (.4 + lane); c *= 1. - .62 * smoothstep(.42, .72, b.b * .62 + e.r * .38) * smoothstep(.15, .7, lane); // dust, across the thick of it
    c += stars(p, 21., .26) * 1.7 + stars(p + 31., 37., .3) + mix(glow, vec3(.8, .84, 1.), .5) * pow(e.a, 5.) * lane * .75;
    // somebody else's planet
    float X = mod(x - sunX + d * .0004 + 2.4, 13.) - 2.4; vec2 q = vec2(X, y - .17) / .15, tl = vec2(q.x * .955 + q.y * .295, q.y * .955 - q.x * .295); float r = length(q), R = length(tl * vec2(1., 4.6)), sha = 0.; vec3 n3 = vec3(q, sqrt(max(0., 1. - r * r))); float li = clamp(dot(n3, normalize(vec3(-.62, .42, .6))) * 1.25 + .06, 0., 1.);
    vec4 bt = ns(vec2(tl.x * .02 + d * .00003 + .3, tl.y * .34 / (.35 + n3.z))); vec3 gas = mix(mix(near, lite, .5), mix(far, near, .4), smoothstep(.35, .65, bt.r * .7 + ns(vec2(tl.x * .06, tl.y * .9)).a * .3)); gas = gas * (li * 1.25 + .012) + mix(mid, vec3(1.), .2) * pow(max(1. - n3.z, 0.), 3.) * li * 1.4 + mix(far, glow, .4) * (pow(max(1. - n3.z, 0.), 3.5) * .5 + .02) * (1. - li); // the dark side has a thin edge of its own
    float ring = smoothstep(1.32, 1.36, R) * (1. - smoothstep(2.2, 2.25, R)) * (.35 + .65 * smoothstep(.3, .7, ns(vec2(R * .23, .5)).a)) * (1. - .85 * smoothstep(.03 + fwidth(R), .0, abs(R - 1.86)) * .03 / (.03 + fwidth(R))), front = step(tl.y, 0.), shade = 1. - .88 * (1. - smoothstep(.9, 1.12, length(vec2(tl.x - .8, tl.y * 1.6)))) * smoothstep(.0, .06, tl.y); vec3 rc = mix(lite, near, .42) * .85 * shade;
    c = mix(c, rc, ring * .8 * (1. - front)); c = mix(c, gas, (1. - smoothstep(.988, 1.012, r))); c = mix(c, rc, ring * .8 * front);
    // what's left of something: lumps of it, turning over and over, with the sun on one side
    float px = max(length(vec2(dFdx(y), dFdy(y))), 1e-5); for (float i = 0.; i < 3.; i++) { float S = .05 - .013 * i, aa = px / S, k = aa * .062, X2 = mod(x + 1.9 + i * 2.7 + d * (.0021 - .0005 * i), 7.4) - 3.7; vec2 q = vec2(X2, y - (.01 + .17 * sin(i * 2.6 + 4.2))) / S; float a = t * (.16 - .09 * i) + i, m = length(q); if (m > 1.5) continue; q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) * vec2(1., 1.3 + .2 * i);
      vec2 e2 = vec2(.05, 0.), o = q * .062 + i * .31; float lp = nk(o, k).r * .62 + nk(o * 2.7, k * 2.7).g * .26 + nk(o * 7., k * 7.).a * .12, lx = nk(o + e2.xy * .062, k).r * .62 + nk((o + e2.xy * .062) * 2.7, k * 2.7).g * .26 + nk((o + e2.xy * .062) * 7., k * 7.).a * .12, ly = nk(o + e2.yx * .062, k).r * .62 + nk((o + e2.yx * .062) * 2.7, k * 2.7).g * .26 + nk((o + e2.yx * .062) * 7., k * 7.).a * .12, R2 = .74 + .62 * (lp - .5), rr = length(q), z2 = sqrt(max(0., R2 * R2 - rr * rr)); vec3 nn = normalize(vec3(q - vec2(lx - lp, ly - lp) * 9., z2 + .12)); vec2 L2 = vec2(-.72 * cos(a) - .42 * sin(a), -.72 * sin(a) + .42 * cos(a));
      float l3 = max(dot(nn, vec3(L2, .5)), 0.); vec3 stone = mix(vec3(.13, .1, .13), vec3(.34, .27, .28), lp) * (l3 * 1.7 + .03) + mix(far, glow, .4) * .16 * sq(1. - z2 / max(R2, .01)); c = mix(c, stone, 1. - smoothstep(-.8 * aa, .8 * aa, rr - R2)); }
    for (float i = 0.; i < 3.; i++) { float N_ = 19. + i * 13., rw = floor(y * N_), rr = h(vec2(rw, i)), s = x * .3 + d * (.004 + rr * .006) * (1. + i * .5), id = floor(s), u = s - id, v = fract(y * N_) - .5, len = .12 + .5 * rr; c += mix(mix(near, mid, step(.5, rr)), lite, .3) * step(.84, h(vec2(id, rw + i * 31.))) * smoothstep(0., len, u) * smoothstep(len + .012, len, u) * exp(-v * v * 260.) * (1.2 + .8 * i); } // others, going faster
    return max(spin(c, hue), 0.);
  }`];

const GLASS = /* glsl */`
  void main(){
    C = max(cameraPosition.z - w.z, .5); HZ = y0 + yh * .32 + (cameraPosition.y - 2.5) * .1; vec3 c = scene(w.x - cameraPosition.x, w.y - HZ);
    // and the pane itself: a little of the room in it, a bit different in each window (told apart by where their middles are), and grime where the wiper never reaches
    float id = floor((w.x - l.x) * 7.3 + .5), g = l.x + l.y * .55 + (h(vec2(id, 4.)) - .5) * .8; c += vec3(.034, .031, .026) * step(.36, h(vec2(id, 9.))) * ((1. - smoothstep(.0, .05, abs(g - .1) - .085)) + .6 * (1. - smoothstep(.0, .03, abs(g + .24) - .03))) + vec3(.062, .054, .04) * (1. - smoothstep(.0, .02, abs(l.y - .262) - .011));
    vec2 e = smoothstep(vec2(.0), vec2(.05), vec2(.7, .35) - abs(l)); c = mix(c * .72 + vec3(.012, .011, .01), c, .35 + .65 * min(e.x, e.y)); gl_FragColor = vec4(max(c, 0.), 1.);
  }`;

const u = (value) => ({ value }), TINTS = ['top', 'band', 'hor', 'far', 'mid', 'near', 'lite', 'glow'], panes = new Map();
/** The view from a carriage. One material for each place, kept, and dressed again for each carriage that goes there. `wide` is where the camera usually is. */
export function outside(place, win, sunX, extra = {}) {
  const k = place.kind; let m = panes.get(k);
  if (!m) {
    m = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 w; varying vec2 l; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; l = position.xy; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: COMMON + SCENE[k] + GLASS,
      uniforms: { t: u(0), d: u(0), y0: u(0), yh: u(1), flash: u(0), hue: u(0), pace: u(0), sunX: u(0), N: u(noiseMap()), S: u(null), M: u(null), inv: u(new THREE.Vector2(1, 1)), ...Object.fromEntries(TINTS.map((q) => [q, u(new THREE.Color())])) } });
    m.userData.shared = true; panes.set(k, m);
  }
  const q = m.uniforms; for (const i of TINTS) q[i].value.set(place[i]); q.y0.value = win.y - win.h / 2; q.yh.value = win.h; q.sunX.value = sunX; q.flash.value = 0; q.hue.value = extra.hue ?? 0;
  if (k === 1) q.M.value = massif();
  if (PLACES[k]) { const s = silhouettes(PLACES[k]); q.S.value = s; q.inv.value.set(1 / s.userData.metres, 1 / s.userData.tall); } return m;
}

// The view from the station: north over the Mediterranean from about a fifth of the Earth's radius up, with the sun going down on the right.
const ORBIT = /* glsl */`
  uniform vec4 box; // the window: middle x and y, width of one pane, and where the panes start
  uniform sampler2D G, Q; // the map: see atlas.js
  const float UP = .2; vec3 sun;
  // How much cloud there is somewhere: the map has where it lies, and the rest is what it's like close to, which is ragged at the edges.
  float cloud(vec2 q, vec2 f){ float b = texture2D(G, q).a; vec4 n = ns(f * .31), m = ns(f * vec2(1.05, 1.5) + (n.rg - .5) * .6), z = ns(f * vec2(2.6, 3.4) + (m.rg - .5) * .5); float fair = smoothstep(.5, .72, ns(f * .1 + .4).g * .55 + n.r * .45), body = b + ((n.g - .5) * .5 + (m.a - .5) * .5 + (z.a - .5) * .34) * smoothstep(.0, .35, b); return max(smoothstep(.12, .95, body), fair * smoothstep(.5, .86, z.a * .6 + m.a * .4) * .5); }
  vec3 scene(vec2 v, float D){
    float roll = -.075; v = vec2(v.x * cos(roll) - v.y * sin(roll), v.x * sin(roll) + v.y * cos(roll)); const float K = 2.1; vec3 dir = normalize(vec3(v * K, -D)); float dip = acos(1. / (1. + UP)) + .1 * K / D; vec3 up = vec3(0., cos(dip), sin(dip)), north = vec3(0., sin(dip), -cos(dip));
    vec3 c = vec3(.0035, .005, .012); float b = -dot(dir, up) * (1. + UP), cc = (1. + UP) * (1. + UP) - 1., disc = b * b - cc, over = sqrt(max((1. + UP) * (1. + UP) - b * b, 0.)) - 1.; vec3 T = normalize(dir * b + up * (1. + UP)); float dayT = dot(T, sun), day = smoothstep(-.17, .2, dayT);
    // stars, and the Milky Way standing on the horizon
    vec4 a = ns(v * .16 + .2), e = ns(v * .62 + (a.rg - .5) * .2); float lane = exp(-sq((v.x * .8 - v.y * 1.1 - 1.75 + (a.g - .5) * 1.1) * 1.05)); c += vec3(.02, .02, .033) * (.3 + e.r) * lane * (1. - .5 * smoothstep(.3, .8, e.b * .6 + a.r * .4)); c += (stars(v, 15., .12) * .8 + stars(v + 31., 33., .04 + .26 * lane) * .34) * (1. - .7 * day);
    // what's left of the air above the edge: white, then blue, then gone. Where the sun has just set it's orange underneath
    float o = max(over, 0.), low = smoothstep(.24, -.04, dayT); vec3 air = mix(vec3(.5, .78, 1.) * exp(-o / .0026) * 1.35 + vec3(.06, .24, .95) * exp(-o / .0072) * .8, vec3(1., .3, .05) * exp(-o / .0024) * 1.7 + vec3(.5, .2, .3) * exp(-o / .0052) * .6 + vec3(.03, .12, .5) * exp(-o / .0125) * .55, low); c += air * day + vec3(.05, .13, .06) * exp(-sq((o - .0085) / .0016)) * (1. - day) * .55;
    if (disc > -.03) {
      // Where on the map this is. The land is drawn out half as long again towards the edge, because looking along it takes that away again. The station sways east and west over it, too slowly to notice.
      vec3 P = dir * (b - sqrt(max(disc, 0.))) + up * (1. + UP); float lon = atan(P.x, dot(P, up)) * 57.3, lat = asin(clamp(dot(P, north), -1., 1.)) * 57.3, mu = max(-dot(P, dir), .001), lit = dot(P, sun);
      vec2 geo = vec2(12. + 7. * sin(t * .004) + lon * 1.3, 36.5 + (lat - 17.6) / 1.55), q = (geo - vec2(-20., 33.)) / vec2(64., 24.), f = geo * vec2(.76, 1.); vec4 B = ns(f * .07 + .2), F = ns(f * .42 + .6), Z = ns(f * 1.7); vec2 edge = texture2D(Q, q).rg; float inland = edge.r + (F.r - .5) * .2 + (Z.a - .5) * .16, w0 = clamp(fwidth(inland) * .7, .015, .2), shore = smoothstep(.5 - w0, .5 + w0, inland);
      vec3 sea = mix(vec3(.004, .024, .088), vec3(.008, .05, .142), smoothstep(.25, .75, B.r + (F.g - .5) * .3)); sea = mix(sea, vec3(.018, .135, .175), smoothstep(.16, .5, inland) * (.1 + .7 * smoothstep(.4, .7, F.b * .5 + B.g * .5))); vec3 g = texture2D(G, q).rgb; g = g * g * (.72 + .56 * Z.a) * (.85 + .3 * F.b); g = mix(sea, g, shore);
      vec2 toSun = normalize(vec2(sun.x, dot(sun, north))), hop = toSun * .24; float k = cloud(q, f), k2 = cloud(q + hop / vec2(48.6, 24.), f + hop), shade = cloud(q + hop * 1.7 / vec2(48.6, 24.), f + hop * 1.7);
      float warm = (1. - smoothstep(.0, .34, lit)); vec3 sunlight = mix(vec3(1.9, 1.86, 1.78), vec3(1.75, .74, .28), warm) * smoothstep(-.03, .3, lit), halfway = normalize(sun - dir); float glint = max(dot(P, halfway), 0.); g += (1. - shore) * vec3(1., .9, .72) * (pow(glint, 26.) * .5 + pow(glint, 160.) * 1.6) * (.7 + .6 * F.a);
      vec3 day_ = g * sunlight * (1. - .62 * shade * (1. - k)); day_ = mix(day_, sunlight * (.4 + .2 * F.r + .2 * k + clamp((k - k2) * .62, -.26, .34)), min(k * 1.08, 1.) * .96);
      // and the other side of it, where people have left the lights on
      float town = edge.g * (.55 + .9 * Z.g); vec3 night = mix(vec3(1., .5, .16), vec3(1., .84, .56), smoothstep(.2, .95, town)) * (town * 1.15 + pow(town, 3.) * 4.4) * (1. - k * .85) + vec3(.0035, .0065, .015) * (1. + 1.4 * shore) + vec3(.014, .019, .032) * k;
      vec3 ground = day_ + night * 1.5 * smoothstep(.2, -.04, lit); float haze = 1. - exp(-.06 / (mu + .02)); vec3 veil = mix(mix(vec3(.14, .36, .95), vec3(.52, .78, 1.), smoothstep(.45, .95, haze)), vec3(.95, .4, .16), warm * .75) * smoothstep(-.1, .28, lit); ground = mix(ground, veil, haze * (.86 - .2 * warm) * smoothstep(-.16, .1, lit)) + vec3(.02, .05, .035) * haze * haze * smoothstep(.0, -.2, lit); c = mix(c, ground, smoothstep(0., .0022, disc));
    }
    return c;
  }
  // One of the station's own wings, out on its mast in the sun: two long blankets of cells with a mast up the middle, on the end of the truss that holds the place together.
  vec3 wing(vec3 c){
    vec3 ro = cameraPosition, rd = normalize(w - ro), P = vec3(box.x - 7.7, box.y + 1.72, -11.), U = normalize(vec3(5., -.92, -1.7)), V = normalize(vec3(.16, .74, -.5)); V = normalize(V - U * dot(U, V)); vec3 n = cross(U, V); float s = dot(P - ro, n) / dot(rd, n); vec3 H = ro + rd * s - P; float a = dot(H, U), b = dot(H, V), pa = fwidth(a), pb = fwidth(b), ta = a + .42; if (s < 0. || a > 5.4 || a < -1. || (abs(b) > 1. && a > .1)) return c;
    // the truss: four rails, posts across, ties corner to corner, and boxes of works in some of the bays
    float bay = b / .56, bu = fract(bay), id = floor(bay), rail = smoothstep(pa, -pa, abs(abs(ta) - .3) - .028), post = smoothstep(pb, -pb, abs(abs(bu - .5) - .5) * .56 - .022) * step(abs(ta), .3), tie = smoothstep(pa * 1.5, 0., abs(ta - (mod(id, 2.) * 2. - 1.) * (bu - .5) * .6) - .012) * step(abs(ta), .3), kit_ = step(.52, h(vec2(id, 7.))) * smoothstep(pa, -pa, abs(ta) - .2) * smoothstep(pb, -pb, abs(bu - .5) * .56 - .2);
    c = mix(c, mix(vec3(.62, .6, .56), vec3(.34, .22, .07), step(.8, h(vec2(id, 3.)))) * (.5 + .7 * smoothstep(.2, -.2, ta)), kit_); c = mix(c, vec3(.66, .69, .75) * (.4 + .8 * smoothstep(.3, -.3, ta)), max(rail, max(post, tie * .85)));
    float e = abs(b), end = smoothstep(pa, -pa, a - 5.) * step(.0, a), sheet = smoothstep(pb, -pb, abs(e - .42) - .31) * end, u = fract(a / .1), v = fract((e - .11) / .0775), gx = smoothstep(pa * 1.2 / .1 + .05, .05, min(u, 1. - u)), gy = smoothstep(pb * 1.2 / .0775 + .05, .05, min(v, 1. - v)), seg = fract(a / 1.), hinge = smoothstep(pa * 1.2 + .012, .012, min(seg, 1. - seg));
    vec3 cell = mix(vec3(.014, .018, .055), vec3(.03, .05, .15), h(floor(vec2(a / .2, b / .155))) * .5 + .25) * (1. + .7 * smoothstep(1., 5., a)); cell = mix(cell, vec3(.3, .2, .1), max(gx * .34, gy * .3)); cell = mix(cell, vec3(.42, .38, .34), hinge * .8) + vec3(.1, .13, .22) * exp(-sq((a - 3.4 + b * .5) * 1.1)) * .8;
    float mast = smoothstep(pb, -pb, e - .04) * end, rung = step(e, .73) * smoothstep(pa, -pa, abs(a - 5.) - .035), cross_ = smoothstep(pb * 1.6, 0., abs(e - .04 * abs(fract(a / .24) * 2. - 1.))) * step(e, .04);
    c = mix(c, cell, sheet); c = mix(c, vec3(.3, .32, .37) * (.35 + 1.2 * smoothstep(-.035, .035, b)) + cross_ * .34, mast); return mix(c, vec3(.62, .64, .68), rung);
  }
  void main(){
    sun = normalize(vec3(-.875, .165, .31)); vec2 q = vec2(mod(w.x - box.w, box.z) - box.z * .5, w.y - box.y); C = max(cameraPosition.z - w.z, .5);
    vec3 c = scene(vec2(w.x - cameraPosition.x, w.y - box.y - (cameraPosition.y - 2.6) * .12), clamp(C, 6., 13.)); c = wing(c);
    float id = floor((w.x - box.w) / box.z), g = q.x + q.y * .55 + (h(vec2(id, 4.)) - .5) * .8; c += vec3(.017, .022, .03) * step(.45, h(vec2(id, 9.))) * ((1. - smoothstep(.0, .05, abs(g - .1) - .1)) + .6 * (1. - smoothstep(.0, .03, abs(g + .24) - .035))) + vec3(.05, .06, .075) * (1. - smoothstep(.0, .02, abs(q.y - .3) - .009)) * smoothstep(box.z * .42, box.z * .32, abs(q.x));
    gl_FragColor = vec4(max(c, 0.), 1.);
  }`;
let above; export function orbit(x, y, pane, from) {
  above ??= Object.assign(new THREE.ShaderMaterial({ vertexShader: 'varying vec3 w; varying vec2 l; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; l = position.xy; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: COMMON + ORBIT,
    uniforms: { t: u(0), N: u(noiseMap()), G: u(atlas().ground), Q: u(atlas().edge), box: u(new THREE.Vector4()) } }), { userData: { shared: true } }); above.uniforms.box.value.set(x, y, pane, from); return above;
}
