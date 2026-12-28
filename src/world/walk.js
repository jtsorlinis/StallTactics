import { clamp, lerp, smooth } from '../core/tween.js';

const { abs, atan2, cos, exp, floor, hypot, min, max, PI, round, sin } = Math;
const angle = (a) => atan2(sin(a), cos(a));

// Distances run along the original route. Round the inside of each corner
// with a short quadratic arc, staying clear of the wall and the door jamb.
function route(origin, points, size, speed) {
  const segments = [];
  let a = origin, length = 0;
  for (const b of points) {
    const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz);
    if (d < 1e-6) continue;
    const prev = segments.at(-1), radius = prev ? min(0.48 * size, d * 0.45, prev.length * 0.45) : 0;
    // A runner starts turning his shoulders before his feet reach the
    // corner. Keep his track tight, but allow time to face the new direction.
    const turn = max(radius, speed * 0.113), lead = prev ? min(prev.length * 0.5, turn) : 0;
    segments.push({ start: length, length: d, x: a.x, z: a.z, dx: dx / d, dz: dz / d,
      yaw: atan2(dx, dz), radius, lead, follow: min(d * 0.5, turn) });
    length += d;
    a = b;
  }
  function at(distance) {
    if (!segments.length) return { x: origin.x, z: origin.z, yaw: origin.yaw };
    let line = segments[0];
    for (let i = 1; i < segments.length; i++) {
      const next = segments[i], offset = distance - next.start, r = next.radius;
      if (offset < -next.lead) break;
      if (offset < next.follow) {
        const u = clamp((offset + r) / (2 * r));
        const a = -r * (1 - u) ** 2 + min(0, offset + r), b = r * u * u + max(0, offset - r);
        return {
          x: next.x + a * line.dx + b * next.dx,
          z: next.z + a * line.dz + b * next.dz,
          yaw: line.yaw + angle(next.yaw - line.yaw) * smooth(-next.lead, next.follow, offset),
        };
      }
      line = next;
    }
    const d = distance - line.start;
    return { x: line.x + line.dx * d, z: line.z + line.dz * d, yaw: line.yaw };
  }
  return { length, at };
}

// A footprint is the point under the ankle with the sole flat. Lock that
// point and heading to the floor until toe-off, even through a corner.
function localFoot(root, point, size, side, width, lift, pitch, arc, urgent) {
  const dx = (point.x - root.x) / size, dz = (point.z - root.z) / size;
  const c = cos(root.yaw), s = sin(root.yaw), turn = angle(point.yaw - root.yaw);
  return {
    x: dx * c - dz * s + side * (width * cos(turn) + arc),
    z: dx * s + dz * c - side * width * sin(turn),
    y: lift, p: pitch, r: turn + side * 0.09,
    k: turn * 0.48 + side * (urgent ? -0.13 : 0.065),
  };
}

// A half turn takes several small steps. The outside foot catches up
// while the inside foot bears the weight, then they trade places.
const pivotSteps = delta => abs(delta) < 1.62 ? 2 : abs(delta) < 2.28 ? 3 : 4;
const turnTime = delta => 0.102 * abs(delta) + 0.098 * smooth(0, 0.72, abs(delta));
function pivot(point, from, delta, t, size) {
  const count = pivotSteps(delta), beat = clamp(t) * count;
  const root = { ...point, yaw: from + delta * smooth(0, 1, t) };
  // Each foot starts square and finishes facing the same direction.
  const heading = i => i < 0 ? 0 : i >= count - 2 ? 1 : smooth(0, count, i + 1.5);
  const feet = [-1, 1].map((side) => {
    const first = side * delta > 0 ? 0 : 1;
    const i = first + 2 * floor((beat - first) / 2);
    const q = smooth(0, 1, beat - i), up = sin(PI * q) * smooth(0, 1.55, abs(delta));
    const yaw = from + delta * lerp(heading(i - 2), heading(i), q);
    return localFoot(root, { ...point, yaw }, size, side, 0.105, 0.032 * up, 0.115 * up, 0.017 * up, false);
  });
  return { root, feet, weight: 0, lead: angle(from + delta - root.yaw), dip: sin(PI * clamp(t)) * smooth(0, 1.25, abs(delta)) };
}

