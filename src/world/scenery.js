// What goes by outside the train, and hangs outside the space station. Each place is a picture in depth: a sky, then rows of things at
// their true distances, which is what makes the far ones creep while the near ones fly. All of it is worked out where it's seen, from
// two small textures: strips of trees and buildings, and a patch of noise that serves for cloud, rock and water.
import * as THREE from 'three';
import { silhouettes, noiseMap, massif, wheelLights, lastStop } from './silhouettes.js';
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
  // For drawing something only where it is, inside an if, where nothing can ask how far it is from one pixel to the next: px is that. How much of a pixel is inside, where v is below nought; how far outside
  // a slab of such a half width and height; how far from a straight rod between two places; and rough ground, k times finer than the noise.
  float within(float v, float px){ return smoothstep(px, -px, v); }
  float slab(vec2 p, vec2 b){ vec2 q = abs(p) - b; return max(q.x, q.y); }
  float rod(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0., 1.)); }
  float pixel(vec2 p){ return max(length(vec2(dFdx(p.y), dFdy(p.y))), 1e-5); }
  vec3 spin(vec3 c, float a){ vec3 k = vec3(.57735); return c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1. - cos(a)); }
  // A star's image is at least a pixel across. Attenuate unresolved stars
  // and soften the edge of their cells to avoid popping as the train sways.
  vec3 stars(vec2 p, float n, float some){
    vec2 q = p * n, id = floor(q), f = q - id - .5;
    vec2 o = (vec2(h(id + 3.1), h(id + 7.7)) - .5) * .86;
    float r = h(id * 1.7 + .3), b = pow(h(id + 11.3), 11.), px = max(fwidth(q.y), 1e-4);
    float unresolved = smoothstep(.06, .105, px);
    float s = length(f - o) / (px * (.74 + b * .62 + .33 * unresolved));
    float edge = .5 - max(abs(f.x), abs(f.y));
    float opacity = mix(1., smoothstep(.0, min(1.38 * px, .34), edge), unresolved);
    opacity *= min(1., sq(.19 / px)) / (1. + (1.65 + 12. * b) * unresolved);
    vec3 white = mix(vec3(.72, .84, 1.), vec3(1., .86, .7), h(id + 5.9));
    return white * step(1. - some, r) * exp(-s * s) * (.07 + .3 * h(id + 2.3) * h(id + 9.1) + 1.7 * b) * (1. - .25 * sin(t * (1.3 + r * 4.) + r * 50.) * b) * opacity;
  }
  // The mountains, so tall from foot to top, and coming round again every so wide. Their feet are left out: something always stands in front.
  vec4 peaks(float x, float y, float tall, float wide){
    vec2 uv = vec2(x / wide, .16 + max(y, -.02) / tall * .84);
    // Loose scree breaks up the snow line. The furrows run down the slope.
    vec4 flake = ns(vec2(uv.x * 30. + uv.y * .51, uv.y * 1.16));
    vec4 grit = ns(vec2(uv.x * 87. - uv.y * 1.8, uv.y * 4.8) + flake.ga * .031);
    uv.y += (flake.a - .5) * .008 + (grit.r - .5) * .006;
    vec4 r = texture(M, uv);
    float width = clamp(fwidth(r.a) * .72, .016, .5);
    r.a = smoothstep(.5 - width, .5 + width, r.a) * step(y, tall);
    float rough = (flake.b - .6) * .57 + (grit.a - .5) * .39;
    r.g = smoothstep(.07, .93, r.g + rough);
    r.r = clamp(r.r * (.77 + .39 * grit.r + .14 * rough) + .08 * (flake.g - .43), .0, 1.);
    return r;
  }
  // Telegraph wires dip and rise from pole to pole, and the poles go by too fast to count: each is smeared over all the ground it covers in a frame, and is that much fainter.
  vec3 wires(vec3 c, float y, vec3 ink){
    float u = fract(at(16.) / 46.) - .5, r = ra(16.);
    for (float i = 0.; i < 2.; i++) {
      float e = .397 + i * .036 + u * u * .47 * (1. + i * .12), a = max(fwidth(y), .001);
      c = mix(c, ink, .4 * (1. - smoothstep(a * .4, a * 1.6, abs(y - e))));
    }
    float p = (.5 - abs(u)) * 46. * r, wide = .134 * r, run = pace * 1.9 * r + .001;
    // Fraction of the exposure spent behind the pole. A little glare
    // spills around its edge when it passes directly in front of a light.
    float ramp = .5 * min(wide, run) + .002, edge = p - .5 * (wide + run);
    float cover = min(1., wide / run) * (1. - smoothstep(-ramp, ramp, edge));
    float glare = smoothstep(.37, 1.8, max(c.r, max(c.g, c.b)));
    return mix(c, ink, (.77 - .58 * glare) * cover);
  }
