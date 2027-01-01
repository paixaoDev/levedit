// Exportação da cena como GLB leve.
//
// O que deixa o arquivo pequeno:
// - Objetos repetidos (mesmo tipo, cor e escala) viram UM modelo no arquivo,
//   e cada cópia é só um nó com posição/rotação/escala apontando para ele.
//   Blender importa como "linked duplicates", Godot/Unity como a mesma malha.
// - Um material por cor (sem as variações de fantasma/seleção do editor).
// - Só posição + normal (sem UV, que o editor não usa) e vértices indexados.
// - Nada do editor: contornos, marcadores, zonas, agentes, gêmeos de profundidade.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const EPS = 1e-4;

/**
 * Monta uma cena limpa para exportar.
 * @param {Iterable<[string, THREE.Object3D]>} objects pares id -> grupo do viewport
 * @param {object} doc documento do editor
 * @returns {{ scene: THREE.Group, stats: { objects: number, models: number, reused: number, copies: number } }}
 */
export function buildExportScene(objects, doc) {
  const ctx = new ExportContext();
  const scene = new THREE.Group();
  scene.name = doc.name || 'Level';
  const levelNodes = new Map();
  const levelNode = (id) => {
    if (!levelNodes.has(id)) {
      const lvl = doc.levels.find((l) => l.id === id);
      const g = new THREE.Group();
      g.name = lvl?.name || 'Level';
      levelNodes.set(id, g);
    }
    return levelNodes.get(id);
  };
  const byId = new Map(doc.objects.map((o) => [o.id, o]));
  let count = 0;

  for (const [id, group] of objects) {
    const o = byId.get(id);
    if (!o || o.type === 'agent' || o.type === 'zone') continue;
    const lvl = doc.levels.find((l) => l.id === o.levelId);
    if (lvl && lvl.visible === false) continue;
    group.updateMatrixWorld(true);
    const nodes = ctx.exportObject(o, group);
    if (!nodes.length) continue;
    count++;
    const parent = levelNode(o.levelId);
    for (const n of nodes) parent.add(n);
  }
  // níveis na ordem do documento
  for (const l of doc.levels) if (levelNodes.has(l.id)) scene.add(levelNodes.get(l.id));
  for (const [id, g] of levelNodes) if (!g.parent) scene.add(g);

  const stats = ctx.stats();
  stats.objects = count;
  return { scene, stats };
}

class ExportContext {
  constructor() {
    this.materials = new Map(); // chave -> material limpo
    this.clean = new WeakMap(); // geometria compartilhada -> versão limpa/indexada
    this.prefabs = new Map(); // assinatura -> { geometry, materials, uses }
    this.names = new Map(); // nome base -> quantidade (para nomes únicos de modelo)
  }

  stats() {
    const list = [...this.prefabs.values()];
    const reusedList = list.filter((p) => p.uses > 1);
    return {
      models: list.length,
      reused: reusedList.length,
      copies: reusedList.reduce((a, p) => a + p.uses, 0),
    };
  }