export class Walk {
  constructor(root, points, speed, endYaw, size, urgent) {
    const start = { x: root.position.x, z: root.position.z, yaw: root.rotation.y };
    this.route = route(start, points, size, speed);
    this.size = size;
    this.urgent = urgent;
    const v = speed / size;
    this.run = smooth(1.85, 3.65, v);
    // Longer strides at speed, with less of each stride spent on the ground.
    const stride = clamp(0.49 + 0.106 * v + 0.075 * max(0, v - 3), 0.44, 1.65);
    const distance = this.route.length / size;
    this.last = this.route.at(this.route.length);
    this.endTurn = angle((endYaw ?? this.last.yaw) - this.last.yaw);
    // Someone running flat out can't stop dead. He plants a heel short of the
    // mark, sits back on it and slides the rest of the way.
    this.skid = urgent && abs(this.endTurn) < 0.5 ? 0.27 * smooth(0.45, 0.9, this.run) * smooth(0.8, 1.6, distance) : 0;
    this.lunge = this.skid * 0.4; // how much further than usual he throws that foot
    this.count = max(1, round((distance - this.skid) / stride));
    this.step = (distance - this.skid) / this.count;
    this.contact = min(lerp(1.18, 0.86, this.run), 0.714 / this.step);
    this.reach = min(lerp(0.281, 0.212, this.run), this.step * 0.49);
    this.marks = Array.from({ length: this.count + 1 }, (_, i) => this.route.at(i * this.step * size));
    this.first = this.marks[0];
    this.startTurn = angle(this.first.yaw - start.yaw);
    this.before = turnTime(this.startTurn);
    this.after = turnTime(this.endTurn);
    // Long running strides used to go from rest to full speed in just a few
    // frames. Give each end of a sprint part of an extra beat to gather speed
    // or brake. The spacing and phase of all the contacts are unchanged.
    this.beatTime = (distance / v + (distance ? 0.16 : 0)) / (this.count + 1);
    this.ramp = 0.32 * smooth(2.95, 6.4, v);
    this.settle = max(this.ramp, 1.6 * this.skid);
    this.duration = (this.count + 1 + this.ramp + this.settle) * this.beatTime;
    this.time = 0;
    this.pace = 1; // how fast the clock runs for him: nought while he's stopped to look at something
    this.rush = 1;
    this.stopAt = null;
  }

  // t counts steps from the first heel strike. Consecutive contacts of
  // the same foot are two beats apart. The last step brings the feet level.
  foot(root, t, i) {
    const n = 2 * floor((t - i) / 2) + i, age = t - n;
    const { step, count, run, contact, size, skid, lunge } = this;
    const start = n < 0, last = n >= count - 1;
    const toe = lerp(0.8, 1.1, run), heel = lerp(-0.29, -0.11, run);
    const stance = n === -2 ? 1 : contact;
    const up = clamp((age - stance) / (2 - stance));
    const swing = smooth(0, 1, up), arc = sin(PI * swing);
    const out = n === -2 || last ? 0 : toe;
    // The heel he brakes on: toes well up until the slide is nearly over.
    const brake = m => m === count - 1 ? skid * 1.4 : 0;
    const strike = n + 2 >= count ? 0 : heel - brake(n + 2);
    let pitch = out * smooth(0.52, 1, age / stance);
    if (!start) pitch += (heel - brake(n)) * (1 - (brake(n) ? smooth(0.4, 0.86, age) : smooth(0, 0.19, age / stance)));
    if (!last && age > stance) {
      pitch = lerp(out, strike, smooth(0.16, 0.86, up)) + 0.12 * sin(2 * PI * up) * (1 - up);
    }
    const from = clamp(n + 1, 0, count), to = clamp(n + 3, 0, count);
    if (last) {
      const slid = n >= count ? 1 : 1 - (1 - clamp(age / 0.82)) ** 2;
      return localFoot(root, skid && slid < 1 ? this.route.at((step * count + lerp(lunge, skid, slid)) * size) : this.last, size, i ? 1 : -1, 0.105, 0, pitch, 0, this.urgent);
    }

    const closing = n === count - 2;
    const lift = (0.081 + 0.197 * run) * sin(PI * up) ** 1.48 * (1 + 0.12 * cos(PI * up)) * (closing ? 1 - 1.5 * skid : 1);
    const narrow = this.urgent ? 0.083 : 0.093;
    const width = lerp(from === 0 ? 0.105 : narrow, to === count ? 0.105 : narrow, swing);
    // Leave the toe behind briefly, then pass the support leg. On the
    // closing step the trailing foot catches up instead of overtaking it.
    let travel = swing - 2.9 * up ** 6 * (1 - up) ** 2;
    if (closing) travel = smooth(0, 1, up + 1.8 * run * up ** 2 * (1 - up) ** 2);
    const point = this.route.at((lerp(from, to, travel) * step + (closing ? skid : n === count - 3 ? lunge : 0) * travel) * size);
    const a = this.marks[from], b = this.marks[to];
    point.yaw = a.yaw + angle(b.yaw - a.yaw) * swing;
    return localFoot(root, point, size, i ? 1 : -1, width, lift, pitch, arc * 0.026, this.urgent);
  }

