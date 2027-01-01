// Biblioteca de assets 3D procedurais. Todos usam o mesmo material, só a cor muda.
import * as THREE from 'three';
import { makeMesh, getMaterial } from '../render/materials.js';
import { sharedGeometry, ribbon } from '../render/geometry.js';
import { shade } from '../util.js';

const G = {
  box: (w, h, d) => sharedGeometry(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  cyl: (rt, rb, h, s = 16) => sharedGeometry(`cyl${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)),
  ico: (r, d = 0) => sharedGeometry(`ico${r},${d}`, () => new THREE.IcosahedronGeometry(r, d)),
  dodeca: (r) => sharedGeometry(`dod${r}`, () => new THREE.DodecahedronGeometry(r, 0)),
  cone: (r, h, s = 16) => sharedGeometry(`cone${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)),
  capsule: (r, l) => sharedGeometry(`cap${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 12)),
  // prisma de telhado de duas águas: cumeeira no eixo X, base 1×1, altura 1
  gable: () => sharedGeometry('gable', () => gablePrism()),
  wedge: () => sharedGeometry('wedge', () => ribbon(
    [{ x: 0.5, z: -0.5 }, { x: 0.5, z: 0.5 }], [{ x: -0.5, z: -0.5 }, { x: -0.5, z: 0.5 }], [0, 0], [0.001, 1], { caps: true })),
};

function gablePrism() {
  const a = [-0.5, 0, -0.5], b = [-0.5, 0, 0.5], c = [-0.5, 1, 0];
  const d = [0.5, 0, -0.5], e = [0.5, 0, 0.5], f = [0.5, 1, 0];
  const tris = [a, b, c, d, f, e, a, e, b, a, d, e, b, f, c, b, e, f, a, f, d, a, c, f];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  geo.computeVertexNormals();
  return geo;
}

function part(geo, color, x = 0, y = 0, z = 0, opts = {}) {
  const m = makeMesh(geo, color, opts);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  if (opts.sx) m.scale.set(opts.sx, opts.sy ?? 1, opts.sz ?? 1);
  return m;
}

const BUILDERS = {
  cube: (c) => [part(G.box(1, 1, 1), c, 0, 0.5, 0)],
  cylinder: (c) => [part(G.cyl(0.5, 0.5, 1), c, 0, 0.5, 0)],
  sphere: (c) => [part(G.ico(0.5, 2), c, 0, 0.5, 0, { threshold: 40 })],
  cone: (c) => [part(G.cone(0.5, 1), c, 0, 0.5, 0)],
  wedge: (c) => [part(G.wedge(), c)],
  platform: (c) => [part(G.box(4, 0.4, 4), c, 0, 0.2, 0)],
  pillar: (c) => [part(G.box(0.6, 4, 0.6), c, 0, 2, 0)],
  arch: (c) => [
    part(G.box(0.5, 3, 0.5), c, -1.25, 1.5, 0),
    part(G.box(0.5, 3, 0.5), c, 1.25, 1.5, 0),
    part(G.box(3, 0.5, 0.5), c, 0, 3.25, 0),
  ],
  crate: (c) => [
    part(G.box(0.9, 0.9, 0.9), c, 0, 0.45, 0),
    part(G.box(0.95, 0.12, 0.95), shade(c, -0.15), 0, 0.06, 0),
    part(G.box(0.95, 0.12, 0.95), shade(c, -0.15), 0, 0.84, 0),
  ],
  barrel: (c) => [
    part(G.cyl(0.35, 0.35, 1, 12), c, 0, 0.5, 0),
    part(G.cyl(0.37, 0.37, 0.08, 12), shade(c, -0.2), 0, 0.25, 0),
    part(G.cyl(0.37, 0.37, 0.08, 12), shade(c, -0.2), 0, 0.75, 0),
  ],
  rock: (c) => [part(G.dodeca(0.6), c, 0, 0.35, 0, { sx: 1, sy: 0.65, sz: 0.85, ry: 0.4 })],
  tree: (c) => [
    part(G.cyl(0.12, 0.18, 1.6, 8), shade(c, -0.45), 0, 0.8, 0),
    part(G.ico(1.1, 0), c, 0, 2.3, 0),
    part(G.ico(0.7, 0), shade(c, 0.12), 0.4, 3.0, 0.2),
  ],
  bush: (c) => [part(G.ico(0.6, 0), c, 0, 0.45, 0, { sx: 1.2, sy: 0.8, sz: 1 })],
  bench: (c) => [
    part(G.box(1.6, 0.1, 0.5), c, 0, 0.45, 0),
    part(G.box(1.6, 0.4, 0.08), c, 0, 0.75, -0.22),
    part(G.box(0.1, 0.45, 0.45), shade(c, -0.3), -0.7, 0.22, 0),
    part(G.box(0.1, 0.45, 0.45), shade(c, -0.3), 0.7, 0.22, 0),
  ],
  lamp: (c) => [
    part(G.cyl(0.06, 0.09, 3.5, 8), shade(c, -0.3), 0, 1.75, 0),
    part(G.box(0.7, 0.12, 0.3), c, 0.25, 3.5, 0),
    part(G.cyl(0.25, 0.25, 0.1, 12), shade(c, -0.3), 0, 0.05, 0),
  ],
  fence: (c) => [
    part(G.box(0.12, 1.1, 0.12), c, -1, 0.55, 0),
    part(G.box(0.12, 1.1, 0.12), c, 1, 0.55, 0),
    part(G.box(2.1, 0.1, 0.06), c, 0, 0.4, 0),
    part(G.box(2.1, 0.1, 0.06), c, 0, 0.85, 0),
  ],
  car: (c) => carParts(c),
  door: (c) => [
    part(G.box(0.15, 2.3, 0.3), shade(c, -0.25), -0.65, 1.15, 0),
    part(G.box(0.15, 2.3, 0.3), shade(c, -0.25), 0.65, 1.15, 0),
    part(G.box(1.45, 0.15, 0.3), shade(c, -0.25), 0, 2.3, 0),
    part(G.box(1.1, 2.15, 0.08), c, 0, 1.08, 0),
  ],

  // ---- kit casa (medidas reais em metros; frente do móvel para +Z)
  bed: (c) => [
    part(G.box(1.5, 0.3, 2.05), shade(c, -0.35), 0, 0.2, 0),
    part(G.box(1.42, 0.22, 1.95), '#f4f1ea', 0, 0.46, 0.02),
    part(G.box(1.42, 0.08, 1.3), c, 0, 0.6, 0.33),
    part(G.box(0.55, 0.12, 0.35), '#ffffff', -0.35, 0.63, -0.72),
    part(G.box(0.55, 0.12, 0.35), '#ffffff', 0.35, 0.63, -0.72),
    part(G.box(1.55, 0.9, 0.08), shade(c, -0.35), 0, 0.45, -1.02),
  ],
  nightstand: (c) => [
    part(G.box(0.45, 0.5, 0.4), c, 0, 0.25, 0),
    part(G.box(0.3, 0.04, 0.02), shade(c, -0.35), 0, 0.36, 0.21),
  ],
  wardrobe: (c) => [
    part(G.box(1.2, 2.1, 0.6), c, 0, 1.05, 0),
    part(G.box(0.02, 2, 0.02), shade(c, -0.3), 0, 1.05, 0.31),
    part(G.box(0.03, 0.3, 0.03), shade(c, -0.45), -0.07, 1.1, 0.32),
    part(G.box(0.03, 0.3, 0.03), shade(c, -0.45), 0.07, 1.1, 0.32),
  ],
  desk: (c) => [
    part(G.box(1.2, 0.05, 0.6), c, 0, 0.74, 0),
    part(G.box(0.05, 0.72, 0.56), shade(c, -0.25), -0.57, 0.36, 0),
    part(G.box(0.4, 0.72, 0.56), shade(c, -0.1), 0.38, 0.36, 0),
  ],
  sofa: (c) => [
    part(G.box(2, 0.42, 0.9), c, 0, 0.21, 0),
    part(G.box(2, 0.5, 0.2), c, 0, 0.67, -0.35),
    part(G.box(0.2, 0.25, 0.9), shade(c, -0.15), -0.9, 0.55, 0),
    part(G.box(0.2, 0.25, 0.9), shade(c, -0.15), 0.9, 0.55, 0),
    part(G.box(0.78, 0.1, 0.65), shade(c, 0.15), -0.4, 0.47, 0.08),
    part(G.box(0.78, 0.1, 0.65), shade(c, 0.15), 0.4, 0.47, 0.08),
  ],
  armchair: (c) => [
    part(G.box(0.85, 0.42, 0.85), c, 0, 0.21, 0),
    part(G.box(0.85, 0.5, 0.18), c, 0, 0.67, -0.33),
    part(G.box(0.16, 0.25, 0.85), shade(c, -0.15), -0.35, 0.55, 0),
    part(G.box(0.16, 0.25, 0.85), shade(c, -0.15), 0.35, 0.55, 0),
  ],
  coffeeTable: (c) => [
    part(G.box(1.1, 0.06, 0.6), c, 0, 0.42, 0),
    part(G.box(1, 0.04, 0.5), shade(c, -0.2), 0, 0.12, 0),
    ...[[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]].map(([x, z]) => part(G.box(0.05, 0.42, 0.05), shade(c, -0.35), x, 0.21, z)),
  ],
  tv: (c) => [
    part(G.box(1.6, 0.5, 0.42), c, 0, 0.25, 0),
    part(G.box(1.25, 0.72, 0.05), '#2f2a24', 0, 0.9, -0.05),
    part(G.box(0.3, 0.04, 0.2), '#2f2a24', 0, 0.52, -0.05),
  ],
  table: (c) => [
    part(G.box(1.6, 0.06, 0.9), c, 0, 0.74, 0),
    ...[[-0.72, -0.38], [0.72, -0.38], [-0.72, 0.38], [0.72, 0.38]].map(([x, z]) => part(G.box(0.07, 0.72, 0.07), shade(c, -0.3), x, 0.36, z)),
  ],
  chair: (c) => [
    part(G.box(0.45, 0.05, 0.45), c, 0, 0.46, 0),
    part(G.box(0.45, 0.5, 0.05), c, 0, 0.72, -0.2),
    ...[[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].map(([x, z]) => part(G.box(0.04, 0.45, 0.04), shade(c, -0.3), x, 0.22, z)),
  ],
  counter: (c) => [
    part(G.box(1.8, 0.86, 0.6), c, 0, 0.43, 0),
    part(G.box(1.84, 0.04, 0.64), shade(c, -0.25), 0, 0.88, 0),
    part(G.box(0.5, 0.03, 0.38), '#b9a88a', 0.45, 0.905, 0),
    part(G.cyl(0.02, 0.02, 0.28, 6), '#8a7a62', 0.45, 1.03, -0.22),
  ],
  stove: (c) => [
    part(G.box(0.6, 0.86, 0.6), c, 0, 0.43, 0),
    part(G.box(0.6, 0.04, 0.6), '#2f2a24', 0, 0.88, 0),
    part(G.box(0.5, 0.35, 0.02), shade(c, -0.35), 0, 0.42, 0.31),
    ...[[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]].map(([x, z]) => part(G.cyl(0.08, 0.08, 0.02, 12), '#5b5144', x, 0.91, z)),
  ],
  fridge: (c) => [
    part(G.box(0.7, 1.8, 0.7), c, 0, 0.9, 0),
    part(G.box(0.7, 0.02, 0.02), shade(c, -0.3), 0, 1.2, 0.36),
    part(G.box(0.03, 0.4, 0.04), shade(c, -0.45), -0.28, 1.45, 0.37),
    part(G.box(0.03, 0.5, 0.04), shade(c, -0.45), -0.28, 0.75, 0.37),
  ],
  toilet: (c) => [
    part(G.cyl(0.18, 0.14, 0.4, 12), c, 0, 0.2, 0.08),
    part(G.box(0.4, 0.38, 0.18), c, 0, 0.55, -0.2),
    part(G.cyl(0.2, 0.2, 0.04, 12), shade(c, -0.1), 0, 0.42, 0.08),
  ],
  bathtub: (c) => [
    part(G.box(0.8, 0.55, 1.7), c, 0, 0.275, 0),
    part(G.box(0.62, 0.03, 1.5), '#6d9bb8', 0, 0.5, 0),
    part(G.cyl(0.02, 0.02, 0.2, 6), '#8a7a62', 0, 0.62, -0.78),
  ],
  basin: (c) => [
    part(G.box(0.6, 0.8, 0.45), shade(c, -0.15), 0, 0.4, 0),
    part(G.box(0.62, 0.08, 0.47), c, 0, 0.84, 0),
    part(G.box(0.36, 0.02, 0.26), '#b9a88a', 0, 0.885, 0.02),
    part(G.box(0.5, 0.6, 0.03), '#d8e3ea', 0, 1.35, -0.21),
  ],
  shelf: (c) => [
    part(G.box(0.04, 1.8, 0.35), c, -0.48, 0.9, 0),
    part(G.box(0.04, 1.8, 0.35), c, 0.48, 0.9, 0),
    ...[0.02, 0.45, 0.9, 1.35, 1.78].map((y) => part(G.box(1, 0.04, 0.35), c, 0, y, 0)),
    part(G.box(0.2, 0.28, 0.25), '#c0632f', -0.25, 0.6, 0),
    part(G.box(0.12, 0.3, 0.25), '#4a6a8f', 0.2, 1.06, 0),
  ],
  rug: (c) => [part(G.box(2, 0.02, 1.4), c, 0, 0.01, 0, { collider: false, shadow: false })],
  plant: (c) => [
    part(G.cyl(0.18, 0.14, 0.35, 10), '#b9825e', 0, 0.175, 0),
    part(G.ico(0.32, 0), c, 0, 0.6, 0),
    part(G.ico(0.2, 0), shade(c, 0.15), 0.1, 0.85, 0.05),
  ],
  window: (c) => [
    part(G.box(1.2, 0.08, 0.2), c, 0, 0.9, 0),
    part(G.box(1.2, 0.08, 0.2), c, 0, 2.1, 0),
    part(G.box(0.08, 1.2, 0.2), c, -0.56, 1.5, 0),
    part(G.box(0.08, 1.2, 0.2), c, 0.56, 1.5, 0),
    part(G.box(0.04, 1.2, 0.06), c, 0, 1.5, 0),
    part(G.box(1.1, 1.12, 0.02), '#d8e3ea', 0, 1.5, 0),
  ],
  // ---- kit rua/vila
  house: (c) => [
    part(G.box(6, 3, 5), c, 0, 1.5, 0),
    part(G.gable(), '#c0632f', 0, 3, 0, { sx: 6.6, sy: 1.8, sz: 5.6 }),
    part(G.box(1, 2.1, 0.08), '#8a7a62', 0, 1.05, 2.5),
    part(G.box(1.1, 1, 0.06), '#d8e3ea', -1.9, 1.6, 2.5),
    part(G.box(1.1, 1, 0.06), '#d8e3ea', 1.9, 1.6, 2.5),
  ],
  roof: (c) => [part(G.gable(), c, 0, 0, 0, { sx: 4, sy: 1.5, sz: 4 })],
  mailbox: (c) => [
    part(G.box(0.08, 1, 0.08), '#8a7a62', 0, 0.5, 0),
    part(G.box(0.3, 0.25, 0.45), c, 0, 1.1, 0),
  ],
  trashBin: (c) => [
    part(G.cyl(0.28, 0.24, 0.9, 12), c, 0, 0.45, 0),
    part(G.cyl(0.3, 0.3, 0.06, 12), shade(c, -0.25), 0, 0.93, 0),
  ],
  planter: (c) => [
    part(G.box(1.2, 0.45, 0.5), '#b9a88a', 0, 0.225, 0),
    part(G.ico(0.32, 0), c, -0.3, 0.6, 0),
    part(G.ico(0.32, 0), shade(c, 0.1), 0.3, 0.6, 0),
  ],
};

export function carParts(c, opts = {}) {
  const wheel = G.cyl(0.36, 0.36, 0.3, 14);
  const dark = shade(c, -0.6);
  const parts = [
    part(G.box(1.8, 0.55, 4), c, 0, 0.6, 0, opts),
    part(G.box(1.55, 0.5, 2), shade(c, 0.25), 0, 1.12, -0.2, opts),
  ];
  for (const [x, z] of [[-0.9, 1.3], [0.9, 1.3], [-0.9, -1.3], [0.9, -1.3]]) {
    parts.push(part(wheel, dark, x, 0.36, z, { ...opts, rz: Math.PI / 2 }));
  }
  return parts;
}

/** Modelos importados (GLB) já carregados: id -> THREE.Object3D */
export const customModels = new Map();

function customParts(asset) {
  const src = customModels.get(asset.customId);
  if (!src) return [part(G.box(1, 1, 1), '#ffffff', 0, 0.5, 0)];
  const root = new THREE.Group();
  src.updateMatrixWorld(true);
  src.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const geo = o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      const m = makeMesh(geo, asset.color, { threshold: 35 });
      root.add(m);
    }
  });
  return [root];
}

export function buildAssetParts(asset) {
  if (asset.kind === 'custom') return customParts(asset);
  const b = BUILDERS[asset.kind] || BUILDERS.cube;
  return b(asset.color);
}

/** Miniatura simples (SVG) para a paleta de assets. */
export const ASSET_ICONS = {
  cube: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
  cylinder: 'M6 6a6 2 0 1 0 12 0a6 2 0 1 0-12 0 M6 6v12a6 2 0 0 0 12 0V6',
  sphere: 'M12 4a8 8 0 1 0 0.01 0z M4 12a8 3 0 0 0 16 0',
  cone: 'M12 3L5 18a7 2.5 0 0 0 14 0z',
  wedge: 'M3 18h18V8z M3 18l4-2h14',
  platform: 'M3 11l9-4 9 4-9 4z M3 11v2l9 4 9-4v-2',
  pillar: 'M9 3h6v18H9z',
  arch: 'M4 20V6h16v14 M8 20V10h8v10',
  crate: 'M5 5h14v14H5z M5 5l14 14 M19 5L5 19',
  barrel: 'M7 4h10v16H7z M7 9h10 M7 15h10',
  rock: 'M4 17l3-8 6-3 6 5 1 6z',
  tree: 'M12 3l6 9H6z M12 12v8',
  bush: 'M4 17a5 5 0 0 1 5-7a5 5 0 0 1 9 2a3 3 0 0 1 2 5z',
  bench: 'M3 12h18 M5 12v6 M19 12v6 M3 8h18',
  lamp: 'M12 21V4 M12 4h5 M9 21h6',
  fence: 'M5 6v14 M19 6v14 M3 10h18 M3 16h18',
  car: 'M3 15v-3l3-4h10l3 4v3z M7 17a1.5 1.5 0 1 0 0.01 0 M17 17a1.5 1.5 0 1 0 0.01 0',
  door: 'M7 21V3h10v18 M14 12h1',
  bed: 'M3 18v-7h18v7 M3 14h18 M6 11V8h5v3',
  nightstand: 'M6 8h12v11H6z M6 13h12 M11 10.5h2',
  wardrobe: 'M5 3h14v18H5z M12 3v18 M10 11v2 M14 11v2',
  desk: 'M3 9h18 M5 9v11 M14 9v11h5V9 M14 14h5',
  sofa: 'M4 11V8h16v3 M2 11h4v6h12v-6h4v7H2z',
  armchair: 'M7 11V7h10v4 M4 11h3v5h10v-5h3v7H4z',
  coffeeTable: 'M3 11h18 M5 11v6 M19 11v6 M5 15h14',
  tv: 'M4 5h16v10H4z M9 19h6 M12 15v4',
  table: 'M3 9h18 M5 9v11 M19 9v11',
  chair: 'M7 3v10h10 M7 13v8 M17 13v8 M7 8h6',
  counter: 'M3 9h18v11H3z M3 12h18 M14 7v2 M14 7h3',
  stove: 'M5 4h14v16H5z M5 9h14 M9 6.5h.01 M15 6.5h.01 M8 13h8v4H8z',
  fridge: 'M6 3h12v18H6z M6 10h12 M9 6v2 M9 13v3',
  toilet: 'M7 3h10v6H7z M6 11h12a6 6 0 0 1-12 0z M10 17v4h4v-4',
  bathtub: 'M3 11h18v4a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z M6 11V6a2 2 0 0 1 4 0',
  basin: 'M4 10h16a8 6 0 0 1-16 0z M12 10V6h3 M10 16v5h4v-5',
  shelf: 'M5 3v18 M19 3v18 M5 8h14 M5 13h14 M5 18h14',
  rug: 'M4 7h16v10H4z M4 10h16 M4 14h16',
  plant: 'M8 14h8l-1 7H9z M12 14V9 M12 9c0-3 3-5 6-5c0 3-3 5-6 5 M12 11c0-2-2-4-5-4c0 2 2 4 5 4',
  window: 'M5 4h14v16H5z M12 4v16 M5 12h14',
  house: 'M3 11l9-7 9 7 M5 10v10h14V10 M10 20v-6h4v6',
  roof: 'M2 17l10-10 10 10z',
  mailbox: 'M12 21v-9 M7 6h10v6H7z',
  trashBin: 'M6 7h12l-1 14H7z M5 7h14 M10 4h4',
  planter: 'M3 14h18v6H3z M8 14a3 3 0 1 1 0-.01 M16 14a3 3 0 1 1 0-.01',
  custom: 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M12 12l8-4.5 M12 12v9 M12 12L4 7.5',
};

export { getMaterial };