  /** Material limpo do glTF para um mesh do editor (um por cor). */
  material(mesh) {
    const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const basic = !mesh.userData.baseColor && src?.isMeshBasicMaterial;
    const color = mesh.userData.baseColor
      ? new THREE.Color(mesh.userData.baseColor)
      : (src?.color?.clone() || new THREE.Color('#ffffff'));
    const roof = !!mesh.userData.roof;
    const hex = color.getHexString();
    const key = `${basic ? 'unlit' : 'std'}|${hex}|${roof ? 'roof' : ''}`;
    let m = this.materials.get(key);
    if (!m) {
      m = basic
        ? new THREE.MeshBasicMaterial({ color })
        : new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, side: roof ? THREE.DoubleSide : THREE.FrontSide });
      m.name = `${basic ? 'luz' : 'cor'}_${hex}${roof ? '_teto' : ''}`;
      this.materials.set(key, m);
    }
    return m;
  }

  /** Meshes exportáveis de um grupo (pula coisas só do editor). */
  collect(group) {
    const out = [];
    const lights = [];
    const walk = (node) => {
      if (node.userData.editorOnly || node.userData.isDepthTwin || node.userData.zoneFill) return;
      if (node.isLight) { if (node.isPointLight || node.isSpotLight) lights.push(node); return; }
      if (node.isLine || node.isLineSegments || node.isPoints || node.isSprite) return;
      if (node !== group && node.visible === false && !node.userData.roof) return;
      if (node.isMesh && node.geometry?.attributes?.position?.count) out.push(node);
      for (const c of node.children) walk(c);
    };
    walk(group);
    return { meshes: out, lights };
  }

  /** Versão limpa (posição + normal, indexada) de uma geometria, com cache. */
  cleanGeometry(geo) {
    let g = this.clean.get(geo);
    if (!g) {
      g = stripAndIndex(geo, null);
      this.clean.set(geo, g);
    }
    return g;
  }

  exportObject(o, group) {
    const { meshes, lights } = this.collect(group);
    const nodes = [];
    const extras = { levedit: { id: o.id, type: o.type, ...(o.kind ? { kind: o.kind } : {}) } };

    if (meshes.length) {
      const allShared = meshes.every((m) => m.geometry.__shared);
      if (allShared) {
        // objeto montado só com peças padrão: vira (ou reaproveita) um modelo
        const frame = findFrame(group, meshes);
        const inv = frame.matrixWorld.clone().invert();
        const node = this.instance(o, meshes, frame.matrixWorld, inv);
        if (node) { node.userData = extras; nodes.push(node); }
      } else {
        // geometria própria (corredores, paredes, áreas, escadas): exporta como está
        const root = new THREE.Group();
        root.name = o.name || o.type;
        root.userData = extras;
        for (const m of meshes) {
          const n = this.uniqueMesh(m);
          if (n) root.add(n);
        }
        if (root.children.length === 1 && !lights.length) {
          const only = root.children[0];
          only.name = root.name;
          only.userData = extras;
          nodes.push(only);
        } else if (root.children.length) nodes.push(root);
      }
    }
    for (const l of lights) {
      const c = l.clone(false);
      c.visible = true;
      c.castShadow = false;
      c.name = `${o.name || 'Luz'} (luz)`;
      c.userData = extras;
      l.getWorldPosition(c.position);
      nodes.push(c);
    }
    return nodes;
  }

  /** Cópia de um modelo (prefab): cria o modelo na primeira vez, depois só referencia. */
  instance(o, meshes, frameMatrix, inv) {
    const parts = meshes.map((m) => {
      const rel = inv.clone().multiply(m.matrixWorld);
      return { m, rel, mat: this.material(m) };
    });
    const sig = parts.map((p) => `${p.mat.uuid}|${p.m.geometry.uuid}|${matrixKey(p.rel)}`).join(';');
    let pf = this.prefabs.get(sig);
    if (!pf) {
      pf = this.buildPrefab(o, parts);
      this.prefabs.set(sig, pf);
    }
    pf.uses++;
    const mesh = new THREE.Mesh(pf.geometry, pf.materials.length === 1 ? pf.materials[0] : pf.materials);
    mesh.name = o.name || pf.geometry.name;
    if (!setTRS(mesh, frameMatrix)) {
      // transformação com cisalhamento (escala não uniforme + rotação de filho):
      // não cabe em um nó glTF, então assa a geometria só para esta cópia
      const g = pf.geometry.clone();
      g.applyMatrix4(frameMatrix);
      mesh.geometry = g;
      mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.set(1, 1, 1);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  buildPrefab(o, parts) {
    // agrupa peças por material (uma primitiva por cor)
    const byMat = new Map();
    for (const p of parts) {
      if (!byMat.has(p.mat)) byMat.set(p.mat, []);
      byMat.get(p.mat).push(stripAndIndex(p.m.geometry, p.rel, false));
    }
    const materials = [...byMat.keys()];
    const geos = materials.map((mat) => {
      const list = byMat.get(mat);
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      return mergeVertices(merged, EPS);
    });
    const geometry = geos.length === 1 ? geos[0] : mergeGeometries(geos, true);
    const base = o.type === 'asset' ? (o.kind === 'custom' ? (o.name || 'modelo') : o.kind) : (o.kind || o.type);
    const n = (this.names.get(base) || 0) + 1;
    this.names.set(base, n);
    geometry.name = n === 1 ? base : `${base}_${n}`;
    return { geometry, materials, uses: 0 };
  }

  /** Mesh com geometria própria (ou compartilhada dentro de um objeto único). */
  uniqueMesh(m) {
    const mat = this.material(m);
    const mesh = new THREE.Mesh(m.geometry.__shared ? this.cleanGeometry(m.geometry) : stripAndIndex(m.geometry, null), mat);
    mesh.name = m.userData.roof ? 'Teto' : m.userData.floor ? 'Piso' : (m.name || '');
    if (!setTRS(mesh, m.matrixWorld)) {
      mesh.geometry = stripAndIndex(m.geometry, m.matrixWorld);
      mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.set(1, 1, 1);
    }
    return mesh;
  }
}

/**
 * Nó de referência do objeto: desce enquanto há um único filho com meshes
 * (ex.: o "corpo" escalado dos assets), para que a escala fique no nó e não
 * na geometria. Assim caixas com escalas diferentes ainda dividem o modelo.
 */
function findFrame(group, meshes) {
  const set = new Set(meshes);
  const contains = (node) => {
    let found = false;
    node.traverse((c) => { if (set.has(c)) found = true; });
    return found;
  };
  let node = group;
  for (;;) {
    if (set.has(node)) return node.parent || node;
    const kids = node.children.filter(contains);
    if (kids.length !== 1 || set.has(kids[0])) return node;
    node = kids[0];
  }
}

/** Copia só posição e normal, aplica a matriz (se houver) e indexa. */
function stripAndIndex(geo, matrix, index = true) {
  let src = geo.index ? geo.toNonIndexed() : geo;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', src.attributes.position.clone());
  if (src.attributes.normal) g.setAttribute('normal', src.attributes.normal.clone());
  if (matrix) {
    g.applyMatrix4(matrix);
    if (matrix.determinant() < 0) flipWinding(g);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  return index ? mergeVertices(g, EPS) : g;
}

function flipWinding(g) {
  const pos = g.attributes.position, nor = g.attributes.normal;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    for (const a of [pos, nor]) {
      if (!a) continue;
      for (let k = 0; k < a.itemSize; k++) {
        const t = a.array[(i + 1) * a.itemSize + k];
        a.array[(i + 1) * a.itemSize + k] = a.array[(i + 2) * a.itemSize + k];
        a.array[(i + 2) * a.itemSize + k] = t;
      }
    }
  }
}

function matrixKey(m) {
  return m.elements.map((v) => Math.round(v / EPS)).join(',');
}

const _m = new THREE.Matrix4();
/** Decompõe em posição/rotação/escala; false se a matriz não cabe em TRS. */
function setTRS(obj, matrix) {
  matrix.decompose(obj.position, obj.quaternion, obj.scale);
  _m.compose(obj.position, obj.quaternion, obj.scale);
  for (let i = 0; i < 16; i++) if (Math.abs(_m.elements[i] - matrix.elements[i]) > 1e-4) return false;
  return true;
}