  /** Has him stop within `t` seconds, at the last moment when both feet are down. False if there's no time to. */
  halt(t) {
    if (!this.beatTime) return false;
    const offset = 1.06 + this.ramp, n = floor((this.time + t - this.before) / this.beatTime - offset);
    const at = this.before + (n + offset) * this.beatTime;
    if (n < 0 || n > this.count - 1 || at < this.time + 0.25) return false;
    this.stopAt = at; return true;
  }
  /** Carries on. */
  go() { this.stopAt = null; this.rush = 1; }

  update(dt) {
    // He slows as he nears where he's stopping, and takes a third of a second to get going again.
    const want = this.stopAt == null ? this.rush : clamp((this.stopAt - this.time) * 6);
    this.pace = min(want, this.pace + dt * 3);
    this.time += dt * this.pace;
    const gait = this.stride(), still = 1 - min(1, this.pace);
    if (still > 0) for (const f of gait.feet) { f.p *= 1 - still; f.y *= 1 - still; }
    gait.weight *= 1 - 0.72 * still;
    return gait;
  }

  stride() {
    const elapsed = this.time - this.before;
    if (elapsed < 0) {
      const turn = pivot(this.first, this.first.yaw - this.startTurn, this.startTurn, this.time / this.before, this.size);
      return { ...turn, phase: -PI };
    }
    if (elapsed >= this.duration) {
      const t = this.after ? (elapsed - this.duration) / this.after : 1;
      const turn = pivot(this.last, this.last.yaw, this.endTurn, t, this.size);
      return { ...turn, phase: this.count * PI, done: t >= 1 };
    }
    // A beat to set off and a short closing step. Ease the distance at
    // either end while matching the cruising speed at both joins.
    const ease = (time, extra) => extra * max(0, 1 - time / (this.beatTime * (0.9 + extra))) ** 2;
    const beat = elapsed / this.beatTime - this.ramp + ease(elapsed, this.ramp) - ease(this.duration - elapsed, this.settle);
    const total = this.step * this.count, brake = this.reach + this.skid;
    let d = beat * this.step - this.reach;
    if (d < this.reach) d = (d + this.reach) ** 2 / (4 * this.reach);
    else if (beat > this.count) d = total + this.skid - brake * (this.count + 1 - beat) ** (this.step / brake);
    const root = this.route.at(d * this.size);
    const feet = [this.foot(root, beat - 1, 0), this.foot(root, beat - 1, 1)];
    const weight = smooth(0, 0.95, beat) * smooth(this.count + 1, this.count, beat) * min(1, this.step / 0.44);
    const ahead = this.route.at(min(this.route.length, d * this.size + 0.39));
    const lead = angle(ahead.yaw - root.yaw) + this.endTurn * smooth(this.count, this.count + 1, beat);
    const skid = this.skid * 3.7 * smooth(this.count - 0.34, this.count + 0.12, beat) * smooth(this.count + 1, this.count + 0.46, beat);
    return { root, feet, weight, lead, skid, phase: (beat - 1) * PI };
  }

  /** How long the whole of it takes, turns included, and where he'll be `t` seconds from now. */
  get length() { return this.before + this.duration + this.after; }
  ahead(t) {
    const now = this.time, { stopAt, rush, pace } = this;
    if (stopAt != null) { const full = max(0, stopAt - now - 1 / 6); this.time = t < full ? now + t : max(now, stopAt - exp(6 * (full - t)) / 6); }
    else { const gain = clamp((rush - pace) / 3, 0, t); this.time = now + pace * gain + 1.5 * gain * gain + rush * (t - gain); }
    const { root } = this.stride(); this.time = now; return root;
  }
}
