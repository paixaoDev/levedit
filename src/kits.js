// Kits de objetos padrões: ao começar um mapa a pessoa escolhe um tema (casa, rua e vila)
// e a paleta de assets passa a mostrar primeiro os objetos desse tema, com cores
// prontas, e conjuntos (um móvel principal com os outros presos nele) para montar
// um cômodo com um clique. Cada objeto continua sendo um asset comum do editor: o
// mesmo tipo usado várias vezes reaproveita a mesma geometria.
import { emptyDoc, makeObject, ASSET_KINDS as KIT_LABELS } from './model.js';

/** Cor padrão de cada tipo de objeto dos kits. */
export const KIND_COLORS = {
  bed: '#6d9bb8', nightstand: '#b9a88a', wardrobe: '#d8cbb3', desk: '#b9a88a',
  sofa: '#5f8f6a', armchair: '#d9a441', coffeeTable: '#8a7a62', tv: '#5b5144',
  table: '#b9a88a', chair: '#8a7a62', counter: '#f4f1ea', stove: '#ffffff', fridge: '#ffffff',
  toilet: '#ffffff', bathtub: '#ffffff', basin: '#ffffff', shelf: '#b9a88a', rug: '#b56b7a',
  plant: '#5f8f6a', window: '#ffffff', door: '#b9a88a',
  house: '#f4f1ea', roof: '#c0632f', mailbox: '#4a6a8f', trashBin: '#5f8f6a', planter: '#9bb57a',
  tree: '#5f8f6a', bush: '#9bb57a', lamp: '#5b5144', bench: '#b9a88a', fence: '#ffffff', car: '#c0632f',
};

const P = Math.PI;

/**
 * Conjuntos: a primeira peça é a principal; as outras ficam presas nela (parentId),
 * com x/z/rotY relativos. Mover ou girar a principal leva o conjunto inteiro.
 */
export const KITS = {
  house: {
    name: 'Casa',
    description: 'Cômodos e móveis: quarto, sala, cozinha e banheiro.',
    kinds: ['bed', 'nightstand', 'wardrobe', 'desk', 'sofa', 'armchair', 'coffeeTable', 'tv', 'table', 'chair',
      'counter', 'stove', 'fridge', 'toilet', 'bathtub', 'basin', 'shelf', 'rug', 'plant', 'window', 'door'],
    sets: {
      bedroom: {
        name: 'Quarto', icon: 'bed',
        pieces: [
          { kind: 'bed' },
          { kind: 'nightstand', x: -1.05, z: -0.78 },
          { kind: 'nightstand', x: 1.05, z: -0.78 },
          { kind: 'rug', x: 0, z: 0.9, sx: 1.1, sz: 1 },
        ],
      },
      living: {
        name: 'Sala', icon: 'sofa',
        pieces: [
          { kind: 'sofa' },
          { kind: 'rug', z: 1.35 },
          { kind: 'coffeeTable', z: 1.35 },
          { kind: 'armchair', x: 1.75, z: 1.4, rotY: -P / 2 },
          { kind: 'tv', z: 3.1, rotY: P },
          { kind: 'plant', x: -1.35, z: -0.15 },
        ],
      },
      kitchen: {
        name: 'Cozinha', icon: 'stove',
        pieces: [
          { kind: 'counter' },
          { kind: 'stove', x: 1.25 },
          { kind: 'fridge', x: -1.3, z: -0.05 },
          { kind: 'table', z: 2.2 },
          { kind: 'chair', x: -0.45, z: 1.55 },
          { kind: 'chair', x: 0.45, z: 1.55 },
          { kind: 'chair', x: -0.45, z: 2.85, rotY: P },
          { kind: 'chair', x: 0.45, z: 2.85, rotY: P },
        ],
      },
      bathroom: {
        name: 'Banheiro', icon: 'bathtub',
        pieces: [
          { kind: 'bathtub', rotY: P / 2 },
          { kind: 'toilet', x: -0.95, z: 1.3, rotY: P / 2 },
          { kind: 'basin', x: 0.95, z: 1.3, rotY: -P / 2 },
        ],
      },
      office: {
        name: 'Escritório', icon: 'desk',
        pieces: [
          { kind: 'desk' },
          { kind: 'chair', z: 0.55, rotY: P },
          { kind: 'shelf', x: 1.4, z: -0.1 },
          { kind: 'plant', x: -0.95, z: 0 },
        ],
      },
    },
  },
  village: {
    name: 'Rua e vila',
    description: 'Casas prontas, telhados e objetos de rua para montar quarteirões.',
    kinds: ['house', 'roof', 'tree', 'bush', 'planter', 'lamp', 'bench', 'fence', 'mailbox', 'trashBin', 'car'],
    sets: {
      lot: {
        name: 'Lote com casa', icon: 'house',
        pieces: [
          { kind: 'house' },
          { kind: 'mailbox', x: 2.4, z: 4 },
          { kind: 'tree', x: -4.2, z: 1.5 },
          { kind: 'bush', x: 3.6, z: 2.8 },
          { kind: 'fence', x: -2, z: 4.2 },
        ],
      },
      sidewalk: {
        name: 'Calçada', icon: 'lamp',
        pieces: [
          { kind: 'lamp' },
          { kind: 'bench', x: 2, z: 0.2 },
          { kind: 'trashBin', x: 3.4, z: 0.1 },
          { kind: 'planter', x: -2, z: 0.2 },
        ],
      },
    },
  },
};

