// Construção por clique e arraste (ferramenta Construir): lógica pura, sem Three.js.
// Clicar numa casa vazia da grade cria a primeira peça de uma sequência; clicar de
// novo faz a peça crescer para a próxima (casa → sobrado → torre → torre de vigia).
// Shift+clique volta um passo (e remove na primeira). Arrastar desenha um muro pelas
// linhas da grade. Tudo vira objeto normal do editor (asset ou parede), editável depois.

/** Tamanho-base das peças de construção (as casas são modeladas com 4 × 4 m). */
export const BUILD_UNIT = 4;

/**
 * Sequências de crescimento. Cada passo é um asset: kind + escala Y (a escala X/Z
 * acompanha o tamanho da casa da grade). `fit` diz se a pegada segue a casa da grade.
 */
export const BUILD_SETS = {
  casa: {
    label: 'Casa',
    hint: 'Casa térrea, sobrado, torre e torre de vigia (com topo andável)',
    color: '#f4f1ea',
    steps: [
      { kind: 'cottage', label: 'Casa térrea' },
      { kind: 'townhouse', label: 'Sobrado' },
      { kind: 'tower', label: 'Torre' },
      { kind: 'watchtower', label: 'Torre de vigia' },
    ],
    fit: true,
    unit: BUILD_UNIT,
  },
  bloco: {
    label: 'Bloco',
    hint: 'Blocagem: degrau, cobertura, parede alta e plataforma',
    color: '#e9e2d4',
    steps: [
      { kind: 'cube', sy: 0.5, label: 'Degrau (0,5 m)' },
      { kind: 'cube', sy: 1.2, label: 'Cobertura (1,2 m)' },
      { kind: 'cube', sy: 2.5, label: 'Bloco (2,5 m)' },
      { kind: 'cube', sy: 4, label: 'Plataforma alta (4 m)' },
    ],
    fit: true,
    unit: 1,
  },
  verde: {
    label: 'Natureza',
    hint: 'Arbusto, árvore, árvore grande e pedra',
    color: '#9bb57a',
    steps: [
      { kind: 'bush', sy: 1.5, label: 'Arbusto' },
      { kind: 'tree', sy: 1, label: 'Árvore' },
      { kind: 'tree', sy: 1.6, label: 'Árvore grande' },
      { kind: 'rock', sy: 2.2, label: 'Pedra', color: '#b9a88a' },
    ],
    fit: false,
  },
};

/** Alturas do muro: clicar num muro alterna entre elas. */
export const WALL_STEPS = [
  { height: 1.1, thickness: 0.3, label: 'Mureta' },
  { height: 2.2, thickness: 0.4, label: 'Muro' },
  { height: 4, thickness: 0.9, label: 'Muralha' },
];

const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

/** Escala de um passo para a casa da grade `cell` (m). */
export function stepScale(setId, index, cell) {
  const set = BUILD_SETS[setId];
  const st = set.steps[index];
  const sy = st.sy ?? 1;
  if (!set.fit) return { x: sy, y: sy, z: sy };
  const s = cell / set.unit;
  return { x: s, y: sy, z: s };
}

/** Em qual sequência (e passo) um asset está, ou null. Vale para assets postos à mão também. */
export function stageOf(o) {
  if (o?.type !== 'asset') return null;
  for (const [id, set] of Object.entries(BUILD_SETS)) {
    const i = set.steps.findIndex((st) => st.kind === o.kind && (st.sy == null || near(o.scale?.y ?? 1, st.sy)));
    if (i >= 0) return { set: id, index: i };
  }
  // cubo com outra altura: entra na sequência Bloco no passo de altura mais próxima
  if (o.kind === 'cube') {
    const steps = BUILD_SETS.bloco.steps;
    let best = 0;
    steps.forEach((st, i) => { if (Math.abs(st.sy - o.scale.y) < Math.abs(steps[best].sy - o.scale.y)) best = i; });
    return { set: 'bloco', index: best };
  }
  return null;
}

/**
 * O que o clique faz num asset: o passo seguinte (volta ao primeiro depois do último)
 * ou, com `back`, o anterior (null = remover).
 */
export function nextStage(stage, back = false) {
  const n = BUILD_SETS[stage.set].steps.length;
  if (back) return stage.index > 0 ? { set: stage.set, index: stage.index - 1 } : null;
  return { set: stage.set, index: (stage.index + 1) % n };
}

/** Propriedades de asset de um passo (para criar ou trocar o passo de um asset). */
export function stepProps(setId, index, cell) {
  const set = BUILD_SETS[setId];
  const st = set.steps[index];
  return { kind: st.kind, scale: stepScale(setId, index, cell), label: st.label, color: st.color || set.color };
}

// ---------------------------------------------------------------- grade

/** Casa da grade (índices) que contém o ponto. Os centros ficam em (i + ½) · cell. */
export function cellAt(p, cell) {
  return { i: Math.floor(p.x / cell), j: Math.floor(p.z / cell) };
}