`;

const SCENE = [
/* the last of the sun, over a lake */ `
  // In the distance the rock faces are losing their colour. A little direct
  // sunlight still reaches the tops of the ridges and the undersides of the clouds.
  float cl(vec2 q){
    vec4 n = ns(q);
    return n.r * .54 + ns(q * 2.8 + n.ga * .14).g * .3 + ns(q * 7.2 + .31).a * .16;
  }
  vec3 beyond(vec2 p, float direct){
    float x = p.x, y = max(0., p.y), sx = x - sunX;
    float s = length(vec2(sx, y - .153)), g = exp(-s * 1.35), z = 1. / (y + .15);
    vec3 amber = vec3(1., .405, .10);
    vec3 c = mix(mix(hor, band, smoothstep(.03, .21, y)), top, smoothstep(.13, .51, y));
    c += glow * (.43 * g + .8 * exp(-s * 4.)) + amber * .38 * exp(-s * 8.);
    vec2 q = vec2(x * z * .046 + t * .0007 + d * .000004, z * .083);
    float a = cl(q), b = cl(q + vec2(-sx * .006, .012));
    float k = smoothstep(.49, .65, a) * smoothstep(.04, .28, y);
    float light = clamp(.46 + (a - b) * 6., 0., 1.);
    c = mix(c, mix(mix(top, band, .49) * .73, mix(band, amber, .81) * (.72 + 1.3 * g), light), k * .87);
    float lip = max(fwidth(s) * .64, .0008);
    c += vec3(1.6, .89, .32) * exp(-s * 17.);
    c = mix(c, vec3(4., 2.91, 1.31), (1. - smoothstep(.055 - lip, .055 + lip, s)) * (1. - k * .8) * direct);
    vec4 ridge = peaks(x + d * .00036, y - .009, .193, 6.8);
    vec3 stone = mix(far * .64, hor, .18 + .23 * ridge.b + .22 * ridge.r);
    stone += glow * g * .24 + amber * (.24 + .4 * ridge.r) * exp(-s * 6.);
    c = mix(c, stone, ridge.a);
    float flank = x + d * .0011;
    vec4 foothills = peaks(flank + 1.14, y + .019, .149, 4.7);
    vec3 slope = mix(mid, far, .23 + .25 * foothills.b) + glow * (.04 + g * .12 + .08 * foothills.r) + vec3(.065, .023, .02) * (1. - smoothstep(.0, .055, y));
    return mix(c, slope, foothills.a);
  }
  // Leaves with the light behind them: green gone nearly black, or the brown of a copper beech, and fire along the top edges.
  vec3 wood(vec3 c, vec4 s, float haze, vec3 rim, float lamp){ vec3 q = s.rgb / max(s.a, .004); vec3 leaf = mix(vec3(.028, .036, .024), vec3(.092, .044, .024), smoothstep(.3, .75, q.g)) * (.35 + 1.5 * q.r) + rim * sq(max(q.r - .16, 0.) * 1.25) * 1.35; return mix(c, mix(leaf, mix(hor, band, .55) * .7, haze) + lite * q.b * lamp, min(s.a, 1.)); }
  vec3 scene(float x, float y){
    y -= .048;
    vec3 c = beyond(vec2(x, y), 1.);
    // Across the water a low wooded bank hides the base of the hills.
    // Keep the trees rooted in it and mirror them about the local waterline.
    float D = 1750., R = ra(D), U = at(D);
    vec4 headland = ns(vec2(U * .00036, .468));
    vec4 point = ns(vec2(U * .0018, .237));
    vec4 stones = ns(vec2(U * .0064, .24));
    vec4 brakes = ns(vec2(U * .029, .69));
    float waterline = R * (3.85 - 8.8 * headland.a - 1.55 * point.r - .91 * stones.r - .15 * brakes.g);
    float foot = waterline + R * (.66 + 1.04 * point.g + .9 * headland.b + .18 * stones.a);
    float thicket = foot + R * (1.2 + 11. * sq(headland.a) + 4. * (point.b - .4) + 1.15 * (stones.b - .5) + .47 * (brakes.a - .5));
    vec3 shade = mix(mid, far, .27) + glow * (.04 + .111 * headland.g + .03 * stones.g);
    c = mix(c, shade, .79 * smoothstep(-1.35, 1.07, (thicket - y) / R));
    vec4 coppice = row(D, y, thicket - 1.82 * R, -45., .33);
    c = mix(c, shade + .15 * glow * coppice.r, coppice.a * .72);
    vec3 soil = mix(vec3(.044, .023, .038), shade, .35 + .29 * point.g + .21 * stones.g);
    c = mix(c, soil, under(y, foot));
    // Only the strip's woods stand over here, there and back again: the church by the track would have a double across the water. Here and there is a house with its lamps lit.
    float over = (407. + abs(mod(U / 1.36 + 211., 588.) - 294.)) * 1.36 - U;
    c = wood(c, row(D, y, foot - .5 * R, over, 1.36), .25, glow * .16, 0.);
    float plot = U / 58., house = floor(plot), porch = (fract(plot) - .3 - .4 * h(vec2(house, 5.))) * 58., home = step(.5, h(vec2(house, 3.))) * step(.55, h(vec2(floor(house / 5.), 8.))) * (.45 + .55 * h(vec2(house, 7.))), dot_ = max(1.5, .62 * fwidth(w.x) / R);
    c += lite * home * 1.5 * min(1., 2.6 / dot_) * exp(-(sq(porch) + sq((y - foot) / R - 3.2)) / sq(dot_));
    // Along the shore, break up the low bank with clumps of brush.
    float h = (y - waterline) / R;
    vec4 pebble = ns(vec2(U, h) * vec2(.096, .13) + .48);
    float grass = .17 + 1.13 * sq(point.a) + .67 * stones.g + .66 * brakes.b + .36 * (pebble.b - .55);
    vec3 scrub = soil * (.48 + .41 * pebble.a + .22 * brakes.r);
    scrub += glow * .037 * smoothstep(.63, .78, pebble.r + .33 * (pebble.a - .41)) * smoothstep(.2, 1.6, h);
    c = mix(c, scrub, under(h, grass));
    float grove = 407. + abs(mod(U / .365, 588.) - 294.);
    vec4 brush = row(D, y, waterline - .46 * R, grove * .245 - U, .245);
    c = wood(c, brush, .21, glow * .111, 0.);
    c += vec3(.064, .027, .009) * (.25 + .75 * stones.g) * (1. - smoothstep(.0, .27, abs(h - .11 + pebble.b * .16)));
    // Project ripples onto the plane nine metres below us. At the far side,
    // carry on to the bank instead of flattening the last row of waves.
    float depth = max(waterline - y, .0), z = 9. / max(9. * R - y, R);
    // How far off is taken by its logarithm, so that each ripple is so many times as long as it's high whether it's near or far, which is how water lies when it's seen from low down.
    // Soften the finest of them along the direction of travel according to the exposure, as on the trees.
    vec2 W = vec2(cameraPosition.x + x * z + d, log(z * C) * 9.);
    vec4 n = ns(W * vec2(.0058, .074) + vec2(0., W.x * .0007) + t * vec2(.0016, .006));
    W.y += (n.g - .5) * 1.1;
    vec2 muv = W * vec2(.024, .25) + vec2(0., W.x * .0013) - t * vec2(.002, .011), wind = dFdx(muv);
    wind.x = max(wind.x, .055 * pace);
    vec4 m = textureGrad(N, muv, wind, dFdy(muv));
    W.y += (m.r - .5) * .5;
    vec2 fuv = W * vec2(.047, .43) - vec2(0., W.x * .0021) + t * vec2(.003, -.017), dx = dFdx(fuv);
    dx.x = max(dx.x, .11 * pace);
    vec4 fine = textureGrad(N, fuv, dx, dFdy(fuv));
    // A second, shorter train of ripples comes back off the shore.
    vec2 cap = W * vec2(.083, .67) + vec2(0., W.x * .0062) + vec2(.007, .013) * t, across = dFdx(cap);
    across.x = max(across.x, .16 * pace);
    vec4 small = textureGrad(N, cap, across, dFdy(cap));
    vec2 ripple = n.rg - .5 + .36 * (m.ga - .5) + .29 * (fine.ar - .5) + .39 * (small.gr - .5);
    float run = smoothstep(.0, .095, depth), chop = .24 + .76 * run;
    vec2 reflected = vec2(x, depth) + ripple * vec2(.12, .19) * chop;
    vec3 lake = beyond(reflected, 0.);
    lake = mix(lake, mix(mid, hor, smoothstep(.015, .15, depth)), .07);
    float rise = waterline + depth + ripple.y * .053 * chop;
    lake = mix(lake, shade, under(rise, thicket) * .81);
    RUN = .013 + .025 * run;
    vec4 bank = row(D, rise, foot - .5 * R, over + ripple.x * 25. * run, 1.36);
    RUN = 0.;
    lake = wood(lake, bank * (.98 - .64 * run), .31, vec3(0.), 0.) * vec3(.63, .64, .82);
    lake += lite * home * .66 * exp(-sq((porch + ripple.x * 21. * run) / (dot_ * (1. + depth * 5.))) - depth * 31.) * smoothstep(.0, .012, depth) * (.08 + 1.75 * smoothstep(.45, .6, fine.r * .5 + small.g * .5));
    lake = mix(lake, vec3(.054, .048, .114), .12 + depth * .85);
    float line = (x - sunX + ripple.x * .067) / (.03 + .45 * depth);
    float gleam = smoothstep(.44, .659, n.r * .165 + m.a * .179 + fine.r * .325 + fine.a * .115 + small.r * .216);
    lake += vec3(3.25, 1.43, .36) * exp(-line * line) * (.052 + 1.42 * gleam)
      * (.45 + .55 * run) * smoothstep(.008, .045, depth) * (1. - bank.a * .83);
    lake += (.38 * (fine.r - .5) + .51 * (small.r - .5) + .35 * (m.a - .5)) * vec3(.23, .116, .077) * (.44 + .56 * chop);
    c = mix(c, lake, under(y, waterline));
    // This side of it: meadows that run down to the water, woods, and a village. The sun is behind them, so it only catches their edges, and their shadows come towards us.
    float G = at(646.), g = -.265 + .082 * ns(vec2(G * .00142, .31)).r + .022 * ns(vec2(G * .006, .6)).r, r2 = -.38 + .17 * ns(vec2(at(218.) * .0011, .9)).g, dn = max(g - y, 0.); vec4 f = ns(vec2(G * .0016 + dn * .8, y * 2.6 + .1)), tuft = ns(vec2(G * .012, dn * 21.));
    float low = exp(-abs(x - sunX) * .86), fence = (1. - smoothstep(.0, .0035, abs(dn - .034 - .012 * f.g))) + .7 * (1. - smoothstep(.0, .004, abs(dn - .083 + .02 * f.g))); vec3 field = mix(vec3(.075, .062, .038), vec3(.17, .098, .045), smoothstep(.34, .62, f.r)) * (.7 + .6 * tuft.a) + glow * (.07 + .16 * low) * ((1. - smoothstep(.0, .09, dn)) + .35 * tuft.g);
    float fan = dn * 2.6; vec4 gloom = row(646., g + dn * .9, g, -(x - sunX) * fan / (1. + fan) / ra(646.), .92); field = mix(field * (.5 - .26 * fence), vec3(.012, .011, .018), min(gloom.a, 1.) * .74 * (1. - smoothstep(.0, .13, dn))); c = mix(c, field, under(y, g));
    vec4 s = row(646., y, g - .003, 0., .92); c = wood(c, s, .035, glow * (.12 + .48 * low), 1.7);
    // At the track, use only the wooded stretch of the strip. Turn back across
    // the gaps at either end so the same church never comes past at two speeds.
    float hedge = at(218.);
    vec4 b2 = ns(vec2(hedge * .006, y * 4.));
    c = mix(c, mix(vec3(.012, .011, .018), vec3(.045, .028, .026), b2.g) + glow * .04 * smoothstep(-.02, 0., y - r2) * b2.a, under(y, r2));
    float along = 407. + abs(mod(hedge / .315, 588.) - 294.);
    s = row(218., y, r2 - .004, along * .315 - hedge, .315);
    c = wood(c, s, .006, glow * (.10 + .21 * low), 0.);
    return wires(c, y, near * .8);
  }`,
/* moonlight on snow */ `
  // The trees throw long shadows down the snow towards us, fanning out from under the moon. The further from the tree, the softer. Close to it, very little sky is visible.
  // The strip's own snow, heaped round the trunks, is part of the ground and throws none, so they start a little way up it.
  float dusk(float D, float g, float k, float down, float sx, vec4 drift){
    float dist = down * (1. + (drift.g - .5) * .36), r = ra(D), fan = dist / (1.05 - g);
    vec2 q = vec2(at(D) - sx * fan / ((1. + fan) * r), dist * 1.24 / r + 1.1) * inv / k;
    float penumbra = (.34 + dist / r * .075) * inv.x / k;
    vec2 dx = vec2(max(abs(dFdx(q.x)), max(pace * inv.x / k, penumbra)), 0.);
    vec2 dy = vec2(0., max(abs(dFdy(q.y)), penumbra * .6 * inv.y / inv.x));
    float shade = textureGrad(S, q, dx, dy).a * (1. - smoothstep(.78, 1., q.y));
    float contact = textureGrad(S, vec2(q.x, .084), vec2(2.16 * inv.x, 0.), vec2(0., .115)).a;
    return clamp(shade * (.76 - .52 * smoothstep(.0, .21, dist)) + contact * .48 * exp(-dist / r * .7), 0., 1.);
  }
  // Each chalet stands on a level shelf cut into the slope, or it would lean with the hill. This is where along the line to take the height of the ground from: near a house, that's nearer the middle of the house.
  float level(float u, float home){ float q = mod(u - home + 280., 560.) - 280.; return q * (1. - smoothstep(6., 15., abs(q))); }
  float shelf(float X, float k){ float u = X / k; return X - .94 * k * (level(u, 168.) + level(u, 192.) + level(u, 226.) + level(u, 247.) + level(u, 462.) + level(u, 484.)); }
  // A slope of snow that faces us, with the moon low behind it: blue in the hollows, paler on each shoulder that's turned to the light, and brightest along the top, where it comes over. down is how far
  // below the crest we are on the glass, r a metre's worth of glass that far off, and aside how far we are to the right of the moon.
  vec3 snowfield(float X, float down, float r, float moon, float aside){
    vec2 p = vec2(X, down / r * 2.4), to = vec2(-clamp(aside * 2., -1., 1.), -1.2);
    vec4 a = ns(p * .0047), b = ns(p * .0127 + a.ga * .06);
    float rise = (a.r - ns(p * .0047 + to * .021).r) * 2. + (b.g - ns(p * .0127 + a.ga * .06 + to * .019).g) * .55;
    float crust = ns(vec2(X * .037, p.y * .11) + b.rg * .17).a - .5;
    vec3 powder = mix(mix(mid, far, .46), mix(far, glow, .66), clamp(.5 + rise * 1.3 + crust * .05, 0., 1.));
    return powder * vec3(.8, .97, 1.2) * (.6 + 1.1 * moon) + glow * (.08 + .42 * moon) * exp(-down / r * .11);
  }
  // Near side of the Moon. The dark seas sit under a brighter fan of
  // ejecta at Copernicus and the long rays out of Tycho in the south.
  float basin(vec2 p, float x, float y, float w, float v){
    vec2 q = (p - vec2(x, y)) / vec2(w, v);
    return dot(q, q);
  }
  float rayCrater(vec2 q, float a, float jitter){
    float r = length(q);
    float u = atan(q.y, q.x + 1.e-6);
    float rays = cos(u * 17. + a) * .56 + sin(u * 25.) * .34 + cos(u * 43. - a) * .26;
    float rim = exp(-sq((r - .027) * 91.));
    return rim * .72 + exp(-r * 14.) * .77 + exp(-r * 2.4) * (.16 + .7 * smoothstep(.39, .8, rays + jitter));
  }
  float lunar(vec2 p, float z, float rim){
    p = mat2(.966, -.259, .259, .966) * p;
    vec4 f = ns(p * .633 + .39), fine = ns(p * 2.35);
    if (dot(p, p) > 1.6) return 1.;
    vec2 w = p + (f.rg - .5) * .227 + (fine.rg - .5) * .099 + (vec2(f.a, fine.a) - .5) * .051;
    float a = min(basin(w, -.294, .50, .388, .294), basin(w, -.612, .166, .329, .49));
    a = min(a, min(basin(w, -.245, -.278, .184, .257), basin(w, -.446, -.07, .201, .225)));
    a = min(a, min(basin(w, -.55, -.395, .105, .109), basin(w, -.02, .168, .29, .125)));
    a = min(a, min(basin(w, .294, .435, .200, .176), basin(w, .466, .139, .24, .204)));
    a = min(a, min(basin(w, .547, -.246, .079, .09), basin(w, .756, -.051, .13, .196)));
    a = min(a, basin(w + vec2(p.y * .22, 0.), .871, .28, .07, .108));
    float sea = 1. - smoothstep(.42, 1.2, a + (f.b - .54) * .81);
    float rays = rayCrater((p - vec2(-.142, -.687)) * vec2(1., 1.3), .13, (fine.a - .5) * 2.2 + f.r - .5)
               + .7 * rayCrater((p - vec2(-.343, .173)) * 1.45, 1.8, (f.b - .78) * 1.05);
    return (.803 + .197 * z) * (1. - .438 * sea + .344 * (f.a - .5) + .214 * (fine.b - .70)) + .35 * rays * (1. - smoothstep(.022, .09, rim));
  }
  vec3 scene(float x, float y){
    float s = length(vec2(x - sunX, y - .319)), halo = exp(-s * 3.4), e = max(y, 0.) / .5; vec3 c = mix(mix(hor, band, smoothstep(0., .5, e)), top, smoothstep(.3, 1.1, e)) + glow * (halo * .28 + exp(-s * 13.) * .58 + exp(-s * 42.) * .98);
    c += (stars(vec2(x + d * .00002, y), 23., .3) + stars(vec2(x + 40. + d * .00002, y + 9.), 41., .3) * .6) * smoothstep(.04, .3, y) * (1. - halo * .8) * 1.5;
    vec2 mp = vec2(x - sunX, y - .319) / .047;
    float lm = length(mp), rim = max(.01, .65 * fwidth(lm));
    float light = lunar(mp, sqrt(max(0., 1. - lm * lm)), rim);
    c = mix(c, vec3(1.68, 1.54, 1.42) * light, 1. - smoothstep(1. - rim, 1. + rim, lm));
    float z = 1. / (max(y, 0.) + .16), k = smoothstep(.55, .78, ns(vec2(x * z * .05 + t * .0009, z * .05 + .3)).r) * smoothstep(.03, .2, y); c = mix(c, mix(band, glow, .16 + halo * .7), k * .5);
    // two ranges, one behind the other, with mist lying in between
    for (float i = 0.; i < 2.; i++) {
      float X = x + d * (.0005 + i * .0009) + i * 3.3;
      vec4 ribs = ns(vec2(X * 6.7 - y * 4., y * 6.4));
      vec2 ledge = (ribs.rg - .5) * .007 + (ribs.ba - vec2(.72, .5)) * .003;
      vec4 m = peaks(X + ledge.x, y + .039 + .003 * i + ledge.y, .416 - .15 * i, 7.6 - 1.3 * i);
      // Pockets of snow in the gullies, and dark rock just breaking
      // through it on the steeper faces.
      vec4 flecks = ns(vec2(X * 4. + y * 3., y * 3.7));
      // Chutes of rock show through thinner snow on the leeward side.
      vec2 rake = vec2(X * 26., y * 8.3) + ribs.rg * .38;
      vec4 west = ns(rake + vec2(-y * 11., X * 4.4));
      vec4 east = ns(rake * 1.17 + vec2(y * 14., -X * 3.2));
      float face = smoothstep(.19, .76, flecks.g * .33 + m.r * .66);
      vec4 talus = mix(west, east, face);
      vec4 scree = ns(vec2(X * 55., y * 36.) + talus.rg * .47);
      float dents = (talus.b - .67) * .63 + (talus.a - .5) * .32 + (scree.g - .5) * .49;
      float crags = (ribs.b - .68) * .37 + (flecks.r - .5) * .52 + (ribs.a - .5) * .18 + dents;
      float sun = clamp(m.r * (1. + crags) + crags * .19, .0, 1.);
      vec3 snow = mix(far * .42, mix(far, glow, .62) * 1.25, sun);
      vec3 rock = mix(near * 1.3 + far * .047, far * .53, sun * .95);
      float bare = smoothstep(.37, .85, m.g * .7 + .42 * (flecks.b - .53) + .54 * (flecks.a - .48) + .28 * (scree.b - .5) - .51 * crags);
      float mist = (.32 - .21 * i) * (.5 + .5 * m.b);
      float veil = ns(vec2(x * .12 + d * .0006 + t * .0006, .21 + i * .3)).r;
      mist += .67 * (1. - smoothstep(-.02, .13, y - veil * .1 + .03));
      c = mix(c, mix(mix(snow, rock, bare), mix(hor, band, .36), min(mist, .85)), m.a);
    }
    // A distant tree line, then the chalets and their long shadows across the snow.
    float X0 = at(2030.), g0 = -.046 + .093 * ns(vec2(X0 * .0021, .175)).r + .024 * sin(X0 * .031);
    vec4 back = row(2030., y, g0, 229., .78);
    float veil = smoothstep(-.015, .084, y - g0);
    c = mix(c, mix(hor, far, .45), smoothstep(-.01, .011, g0 - y) * .52);
    c = lay(c, back, mid, far * 1.18, hor, .7 - veil * .22, lite * .94);
    float G = at(1090.), S1 = shelf(G, .94), g = -.146 + .143 * ns(vec2(S1 * .0019, .31)).r + .046 * sin(S1 * .015) + .016 * (ns(vec2(S1 * .014, .65)).r - .5);
    float G2 = at(465.), S2 = shelf(G2, .82), g2 = -.209 + .106 * ns(vec2(S2 * .0019, .77)).g + .064 * sin(S2 * .02736 - 2.32) + .014 * (ns(vec2(S2 * .014, .66)).g - .5);
    float G3 = at(80.), g3 = -.267 + .121 * ns(vec2(G3 * .007, .2)).r + .017 * ns(vec2(G3 * .04, .4)).g;
    float dn = max(g - y, 0.), moon = .52 * exp(-s * .94);
    vec4 drifts = ns(vec2(G * .0032, y * 1.9));
    float shadow = dusk(1090., g, .94, dn, x - sunX, drifts);
    vec3 snowy = snowfield(G, dn, ra(1090.), moon, x - sunX) * .8;
    c = mix(c, mix(snowy, mix(mid, far, .35), shadow), under(y, g));
    vec4 r = row(1090., y, g - .006, 0., .94) * (1. - smoothstep(.0, .006, dn));
    float snow = r.g / max(r.a, .004);
    c = lay(c, r, near * .7, mix(mix(mid, far, .24), mix(far, glow, .7) * 1.32, snow), hor, .19, lite * 1.6);
    dn = max(g2 - y, 0.);
    drifts = ns(vec2(G2 * .0043, y * 2.67));
    shadow = dusk(465., g2, .82, dn, x - sunX, drifts);
    snowy = snowfield(G2, dn, ra(465.), moon, x - sunX);
    c = mix(c, mix(snowy, mix(mid, far, .28), shadow), under(y, g2));
    // Warm windows spill across the snow. A broad vertical footprint softens the patch.
    RUN = .18; vec4 spill = row(465., g2 + dn + .019, g2, 0., .82); RUN = 0.;
    c += lite * spill.b * under(y, g2) * exp(-38. * dn) * 1.4;
    r = row(465., y, g2 - .012, 0., .82) * (1. - smoothstep(.0, .012, dn));
    snow = r.g / max(r.a, .004);
    c = lay(c, r, near * .65, mix(mix(mid, far, .15), mix(far, glow, .64) * (.82 + .71 * moon), snow), hor, .048, lite * 2.21);
    c = mix(c, mix(far * .2, mix(far, glow, .3) * .74, (1. - smoothstep(.0, .075, g3 - y)) * (.35 + .8 * ns(vec2(G3 * .02, y * 2.)).r)), under(y, g3));
    return wires(c, y, near * .7);
  }`,
/* a city that doesn't sleep */ `
  vec3 neon(float q){ vec3 c = mix(vec3(1., .5, .16), vec3(1., .8, .52), smoothstep(.0, .11, q)); c = mix(c, vec3(.74, .88, 1.), smoothstep(.14, .22, q)); c = mix(c, vec3(.12, .8, 1.), smoothstep(.28, .38, q)); c = mix(c, vec3(1., .14, .6), smoothstep(.46, .58, q)); return mix(c, vec3(1., .07, .05), smoothstep(.68, .78, q)); }
  // One of the strip's two rows of buildings: the waterfront is its bottom third and the towers are the rest. run draws it out up and down, the way water does.
  float skew;
  vec3 spill;
  uniform float wheelX;
  // Keep both rims on the same axle. Use the same shutter as the
  // waterfront for the passing cabins and their broken reflection.
  vec3 wheel(vec3 c, float y, float sea, float run, float up){
    float scale = ra(1130.) * .92;
    float X = at(1130.) / .92 + skew / scale;
    vec2 p = vec2((fract(X * inv.x - wheelX + .5) - .5) / inv.x, (y - sea) / scale - 22.2);
    float radius = 48.;
    vec2 pixel = fwidth(w.xy) / scale;
    if (max(abs(p.x), abs(p.y)) > 25.) return c;
    float angle = t * .017453293;
    vec2 u = vec2(cos(angle), sin(angle));
    mat2 m = mat2(u / .86, -u.y, u.x) / radius;
    vec2 dx = m[0] * max(pixel.x, pace * 1.05);
    vec2 dy = m[1] * max(pixel.y, run / inv.y);
    vec2 uv = m * p + .5;
    vec4 front = textureGrad(M, uv, dx, dy);
    vec2 back = uv - m[0] * 1.34;
    vec4 rear = textureGrad(M, back, dx, dy);
    rear *= 1. - smoothstep(17.7, 18.17, length(back - .5) * radius);
    vec3 halo = textureLod(M, uv, 6.).rgb;
    c = c * (1. - rear.a * .69) + rear.rgb * vec3(.14, .23, .33) * up;
    c = c * (1. - front.a) + (front.rgb * 1.52 + halo * .76) * up;
    // A steel A-frame and two coaxial lights in front of the spokes.
    float aa = max(.13, max(pixel.x, pace * .52) + run / inv.y);
    float bar = abs(abs(p.x) + .438 * p.y);
    c = mix(c, near, 1. - smoothstep(.65 - aa, .65 + aa, bar));
    c += vec3(.93, .73, .46) * (.13 + .41 * up) * min(1., .38 / aa)
       * (1. - smoothstep(.0, .38 + aa, bar));
    float hub = length(p * vec2(1.16, 1.));
    c = mix(c, near + vec3(.016, .013, .036), 1. - smoothstep(2.36 - aa, 2.36 + aa, hub));
    float b = max(.38, aa * 1.39);
    c += (vec3(.16, .85, .97) * exp(-sq((hub - 2.1) / b))
       + vec3(1., .81, .52) * exp(-sq((hub - .98) / b))) * (.59 / b);
    return c;
  }
  vec4 blocks(float D, float y, float g, float off, float k, float lo, float hi, float run){
    vec2 q = vec2((at(D) + off) * inv.x, (y - g) / ra(D) * inv.y) / k, gx = dFdx(q), gy = dFdy(q); gx = vec2(max(abs(gx.x), pace * 0.97 * inv.x / k), 0.); gy = vec2(0., max(abs(gy.y), run));
    q.x += skew * inv.x / (ra(D) * k);
    float mask = (1. - smoothstep((hi - lo) * .97, hi - lo, q.y)) * step(-.0001, q.y);
    vec2 uv = vec2(q.x, lo + clamp(q.y, .0025, hi - lo - .004));
    // A second, much softer sample blooms into the haze along the river.
    vec4 bloom = textureGrad(S, uv, vec2(max(gx.x, 4.6 * inv.x), 0.), vec2(0., max(gy.y, 4.6 * inv.y)));
    spill = neon(bloom.g / max(bloom.b, .012)) * (bloom.b * .39 * mask);
    return textureGrad(S, uv, gx, gy) * mask;
  }
  vec3 built(vec3 c, vec4 s, vec3 dark, vec3 lit, float haze, float k){
    vec3 q = s.rgb / max(s.a, .004);
    vec3 l = neon(q.g / max(q.b, .02));
    vec3 face = mix(dark, lit, smoothstep(.10, .77, q.r));
    return mix(c, mix(face, hor, haze) + l * q.b * (.35 + .75 * q.b) * k, min(s.a, 1.)) + spill * k;
  }
  vec3 scene(float x, float y){
    // A reflection travels with its building. Two scales of crossing waves
    // change which part of that building each patch of water can see.
    float sea = -.036, wet = under(y, sea), deep = 9. / max(-y, .035);
    vec2 W = vec2(x * deep + cameraPosition.x + d, deep * C);
    vec4 r1 = ns(W * vec2(.00065, .00027) + t * vec2(-.00037, .0012));
    vec4 r2 = ns(W * vec2(.0017, .00066) + r1.rb * .013 + t * vec2(.0007, -.003));
    float calm = smoothstep(0., .09, sea - y);
    vec4 riffle = ns(W * vec2(.00242, .00278) + t * vec2(-.0018, -.007));
    vec4 chop = ns(W * vec2(.00463, .0047) + t * vec2(.0026, .009));
    float rip = dot(vec4(r1.r, r2.b, riffle.g, chop.r) - .5, vec4(.3, .35, .47, .6));
    skew = wet * (.021 + .072 * calm) * (r1.g * .19 + r2.a * .24 + riffle.a * .31 + chop.b * .26 - .5);
    float Y = mix(y, sea + (sea - y) * 1.32 + rip * (.044 + .162 * calm), wet);
    float X = x + skew, e = max(Y, 0.) / .5;
    vec3 c = mix(mix(hor, band, smoothstep(0., .4, e)), top, smoothstep(.26, 1.05, e)); float z = 1. / (max(Y, 0.) + .17); vec4 n = ns(vec2(X * z * .06 + t * .001, z * .07)), n2 = ns(vec2(X * z * .15 + n.r * .2 + t * .0016, z * .16)); c = mix(c, mix(hor, glow, .3) * .9, smoothstep(.42, .8, n.r * .7 + n2.g * .3) * .62 * (1. - smoothstep(.1, 1.3, e))); // cloud, lit from underneath
    c += stars(vec2(X, Y), 30., .06) * .5 * smoothstep(.2, .5, y);
    for (float i = 0.; i < 2.; i++) { float a = sin(t * (.16 + .07 * i) + i * 2.) * .55, o = sunX + 1.2 + i * 2.6 - d * .0005, k = abs(x - mod(o + 5., 10.) + 5. - tan(a) * (y + .02)) / (.012 + (y + .02) * .1); c += band * .5 * (1. - smoothstep(0., 1., k)) * exp(-y * 3.) * step(-.02, y); } // searchlights
    // three rows of it, with the glow of the streets lying in between them
    float run = wet * (.018 + .037 * calm), up = 1. + wet * 1.35; vec4 s = blocks(4500., Y, -.005, 420., 1.55, .3334, 1., run * .7); c = built(c, s, far * .3, mix(far, hor, .1), .28, .68 * up); c = mix(c, mix(hor, glow, .16) * 1.02, .62 * exp(-max(Y + .02, 0.) * 9.));
    s = blocks(2180., Y, -.025, 1130., 1.04, .3334, 1., run); c = built(c, s, mid * .54, far * 1.65, .034, 1.44 * up); c = mix(c, mix(hor, glow, .3) * .8, .6 * exp(-max(Y + .06, 0.) * 18.));
    c = wheel(c, Y, sea, run, up);
    s = blocks(1130., Y, sea, 0., .92, 0., .3334, run); c = built(c, s, near * .38, vec3(.076, .049, .132), .008, 1.47 * up); c += vec3(1., .5, .2) * .1 * exp(-abs(Y - sea) * 26.);
    // the river lets go of the shapes and keeps the lights, drawn down towards us and broken up by whatever wind there is
    vec3 deepc = mix(near * 1.3, band * .38, .22 + .45 * r1.a);
    float glint = .06 + .84 * smoothstep(-.21, .35, rip + r2.r * .36 - .18 + .57 * (chop.a - .5));
    c = mix(c, mix(deepc, c * vec3(.66, .71, .91), glint)
      + mix(hor, lite, .24) * .37 * smoothstep(.12, .44, rip), wet);
    c *= 1. - .63 * wet * (1. - smoothstep(.0, .0045, sea - y));
    // Traffic on the overpass. The shutter's open for long enough to draw each lamp out into a streak: as long as it has come in that time, and no fatter than the lamp.
    float D = at(96.), scale = ra(96.), road = -.199, grain = fwidth(w.y) / scale;
    float deck = under(y, road) * (1. - under(y, road - .024));
    c = mix(c, near * 1.15 + band * .1 + hor * .12 * smoothstep(road - .006, road, y), deck);
    float leg = abs(fract(D / 22.) - .5) * 22. * scale;
    c = mix(c, near, smoothstep(.046 + pace * .086, 0., leg) * under(y, road - .01) * .8);
    for (float i = 0.; i < 2.; i++) {
      // The far lane comes with us and the near one goes the other way. A car near the end of its stretch of road shows over the next one's.
      float dir = 1. - 2. * i, q = (D - dir * 21. * t) / 23., drawn = pace * (.34 + .42 * i), up = (y - road) / scale - .3 + .3 * i, thin = .3 / (.3 + drawn);
      for (float j = -1.; j < 2.; j++) {
        float id = floor(q) + j; if (h(vec2(id, i + 2.)) < .4) continue;
        float X = (q - id - .5 - (h(vec2(id, i + 5.)) - .5) * .66) * 23., soft = drawn + grain + .12, tall = 1.42 - .56 * smoothstep(.85, 1.75, abs(X + dir * .25));
        c = mix(c, near * 1.1 + hor * .07 * smoothstep(tall - .5, tall, up), (1. - smoothstep(2.15 - soft, 2.15 + soft, abs(X))) * (1. - smoothstep(tall - grain - .05, tall + grain + .05, up)) * step(0., y - road) * .92);
        vec2 r = vec2(length(vec2(max(abs(X - dir * 2.1) - drawn, 0.), up - .62)), length(vec2(max(abs(X + dir * 2.1) - drawn, 0.), up - .78)));
        vec2 core = (1. - smoothstep(vec2(.1), vec2(.24 + grain), r)) * thin, haze = exp(-r * vec2(1.5, 2.1)) * thin;
        c += vec3(1., .9, .72) * (2.6 * core.x + .5 * haze.x) + vec3(1., .05, .02) * (2. * core.y + .4 * haze.y);
      }
    }
    float lamp = abs(fract(D / 34. + .2) - .5) * 34., swept = pace * .5, thin = .5 / (.5 + swept);
    float post = (1. - smoothstep(swept, swept + .16 + grain, lamp)) * under(y, -.121) * (1. - under(y, road));
    c = mix(c, near, post * min(.8, .17 / (.17 + swept)));
    float r = length(vec2(max(lamp - swept, 0.), (y + .125) / scale));
    c += vec3(1., .58, .25) * thin * (2.4 * (1. - smoothstep(.16, .36 + grain, r)) + .42 * exp(-r * .85) + .1 * exp(-sq(lamp * .16)) * deck);
    c = mix(c, near * .6, under(y, -.275 + .03 * ns(vec2(at(14.) * .02, .4)).r)); return c;
  }`,
/* a storm, and the sea in it */ `
  vec4 seaNoise(vec2 q, float density){
    vec2 dx = dFdx(q);
    dx.x = max(abs(dx.x), density * pace);
    return textureGrad(N, q, dx * .91, dFdy(q));
  }
  vec3 scene0(float x, float y){
    float e = max(y, 0.) / .5, z = 1. / (max(y, 0.) + .15); vec2 q = vec2(x * z * .05 + t * .006 + d * .00001, z * .06 - t * .0016); vec4 a = ns(q), b = ns(q * 2.3 + vec2(t * .004, .4) + (a.rg - .5) * .1); float n = a.r * .62 + b.g * .38, li = clamp(.45 + (n - ns(q + vec2(.004, .02)).r * .62 - ns(q * 2.3 + vec2(t * .004 + .008, .44) + (a.rg - .5) * .1).g * .38) * 7., 0., 1.);
    vec3 c = mix(mix(hor, band, smoothstep(0., .22, e)), top, smoothstep(.1, .9, e)); c = mix(c, mix(top * .55, mix(band, hor, .55), li), smoothstep(.3, .7, n) * smoothstep(.0, .13, y));
    // Strike through the clear part of the lighthouse pane. Keep both
    // branches continuous while the flash fades, including at low resolution.
    float bx = sunX + .45 + .064 * sin(t * .23);
    float zig = bx + (ns(vec2(y * .5, .37 + .11 * sin(t * .096))).r - .5) * .42
      + (ns(vec2(y * 2.6, .7)).a - .5) * .07;
    float fork = zig + max(.0, .23 - y) * (.68 + .51 * ns(vec2(y * 1.7, .2)).a);
    float up = smoothstep(-.01, .02, y) * (1. - smoothstep(.42, .5, y));
    float core = under(abs(x - zig), .0037);
    float prong = under(abs(x - fork), .0018) * (1. - smoothstep(.21, .24, y));
    float halo = exp(-abs(x - zig) * 26.);
    c += vec3(.7, .84, 1.) * flash * ((.25 + .9 * n) * (.35 + exp(-abs(x - bx) * 1.1)) + up * (4.3 * core + .95 * halo + 1.85 * prong));
    // the lighthouse: it stays put while we go by, and its beam comes round every few seconds
    float X = mod(x - sunX + d * .00075 + 4.5, 9.) - 4.5;
    float turn = t * 1.1, facing = pow(max(0., cos(turn)), 24.), arm = sin(turn), shaft = X * sign(arm);
    vec2 L = vec2(X, y - .205);
    vec3 chalk = vec3(.68, .76, .72) + flash * .35;
    // Along the windward edge a breaker intermittently rises above the rocks.
    float surf = X - .174, beat = .5 + .5 * sin(t * 2.7 + sin(t * .9)), rise = .055 + .081 * beat;
    vec2 mistUV = vec2(surf - y * .57, y) * vec2(1.23, 2.26) + vec2(.021, -.093) * t;
    vec4 roll = ns(mistUV), foam = ns(mistUV * 3.6 + roll.rg * .5);
    float froth = .59 * roll.r + .28 * foam.g + .13 * foam.a;
    float bank = exp(-sq((surf - y * .73) / .133)) + .45 * exp(-sq((X + .18) / .079));
    float spray = rise * bank + (froth - .46) * .193 * smoothstep(.0, .47, bank);
    c = mix(c, chalk * (.48 + .79 * froth), smoothstep(-.036, .023, spray - y) * smoothstep(.0, .39, bank));
    vec4 shelf = ns(vec2(X * 1.8, y * 2.71));
    vec4 blade = ns(vec2(X * 9.1 - y * 2.13, .51 + y * 12.));
    float cut = .024 * ns(vec2(X * 4.34, .6)).a + .009 * ns(vec2(X * 12.28, .42)).a;
    float cape = .009 + .038 * ns(vec2(X * 1.64, .74)).r + cut - .111 * smoothstep(.098, .44, abs(X + .043));
    float bluff = under(y, cape);
    float facets = smoothstep(.48, .55, shelf.a * .48 + .36 * blade.g + .16 * blade.a);
    vec3 faceRock = mix(near, mid * 1.19, facets * (.63 * shelf.g + .47 * blade.a));
    c = mix(c, faceRock + flash * shelf.b * .095, bluff);
    // Pale masonry, with a dark return on the leeward side.
    float tw = .0167 + (.205 - y) * .049, wall = X / max(.012, tw);
    float sunward = .09 + .12 * (1. - smoothstep(.79, .89, wall))
      + .59 * (1. - smoothstep(.084, .156, wall)) + .19 * (1. - smoothstep(-.79, -.68, wall));
    vec4 lime = ns(vec2(X * 36.1, y * 6.8));
    float stain = .112 * (lime.r - .54) + .085 * (lime.a - .5) + .14 * (blade.a - .51);
    vec3 tower = mix(mid * 1.48, chalk, sunward) * (1. + stain);
    tower *= .55 + .45 * smoothstep(.04, .09, y + .013 * (lime.g - .5)) - .42 * smoothstep(.179, .186, y);
    tower += lite * .34 * exp(-abs(y - .189) * 104. - abs(X) * 46.);
    c = mix(c, tower, under(abs(X), tw) * under(.042, y) * under(y, .189));
    // Narrow staggered windows with a reveal and a light sill.
    vec2 left = vec2(abs(X + .0059), min(abs(y - .162), abs(y - .104)));
    vec2 right = vec2(abs(X - .009), min(abs(y - .133), abs(y - .075)));
    float trim = under(left.x, .0041) * under(left.y, .0068) + under(right.x, .0033) * under(right.y, .0067);
    float sill = min(abs(left.y - .0062) + max(.0, left.x - .0043), abs(right.y - .0062) + max(.0, right.x - .0034));
    c = mix(c, mix(.68 * tower, chalk, .38), trim);
    c = mix(c, chalk, .68 * under(sill, .00077));
    c = mix(c, near, under(left.x, .00265) * under(left.y, .005) + under(right.x, .00187) * under(right.y, .005));
    // A gallery and rail stanchions in front of the lamp.
    c = mix(c, mix(band, lite, .52), under(abs(X), .014) * under(abs(L.y), .0134));
    c = mix(c, near, under(abs(X), .0225) * under(abs(y - .189), .004));
    c = mix(c, chalk * .77, under(abs(X), .0225) * under(abs(y - .193), .0023));
    c = mix(c, near, under(abs(X), .0217) * under(abs(y - .201), .00093));
    float posts = min(abs(abs(X) - .021), abs(abs(X) - .0131));
    c = mix(c, near, under(posts, .00088) * under(abs(y - .1975), .0039));
    c = mix(c, mix(near, chalk, .77 * sunward), under(abs(X), .0177) * under(.215, y) * under(y, .232 - abs(X) * .83));
    c = mix(c, near, under(abs(X), .0178) * under(abs(y - .215), .0013));
    c = mix(c, near, under(abs(X), .0011) * under(.229, y) * under(y, .243));
    c = mix(c, near, under(abs(X + .0049), .0057) * under(abs(y - .241), .002 - .15 * (X + .005)));
    // Warm light from the keeper's cottage. The eaves shade a short gable.
    float gable = X + .052, end = smoothstep(.008, .011, gable);
    vec3 house = mix(chalk * .57, mid * 1.6, end) * (.68 + .32 * (1. - smoothstep(.063, .071, y)));
    house *= .94 + 1.74 * stain;
    c = mix(c, house, under(abs(gable), .034) * under(y, .071) * (1. - bluff));
    c = mix(c, near + mid * .54 * blade.g, under(abs(gable), .038) * under(.069, y) * under(y, .084 - .23 * abs(gable)));
    c = mix(c, near, under(abs(X + .072), .0034) * under(.079, y) * under(y, .089));
    c = mix(c, chalk * .4, under(abs(X + .072), .0041) * under(abs(y - .089), .0011));
    float panes = min(abs(gable + .019), abs(gable + .003));
    c = mix(c, near, under(panes, .0049) * under(abs(y - .061), .0058) * (1. - bluff));
    vec3 lamplight = vec3(1., .57, .21) * (.68 + .58 * (1. - smoothstep(.057, .065, y)));
    c = mix(c, lamplight, under(panes, .00353) * under(abs(y - .061), .0042) * (1. - bluff));
    c *= 1. - .55 * under(panes, .00055) * under(abs(y - .061), .0042) * (1. - bluff);
    c += lite * .094 * exp(-length(vec2(panes, y - .061)) * 143.);
    float foot = .042 + .016 * (shelf.r - .35) + .007 * ns(vec2(X * 6.1, .83)).a;
    c = mix(c, near * 1.9 + shelf.a * mid, under(y, foot) * (1. - smoothstep(.035, .087, abs(X))));
    c += mix(lite, vec3(1.), .3) * step(0., shaft) * abs(arm) * .5 * exp(-shaft * 1.5) * (1. - smoothstep(0., .012 + max(shaft, .0) * .1, abs(L.y)))
      + lite * (exp(-length(L) * 54.) * .8 + exp(-length(L) * 9.) * .58 * facing + exp(-dot(L, L) * 8900.) * (2.9 + 6. * facing));
    // Seas running in. We are hardly higher than they are, so each is a ridge of water with the next one behind it: dark in the trough, clear green where the light comes through the top, and white where the wind takes it off.
    float D = 5200.;
    vec4 squall = ns(vec2(x * .84 - t * .014, y * 12. + .73));
    vec3 sea = mix(hor, band, .19) * (.79 + .29 * squall.g);
    float horizon = .008 * (squall.r - .5);
    c = mix(c, sea, 1. - smoothstep(-.013, .008, y - horizon));
    // Each window further along has something of its own, as far off as the light is: a ship making heavy weather of it, what the sea has left of a headland, a rig burning off its gas, and a waterspout.
    float pix = pixel(vec2(x, y)), flare = .87 + .25 * nk(vec2(t * .21, .3), .001).r + .13 * sin(t * 7.3 + 2. * sin(t * 4.1)); vec3 iron = mix(near * 1.2, hor, .13), white = mix(chalk, hor, .32);
    if (abs(X - 1.8) < .42) {
      float pitch = .052 * sin(t * .83); vec2 p = vec2(X - 1.8, y + .014 - .009 * sin(t * .83 + 1.2)); p = vec2(p.x * cos(pitch) + p.y * sin(pitch), p.y * cos(pitch) - p.x * sin(pitch));
      // boxes on deck, stacked as they came, then the hull in front of the bottom row
      vec2 g = vec2((p.x + .148) / .0465, (p.y - .05) / .0195), id = floor(g), f = fract(g); float tone = h(id + 2.7), tiers = 1. + floor(h(vec2(id.x, 3.4)) * 3.4), gap = min(min(f.x, 1. - f.x) * .0465, min(f.y, 1. - f.y) * .0195);
      if (id.x > -.5 && id.x < 6.5 && id.y > -.5 && id.y < tiers) { vec3 paint = tone < .3 ? vec3(.46, .15, .07) : tone < .52 ? vec3(.07, .27, .31) : tone < .74 ? vec3(.5, .47, .4) : vec3(.55, .31, .07); c = mix(c, mix(paint * (.62 + .38 * f.y), hor, .22) * (.55 + .45 * smoothstep(0., .0035 + pix, gap)) + flash * .08, .97); }
      vec3 house = mix(white, white * .55, smoothstep(-.17, -.15, p.x)); float win = step(.4, fract(p.x / .0135)) * step(.45, fract(p.y / .0205 + .1)), bridge = within(slab(p - vec2(-.196, .163), vec2(.043, .0105)), pix);
      c = mix(c, house + lite * .55 * win * step(p.y, .148), within(slab(p - vec2(-.194, .098), vec2(.03, .058)), pix)); c = mix(c, house * 1.08, bridge); c = mix(c, near + lite * .5, bridge * within(abs(p.y - .1635) - .0042, pix));
      c = mix(c, vec3(.52, .13, .05), within(slab(p - vec2(-.245, .092), vec2(.0125, .06)), pix)); c = mix(c, near, within(slab(p - vec2(-.245, .145), vec2(.0125, .008)), pix));
      c = mix(c, iron, within(min(abs(p.x + .196) - .0016, 1e3) , pix) * within(.17 - p.y, pix) * within(p.y - .214, pix)); c = mix(c, iron, within(abs(p.x - .214) - .0017, pix) * within(.05 - p.y, pix) * within(p.y - .142, pix));
      float deck = .046 + .042 * sq(max(p.x, 0.) / .29), bow = p.x - .3 + .55 * max(deck - p.y, 0.), hull = max(p.y - deck, max(bow, -p.x - .285)); vec3 plate = mix(iron * .8, vec3(.27, .06, .035), within(p.y - .012, pix)) * (.8 + .5 * smoothstep(-.3, .3, p.x));
      c = mix(c, plate + flash * .1, within(hull, pix)); c = mix(c, white * .8, within(max(hull, deck - .006 - p.y), pix) * .8);
      vec2 lamp = p - vec2(-.196, .216), fore = p - vec2(.214, .145); c += lite * (exp(-dot(lamp, lamp) * 21000.) * 1.6 + exp(-length(lamp) * 42.) * .22) + vec3(1., .96, .86) * (exp(-dot(fore, fore) * 21000.) * 1.5 + exp(-length(fore) * 42.) * .18);
      float dip = smoothstep(-.1, .9, -sin(t * .83 - .35)); vec2 b = p - vec2(.285, .03); float lace = nk(b * vec2(2.1, 3.1) + vec2(.06, -.17) * t, pix * 3.).r * .6 + nk(b * 7.3 + vec2(.1, -.3) * t, pix * 7.3).a * .4; c = mix(c, chalk * (.8 + .6 * lace), smoothstep(.0, .3, dip * exp(-dot(b, b) * 190.) * 1.5 + lace - .84) * dip);
    } else if (abs(X - 3.56) < .4) {
      // a needle on its own, and beside it a block the sea has gone through. Lit from the left, ledge by ledge
      vec2 p = vec2(X - 3.56, y); vec4 r1 = nk(vec2(p.x * .9 + .3, p.y * 1.7), pix * 1.7), r2 = nk(vec2(p.x * 3.1, p.y * 6.4 + .4), pix * 6.4), r3 = nk(vec2(p.x * 7.3 + .1, p.y * 2.2), pix * 7.3); float rough = (r1.r - .5) * .05 + (r2.a - .5) * .026;
      float n1 = p.x + .185 - .06 * p.y, w1 = .05 - .085 * p.y, n2 = p.x - .068, w2 = .15 - .13 * p.y - .02 * step(.085, p.y + rough), needle = max(p.y - .262 + 1.5 * abs(n1) + rough, abs(n1) - w1 + rough), block = max(p.y - .158 - .03 * sin(p.x * 21. + 1.) + .6 * max(abs(n2) - .1, 0.) + rough, abs(n2) - w2 + rough);
      block = max(block, .055 * (1. - length((p - vec2(.035, -.004)) / vec2(.05, .094)) + rough * 4.)); float who_ = step(needle, block), across = mix(n2 / w2, n1 / max(w1, .01), who_), ledges = fract(p.y * 27. + r1.g * 2.4 + p.x * 1.3), lit_ = clamp(.42 - .5 * across + (r2.g - .5) * .9 + (r3.r - .5) * .7, 0., 1.);
      vec3 stone = mix(near * 1.7, mix(mid, hor, .42), lit_ * (.45 + .55 * smoothstep(.12, .3, ledges) * smoothstep(1., .7, ledges))); stone *= .72 + .28 * smoothstep(.0, .11, p.y); stone += chalk * .5 * smoothstep(.62, .95, ledges + (r2.r - .5) * .5) * smoothstep(.1, .2, p.y + .08 * lit_) * lit_;
      c = mix(c, mix(stone, hor, .12) + flash * .16 * lit_, within(min(needle, block), pix));
      float swell = .5 + .5 * sin(t * 1.9 + p.x * 9.), wash = .017 + .03 * swell * swell + .07 * exp(-sq((p.x + .25) / .04)) * swell, froth = nk(p * vec2(1.3, 2.4) + vec2(.02, -.07) * t, pix * 2.4).r * .42 + nk(p * 4.3 + vec2(.05, -.16) * t, pix * 4.3).g * .3 + nk(p * 11. + vec2(.07, -.24) * t, pix * 11.).a * .28; c = mix(c, chalk * (.6 + .7 * froth), smoothstep(.0, .22, wash * 9. * exp(-max(p.y, 0.) / wash) * step(abs(p.x), .33) * smoothstep(.33, .2, abs(p.x)) + froth - .72));
      for (float i = 0.; i < 4.; i++) { float a = t * (.5 + .13 * i) + i * 1.9; vec2 q = p - vec2(-.06 + .19 * cos(a) + .05 * i, .275 + .035 * sin(a * 1.3) - .02 * i); q.x = abs(q.x); float beat = .45 * sin(t * (6. + i) + i * 2.); c = mix(c, white * 1.15, .85 * within(abs(q.y - q.x * beat + .3 * max(q.x - .008, 0.)) - .0013, pix) * within(q.x - .0165, pix)); }
    } else if (abs(X + 1.8) < .44) {
      vec2 p = vec2(X + 1.8, y); float side = abs(p.x); vec3 girder = mix(near * 1.1, hor, .1), deckTone = mix(vec3(.4, .16, .05), hor, .2);
      float legs = min(abs(side - .112) - .0085, abs(side - .06) - .0055), brace = min(rod(p, vec2(-.112, .0), vec2(.112, .082)), rod(p, vec2(.112, .0), vec2(-.112, .082))) - .0022; c = mix(c, girder, within(min(legs, brace), pix) * within(p.y - .09, pix));
      float crown = (p.y - .15) / .175, half_ = mix(.034, .0085, clamp(crown, 0., 1.)), zig = abs(fract(p.y / .036) * 2. - 1.) * 2. - 1.; vec2 q = vec2(p.x - .014, p.y); float mast = min(abs(abs(q.x) - half_) - .0022, min(abs(q.x - zig * half_), abs(q.x + zig * half_)) * .72 - .0014); c = mix(c, girder * 1.25, within(mast, pix) * within(.145 - p.y, pix) * within(p.y - .325, pix)); c = mix(c, girder, within(slab(p - vec2(.014, .327), vec2(.013, .004)), pix));
      c = mix(c, girder * 1.2, within(min(rod(p, vec2(.086, .146), vec2(.168, .243)) - .0032, rod(p, vec2(.168, .243), vec2(.168, .19)) - .0009), pix)); c = mix(c, girder, within(rod(p, vec2(-.15, .1), vec2(-.268, .178)) - .0027, pix));
      c = mix(c, deckTone, within(slab(p - vec2(0., .096), vec2(.152, .0115)), pix)); float gap = within(slab(p - vec2(0., .118), vec2(.136, .0115)), pix); c = mix(c, mix(near, lite, .16 + .5 * step(.55, h(vec2(floor(p.x / .017), 5.)))) * (.6 + .4 * step(.3, fract(p.x / .017))), gap); c = mix(c, deckTone * .8, within(slab(p - vec2(0., .137), vec2(.147, .0085)), pix));
      vec2 room = fract((p - vec2(-.137, .147)) / vec2(.0165, .0195)); c = mix(c, mix(white * .72, lite * 1.1, step(.34, room.x) * step(.42, room.y) * step(.32, h(floor((p - vec2(-.137, .147)) / vec2(.0165, .0195)) + 3.))), within(slab(p - vec2(-.087, .1755), vec2(.049, .0295)), pix)); c = mix(c, girder, within(slab(p - vec2(-.108, .213), vec2(.058, .0034)), pix)); c = mix(c, vec3(.36, .33, .27), within(slab(p - vec2(.093, .1595), vec2(.034, .0145)), pix));
      // the flame, torn off sideways by the wind, and what it lights
      vec2 b = p - vec2(-.268, .18); float gust_ = nk(vec2(t * .21, .3), .001).r, lick = nk(b * vec2(3., 2.2) + vec2(.35, -.16) * t, pix * 3.).r * .62 + nk(b * 9. + vec2(1.1, -.3) * t, pix * 9.).a * .38; vec2 a = vec2(dot(b, vec2(-.8, .6)), dot(b, vec2(.6, .8))); float len = .06 + .05 * gust_, u = a.x / len, body = (.0065 + .021 * u * (1.25 - u)) * smoothstep(-.12, .12, u) - abs(a.y + (lick - .5) * .035 * u);
      float fire = smoothstep(-.004, .007, body + (lick - .55) * .022) * smoothstep(1.4, .8, u + lick * .3); c = mix(c, mix(vec3(1.6, .36, .04), vec3(2.6, 1.75, .7), smoothstep(.002, .014, body)), fire);
      c += vec3(1., .12, .05) * (.35 + .65 * step(.5, fract(t * .5))) * exp(-dot(p - vec2(.014, .336), p - vec2(.014, .336)) * 16000.) * 1.8;
    } else if (abs(X + 3.6) < .7) {
      vec2 p = vec2(X + 3.6, y); float high = clamp(p.y / .47, 0., 1.), way = .035 * sin(p.y * 8. - t * .22) + .17 * high * high, wide = .0145 + .026 * high + .4 * pow(high, 3.6) + .022 * exp(-max(p.y, 0.) * 46.), u = (p.x - way) / wide; float wind_ = nk(vec2(u * .07 + p.y * .5 + t * .055, p.y * 1.5 - t * .13), pix * 1.5).r * .6 + nk(vec2(u * .16 + p.y * 1.1 + t * .13, p.y * 5.), pix * 5.).a * .4;
      float body = 1. - smoothstep(.62, 1.02, abs(u) + (wind_ - .5) * .7); c = mix(c, mix(near * 1.5, hor * .58, clamp(.04 + .5 * wind_ - .3 * u + .22 * smoothstep(.5, 1., abs(u)), 0., 1.)) + flash * .1, body * (.96 - .2 * high) * step(0., p.y + .02));
      float spin_ = nk(p * vec2(2.2, 4.) + vec2(.11, -.05) * t, pix * 4.).r * .55 + nk(p * 8. + vec2(.3, -.12) * t, pix * 8.).a * .45; c = mix(c, chalk * (.55 + .7 * spin_), smoothstep(.1, .5, exp(-sq((p.x - way) / .075) - sq(max(p.y, 0.) / .034)) * 1.2 + spin_ - .78));
    }
    // Flecks finer than the train's travel during the exposure blend
    // along the wind, leaving the broad groups of breakers intact.
    vec2 gas = vec2(X + 2.068, y - .18); c += vec3(1., .36, .07) * flare * (.5 * exp(-length(gas) * 19.) + .13 * exp(-length(gas) * 5.) * smoothstep(-.02, .04, y)); flare *= exp(-abs(gas.x) * 13.); // what the flame lights up
    float seaMask = 0.;
    for (float i = 0.; i < 15.; i++) {
      float r = ra(D), along = at(D), size = 2.43 * r * (1. + .39 * sin(i * 2.4));
      vec4 a = seaNoise(vec2(along * .0067 + t * (.012 + .003 * sin(i)), i * .137 + t * .007), .0067);
      vec4 e = seaNoise(vec2(along * .024 - t * .022, i * .31 + t * .018), .024);
      float up = (a.r - .5) * 2.51 + (e.g - .5) * .94;
      float crest = -7. * r + up * size;
      float u = (crest - y) / (size * 2.1);
      vec4 fleck = seaNoise(vec2(along * .021 + u * .043, u * .18 + i * .23 - .14 * t), .021);
      vec2 windUV = vec2(along * .069 + u * .126 + t * .058, y / r * .127 + i * .37 + t * .128);
      vec4 foam = seaNoise(windUV + (fleck.rg - .5) * .24, .068);
      float breaking = smoothstep(-.01, .61, up + 1.22 * (e.r - .5) + .57 * (a.a - .5));
      float bubbles = (fleck.a - .5) * .81 + (foam.g - .5) * .93 + .45 * (e.r - .5);
      float lap = u + .24 * bubbles - .062 * sin(i * 3.1 + along * .19 - t * 2.45);
      float lip = (.024 + .22 * breaking) * (1. + 1.5 * (fleck.r - .5));
      float cap = breaking * (1. - smoothstep(lip * .37, lip, lap));
      float froth = smoothstep(.108, .34, bubbles + .04 * breaking) * (1. - smoothstep(.25, .85, u));
      float rib = .068 * (foam.r - .5) + .16 * (fleck.a - .5);
      vec3 face = mix(mix(mid, hor, .39) + vec3(.0, .044, .048), near * 2.16, smoothstep(.0, .65, u + rib));
      face *= .32 + .52 * e.a + .44 * fleck.g + .28 * foam.a + .54 * rib;
      vec3 foamColor = mix(hor, vec3(.95, 1., 1.), smoothstep(.26, .73, .52 * fleck.r + .48 * foam.a));
      face = mix(face, foamColor, cap * .91 + (1. - cap) * froth * .69);
      face += vec3(.5, .62, .75) * flash * (.12 + .5 * max(up, 0.))
        + lite * facing * .2 * exp(-abs(L.x) * 3.) * max(up, .1);
      float curling = .21 * (fleck.b - .5) + .29 * (foam.a - .5) + .51 * breaking * bubbles;
      float high = crest + size * curling;
      float mask = under(y, high);
      mask += (1. - mask) * (1. - smoothstep(.0, .3 * size, max(.0, y - high))) * breaking * smoothstep(.52, .62, foam.r);
      float fade = smoothstep(500., 5200., D);
      c = mix(c, mix(face, hor * .92, fade * .72), mask);
      seaMask = mix(seaMask, (1. - fade) * (.23 + .61 * cap + .39 * froth), mask);
      D *= .815;
    }
    // Wind catching the very top of the breakers.
    vec2 sprayUV = vec2((x + d * .00103 - y * .36) * 8.9, y * 25.) + vec2(.071, -.086) * t;
    vec4 lace = seaNoise(sprayUV, .019);
    vec4 stipple = seaNoise(sprayUV * 2.54 + (lace.gr - .5) * .109, .053);
    float rippleLight = .93 * (stipple.a - .5) + .71 * (lace.g - .51) + .67 * (lace.a - .49);
    c *= 1. + 1.02 * rippleLight * seaMask;
    c += vec3(.33, .38, .43) * smoothstep(.22, .49, rippleLight) * seaMask;
    c += vec3(1., .33, .06) * flare * seaMask * (.35 + 1.6 * max(rippleLight, 0.)) * exp(max(-y, 0.) * -7.);
    // Ledges at the foot of the cliff sit in front of the horizon.
    // Swell runs up the gullies, then drops back, leaving a line of foam.
    vec4 seam = ns(vec2(X * 1.06, (y - X * .085) * 5.4));
    vec4 reef = ns(vec2(X * 2.64, y * 11.1) + seam.gb * .17);
    float strata = seam.a * .61 + reef.g * .39;
    float rockY = max(cape, -.031 + .05 * seam.r + .022 * shelf.g - .14 * smoothstep(.24, .43, abs(X + .05)));
    float wash = .5 + .5 * sin(3.2 * t + X * 12. + roll.a * .66);
    vec4 spume = ns(vec2(X * 1.43 + .044 * t, y * 7.1 - t * .047));
    vec4 foamTip = ns(vec2(X * 4.7, y * 11.4) + .16 * spume.rg + .079 * t);
    vec4 fines = ns(vec2(X * 13.8 + .13 * t, y * 17.4 - .24 * t) + .21 * foamTip.rb);
    float suds = .48 * spume.r + .31 * foamTip.b + .21 * fines.a;
    float tide = -.035 + .031 * wash + .028 * (suds - .55) + .026 * (strata - .58);
    float edge = y - tide;
    float riseAt = .18 * exp(-sq((X + .2) / .082)) + .29 * exp(-sq((X - .12) / .06));
    float reach = 1. - smoothstep(.215, .395, abs(X + .056) + .082 * (seam.r - .5));
    float dry = under(y, rockY) * under(.0, edge);
    vec3 ridge = mix(faceRock, mid * 1.65, smoothstep(.45, .53, strata) * blade.b);
    ridge += chalk * (.084 + .22 * flash) * smoothstep(.63, .87, shelf.b * .48 + reef.r * .52);
    c = mix(c, ridge, dry * reach * (1. - smoothstep(.006, .042, y)));
    vec3 frothColor = mix(band * 1.54, chalk * 1.56, smoothstep(.39, .72, suds));
    float rush = .006 + (.016 + riseAt * .113) * wash * wash * (.5 + .63 * spume.g);
    float scum = 1. - smoothstep(rush * .36, rush * 1.2, abs(edge + .005 + .017 * (reef.r - .5)));
    c = mix(c, frothColor, reach * scum * smoothstep(.28, .58, suds) * .96);
    float wisp = (suds * .73 + .27 * foamTip.a - .46) * .108 + rush * 1.56;
    float mist = 1. - smoothstep(wisp - .028, wisp + .012, abs(edge));
    float drift = .67 * fines.a + .33 * foamTip.r;
    c = mix(c, frothColor, reach * mist * (.059 + .26 * smoothstep(.39, .77, drift)));
    // A couple of outcrops in front of the returning white water.
    float reefTop = -.047 + cut + .02 * reef.r - min(abs(X + .132), abs(X - .171)) * .37;
    float outcrop = under(y, reefTop) * under(tide - .021 + .015 * (foamTip.a - .5), y);
    c = mix(c, ridge, outcrop);
    return c;
  }

  // Water on the glass. Two directions of travel, one streamline through
  // each lane. A drop can slow to a crawl without ever running upwind.
  const vec2 breeze = vec2(-.951, -.309), gust = vec2(-.989, -.148);
  vec2 crosswind(vec2 axis){ return vec2(-axis.y, axis.x); }
  vec3 stream(vec2 p, vec2 axis, float scale, float phase){
    vec2 q = vec2(dot(p, axis), dot(p, crosswind(axis))) * scale;
    float channel = q.y * 9.35 + phase;
    vec2 lane = vec2(floor(channel), phase);
    float a = h(lane), b = h(lane + 71.19);
    float lead = t * (.21 + .33 * b) + 11. * a;
    float front = lead + .028 * sin(lead * 17.) + .012 * sin(lead * 37. + 8. * a);
    float back = mod(front - q.x + .46, 2.36) - .46;
    float side = (fract(channel) - .5) / 9.35 - .014 * sin(q.x * 10. + a * 26.)
      - .0047 * sin(q.x * 34. + b * 19.) - .0014 * sin(q.x * 88. + b * 43.);
    float radius = (.0085 + .0078 * a) * step(.28, b);
    return vec3(back, side, radius) / scale;
  }
  // Let the runner collect whole beads. Test their centres so there is
  // no cut edge when it passes, then allow fresh rain in its wake.
  float cleared(vec3 path, float r){
    float w = path.z + .43 * r;
    return step(.0001, path.z) * (1. - smoothstep(w, w + .0045, abs(path.y)))
      * smoothstep(-w, .66 * w, path.x) * (1. - smoothstep(.44, 1.41, path.x));
  }
  vec3 beads(vec2 p, float n, float some, float who, float pane, float px){
    vec2 id = floor(p * n);
    float r = h(id + who), b = h(id * 1.31 + who + 7.1), life = fract(t * (.053 + .07 * b) + r * 9.);
    float limit = .068 + .259 * b * b * b;
    // Leave enough room in each cell for an elongated bead at full size.
    vec2 offset = (vec2(h(id + who + 1.7), h(id + who + 4.3)) - .5) * (.98 - 2.72 * limit);
    vec2 centre = (id + .5 + offset) / n, o = p - centre;
    float R = limit * smoothstep(.0, .074, life) * (1. - smoothstep(.93, 1., life)) * step(1. - some, r) / n;
    if (R < .16 * px || length(o) > 1.65 * R) return vec3(.0);
    float swept = max(cleared(stream(centre, breeze, 1., pane + 2.), R), cleared(stream(centre, gust, 1.41, pane + 31.), R));
    R *= 1. - swept;
    o.x -= (.14 + .28 * sin(r * 45.)) * o.y;
    o.y *= .9 + b * .32;
    float angle = atan(o.y, o.x + .0000001);
    float z = length(o) / max(R * (1. + .14 * sin(2. * angle + r * 20.) + .09 * sin(3. * angle + b * 30.)), .0001);
    float alpha = (1. - smoothstep(.78, 1., z)) * smoothstep(.16, 1.12, R / px);
    return vec3(o / max(R, .0002) * alpha, alpha);
  }
  // The tail draws into a thread, then separates into uneven little beads.
  vec3 runner(vec2 p, vec2 axis, float scale, float phase, float px){
    vec3 path = stream(p, axis, scale, phase);
    float back = path.x, side = path.y, R = path.z;
    if (R < .0001 || abs(side) > 1.16 * R || back < -.029 || back > .53) return vec3(.0);
    float x = dot(p, axis) * scale;
    vec2 slope = vec2(-back * .78, side) / R;
    float head = 1. - smoothstep(.71, 1., length(slope));
    float tail = (1. - smoothstep(.0, .47, back)) * smoothstep(-.006, .006, back);
    float radius = R * (.13 + .59 * tail * tail) * (.88 + .16 * sin(61. * x + phase) + .069 * sin(138. * x));
    float line = (1. - smoothstep(.34, 1., abs(side) / radius)) * tail * smoothstep(.14, 1., radius / px);
    float cell = x * 49. + phase, seed = h(vec2(floor(cell), phase));
    float B = (.095 + .21 * seed) * (.37 + .63 * tail) / (49. * scale);
    vec2 rest = vec2((fract(cell) - .24 - seed * .36) / (49. * scale), side);
    float bead = (1. - smoothstep(.68, 1., length(rest) / B)) * smoothstep(.19, .99, B / px)
      * smoothstep(.054, .13, back) * (1. - smoothstep(.25, .51, back)) * smoothstep(.16, .49, seed);
    vec2 stem = vec2(.0, clamp(side / radius, -1., 1.));
    slope = mix(mix(stem, rest / B, bead), slope, head);
    return vec3(axis * slope.x + crosswind(axis) * slope.y, max(head, max(line, bead)));
  }
  vec3 scene(float x, float y){
    float who = floor((w.x - l.x) * 7. + .5) * .37, px = max(.00002, length(fwidth(l)) * .71);
    vec3 a = beads(l, 11., .54, who, who, px);
    vec3 b = beads(l, 26., .46, who + 9., who, px);
    vec3 e = beads(l, 58., .32, who + 23., who, px);
    vec3 r = runner(l, breeze, 1., who + 2., px), r2 = runner(l, gust, 1.41, who + 31., px);
    vec3 wet = mix(e * vec3(1., 1., .74), b, b.z);
    wet = mix(wet, a, a.z); wet = mix(wet, r2, r2.z); wet = mix(wet, r, r.z);
    vec2 bend = -wet.xy * .42 * wet.z;
    vec3 c = scene0(x + bend.x, y + bend.y);
    float G = at(285.), g2 = -.3 + .145 * ns(vec2(G * .0011, .77)).g;
    c = mix(c, mix(near, mid, .3 + .5 * ns(vec2(G * .004, y * 2.)).r) + flash * .06, under(y + bend.y, g2));
    c = lay(c, row(285., y + bend.y, g2 - .004, 60., .495), near * .6, mix(near, mix(mid, hor, .35), .7) + flash * .12, hor, .03, lite * 1.7);
    c = wires(c, y + bend.y, near * .5);
    vec2 glint = wet.xy - vec2(-.29, .53);
    glint.y += .44 * glint.x;
    glint.x *= .68;
    float rim = smoothstep(.37, .92, length(wet.xy)) * wet.z;
    c *= 1. - .75 * smoothstep(-.31, .48, wet.y) * (.58 * rim + .42 * wet.z);
    c += mix(hor, vec3(1.), .39) * (.013 * wet.z + rim * .31 * (1. - smoothstep(-.82, .17, wet.y))
      + .68 * (1. - smoothstep(.048, .142, length(glint))) * wet.z);
    float veil = ns(vec2(x * .5 + y * .24 + t * 1.3, y * 2.2 + x * .5)).a * ns(vec2(x * .2 + t * .5, y * .4 + .3)).r; return c + mix(hor, vec3(.7), .3) * (veil - .2) * .15;
  }`,
/* somewhere hot */ `
  vec3 scene(float x, float y){
    vec3 ember = vec3(1., .085, .008);
    float X = mod(x - sunX + d * .00067 + 4.7, 10.) - 4.7;
    float vent = .256, above = y - vent, height = max(above, .0);
    float pulse = .86 + .14 * sin(t * 2.1 + sin(t * 3.14));
    vec2 cloudUV = vec2(x * .092 + t * .002, y * .58 - t * .004);
    vec4 weather = ns(cloudUV), ash = ns(cloudUV * 3. + (weather.rg - .5) * .36);
    float smoke = weather.g * .59 + ash.r * .31 + ash.a * .1;
    vec3 sky = mix(hor, vec3(.008, .004, .014), smoothstep(-.17, .355, y));
    vec3 c = mix(sky, mix(top, ember * .24, (1. - smoothstep(.05, .43, y)) * ash.b), smoothstep(.26, .71, smoke) * .88);
    // A hot column that rolls over in the wind, lit from the crater below.
    vec2 flue = vec2(X + height * (.21 + height * 1.8), above);
    vec4 puff = ns(flue * 1.59 + vec2(-.012, -.057) * t);
    vec4 curl = ns(flue * 4.4 + (puff.rg - .5) * .51 + vec2(-.031, -.091) * t);
    float coal = .56 * puff.r + .26 * curl.g + .18 * curl.a;
    float column = abs(flue.x + (puff.g - .5) * (.13 + height * .93));
    float plume = (1. - smoothstep(.0, .066 + height * .71, column + (.51 - coal) * (.11 + .86 * height))) * smoothstep(-.04, .046, above);
    c = mix(c, mix(vec3(.025, .008, .011), ember * 1.6, exp(-height * 12.) * (.4 + .83 * coal)), plume * .94);
    float light = exp(-length(vec2(X * .75, above)) * 11.);
    c += pulse * (ember * light * (.21 + .9 * plume) + lite * .77 * pow(light, 4.));
    // Ejecta trace little parabolas. Spread a speck across a pixel if it would be lost.
    float px = max(.0007, fwidth(y)), radius = .0026 + .48 * px;
    for (float i = 0.; i < 15.; i++) {
      float age = fract(t * .51 + h(vec2(i, 1.))), v = .26 + .24 * h(vec2(i, 2.));
      vec2 p = vec2(X - (h(vec2(i, 3.)) - .5) * .43 * age, above - age * (v - age * .55));
      p.y *= .64;
      c += lite * exp(-dot(p, p) / (radius * radius)) * 3.6 * (.0026 / radius) * (1. - age);
    }

    // Gullies fan out from the rim. Thin, cooling crust intermittently hides
    // the molten channels. Variation travels downhill along each channel.
    float fall = max(.0, -above), width = fall + .036;
    float rockEdge = .012 * (ns(vec2(X * 1.6, .2)).g - .5) + .022 * (ns(vec2(X * 2.36, .19)).a - .5);
    float cone = min(vent, vent + .015 - .62 * abs(X)) + rockEdge;
    vec2 rockUV = vec2(.32 * X / width, fall * 1.67);
    vec4 cliff = ns(rockUV * vec2(1.72, .72)), chip = ns(rockUV * 4.4 + .26 * cliff.rg);
    float stone = .36 * cliff.r + .26 * chip.g + .38 * chip.a;
    vec3 rock = mix(vec3(.005, .003, .006), vec3(.102, .02, .012), stone * stone);
    float meander = X + (chip.g - .5) * .029 + (cliff.r - .5) * width * .28;
    float left = abs(meander + width * 1.18), right = abs(meander - width * 1.295);
    float mainRun = abs(meander - (.32 + .165 * sin(fall * 32.)) * width);
    float channel = min(left, min(right, mainRun));
    float flow = ns(vec2(X * 5.5, y * 3.3 + t * .048)).a * .63 + stone * .37;
    float stream = (1. - smoothstep(.0015, .0035 + .012 * flow + px, channel)) * (.58 + .42 * smoothstep(.4, .7, flow));
    float splits = abs(cliff.r * .46 + chip.g * .32 + chip.a * .22 - .5);
    float branches = (1. - smoothstep(.0, .047, splits)) * smoothstep(.36, .64, flow);
    vec3 yellow = vec3(1.75, .72, .11);
    float molten = (stream + branches * .51 + exp(-channel * 52.) * .25) * (1. - smoothstep(.084, .3, fall + .09 * (cliff.g - .5)));
    float runOut = (1. - smoothstep(.005, .019 + px, mainRun)) * smoothstep(.18, .26, fall);
    rock += ember * molten * 1.52 + yellow * smoothstep(.64, 1.29, molten) * pulse;
    rock += light * ember * (.1 + .45 * stone) + runOut * flow * glow * 1.9;
    c = mix(c, rock, under(y, cone));
    // What else there is along the shore: a tableland with fire pouring off its edge, a stand of needles, a pair of young cones, and an arch the lake shines through.
    float pix = pixel(vec2(x, y));
    if (abs(X - 1.8) < .72) {
      vec2 p = vec2(X - 1.8, y); vec4 r1 = nk(vec2(p.x * .7 + .2, .31), pix), r2 = nk(vec2(p.x * 5.2, .57), pix * 5.2), r3 = nk(vec2(p.x * 8.5, p.y * 1.1 + r1.g * .1), pix * 8.5), r4 = nk(vec2(p.x * 2.1, p.y * 2.9), pix * 2.9); float brim = .172 + .05 * (r1.r - .5) + .016 * (r2.a - .5) - .02 * smoothstep(.0, .3, p.x), side = abs(p.x + .02) - .5 + .42 * p.y + (r2.r - .5) * .09, wall = max(p.y - brim, side);
      float talus = p.y - .078 * (1. - smoothstep(.0, .16, side)) + (r4.r - .5) * .05, low = min(wall, talus), column_ = smoothstep(.38, .62, r3.r * .7 + r3.a * .3), depth = brim - p.y; vec3 basalt = mix(near * .8, mid * 1.9, column_ * (.35 + .75 * r4.a)) + ember * .085 * (.4 + column_) * exp(-max(p.y, 0.) * 13.) + glow * .16 * smoothstep(.014, .0, abs(depth - .004)) * step(side, 0.);
      float pour = 0., hot = 0.; for (float i = 0.; i < 3.; i++) { float at_ = i < .5 ? -.27 : i < 1.5 ? .045 : .235, w_ = i < .5 ? .009 : i < 1.5 ? .017 : .006, off_ = p.x - at_ - (r4.g - .5) * .02 * smoothstep(.0, .1, depth), spread = w_ * (1. + 3.4 * max(depth, 0.)); pour += within(abs(off_) - spread, pix + .0015) * (.75 + .25 * step(1.5, i)); hot += exp(-abs(off_) * 26.) * (.5 + 20. * w_); }
      float streaky = nk(vec2(p.x * 7.6, p.y * .55 + t * .11), pix * 7.6).r * .6 + nk(vec2(p.x * 15., p.y * 1.2 + t * .23), pix * 15.).a * .4; basalt += (ember * .62 + glow * .1) * hot * hot * (.35 + column_ * .9) * exp(-max(-depth, 0.) * 90.); basalt = mix(basalt, mix(ember * 1.5, yellow * 1.75, smoothstep(.36, .62, streaky + .1 * exp(-depth * 30.))), clamp(pour, 0., 1.) * step(-.004, depth) * (.82 + .18 * streaky));
      c += ember * hot * .16 * exp(-abs(p.y - .05) * 9.); c = mix(c, basalt, within(low, pix)); c += (ember * .5 + lite * .16) * hot * hot * exp(-max(p.y - .012, 0.) * 34.) * .6;
      float steam = nk(p * vec2(1.6, 2.6) + vec2(-.02, -.06) * t, pix * 2.6).r * .6 + nk(p * 5.4 + vec2(-.04, -.15) * t, pix * 5.4).a * .4; c = mix(c, mix(vec3(.06, .02, .02), ember * .95 + glow * .12, exp(-max(p.y, 0.) * 14.)), .62 * smoothstep(.34, .72, steam * (.35 + .8 * hot)) * exp(-max(p.y - .02, 0.) * 11.) * smoothstep(-.03, .02, p.y));
    } else if (abs(X - 3.7) < .56) {
      vec2 p = vec2(X - 3.7, y); vec4 r2 = nk(vec2(p.x * 4.2 + .1, p.y * 3.4), pix * 4.2), r3 = nk(vec2(p.x * 11., p.y * 2.3), pix * 11.); float stone_ = 1e3, turn = 0., facet = 0.; for (float i = 0.; i < 6.; i++) { float at_ = (i - 2.5) * .155 + .05 * sin(i * 5.1), tall = .1 + .165 * sq(sin(i * 2.17 + .75)), lean = .05 * sin(i * 3.3), q = p.x - at_ - lean * p.y, w_ = .034 + .012 * sin(i * 4.) + .06 * exp(-max(p.y, 0.) * 22.) - .05 * p.y, which = floor(q / .0128 + .5), piece = h(vec2(which, i)), e_ = max(p.y - tall + .021 * abs(which) + .032 * piece, abs(which) * .0128 + .0064 - w_ - .018 * piece); if (e_ < stone_) { stone_ = e_; turn = q / max(w_, .01); facet = fract(q / .0128 + .5) * .5 + .6 * piece; } }
      vec3 basalt = mix(near * .7, mid * 2., clamp(facet * .75 - turn * .3 + (r2.g - .5) * .5, 0., 1.)) + ember * (.2 * exp(-max(p.y, 0.) * 13.) * (.4 + facet) + .13 * smoothstep(.2, 1., -turn) * (.4 + r3.a)); basalt *= .8 + .2 * step(.1, fract(p.y * 21. + facet * 3.)); c = mix(c, basalt, within(stone_, pix));
    } else if (abs(X + 1.8) < .62) {
      for (float i = 0.; i < 2.; i++) {
        vec2 p = vec2(X + 1.8 + (i < .5 ? .19 : -.2), y); float top_ = i < .5 ? .158 : .096, mouth = i < .5 ? .026 : .02, down = top_ - p.y; vec4 r2 = nk(vec2(p.x * 3.4 + i, p.y * 3.), pix * 3.4), r3 = nk(vec2(p.x / (max(down, 0.) + .09) * .5 + i * .4, down * 1.3), pix * 6.); float skirt = abs(p.x) - mouth - 1.02 * down - .9 * down * down + (r2.a - .5) * .024, body = max(skirt, -down - .006 * cos(p.x / mouth * 1.6));
        vec2 v_ = vec2(p.x - .25 * max(-down, 0.) - 1.4 * sq(max(-down, 0.)), -down); float puffs = nk(v_ * vec2(2.7, 1.7) + vec2(-.01, -.06) * t + i * .4, pix * 2.7).r * .62 + nk(v_ * 7. + vec2(-.03, -.17) * t, pix * 7.).a * .38, reach_ = .015 + .3 * max(v_.y, 0.); c = mix(c, mix(vec3(.035, .012, .014), ember * 1.35, exp(-max(v_.y, 0.) * 19.) * (.45 + .7 * puffs)), .85 * (1. - smoothstep(.2, 1., abs(v_.x) / reach_ + (.55 - puffs) * 1.5)) * smoothstep(-.012, .012, v_.y) * (1. - smoothstep(.13, .34, v_.y)));
        c += (ember * .5 + lite * .1) * exp(-length(vec2(p.x, -down) * vec2(1., 1.25)) * 24.) * pulse; vec3 cinder = mix(near * .7, mid * 1.75, smoothstep(.35, .68, r3.r * .55 + r2.g * .45 - p.x * 1.2)); float vein_ = (1. - smoothstep(.0, .05, abs(r3.g - .5 + .2 * p.x))) * exp(-max(down, 0.) * 17.); cinder += ember * (vein_ * 1.5 + .12 * exp(-max(p.y, 0.) * 20.)) + yellow * 1.2 * exp(-max(down, 0.) * 95.) * smoothstep(mouth * 1.25, .0, abs(p.x)); c = mix(c, cinder, within(body, pix));
      }
    } else if (abs(X + 3.62) < .6) {
      vec2 p = vec2(X + 3.62, y); vec4 r1 = nk(vec2(p.x * .8 + .15, p.y * 1.3 + .2), pix * 1.3), r2 = nk(vec2(p.x * 3.7, p.y * 4.4), pix * 4.4), r3 = nk(vec2(p.x * 9., p.y * 6.), pix * 9.); float rough = (r1.r - .5) * .05 + (r2.a - .5) * .026; vec2 o = (p - vec2(.02, -.05)) / vec2(.235, .235), k_ = (p - vec2(-.02, -.05)) / vec2(.4, .32); float outer = (length(vec2(k_.x + .16 * k_.y, k_.y)) - 1.) * .27 + rough, hole = (1. - length(o)) * .21 + rough * .8, arch = max(outer, hole), stump = max(p.y - .118 + .5 * abs(p.x - .47) + rough, abs(p.x - .47) - .06 + .1 * p.y + rough);
      float strata_ = nk(vec2(.4, p.y * 1.9 + r1.g * .14 + p.x * .1), pix * 1.9).a, under_ = exp(-max(-hole, 0.) * 30.) * step(length(o), 1.6); vec3 stone = mix(near * .8, mid * 1.95, smoothstep(.35, .66, strata_ * .5 + r3.r * .25 + r2.g * .25)) + ember * (.2 * under_ * (.4 + r3.a) + .1 * exp(-max(p.y, 0.) * 18.)) + glow * .1 * under_ * r2.b; c += ember * .1 * exp(-length(o) * 2.2); c = mix(c, stone, within(min(arch, stump), pix));
    }

    // A basalt shelf catches fire from below. Narrow gullies interrupt its rim.
    float b2 = x + d * .00187;
    vec4 ledge = ns(vec2(b2 * .71, .53)), blocks = ns(vec2(b2 * 2.4, .19));
    float foot = -.052 + .029 * (ledge.g - .33) + .034 * blocks.r + .017 * ledge.a;
    float f2 = -.023 + .114 * pow(ledge.b, 1.6) + .029 * blocks.a;
    vec4 crustRock = ns(vec2(b2 * 1.7 + y, y * 3.1));
    float facets = smoothstep(.42, .57, crustRock.a * .59 + crustRock.r * .41);
    vec3 shelf = mix(near, mid * 1.65, facets * (.53 + .47 * ledge.b));
    shelf += ember * (.045 + .39 * facets * blocks.g) * exp(-max(y - foot, 0.) * 43.);
    float rill = abs(.42 * blocks.g + .24 * crustRock.r + .34 * crustRock.a - .52);
    shelf += glow * (1. - smoothstep(.0, .046, rill)) * smoothstep(.43, .68, ledge.g) * exp(-max(y - foot, .0) * 41.);
    c = mix(c, shelf, under(y, f2));

    // Cooling, wrinkled plates carried out from the shore. The hottest lobes
    // spill over their edges and close again as they blacken.
    float s = 1. / max(.131 - y, .096);
    vec2 W = vec2(x * (5.57 + 1.72 * y) + d * .022, s * 1.08 - t * .052);
    vec4 wa = ns(W * .061 + .3), wb = ns(W * .23 + wa.rg * .25);
    vec2 P = W * vec2(1.46, 1.14) + (wa.rg - .5) * 1.73 + (wb.ga - .5) * .43;
    vec2 id = floor(P), fr = P - id;
    float d1 = 9., d2 = 9.;
    vec2 who = id;
    for (float j = -1.; j < 2.; j++) for (float i = -1.; i < 2.; i++) {
      vec2 q = vec2(i, j), o = q + .5 + (vec2(h(id + q), h(id + q + 17.3)) - .5) * .85 - fr;
      float m = dot(o, o);
      if (m < d1) { d2 = d1; d1 = m; who = id + q; }
      else d2 = min(d2, m);
    }
    float gap = sqrt(d2) - sqrt(d1), cool = h(who + 4.);
    vec4 flare = ns(W * .106 + .02 * t);
    float breakUp = .54 * flare.r + .32 * wb.g + .14 * wb.a;
    float wide = smoothstep(.46, .77, breakUp);
    float thin = .013 + .195 * wide * wide + .026 * wb.g;
    float blur = .59 * fwidth(gap) + .018 + .055 * pace;
    float heat = (1. - smoothstep(thin - blur, thin + blur, gap)) * mix(1., thin / max(thin, blur), .64);
    float fireLight = exp(-gap * 5.7) * (.38 + .77 * breakUp);
    float pool = smoothstep(.63, .79, breakUp + .041 * sin(t * 1.17 + wb.b * 4.));
    heat = max(heat, pool);
    float scale = ns(W * .357 + wa.gg * .25).b;
    vec3 crust = mix(near * 1.7, vec3(.049, .02, .026), scale * (.33 + .67 * cool));
    crust += vec3(.085, .046, .054) * smoothstep(.55, .9, wb.a) * cool + ember * fireLight * .31;
    vec3 openFlow = mix(ember * 1.8, yellow * 2., smoothstep(.48, .84, breakUp) * (.69 + .31 * pulse));
    vec3 lava = mix(crust, openFlow, heat * (.26 + .74 * smoothstep(.28, .55, breakUp)));
    float border = y - foot - .012 * (wb.r - .5);
    lava = mix(lava, hor * .31 + glow * .1, .51 * smoothstep(-.127, .01, y));
    c = mix(c, lava, under(border, 0.));
    c += (ember + yellow * .34) * exp(-abs(border) * 169.) * (.13 + .87 * smoothstep(.35, .77, blocks.g));
    float shoal = b2 + d * .00136;
    vec4 spurs = ns(vec2(shoal * 1.05, .72)), chunks = ns(vec2(shoal * 4.3, y * 5.6));
    float bed = -.041 + .026 * (spurs.g - .33) - .03 * spurs.r + .008 * chunks.a;
    float tooth = .108 * (spurs.a - .61) + .029 * (chunks.a - .48);
    float outcrop = under(bed, y) * under(y, bed + tooth);
    float split = smoothstep(.42, .56, chunks.g * .64 + .36 * chunks.b);
    vec3 slag = mix(near, mid * 1.7, split) + ember * exp(-abs(y - bed) * 97.) * (.16 + .21 * chunks.a);
    c = mix(c, slag, outcrop);
    c += glow * exp(-abs(y - bed) * 270.) * .78 * smoothstep(.0, .026, tooth);
    float G = at(418.), g2 = -.282 + .192 * ns(vec2(G * .0012, .77)).g, jag = ns(vec2(G * .011, .31)).b * .016 + ns(vec2(G * .034, .67)).a * .012 + ns(vec2(G * .1, .2)).a * .005 - .014, edge = g2 + jag, dn = edge - y;
    vec4 crag = row(418., y, g2 - .018, 0., .86); crag *= smoothstep(.2, .8, crag.a) / max(crag.a, .004); c = lay(c, crag, near * .55, mix(mid * 1.6, glow, .3), hor, .05, mix(glow, lite, .3) * 1.3);
    vec4 cl = ns(vec2(G * .012, y * 5.)), cm = ns(vec2(G * .036, y * 15.)); float lump = cl.b * .6 + cm.a * .4, vein = (1. - smoothstep(.0, .035, abs(ns(vec2(G * .009 + cm.r * .05, y * 3.4 + cl.g * .1)).r - .5))) * smoothstep(.42, .7, ns(vec2(G * .003, .5)).g);
    vec3 bank = mix(near * .8, mid * 1.5, lump * lump) + glow * (.5 * exp(-max(dn, 0.) * 70.) * (.35 + lump) + .1 * smoothstep(.5, .9, lump) * exp(-max(dn, 0.) * 14.)) + mix(glow, lite, .5) * vein * (.5 + .4 * sin(t * 1.3 + G * .05)) * smoothstep(.0, .02, dn); c = mix(c, bank, under(y, edge));
    crag = row(126., y, -.34, 320., .207); crag *= smoothstep(.2, .8, crag.a) / max(crag.a, .004); c = lay(c, crag, near * .35, near * 1.4 + glow * .12, hor, 0., glow * .8);
    for (float i = 0.; i < 3.; i++) { vec2 p = vec2(x * (4. + i * 2.6) + d * .018 * (i + 1.) + sin(t * .9 + y * 11. + i) * .22, y * (5. + i * 2.) - t * (.42 + i * .2)), id = floor(p), f = p - id - .5 - (vec2(h(id + 2.), h(id + 6.)) - .5) * .6; c += lite * step(.8, h(id + i * 9.)) * exp(-dot(f * vec2(.74, 1.), f) * 540.) * 1.35 * (.5 + .5 * sin(t * 6. + h(id) * 40.)); } // embers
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
    // And in the windows after that: a galaxy, a moon with the sun low on it, a station nobody has got off at, a comet, and somewhere light doesn't come back from.
    float pix = pixel(vec2(x, y));
    if (abs(X - 1.82) < .52) {
      vec2 g = vec2(X - 1.82, y - .13), f = vec2(g.x * .87 + g.y * .5, (g.y * .87 - g.x * .5) * 2.15); float m = length(f) + 1e-4, turn = atan(f.y, f.x), wind = turn * 2. + 8.4 * log(m * 7. + .24) - t * .035; vec4 grain = nk(f * .9 + .2, pix * 1.9), fine = nk(f * 5.2 + .6, pix * 11.);
      float arms = pow(.5 + .5 * cos(wind + (grain.r - .5) * 2.6), 2.2), lanes = smoothstep(.62, .95, .5 + .5 * cos(wind - 1.15 + (grain.g - .5) * 2.)), fade = exp(-m * 9.5) * smoothstep(.5, .3, m), bulge = exp(-sq(length(vec2(g.x * .92 + g.y * .4, (g.y * .92 - g.x * .4) * 1.5)) / .042));
      c += (mix(mix(mid, vec3(.55, .72, 1.), .6), vec3(1., .78, .52), exp(-m * 20.)) * fade * (.24 + 1.9 * arms * (.55 + .9 * fine.a)) * (1. - .72 * lanes * smoothstep(.02, .07, m)) + mix(near, vec3(1., .5, .7), .4) * fade * arms * smoothstep(.66, .8, fine.r) * 1.5) + vec3(1., .86, .62) * (bulge * 1.15 + .22 * exp(-m * 26.));
    } else if (abs(X - 3.62) < .3) {
      vec2 g = vec2(X - 3.62, y - .155) / .172; float m = dot(g, g); if (m < 1.06) {
        float z = sqrt(max(1. - m, 0.)); vec2 o = asin(clamp(g, -1., 1.)) * .19 + vec2(d * .00002 + .37, .22); float k = pix / .172 * .19, e = .0011; vec2 bump = vec2(0.); float tone = .5 * nk(o * .9, k * .9).r + .3 * nk(o * 3.1, k * 3.1).g + .2 * nk(o * 9., k * 9.).a;
        for (float i = 0.; i < 3.; i++) { float n = 9. * pow(2.15, i); vec2 q = o * n + i * 3.7, id = floor(q), w_ = q - id - .5 - (vec2(h(id + 1.3), h(id + 8.1)) - .5) * .42; float big = .12 + .2 * h(id + 4.4), v = length(w_) / big, on = step(.42 - .1 * i, h(id + 6.2)) * smoothstep(1., .25, k * n / big * 2.); bump += on * w_ / max(length(w_), .001) * (smoothstep(.35, .85, v) * smoothstep(1.02, .9, v) * 1.35 - smoothstep(.92, 1.02, v) * smoothstep(1.45, 1.05, v) * .8); tone += on * (.09 * smoothstep(1.4, 1., v) * smoothstep(.9, 1.05, v) - .07 * smoothstep(.9, .6, v)); }
        vec3 n3 = normalize(vec3(g - bump * .34, z + .03)); float li = max(dot(n3, normalize(vec3(-.86, .3, .28))), 0.) * smoothstep(-.1, .14, dot(vec3(g, z), normalize(vec3(-.86, .3, .28)))); vec3 dust = mix(vec3(.33, .3, .34), vec3(.86, .82, .78), smoothstep(.3, .66, tone)); c = mix(c, dust * li * 1.25 + dust * mix(far, glow, .4) * (.035 + .16 * pow(1. - z, 3.)), smoothstep(1. + pix * 12., 1. - pix * 6., sqrt(m))); }
    } else if (abs(X + 1.76) < .4) {
      float lean = .07 * sin(t * .21) - .05; vec2 g = vec2(X + 1.76, y - .115 - .012 * sin(t * .33)); g = vec2(g.x * cos(lean) + g.y * sin(lean), g.y * cos(lean) - g.x * sin(lean)); vec2 q = g / vec2(.72, .36) + .5; if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 stop = textureGrad(S, q, vec2(pix / .72, 0.), vec2(0., pix / .36)); c = mix(c, stop.rgb / max(stop.a, .004), stop.a); }
      vec2 bulb = g - vec2(.176, .079); c += vec3(1., .74, .4) * (exp(-dot(bulb, bulb) * 14000.) * 1.7 + .34 * exp(-length(bulb) * 24.) + .09 * exp(-length(bulb) * 7.) * smoothstep(.4, .25, abs(X + 1.76)));
    } else if (abs(X - 7.25) < .72) {
      vec2 g = vec2(X - 6.86, y - .2), a = vec2(dot(g, vec2(.945, .327)), dot(g, vec2(-.327, .945))); float m = max(a.x, 0.), wisp = nk(vec2(a.x * .35 - t * .035, a.y * 2.6), pix * 2.6).r * .6 + nk(vec2(a.x * 1.1 - t * .11, a.y * 8.), pix * 8.).a * .4, fade = smoothstep(.98, .1, m);
      c += mix(vec3(.45, .74, 1.), vec3(1.), .25) * exp(-sq(a.y / (.0055 + m * .024))) * fade * fade * smoothstep(-.004, .01, a.x) * (.35 + .9 * wisp) * .95; float bend = a.y + .3 * m * m; c += vec3(1., .82, .6) * exp(-sq(bend / (.009 + m * .1))) * fade * fade * smoothstep(-.004, .02, a.x) * (.2 + wisp) * .52;
      c += vec3(.86, .95, 1.) * (exp(-dot(g, g) * 9000.) * 2.6 + .5 * exp(-length(g) * 46.) + .1 * exp(-length(g) * 13.));
    } else if (abs(X - 9.1) < .56) {
      vec2 g = vec2(X - 9.1, y - .14), a = vec2(g.x * .97 - g.y * .24, g.y * .97 + g.x * .24) / .082; float m = length(a), over = length(a * vec2(1., 5.2)), round_ = nk(vec2(over * .09, atan(a.y * 5.2, a.x) * .16 - t * .03), .004).r, swirl = nk(vec2(m * .12, atan(a.y, a.x) * .16 - t * .024), .004).g, beam = 1. - .5 * clamp(a.x / 2.8, -1., 1.);
      vec3 hot = mix(vec3(1.7, .62, .16), vec3(2., 1.7, 1.3), smoothstep(2.4, 1.2, over)), hot2 = mix(vec3(1.6, .6, .2), vec3(1.9, 1.5, 1.1), smoothstep(1.6, 1.12, m)); float halo_ = smoothstep(1.02, 1.12, m) * smoothstep(1.72, 1.14, m), disc = smoothstep(1.25, 1.4, over) * smoothstep(3.6, 1.5, over), nearer = step(a.y, 0.);
      c *= .25 + .75 * smoothstep(1.1, 3.2, m); c += vec3(1., .5, .2) * .13 * exp(-max(m - 1., 0.) * .9) * beam; c = mix(c, vec3(0.), smoothstep(1.06, 1.0, m)); c += hot2 * halo_ * (.35 + .75 * swirl) * beam * .8; c += vec3(2., 1.7, 1.4) * exp(-sq((m - 1.07) / .035)) * .7 * beam; float show = disc * mix(smoothstep(1.02, 1.12, m), 1., nearer); c = mix(c, hot * (.4 + .85 * round_) * beam, show * .92);
    }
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
    vec2 v = (w.xy - cameraPosition.xy) / C;
    vec2 b = abs(l) - vec2(.57, .22);
    float edge = .13 - length(max(b, 0.)) - min(0., max(b.x, b.y));
    float id = floor((w.x - l.x) * 7.3 + .5);
    vec2 reflected = w.xy + v * 2.4 + .018 * sign(l) * exp(-max(edge, .0) * 42.);
    float rail = reflected.y - 2.715 + .007 * cos(reflected.x * 2.8);
    float lamp = (.034 * (1. - smoothstep(.009, .026, abs(rail))) + .016 * exp(-sq(rail * 17.)))
      * smoothstep(.0, .045, abs(fract(reflected.x * .48) - .5));
    // Faint displaced second image from the back of the glass.
    lamp += .009 * (1. - smoothstep(.004, .015, abs(rail + .037)));
    float streak = l.x + l.y * .55 + (h(vec2(id, 4.)) - .5) * .79 + v.x * .52;
    float sheen = .017 * smoothstep(.14, .76, h(vec2(id, 9.))) * ((1. - smoothstep(.0, .07, abs(streak - .1) - .085)) + .54 * (1. - smoothstep(.0, .042, abs(streak + .24) - .03)));
    c += vec3(1., .9, .73) * (lamp + sheen) + vec3(.007, .008, .013) * (1. + min(3., dot(v, v)));
    c *= .67 + .33 * smoothstep(.0, .048, edge);
    gl_FragColor = vec4(max(c, 0.), 1.);
  }`;

const u = (value) => ({ value }), TINTS = ['top', 'band', 'hor', 'far', 'mid', 'near', 'lite', 'glow'], panes = new Map();
/** The view from a carriage. One material for each place, kept, and dressed again for each carriage that goes there. `wide` is where the camera usually is. */
export function outside(place, win, sunX, extra = {}) {
  const k = place.kind; let m = panes.get(k);
  if (!m) {
    m = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 w; varying vec2 l; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; l = position.xy; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: COMMON + SCENE[k] + GLASS,
      uniforms: { t: u(0), d: u(0), y0: u(0), yh: u(1), flash: u(0), hue: u(0), pace: u(0), sunX: u(0), N: u(noiseMap()), S: u(null), M: u(null), inv: u(new THREE.Vector2(1, 1)), ...Object.fromEntries(TINTS.map((q) => [q, u(new THREE.Color())])) } });
    if (k === 2) m.uniforms.wheelX = u(0);
    m.userData.shared = true; panes.set(k, m);
  }
  const q = m.uniforms; for (const i of TINTS) q[i].value.set(place[i]); q.y0.value = win.y - win.h / 2; q.yh.value = win.h; q.sunX.value = sunX; q.flash.value = 0; q.hue.value = extra.hue ?? 0;
  if (k <= 1) q.M.value = massif();
  if (k === 5) q.S.value = lastStop();
  if (PLACES[k]) { const s = silhouettes(PLACES[k]); q.S.value = s; q.inv.value.set(1 / s.userData.metres, 1 / s.userData.tall); }
  if (k === 2) { q.M.value = wheelLights(); q.wheelX.value = q.S.value.userData.wheelX * q.inv.value.x; }
  return m;
}

// The view from the station: north over the Mediterranean from about a fifth of the Earth's radius up, with the sun going down on the right.
const ORBIT = /* glsl */`
  uniform vec4 box; // the window: middle x and y, width of one pane, and where the panes start
  uniform sampler2D G, Q; // the map: see atlas.js
  const float UP = .2; vec3 sun;
  // How much cloud there is over somewhere. The map has where the weather is and which way it's being wound. What it's like close to is put in here: banks that are solid in the middle and combed out at the edges, and
  // between them, over open sea, streets of small fair-weather puffs. Each size of swirl pushes the next one about, which is what keeps it from looking like smoke.
  float cloud(vec2 q, vec2 f){
    vec4 n = ns(f * .061 + .3), m = ns(f * .17 + (n.rg - .5) * .42), z = ns(f * .53 + (m.gr - .5) * .5);
    float b = texture2D(G, q + (m.rg - .5) * vec2(.021, .05) + (z.rg - .5) * vec2(.005, .012)).a;
    float bank = b * 1.05 + (m.r - .5) * .62 + (z.g - .5) * .42 + (z.a - .5) * .15;
    float puffs = smoothstep(.49, .64, n.g * .5 + m.g * .5) * smoothstep(.55, .78, z.a * .72 + z.r * .28);
    return max(smoothstep(.27, .8, bank), puffs * .66);
  }
  vec3 scene(vec2 v, float D){
    float roll = -.075; v = vec2(v.x * cos(roll) - v.y * sin(roll), v.x * sin(roll) + v.y * cos(roll)); const float K = 2.1; vec3 dir = normalize(vec3(v * K, -D)); float dip = acos(1. / (1. + UP)) + .1 * K / D; vec3 up = vec3(0., cos(dip), sin(dip)), north = vec3(0., sin(dip), -cos(dip));
    vec3 c = vec3(.0035, .005, .012); float b = -dot(dir, up) * (1. + UP), cc = (1. + UP) * (1. + UP) - 1., disc = b * b - cc, over = sqrt(max((1. + UP) * (1. + UP) - b * b, 0.)) - 1.; vec3 T = normalize(dir * b + up * (1. + UP)); float dayT = dot(T, sun), day = smoothstep(-.17, .2, dayT);
    // stars, and the Milky Way standing on the horizon
    vec4 a = ns(v * .16 + .2), e = ns(v * .62 + (a.rg - .5) * .2); float lane = exp(-sq((v.x * .8 - v.y * 1.1 - 1.75 + (a.g - .5) * 1.1) * 1.05)); c += vec3(.02, .02, .033) * (.3 + e.r) * lane * (1. - .5 * smoothstep(.3, .8, e.b * .6 + a.r * .4)); c += (stars(v, 15., .12) * .8 + stars(v + 31., 33., .04 + .26 * lane) * .34) * (1. - .7 * day);
    // what's left of the air above the edge: white, then blue, then gone. Where the sun has just set it's orange underneath
    float o = max(over, 0.), low = 1. - smoothstep(-.1, .28, dayT);
    vec3 air = vec3(.65, .9, 1.38) * exp(-o / .00194) + vec3(.04, .21, .95) * exp(-o / .0057) * .83;
    vec3 dusk = vec3(1., .21, .035) * exp(-o / .00175) * 2.12
      + vec3(.95, .62, .57) * exp(-sq((o - .0028) / .00124)) * .58
      + vec3(.025, .125, .53) * exp(-o / .0076);
    c += mix(air, dusk, low) * smoothstep(-.155, .13, dayT) + vec3(.04, .12, .06) * exp(-sq((o - .0085) / .0016)) * (1. - day) * .49;
    if (disc > -.03) {
      // Where on the map this is. The land is drawn out half as long again towards the edge, because looking along it takes that away again. The station sways east and west over it, too slowly to notice.
      vec3 P = dir * (b - sqrt(max(disc, 0.))) + up * (1. + UP); float lon = atan(P.x, dot(P, up)) * 57.3, lat = asin(clamp(dot(P, north), -1., 1.)) * 57.3, mu = max(-dot(P, dir), .001), lit = dot(P, sun);
      vec2 geo = vec2(12. + 7. * sin(t * .004) + lon * 1.3, 36.5 + (lat - 17.6) / 1.55);
      vec2 q = (geo - vec2(-20., 33.)) / vec2(64., 24.), f = geo * vec2(.76, 1.);
      vec4 B = ns(f * .07 + .2), F = ns(f * .46 + .6), Z = ns(f * 1.7);
      // Roughen the inlets at sub-atlas scale, keeping their footprint when seen edge-on.
      vec2 inlet = (.18 * (F.rg - .5) + .063 * (Z.ga - .5)) / vec2(48.6, 24.);
      vec2 edge = textureGrad(Q, q + inlet, dFdx(q), dFdy(q)).rg;
      float inland = edge.r + (Z.a - .5) * .39, w0 = clamp(fwidth(inland) * .69, .02, .36);
      float shore = smoothstep(.5 - w0, .5 + w0, inland);
      vec3 sea = mix(vec3(.002, .012, .046), vec3(.008, .041, .099), smoothstep(.25, .75, B.r + (F.g - .5) * .3));
      sea = mix(sea, vec3(.016, .155, .164), smoothstep(.15, .5, inland) * (.04 + .61 * smoothstep(.48, .77, F.b * .5 + B.g * .5)));
      vec3 g = texture2D(G, q).rgb;
      // Valleys and ridges, lit from the side the sun's on. The lower it is, the more they show.
      vec2 toSun = normalize(vec2(sun.x, dot(sun, north))), hop = toSun * .19;
      float hilly = smoothstep(.36, .62, F.g * .5 + B.r * .5), rise = (F.b - ns(f * .46 + .6 + toSun * .014).b) * .62 + (Z.b - ns(f * 1.7 + toSun * .016).b) * .38;
      g = g * g * (.8 + .4 * F.r) * (1. + clamp(rise * (1.3 + 1.5 * hilly) * (1. + .8 * smoothstep(.6, .1, lit)), -.55, .8));
      g = mix(sea, g, shore); float k = cloud(q, f), k2 = cloud(q + hop / vec2(48.6, 24.), f + hop), shade = cloud(q + hop * 1.7 / vec2(48.6, 24.), f + hop * 1.7);
      float warm = 1. - smoothstep(.0, .34, lit);
      vec3 sunlight = mix(vec3(1.9, 1.86, 1.78), vec3(1.75, .74, .28), warm) * smoothstep(-.03, .3, lit);
      // Sky reflected in the sea at a glancing angle, streaked where the wind changes.
      vec3 ray = reflect(dir, P);
      float shine = max(dot(ray, normalize(vec3(-.395, .479, -.82))), .0);
      // Wherever the wind drops the water goes slick, in long bands that the currents wind into eddies.
      vec4 eddy = ns(f * .11 + (B.rg - .5) * .3 + (F.gr - .5) * .05);
      float wind = .5 * eddy.b + .3 * F.r + .2 * eddy.r;
      float broad = pow(shine, 19.) * .3, streak = pow(shine, 90.) * smoothstep(.2, .74, wind);
      g += (1. - shore) * vec3(.8, .94, 1.) * (broad * (.24 + .61 * wind) + .58 * streak);
      vec3 day_ = g * sunlight * (1. - .72 * shade * (1. - k));
      vec3 billow = sunlight * (.37 + .33 * k + clamp((k - k2) * .95, -.27, .36)) * mix(vec3(.86, .95, 1.12), vec3(1.), k);
      day_ = mix(day_, billow, k * (.5 + .48 * k));
      // and the other side of it, where people have left the lights on
      float town = edge.g * (.55 + .9 * Z.g); vec3 night = mix(vec3(1., .5, .16), vec3(1., .84, .56), smoothstep(.2, .95, town)) * (town * 1.15 + pow(town, 3.) * 4.4) * (1. - k * .85) + vec3(.0035, .0065, .015) * (1. + 1.4 * shore) + vec3(.014, .019, .032) * k;
      vec3 ground = day_ + night * 1.5 * smoothstep(.2, -.04, lit); float haze = 1. - exp(-.053 / (mu + .02)); vec3 veil = mix(mix(vec3(.14, .36, .95), vec3(.52, .78, 1.), smoothstep(.45, .95, haze)), vec3(.95, .4, .16), warm * .75) * smoothstep(-.1, .28, lit); ground = mix(ground, veil, haze * (.86 - .2 * warm) * smoothstep(-.16, .1, lit)) + vec3(.02, .05, .035) * haze * haze * smoothstep(.0, -.2, lit); c = mix(c, ground, smoothstep(0., .0022, disc));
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