/** Kit do mapa (ou null). */
export function kitOf(doc) {
  return KITS[doc?.kit] || null;
}

/** Cor padrão de um tipo (kits), senão a cor indicada. */
export function kindColor(kind, fallback = '#e9e2d4') {
  return KIND_COLORS[kind] || fallback;
}

/**
 * Cria os objetos de um conjunto em (x, z) girado em rotY. A primeira peça é a
 * principal e as outras ficam presas nela. Devolve [principal, ...presas].
 */
export function makeSet(kitId, setId, { x = 0, z = 0, rotY = 0, levelId, names = {} } = {}) {
  const def = KITS[kitId]?.sets?.[setId];
  if (!def) return [];
  const [main, ...rest] = def.pieces;
  const count = (k) => { names[k] = (names[k] || 0) + 1; return names[k]; };
  const label = (k) => `${KIT_LABELS[k] || k} ${count(k)}`;
  const piece = (p, extra) => makeObject('asset', {
    name: label(p.kind), kind: p.kind, color: p.color || kindColor(p.kind), levelId,
    scale: { x: p.sx ?? 1, y: p.sy ?? 1, z: p.sz ?? 1 }, ...extra,
  });
  const parent = piece(main, { x, z, rotY: rotY + (main.rotY || 0) });
  parent.name = `${def.name} · ${parent.name}`;
  const kids = rest.map((p) => piece(p, { x: p.x || 0, z: p.z || 0, y: p.y || 0, rotY: p.rotY || 0, parentId: parent.id }));
  // as presas são relativas à principal: se ela nasce girada, desfaz o giro próprio dela
  if (main.rotY) {
    const c = Math.cos(-main.rotY), s = Math.sin(-main.rotY);
    for (const k of kids) {
      const kx = k.x, kz = k.z;
      k.x = kx * c + kz * s; k.z = -kx * s + kz * c;
      k.rotY -= main.rotY;
    }
  }
  return [parent, ...kids];
}

/** Contorno retangular de área. */
const rect = (x0, z0, x1, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];

/** Mapa novo com o kit escolhido; com starter, já vem com um exemplo montado. */
export function kitDoc(kitId, { starter = true } = {}) {
  const doc = emptyDoc();
  if (!KITS[kitId]) return doc;
  doc.kit = kitId;
  doc.name = KITS[kitId].name;
  if (starter) (STARTERS[kitId] || (() => {}))(doc);
  return doc;
}

