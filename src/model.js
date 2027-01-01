// Modelo de dados do level (JSON serializável) e valores padrão.
import { uid, withDefaults, deepClone } from './util.js';

export const DOC_VERSION = 1;

export const PALETTE = [
  '#ffffff', '#f4f1ea', '#e9e2d4', '#d8cbb3', '#b9a88a', '#8a7a62', '#5b5144',
  '#c0632f', '#d9a441', '#9bb57a', '#5f8f6a', '#6d9bb8', '#4a6a8f', '#b56b7a', '#2f2a24',
];

export const PROC_DEFAULTS = { seed: 1, gapChance: 0, gapLength: 2, heightVar: 0, jitter: 0, segment: 1 };

// Iluminação do level (preset, ângulo do sol em graus, força da luz interna, exibição dos tetos,
// cores do sol e da luz interna; null = cor do preset).
export const LIGHTING_DEFAULTS = { preset: 'editor', sunAngle: 35, interior: 0.8, roofView: 'dotted', sunColor: null, interiorColor: null };

// Teto: sem teto o espaço recebe o sol; com teto fica só com a luz interna e as luzes pontuais.
export const ROOF_DEFAULTS = { enabled: false, thickness: 0.2, color: '#f4f1ea' };

export const DECO_TYPES = {
  none: 'Nenhuma',
  flowers: 'Canteiro de flores',
  rocks: 'Pedras',
  sidewalk: 'Calçada',
  pillars: 'Pilares',
  hedge: 'Cerca viva',
  crates: 'Caixas',
  lamps: 'Postes',
};

export const TYPE_DEFAULTS = {
  corridor: {
    name: 'Corredor',
    points: [],
    closed: false,
    smooth: 0.5,
    width: 4,
    endLevelId: null,
    groupId: null,
    links: { start: null, end: null },
    joins: { start: 'door', end: 'door' },
    rampStyle: 'ramp',
    stepHeight: 0.25,
    floor: { enabled: true, thickness: 0.2, color: '#f4f1ea' },
    walls: { left: true, right: true, height: 3, thickness: 0.3, color: '#ffffff', mode: 'continuous', capStart: false, capEnd: false },
    roof: ROOF_DEFAULTS,
    proc: PROC_DEFAULTS,
    deco: { type: 'none', side: 'both', density: 0.4, color: '#9bb57a', inset: 0.7, seed: 7 },
  },
  wall: {
    name: 'Parede',
    points: [],
    closed: false,
    smooth: 0,
    height: 3,
    thickness: 0.3,
    color: '#ffffff',
    mode: 'continuous',
    proc: PROC_DEFAULTS,
  },
  area: {
    name: 'Área',
    points: [],
    closed: true,
    shape: 'free', // 'circle': 4 nós em arco, editada por centro e raio
    smooth: 0,
    floor: { enabled: true, thickness: 0.2, color: '#f4f1ea' },
    walls: { enabled: true, height: 3, thickness: 0.3, color: '#ffffff', mode: 'continuous' },
    joins: { areas: 'door' },
    noDoorWith: [], // áreas vizinhas com quem esta não abre porta (parede inteira)
    doorWidth: 1.6,
    roof: ROOF_DEFAULTS,
    proc: PROC_DEFAULTS,
    deco: { type: 'none', side: 'inside', density: 0.4, color: '#9bb57a', inset: 0.7, seed: 7 },
  },
  connector: {
    name: 'Escada',
    style: 'stairs',
    x: 0, z: 0, rotY: 0,
    width: 2,
    fromLevelId: null,
    toLevelId: null,
    slope: 1.6,
    stepHeight: 0.25,
    rails: true,
    color: '#e9e2d4',
  },
  asset: {
    name: 'Asset',
    kind: 'cube',
    x: 0, y: 0, z: 0, rotY: 0,
    scale: { x: 1, y: 1, z: 1 },
    color: '#e9e2d4',
    customId: null,
    collider: true,
    // vai até outro andar: a altura sai do andar de topo (+ ajuste) e ignora a escala Y
    topLevelId: null,
    topOffset: 0,
    // preso a outro asset: x, z, y e rotY passam a ser relativos a ele e ele carrega este junto
    parentId: null,
    // modo jogo: como começa ('normal', 'hidden' = escondido até uma regra mostrar, 'open' = porta já aberta)
    startState: 'normal',
  },
  item: {
    name: 'Item',
    kind: 'key',
    x: 0, z: 0, y: 0.6, rotY: 0,
    color: '#d9a441',
    amount: 1, // vida recuperada (kind 'health') ou valor (moedas/gemas)
    hidden: false, // começa escondido (uma regra mostra)
    // quebrável: com hp > 0 o item não é pego; qualquer ataque tira hp e, ao quebrar,
    // ele solta dropCount itens do grupo dropKind
    hp: 0,
    dropKind: 'coin',
    dropCount: 0,
  },
  zone: {
    name: 'Zona',
    x: 0, z: 0, rotY: 0,
    w: 4, d: 4, h: 3,
    color: '#6d9bb8',
    usable: false, // mostra "Usar (F)" quando o player está dentro
    useLabel: 'Usar',
  },
  light: {
    name: 'Luz',
    x: 0, z: 0, y: 2.4, rotY: 0,
    color: '#ffd9a0',
    intensity: 8,
    range: 14,
    shadows: true,
  },
  agent: {
    name: 'Agente',
    role: 'player',
    mode: 'fps',
    x: 0, z: 0, rotY: 0,
    color: '#4a6a8f',
    behavior: 'idle',
    pathId: null,
    params: {},
    // modo jogo: inimigo começa dormindo (invisível) até uma regra "Despertar"
    active: true,
    // raio de guarda (comportamento "Guardar posição")
    guardRadius: 8,
  },
};