export function cellCenter(c, cell) {
  return { x: (c.i + 0.5) * cell, z: (c.j + 0.5) * cell };
}

/** Canto da grade mais próximo (os muros correm pelas linhas da grade). */
export function cornerAt(p, cell) {
  return { x: Math.round(p.x / cell) * cell, z: Math.round(p.z / cell) * cell };
}

/** Asset de construção cujo centro está na casa da grade, se houver. */
export function assetInCell(objects, c, cell, levelId) {
  const ctr = cellCenter(c, cell);
  const tol = cell * 0.45;
  let best = null, bd = Infinity;
  for (const o of objects) {
    if (o.type !== 'asset' || o.levelId !== levelId || o.parentId || !stageOf(o)) continue;
    const d = Math.max(Math.abs(o.x - ctr.x), Math.abs(o.z - ctr.z));
    if (d < tol && d < bd) { best = o; bd = d; }
  }
  return best;
}

/**
 * Direção da cumeeira de uma casa nova: segue os vizinhos (casas lado a lado
 * formam uma fileira com o telhado corrido). 0 = cumeeira em X, π/2 = em Z.
 */
export function ridgeRotation(objects, c, cell, levelId) {
  const has = (di, dj) => {
    const o = assetInCell(objects, { i: c.i + di, j: c.j + dj }, cell, levelId);
    return o && stageOf(o)?.set === 'casa';
  };
  const alongX = (has(-1, 0) ? 1 : 0) + (has(1, 0) ? 1 : 0);
  const alongZ = (has(0, -1) ? 1 : 0) + (has(0, 1) ? 1 : 0);
  return alongZ > alongX ? Math.PI / 2 : 0;
}

/** Casas com telhado de duas águas (as torres são simétricas e não giram). */
export const GABLED = new Set(['cottage', 'townhouse']);

/**
 * Novas rotações das casas de duas águas na casa `c` e nas quatro vizinhas, para
 * a cumeeira correr ao longo da fileira. Retorna [{ id, rotY }] só do que muda.
 */
export function ridgeUpdates(objects, c, cell, levelId) {
  const out = [];
  for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const cc = { i: c.i + di, j: c.j + dj };
    const o = assetInCell(objects, cc, cell, levelId);
    if (!o || !GABLED.has(o.kind)) continue;
    const r = ridgeRotation(objects, cc, cell, levelId);
    const cur = ((o.rotY % Math.PI) + Math.PI) % Math.PI;
    if (Math.abs(cur - r) > 1e-3) out.push({ id: o.id, rotY: r });
  }
  return out;
}

// ---------------------------------------------------------------- muro arrastado

/**
 * Acrescenta o canto `c` ao traçado do muro andando só na horizontal/vertical
 * (passa pelos cantos do meio). Voltar sobre o último trecho apaga o trecho.
 * Muda `path` (lista de cantos) e retorna ele.
 */
export function extendPath(path, c, cell) {
  const key = (p) => `${Math.round(p.x / cell)},${Math.round(p.z / cell)}`;
  let last = path[path.length - 1];
  if (!last) { path.push({ x: c.x, z: c.z }); return path; }
  let guard = 0;
  while (key(last) !== key(c) && guard++ < 400) {
    const dx = c.x - last.x, dz = c.z - last.z;
    const step = Math.abs(dx) >= Math.abs(dz)
      ? { x: last.x + Math.sign(dx) * cell, z: last.z }
      : { x: last.x, z: last.z + Math.sign(dz) * cell };
    const prev = path[path.length - 2];
    if (prev && key(prev) === key(step)) path.pop();
    else path.push(step);
    last = path[path.length - 1];
  }
  return path;
}

/** Tira cantos do meio de trechos retos; fecha o traçado se ele volta ao começo. */
export function simplifyPath(path) {
  let pts = path.map((p) => ({ x: p.x, z: p.z }));
  let closed = false;
  if (pts.length >= 4) {
    const a = pts[0], b = pts[pts.length - 1];
    if (Math.hypot(a.x - b.x, a.z - b.z) < 1e-6) { closed = true; pts.pop(); }
  }
  const straight = (a, b, c) => Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) < 1e-6;
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[i - 1];
    const next = closed ? pts[(i + 1) % n] : pts[i + 1];
    if (prev && next && straight(prev, pts[i], next)) continue;
    out.push(pts[i]);
  }
  return { points: out, closed: closed && out.length >= 3 };
}

/** Passo de muro de uma parede (pela altura mais próxima). */
export function wallStageOf(o) {
  if (o?.type !== 'wall') return -1;
  let best = 0;
  WALL_STEPS.forEach((st, i) => { if (Math.abs(st.height - o.height) < Math.abs(WALL_STEPS[best].height - o.height)) best = i; });
  return best;
}