const STARTERS = {
  // Casa térrea de 12 × 9,5 m: sala e cozinha na frente, quarto, banheiro e escritório atrás,
  // portas automáticas entre os cômodos vizinhos e um caminho de entrada até a sala.
  house(doc) {
    doc.name = 'Casa';
    doc.settings.lighting = { ...doc.settings.lighting, preset: 'day' };
    const levelId = doc.activeLevelId;
    const objs = doc.objects;
    const names = {};
    const walls = { enabled: true, height: 2.8, thickness: 0.2, color: '#ffffff', mode: 'continuous' };
    const room = (name, pts, floor) => {
      const o = makeObject('area', { name, levelId, points: pts, walls, doorWidth: 1, floor: { enabled: true, thickness: 0.15, color: floor } });
      objs.push(o);
      return o;
    };
    const sala = room('Sala', rect(-6, 0, 1, 5), '#e9e2d4');
    const cozinha = room('Cozinha', rect(1, 0, 6, 5), '#f4f1ea');
    const q1 = room('Quarto 1', rect(-6, -4.5, -1.5, 0), '#d8cbb3');
    const banho = room('Banheiro', rect(-1.5, -4.5, 1.5, 0), '#ffffff');
    const esc = room('Escritório', rect(1.5, -4.5, 6, 0), '#d8cbb3');
    // banheiro só abre para a sala; quarto e escritório também não se abrem para ele
    banho.noDoorWith = [q1.id, esc.id, cozinha.id];
    void sala;
    objs.push(makeObject('corridor', {
      name: 'Entrada', levelId, points: [{ x: -0.5, z: 9 }, { x: -0.5, z: 3.5 }], width: 1.6, smooth: 0,
      walls: { left: false, right: false, height: 2.8, thickness: 0.2, color: '#ffffff', mode: 'continuous', capStart: false, capEnd: false },
      floor: { enabled: true, thickness: 0.15, color: '#b9a88a' },
    }));
    const put = (setId, x, z, rotY = 0) => objs.push(...makeSet('house', setId, { x, z, rotY, levelId, names }));
    put('living', -5.35, 3.2, P / 2);
    put('kitchen', 3.5, 4.55, P);
    put('bedroom', -3.75, -3.35);
    put('bathroom', 0, -3.85);
    put('office', 3.75, -4);
    objs.push(makeObject('agent', { name: 'Player 1', role: 'player', mode: 'fps', levelId, x: -0.5, z: 8.2, rotY: P }));
  },

  // Rua com calçadas e dez lotes iguais (a mesma casa repetida, com cores diferentes).
  village(doc) {
    doc.name = 'Vila';
    doc.settings.lighting = { ...doc.settings.lighting, preset: 'day' };
    const levelId = doc.activeLevelId;
    const objs = doc.objects;
    const names = {};
    objs.push(makeObject('corridor', {
      name: 'Rua', levelId, points: [{ x: -34, z: 0 }, { x: 34, z: 0 }], width: 8, smooth: 0,
      walls: { left: false, right: false, height: 3, thickness: 0.3, color: '#ffffff', mode: 'continuous', capStart: false, capEnd: false },
      floor: { enabled: true, thickness: 0.2, color: '#d8cbb3' },
      deco: { type: 'sidewalk', side: 'both', density: 0.4, color: '#e9e2d4', inset: 0.7, seed: 7 },
    }));
    const colors = ['#f4f1ea', '#e9e2d4', '#d9a441', '#9bb57a', '#6d9bb8'];
    let i = 0;
    for (const side of [-1, 1]) {
      for (const x of [-26, -13, 0, 13, 26]) {
        const set = makeSet('village', 'lot', { x, z: side * 11, rotY: side < 0 ? 0 : P, levelId, names });
        set[0].color = colors[i % colors.length];
        objs.push(...set);
        i++;
      }
      for (const x of [-19.5, 6.5]) objs.push(...makeSet('village', 'sidewalk', { x, z: side * 5.2, rotY: side < 0 ? 0 : P, levelId, names }));
    }
    objs.push(makeObject('agent', { name: 'Player 1', role: 'player', mode: 'fps', levelId, x: -30, z: 0, rotY: P / 2 }));
  },
};