// Grupos de item já prontos: o tipo do item é o grupo dele, e as regras podem valer
// para o grupo inteiro ("pegar qualquer Moeda", "ter 5 Estrelas").
export const ITEM_KINDS = {
  key: 'Chave',
  coin: 'Moeda',
  gem: 'Gema',
  star: 'Estrela',
  health: 'Vida',
  orb: 'Orbe',
  crate: 'Caixa',
  vase: 'Vaso',
};

export const ITEM_COLORS = { key: '#d9a441', coin: '#d9a441', gem: '#6d9bb8', star: '#e3c25a', health: '#b56b7a', orb: '#9bb57a', crate: '#a07a52', vase: '#b9825e' };

/** Tipos que já nascem quebráveis (caixa e vaso). */
export const BREAKABLE_KINDS = { crate: { hp: 30, dropKind: 'coin', dropCount: 3 }, vase: { hp: 10, dropKind: 'gem', dropCount: 1 } };

/** Todos os grupos de item do level: os prontos e os criados pelo autor (doc.logic.groups). */
export function itemGroups(doc) {
  const out = Object.entries(ITEM_KINDS).map(([id, name]) => ({ id, name, color: ITEM_COLORS[id], preset: true }));
  for (const g of doc?.logic?.groups || []) if (g?.id && !ITEM_KINDS[g.id]) out.push({ id: g.id, name: g.name || g.id, color: g.color || '#9bb57a', preset: false });
  return out;
}

export const ASSET_KINDS = {
  cube: 'Cubo',
  cylinder: 'Cilindro',
  sphere: 'Esfera',
  cone: 'Cone',
  wedge: 'Rampa (cunha)',
  platform: 'Plataforma',
  pillar: 'Pilar',
  arch: 'Arco',
  crate: 'Caixa',
  barrel: 'Barril',
  rock: 'Pedra',
  tree: 'Árvore',
  bush: 'Arbusto',
  bench: 'Banco',
  lamp: 'Poste',
  fence: 'Cerca',
  car: 'Carro (prop)',
  door: 'Porta',
  // kit casa
  bed: 'Cama',
  nightstand: 'Criado-mudo',
  wardrobe: 'Guarda-roupa',
  desk: 'Escrivaninha',
  sofa: 'Sofá',
  armchair: 'Poltrona',
  coffeeTable: 'Mesa de centro',
  tv: 'TV com rack',
  table: 'Mesa de jantar',
  chair: 'Cadeira',
  counter: 'Bancada com pia',
  stove: 'Fogão',
  fridge: 'Geladeira',
  toilet: 'Vaso sanitário',
  bathtub: 'Banheira',
  basin: 'Pia com espelho',
  shelf: 'Estante',
  rug: 'Tapete',
  plant: 'Vaso de planta',
  window: 'Janela',
  // kit rua e vila
  house: 'Casa (bloco)',
  roof: 'Telhado',
  mailbox: 'Caixa de correio',
  trashBin: 'Lixeira',
  planter: 'Floreira',
  custom: 'Modelo importado',
};

