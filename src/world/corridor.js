// A glimpse through the open door. Close objects, the far wall and the view beyond its
// windows all move at different rates on the pull back. Nothing in here moves on its own,
// so the small set is built once per venue, with the light baked into its vertices.
import * as THREE from 'three';
import { cached } from '../core/sdf.js';
import { box } from './kit.js';

const palette = {
  office: [0x55677d, 0x293848, 0xc1b59e],
  bar: [0x8b4926, 0x341927, 0x683324],
  airport: [0xd4dde8, 0x718094, 0xcddce8],
  stadium: [0xa7a391, 0x4e5559, 0x404d52],
  casino: [0x8d2331, 0x3c131e, 0x50192a],
  orbital: [0x69899a, 0x273751, 0x506281],
  express: [0xa27850, 0x433838, 0xe6c399],
};

function build(venue) {
  const pos = [], colors = [], indices = [], rgb = new THREE.Color();
  const quad = (a, b, c, d, color, end = color, power = 1) => {
    const n = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    for (const col of [color, end]) {
      rgb.setHex(col).multiplyScalar(power);
      colors.push(...rgb, ...rgb);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  // A front with a return either side and a top. z is the front of it.
  const panel = (x, y, z, w, h, color, end = color, depth = 0, power = 1) => {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2;
    quad([l, b, z], [r, b, z], [r, t, z], [l, t, z], color, end, power);
    if (!depth) return;
    const f = z - depth;
    for (const a of [l, r]) quad([a, b, z], [a, b, f], [a, t, f], [a, t, z], color, end, 0.46 * power);
    for (const a of [b, t]) quad([l, a, z], [r, a, z], [r, a, f], [l, a, f], end, color, (a === b ? 0.35 : 1.2) * power);
  };
  const floor = (z0, z1, a, b = a, x = 0, w = 16, y = 0) =>
    quad([x - w / 2, y, z0], [x + w / 2, y, z0], [x + w / 2, y, z1], [x - w / 2, y, z1], a, b);
  const [lit, dark, wall] = palette[venue];
  floor(0, -0.84, dark, lit);
  floor(-0.84, -2.9, lit, dark);
  floor(-2.9, -9, dark, lit);
  floor(0, -9, dark, wall, 0, 16, 2.8);
  panel(0, 1.4, -8, 16, 2.8, dark, wall);
  // A return just outside the jamb, and the dado that turns the corner with it.
  const tunnel = venue === 'orbital' || venue === 'stadium' || venue === 'express';
  const edge = tunnel ? 1.34 : 2.85;
  for (const s of [-1, 1]) {
    const x = edge * s;
    quad([x, 0, 0], [x, 0, -8], [x, 2.8, -8], [x, 2.8, 0], dark, wall);
    panel(x, 0.09, -0.04, 0.08, 0.18, dark, lit, 7.9);
    panel(x, 1.07, -0.04, 0.07, 0.06, lit, wall, 7.9);
  }

  if (venue === 'office') {
    // Venetian blinds in front of the windows. Across the carpet, the copier with an
    // unruly pile of paper and a stack of department trays.
    panel(0, 0.45, -3.86, 8, 0.9, 0x647177, 0xb5c9c6);
    panel(0, 1.85, -3.9, 8, 1.94, 0xffedca, 0x93c8ef, 0, 1.9);
    for (let i = 0; i < 15; i++) panel(0, 2.71 - 0.091 * i, -3.76, 7, 0.045, 0x84a0a3, 0xc7d4cb, 0.052);
    for (let i = -2; i <= 2; i++) panel(1.37 * i + 0.67, 1.82, -3.68, 0.075, 2, 0x455765, 0x8395a0, 0.16);
    panel(0, 0.92, -3.64, 7, 0.063, 0xc2af97, 0xffebd5, 0.24);
    panel(0, 0.09, -3.8, 7, 0.18, 0x293036, 0x374957, 0.06);
    for (const s of [-1, 1]) {
      const x = 1.47 * s;
      panel(x, 0.51, -2.82, 1.1, 1.02, 0x654a3c, 0xb88158, 0.58);
      for (let i = 0; i < 3; i++) {
        const y = 0.21 + i * 0.32;
        panel(x, y, -2.802, 1.06, 0.3, 0x815846, 0xbc8b67, 0.018);
        panel(x, y + 0.06, -2.78, 0.23, 0.038, 0x3d3735, 0xb6b3a8, 0.035);
      }
      panel(x, 1.04, -2.75, 1.17, 0.06, 0x574438, 0xb48f77, 0.72);
      for (let i = 0; i < 5; i++) {
        const u = x + s * (i * 0.085 - 0.065);
        panel(u, 1.25, -2.935, 0.076, 0.34, i === 2 ? 0xd98c37 : 0x274b63, i === 2 ? 0xfbac4c : 0x338093, 0.24);
        panel(u, 1.28, -2.928, 0.052, 0.104, 0xefe5ce);
      }
    }
    panel(-0.67, 0.52, -2.94, 0.51, 1.04, 0x444646, 0x977052, 0.48);
    panel(-0.66, 1.035, -2.78, 0.57, 0.064, 0x574438, 0xb48f77, 0.69);
    for (const u of [-0.82, -0.5]) panel(u, 1.17, -2.88, 0.018, 0.24, 0x223847, 0x50798e, 0.22);
    floor(-2.05, -2.49, 0x354557, 0x111827, 0, 0.92, 0.002);
    panel(0.03, 0.052, -2.49, 0.756, 0.104, 0x151c2b, 0x293244, 0.62);
    panel(0.03, 0.51, -2.45, 0.81, 0.88, 0x57616b, 0xb9c1bc, 0.79);
    panel(0.03, 0.54, -2.435, 0.77, 0.7, 0x324359);
    for (let j = 0; j < 3; j++) {
      panel(0.03, 0.315 + j * 0.171, -2.42, 0.74, 0.156, 0x9ca8ac, 0xdbdbcf, 0.025);
      panel(0.03, 0.366 + j * 0.171, -2.412, 0.264, 0.032, 0x39414c, 0x162635);
      panel(-0.246, 0.328 + j * 0.171, -2.41, 0.064, 0.034, 0xf6e7c4);
    }
    // A desk lamp left on beside it, with its light on the wood and up the side of the copier.
    quad([-0.94, 1.0685, -2.44], [-0.38, 1.0685, -2.44], [-0.38, 1.0685, -3.1], [-0.94, 1.0685, -3.1], 0xd99a4e, 0xffd68c, 1.25);
    panel(-0.66, 1.082, -2.7, 0.17, 0.026, 0x20262c, 0x4a5259, 0.14); panel(-0.66, 1.2, -2.76, 0.022, 0.22, 0x2b3238, 0x6d757b, 0.022);
    quad([-0.79, 1.27, -2.7], [-0.53, 1.27, -2.7], [-0.59, 1.45, -2.7], [-0.73, 1.45, -2.7], 0xffe2a6, 0xffb45a, 2.7); quad([-0.79, 1.262, -2.695], [-0.53, 1.262, -2.695], [-0.53, 1.276, -2.695], [-0.79, 1.276, -2.695], 0xfff3d2, 0xfff3d2, 3.4);
    panel(-0.402, 0.99, -2.3, 0.014, 0.16, 0xffc36e, 0x9a8468, 0.6, 1.1); panel(-0.86, 1.13, -2.98, 0.09, 0.1, 0xb4392f, 0xe06a4c, 0.08);
    panel(0.03, 0.91, -2.33, 0.89, 0.107, 0x3c4650, 0x5a6a71, 0.88);
    panel(0.23, 0.93, -2.32, 0.17, 0.061, 0x59ccdf, 0xb9fcff, 0, 2);
    panel(0.05, 1.005, -2.43, 0.84, 0.105, 0xa2b0b3, 0xdcdccf, 0.73);
    panel(-0.02, 1.114, -2.58, 0.58, 0.135, 0x526073, 0x9ba8ac, 0.45);
    panel(-0.165, 1.215, -2.61, 0.33, 0.065, 0xd4cfbe, 0xfff8e3, 0.4);
    panel(-0.41, 0.795, -2.54, 0.41, 0.03, 0x192231, 0x454951, 0.44);
    panel(-0.48, 0.845, -2.59, 0.24, 0.061, 0xe5d5bb, 0xfffce2, 0.33);
  } else if (venue === 'bar') {
    panel(0, 1.49, -4, 7, 3, 0x411623, 0xb35428);
    for (let j = 0; j < 3; j++) {
      const y = 1.02 + j * 0.51;
      panel(0, y + 0.21, -3.95, 6, 0.46, 0xf27319, 0x71352d);
      panel(0, y, -3.48, 6, 0.075, 0x341d22, 0x834125, 0.5);
      panel(0, y + 0.058, -3.85, 6, 0.035, 0xffdf8c, 0xff9f4d, 0, 3);
      for (let i = -15; i <= 15; i++) {
        const x = i * 0.17 + (j % 2) * 0.052, k = Math.abs(i * 17 + j * 39), h = 0.162 + (k % 5) * 0.021;
        const col = [0x568141, 0x913e1a, 0x266958, 0xd5822c, 0x556478][k % 5];
        const a = y + h + 0.002;
        panel(x, y + 0.02 + h / 2, -3.63, 0.1, h - 0.036, 0x30161c, col, 0.1);
        quad([x - 0.05, a, -3.63], [x + 0.05, a, -3.63], [x + 0.018, a + 0.05, -3.66], [x - 0.018, a + 0.05, -3.66], col, 0xefac71);
        panel(x, y + h + 0.098, -3.66, 0.036, 0.1, col, 0x463119, 0.04);
        panel(x, y + h + 0.143, -3.65, 0.05, 0.026, 0xf9b855);
        panel(x, y + h * 0.5 + 0.046, -3.62, 0.08, 0.09, k % 3 ? 0xf8d79b : 0xe23840);
        panel(x - 0.034, y + h * 0.7 + 0.035, -3.61, 0.009, h * 0.6, 0xffc070);
      }
    }
    panel(0, 0.51, -2.03, 6, 1.02, 0x2f161c, 0x6e2d16, 0.73);
    for (let i = -6; i <= 6; i++) panel(i * 0.43, 0.5, -2.018, 0.38, 0.78, 0x56291b, 0x3f1a19, 0.025);
    panel(0, 0.96, -1.98, 6, 0.036, 0xff8b34, 0xffe69a, 0, 1.95);
    panel(0, 1.04, -1.96, 6, 0.085, 0x58372b, 0xe49d56, 0.85);
    panel(0, 0.18, -1.85, 6, 0.039, 0x844923, 0xf9c061, 0.05);
    for (let i = -2; i <= 2; i++) {
      const x = -0.17 + 1.14 * i;
      panel(x, 0.32, -1.43, 0.088, 0.62, 0x302427, 0x85442b, 0.086);
      panel(x, 0.044, -1.27, 0.42, 0.052, 0x251920, 0x856041, 0.42);
      panel(x, 0.66, -1.27, 0.44, 0.134, 0x631526, 0xd33335, 0.44);
      panel(x, 0.59, -1.27, 0.445, 0.023, 0xeab561);
    }
  } else if (venue === 'airport') {
    // The apron is quite a way behind the glazing.
    panel(0, 1.9, -7.7, 15, 3.6, 0xfff5dc, 0x74b6e8, 0, 2.15);
    panel(0, 0.49, -7.55, 15, 1.04, 0x93a7b2, 0xc5d2c8);
    for (let i = -8; i <= 8; i++) panel(i * 0.9, 1.12, -7.4, 0.64, 0.12 + 0.23 * Math.sin(i * 19) ** 2, 0xadbfcb, 0xcdd5d2);
    panel(0, 1.19, -6.7, 6, 0.45, 0x567380, 0xffffff, 0.6, 1.3);
    for (let i = -18; i <= 17; i++) panel(i * 0.14, 1.25, -6.68, 0.06, 0.069, 0x0f3b5a);
    quad([-2.92, 1.35, -6.67], [-1.87, 1.35, -6.67], [-2.58, 2.32, -6.67], [-2.97, 2.32, -6.67], 0x155a95, 0x1595bc);
    quad([-2.835, 1.64, -6.65], [-2.31, 1.73, -6.65], [-2.52, 2.04, -6.65], [-2.84, 1.8, -6.65], 0xfec11c, 0xffdc61);
    for (const y of [0.43, 2.17, 2.58]) panel(0, y, -3.31, 7, 0.056, 0x425568, 0x8196a4, 0.12);
    for (const x of [-2.04, -0.49, 1.06, 2.61]) panel(x, 1.45, -3.2, 0.072, 3, 0x364556, 0xb6c5cd, 0.25);
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.64 - 0.13;
      panel(x, 0.68, -2.52, 0.57, 0.54, 0x0b2945, 0x366892, 0.078);
      panel(x, 0.44, -2.1, 0.56, 0.09, 0x223b52, 0x5b8ca8, 0.55);
      panel(x, 0.218, -2.29, 0.054, 0.436, 0x283645, 0xa1b3bc, 0.05);
      panel(x, 0.035, -2.11, 0.1, 0.07, 0x283645, 0xb1bec1, 0.55);
    }
  } else if (venue === 'stadium') {
    // The far stand in forced perspective. Seats in banks, with aisles between.
    panel(0, 1.62, -7.9, 12, 4, 0xffc599, 0x5388d8, 0, 1.6);
    panel(0, 0.92, -7.82, 10, 0.84, 0x432639, 0x142445);
    panel(0, 1.3, -7.76, 10, 0.12, 0x67707a, 0x1e2e48);
    panel(0, 1.38, -7.68, 10, 0.048, 0x969fa1, 0xf3f7ff);
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.92 - 0.16;
      for (const s of [-1, 1]) panel(x + s * 0.13, 1.57, -7.79, 0.018, 0.4, 0x374266);
      panel(x, 1.795, -7.78, 0.42, 0.15, 0x2b3747, 0x536d85);
      for (let j = -2; j <= 2; j++) panel(x + j * 0.078, 1.796, -7.76, 0.061, 0.109, 0xbde7ff, 0xfffafa, 0, 8);
      panel(x + 0.46, 0.951, -7.71, 0.076, 0.47, 0xb2b4b2, 0x4a515a);
      for (let row = 0; row < 7; row++) {
        const y = 0.77 + row * 0.057;
        panel(x, y - 0.017, -7.705, 0.84, 0.043, 0x7f2934, 0xaa2523);
        for (let col = -7; col <= 7; col++) {
          const c = (col + row + 15) % 7 === 0 ? 0xfbf4db : (row + col) % 3 ? 0xd13639 : 0xea423d;
          panel(x + col * 0.055, y, -7.69, 0.048, 0.041, c, c, 0, 1.2 - row * 0.095);
        }
      }
      panel(x, 0.67, -7.58, 0.914, 0.146, 0x0e3269, 0x2059bc);
      for (let j = -2; j <= 2; j++) panel(x + j * 0.14, 0.667, -7.576, 0.092, 0.034, 0xe6f9ff);
    }
    for (let i = 0; i < 7; i++) {
      const y = 0.009 + 0.086 * i, z = -3.96 - 0.52 * i, c = i % 2 ? 0x65903b : 0x79a342;
      quad([-3, y, z], [3, y, z], [3, y + 0.086, z - 0.52], [-3, y + 0.086, z - 0.52], c, 0x9fb956, 0.72 + i * 0.10);
    }
    panel(0, 0.602, -7.59, 9, 0.05, 0xbcd685);
    panel(0, 0.15, -4.74, 5, 0.028, 0xf4fdd5, 0xe5fecc);
    for (const s of [-1, 1]) for (const z of [-4.5, -3.2, -1.9]) {
      panel(s * 1.24, 1.34, z, 0.25, 2.68, 0x264369, 0x3560a8, 0.25);
      panel(s * 1.18, 0.92, z + 0.006, 0.24, 0.15, 0xf8d54b);
    }
    floor(-0.82, -3.98, 0x303742, 0x616a54, 0, 2.7, 0.002);
  } else {
    const train = venue === 'express', space = venue === 'orbital';
    if (train || space) {
      const base = train ? 0x0d5257 : 0x1d3952, trim = train ? 0xf8c77e : 0x83e6ff;
      panel(0, 1.4, -6.9, 4, 3, base, wall);
      panel(0, 1.09, -6.82, 1.4, 2.18, dark, base, 0.08);
      panel(0, 1.45, -6.8, 0.78, 0.69, 0x061226, 0x334877);
      for (let i = 0; i < 4; i++) {
        const z = -1.86 - i * 1.38;
        panel(0, 2.34, z, 2.6, 0.43, base, wall, 0.43);
        panel(0, 2.17, z + 0.01, 1.25, 0.05, trim, 0xfffaff, 0, 3.4);
        for (const s of [-1, 1]) {
          panel(s * 1.11, 1.3, z, 0.41, 2.6, base, wall, 0.37);
          panel(s * 0.98, 1.4, z + 0.01, 0.056, 0.8, trim, 0xffffff, 0, 2.5);
          panel(s * 1.1, 0.51, z + 0.01, 0.39, 0.61, dark, base);
          floor(z, z - 1.31, base, wall, s * 0.69, 0.075, 0.005);
        }
      }
    } else {
      panel(0, 1.4, -4.8, 8, 2.8, 0x381324, 0x9d3941);
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.88, neon = [0xffb11c, 0x38f6ee, 0xff315c][(i + 3) % 3];
        panel(x, 1.02, -3.15, 0.788, 2.04, 0x1f1725, 0x732c33, 0.58);
        panel(x, 1.5, -3.09, 0.738, 0.972, neon, 0xffd373, 0.065, 2.8);
        panel(x, 1.5, -3.081, 0.69, 0.89, 0x470a2b, 0x300826);
        panel(x, 1.77, -3.07, 0.6, 0.19, 0x9e2541, 0xed4937, 0, 1.6);
        for (let j = -3; j <= 3; j++) {
          panel(x + 0.087 * j, 1.926, -3.06, 0.042, 0.042, 0xffeb8e, 0xffffff, 0, j % 2 ? 4 : 0.9);
          panel(x + 0.079 * j, 1.766, -3.06, 0.044, 0.053 + 0.066 * Math.cos(j * 0.52), 0xff9125, 0xffeca3, 0, 2);
        }
        for (let j = -1; j <= 1; j++) {
          const u = x + 0.211 * j;
          panel(u, 1.41, -3.069, 0.195, 0.31, 0xd4723e, 0xfff9c4, 0, 1.7);
          panel(u, 1.48, -3.06, 0.098, 0.035, 0xd31223);
          quad([u - 0.025, 1.33, -3.06], [u + 0.014, 1.33, -3.06], [u + 0.06, 1.5, -3.06], [u + 0.02, 1.5, -3.06], 0xe52322);
          panel(u, 0.946, -2.89, 0.125, 0.045, neon, 0xfff4af, 0, 2);
        }
        panel(x, 0.89, -2.904, 0.81, 0.145, 0x7c431c, 0xeba758, 0.32);
        panel(x, 0.51, -3.126, 0.58, 0.4, 0x4c0e24, 0x7a212c);
        panel(x, 0.43, -3.102, 0.461, 0.175, 0x7e5537, 0xf7c875);
        panel(x, 0.438, -3.09, 0.42, 0.119, 0x693526, 0x291724);
        panel(x, 0.351, -3.02, 0.46, 0.038, 0x9a6241, 0xffdf97, 0.11);
      }
    }
  }
  // The tunnel veers away from the washroom, so the turn into the room has
  // a view down its length even from the middle of a long row.
  if (tunnel) for (let i = 0; i < pos.length; i += 3) pos[i] += 0.44 * pos[i + 2];
  if (venue === 'office') for (let i = 0; i < pos.length; i += 3) pos[i] -= 0.51;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

export function corridor(parent, venue, x, dir, steel) {
  const geo = cached('corridor-' + venue, () => build(venue));
  const hall = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true }));
  hall.position.x = x;
  hall.scale.x = venue === 'casino' ? 1 : -dir;
  parent.add(hall);
  box(parent, steel, 0.958, 0.012, 0.14, x, 0.003, -0.044, { r: 0.005, cast: false });
  return hall;
}