// Parâmetros de gameplay por tipo de agente.
export const AGENT_MODES = {
  player: {
    fps: { label: 'FPS', params: { speed: 6, sprint: 1.6, jump: 6.5, gravity: 20, eyeHeight: 1.6, sensitivity: 1, health: 100, fireRate: 6, damage: 25 } },
    platform: { label: 'Plataforma', params: { speed: 7, jump: 9, gravity: 26, doubleJump: true, airControl: 0.6, health: 100, cameraDistance: 10, stompDamage: 50 } },
    car: { label: 'Carro', params: { maxSpeed: 24, accel: 16, brake: 30, turnRate: 2.4, grip: 0.85, health: 100, ramDamage: 40 } },
  },
  enemy: {
    shooter: { label: 'Atirador (FPS)', params: { speed: 3, range: 24, fireRate: 1.2, damage: 10, health: 50, projectileSpeed: 18, accuracy: 0.9 } },
    arcade: { label: 'Arcade', params: { speed: 4.5, range: 14, damage: 20, health: 30, jumpy: true } },
    car: { label: 'Carro', params: { maxSpeed: 16, accel: 10, turnRate: 2, damage: 30, health: 80, range: 30 } },
  },
};

export const BEHAVIORS = {
  idle: 'Parado',
  wander: 'Vagar',
  patrol: 'Patrulhar caminho',
  chase: 'Perseguir',
  guard: 'Guardar posição',
  flee: 'Fugir do player',
};

// Lógica do jogo (modo de jogo + regras quando/se/então + script opcional).
export const LOGIC_DEFAULTS = {
  goal: { type: 'killAll', zoneId: null, seconds: 60, group: 'coin', count: 5 },
  timeLimit: 0,
  rules: [],
  groups: [], // grupos de item criados pelo autor: { id, name, color }
  script: '',
  scriptEnabled: false,
};

export function makeLevel(name, elevation) {
  return { id: uid('lvl'), name, elevation, visible: true };
}

export function makeObject(type, props = {}) {
  const base = deepClone(TYPE_DEFAULTS[type]);
  const obj = { id: uid(type.slice(0, 3)), type, ...base, ...deepClone(props) };
  return normalizeObject(obj);
}

export function normalizeObject(obj) {
  withDefaults(obj, TYPE_DEFAULTS[obj.type] || {});
  if (obj.type === 'agent') {
    const def = AGENT_MODES[obj.role]?.[obj.mode];
    if (!def) {
      obj.mode = Object.keys(AGENT_MODES[obj.role] || AGENT_MODES.player)[0];
    }
    withDefaults(obj.params, AGENT_MODES[obj.role][obj.mode].params);
  }
  // paredes, corredores e áreas podem ir até outro andar (altura acompanha a elevação)
  if (['wall', 'corridor', 'area'].includes(obj.type)) withDefaults(obj, { topLevelId: null, topOffset: 0 });
  // script próprio (modo avançado): player, inimigos, assets, itens e zonas
  if (['agent', 'asset', 'item', 'zone'].includes(obj.type)) withDefaults(obj, { script: '', scriptEnabled: true });
  return obj;
}

export function emptyDoc() {
  const l0 = makeLevel('Térreo', 0);
  return {
    version: DOC_VERSION,
    name: 'Novo level',
    settings: { gridSize: 1, snap: true, otherLevels: 'ghost', solidGround: true, lighting: { ...LIGHTING_DEFAULTS } },
    levels: [l0],
    activeLevelId: l0.id,
    objects: [],
    customAssets: {},
    // kit de objetos padrões do mapa (src/kits.js): a paleta mostra os objetos dele primeiro
    kit: null,
    logic: JSON.parse(JSON.stringify(LOGIC_DEFAULTS)),
  };
}

export function normalizeDoc(doc) {
  const d = withDefaults(doc, emptyDoc());
  if (!d.levels.length) d.levels.push(makeLevel('Térreo', 0));
  if (!d.levels.find((l) => l.id === d.activeLevelId)) d.activeLevelId = d.levels[0].id;
  d.objects = d.objects.filter((o) => TYPE_DEFAULTS[o.type]).map(normalizeObject);
  withDefaults(d.logic, LOGIC_DEFAULTS);
  if (!Array.isArray(d.logic.rules)) d.logic.rules = [];
  if (!Array.isArray(d.logic.groups)) d.logic.groups = [];
  return d;
}
