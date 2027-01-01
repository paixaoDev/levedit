// Ferramenta Construir: liga a lógica de build.js ao viewport (cursor, fantasma,
// clique que faz crescer, arraste que desenha muro).
import * as THREE from 'three';
import { makeObject } from '../model.js';
import { buildObject } from '../builders/index.js';
import { markEdited } from '../builders/corridorPath.js';
import { applyVisualState, THEME } from '../render/materials.js';
import {
  BUILD_SETS, WALL_STEPS, stageOf, nextStage, stepProps, cellAt, cellCenter, cornerAt,
  assetInCell, ridgeRotation, ridgeUpdates, extendPath, simplifyPath, wallStageOf,
} from './build.js';

export class BuildTool {
  constructor(tools) {
    this.tools = tools;
    this.vp = tools.vp;
    this.store = tools.store;
    this.group = new THREE.Group(); // contorno da casa da grade + fantasma
    this.group.renderOrder = 30;
    this.vp.helpers.add(this.group);
    this.ghost = null;
    this._ghostKey = null;
    this.press = null; // botão apertado: { start, shift, path, dragging }
  }

  get opt() { return this.tools.options.build; }
  get cell() { return this.opt.cell; }
  get levelId() { return this.store.doc.activeLevelId; }
  get levelY() { return this.tools.levelY; }

  clear() {
    this.group.clear();
    this.ghost = null;
    this._ghostKey = null;
    this.press = null;
  }

  _ground(ndc) { return this.vp.groundPoint(ndc, this.levelY); }

  /**
   * O que um clique em `ndc` faria: crescer/voltar um asset, mudar um muro ou criar
   * uma peça nova na casa vazia da grade.
   */
  target(ndc, back = false) {
    const hit = this.vp.pickObject(ndc);
    const o = hit && this.store.get(hit.id);
    if (o?.type === 'wall' && o.levelId === this.levelId) return { kind: 'wall', obj: o };
    if (o?.type === 'asset' && stageOf(o) && !o.parentId) return { kind: 'grow', obj: o, stage: stageOf(o), back };
    const p = this._ground(ndc);
    if (!p) return null;
    const c = cellAt(p, this.cell);
    const inCell = assetInCell(this.store.doc.objects, c, this.cell, this.levelId);
    if (inCell) return { kind: 'grow', obj: inCell, stage: stageOf(inCell), back, cell: c };
    return back ? { kind: 'none', cell: c } : { kind: 'new', cell: c, p };
  }

  // ---------------------------------------------------------- eventos
  down(ndc, e) {
    const p = this._ground(ndc);
    if (!p) return;
    this.press = { ndc, start: p, shift: e.shiftKey, path: null, dragging: false };
  }

  move(ndc, e) {
    const pr = this.press;
    const p = this._ground(ndc);
    if (pr && p) {
      if (!pr.dragging && Math.hypot(p.x - pr.start.x, p.z - pr.start.z) > this.cell * 0.4) {
        pr.dragging = true;
        pr.path = [cornerAt(pr.start, this.cell)];
      }
      if (pr.dragging) {
        extendPath(pr.path, cornerAt(p, this.cell), this.cell);
        this._showWallDraft(pr.path);
        return;
      }
    }
    this._hover(ndc, e);
  }

  up(ndc, e, cancelled = false) {
    const pr = this.press;
    this.press = null;
    if (!pr || cancelled) { this._ghostKey = null; return; }
    if (pr.dragging) {
      const { points, closed } = simplifyPath(pr.path);
      if (points.length >= 2) this._addWall(points, closed);
      this._ghostKey = null;
      this.group.clear();
      return;
    }
    this.click(pr.ndc, pr.shift);
    this._ghostKey = null;
    this._hover(ndc, e);
  }

  /** Toque rápido ou clique sem arrastar. */
  click(ndc, back = false) {
    const t = this.target(ndc, back);
    if (!t) return;
    if (t.kind === 'wall') { this._cycleWall(t.obj, back); return; }
    if (t.kind === 'grow') { this._grow(t.obj, t.stage, back); return; }
    if (t.kind === 'new') this._create(t.cell);
  }

  // ---------------------------------------------------------- ações
  _create(c) {
    const set = this.opt.set;
    const sp = stepProps(set, 0, this.cell);
    const ctr = cellCenter(c, this.cell);
    const doc = this.store.doc;
    const n = doc.objects.filter((o) => o.type === 'asset' && stageOf(o)?.set === set).length + 1;
    const rotY = set === 'casa' ? ridgeRotation(doc.objects, c, this.cell, this.levelId) : BUILD_SETS[set].fit ? 0 : ((c.i * 7 + c.j * 13) % 8) * (Math.PI / 4);
    const obj = makeObject('asset', {
      name: `${BUILD_SETS[set].label} ${n}`, kind: sp.kind, scale: sp.scale, color: sp.color,
      levelId: this.levelId, x: ctr.x, z: ctr.z, rotY,
    });
    // objeto novo e casas vizinhas reorientadas num passo só (um Ctrl+Z desfaz tudo)
    const ups = ridgeUpdates([...doc.objects, obj], c, this.cell, this.levelId);
    this._add(obj, (d) => {
      for (const u of ups) {
        const t = d.objects.find((x) => x.id === u.id);
        if (t) t.rotY = u.rotY;
      }
    }, ups.map((u) => u.id));
    this._toast(sp.label);
  }

  /** Acrescenta sem selecionar: construindo rápido, a seleção só atrapalharia. */
  _add(obj, extra, more = []) {
    this.store.mutate((d) => {
      d.objects.push(obj);
      if (obj.points) markEdited(d, obj);
      extra?.(d);
    }, { ids: [obj.id, ...more], structure: true });
  }

  _grow(o, stage, back) {
    const nx = nextStage(stage, back);
    if (!nx) { this.store.removeObject(o.id); this._toast('Removido'); return; }
    const set = BUILD_SETS[nx.set];
    // a pegada segue a do asset (ele pode ter sido escalado à mão ou feito com outra grade)
    const cell = set.fit ? (o.scale.x * (set.unit || 1)) : this.cell;
    const sp = stepProps(nx.set, nx.index, cell);
    this.store.mutate((d) => {
      const t = d.objects.find((x) => x.id === o.id);
      if (!t) return;
      t.kind = sp.kind;
      t.scale = { x: set.fit ? t.scale.x : sp.scale.x, y: sp.scale.y, z: set.fit ? t.scale.z : sp.scale.z };
      t.topLevelId = null;
      t.topOffset = 0;
    }, { ids: [o.id] });
    this._toast(sp.label);
  }

  _cycleWall(o, back) {
    const i = wallStageOf(o);
    const n = WALL_STEPS.length;
    const st = WALL_STEPS[(i + (back ? n - 1 : 1)) % n];
    this.store.mutate((d) => {
      const t = d.objects.find((x) => x.id === o.id);
      if (!t) return;
      t.height = st.height;
      t.thickness = st.thickness;
      t.topLevelId = null;
    }, { ids: [o.id] });
    this._toast(st.label);
  }

  _wallObject(points, closed) {
    const st = WALL_STEPS[this.opt.wall] || WALL_STEPS[1];
    const n = this.store.doc.objects.filter((o) => o.type === 'wall').length + 1;
    return makeObject('wall', {
      name: `${st.label} ${n}`, levelId: this.levelId, points, closed,
      height: st.height, thickness: st.thickness, color: '#f4f1ea',
    });
  }

  _addWall(points, closed) {
    this._add(this._wallObject(points, closed));
  }

  _toast(msg) { this.tools.dispatchEvent(new CustomEvent('toast', { detail: msg })); }

  // ---------------------------------------------------------- visual
  _outline(cx, cz, w, d, y, color = THEME.accent) {
    const h = 0.03;
    const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]]
      .map(([x, z]) => new THREE.Vector3(cx + x, y + h, cz + z));
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false }));
    l.renderOrder = 31;
    l.raycast = () => {};
    return l;
  }

  _setGhost(obj) {
    this.ghost = buildObject(obj, this.vp.ctx);
    applyVisualState(this.ghost, 'ghost');
    this.ghost.traverse((m) => { m.raycast = () => {}; });
    this.group.add(this.ghost);
  }

  _hover(ndc, e) {
    const t = this.target(ndc, !!e?.shiftKey);
    const key = !t ? '' : t.kind === 'new' ? `n${t.cell.i},${t.cell.j},${this.opt.set},${this.cell}`
      : t.kind === 'grow' ? `g${t.obj.id},${t.back},${t.obj.kind},${t.obj.scale.y}` : t.kind === 'wall' ? `w${t.obj.id}` : `x${t.cell?.i},${t.cell?.j}`;
    if (key === this._ghostKey) return;
    this._ghostKey = key;
    this.group.clear();
    this.ghost = null;
    if (!t) { this.tools.vp.dom.style.cursor = 'crosshair'; return; }
    const y = this.levelY;
    this.vp.dom.style.cursor = t.kind === 'new' ? 'copy' : t.kind === 'none' ? 'not-allowed' : 'pointer';
    if (t.kind === 'new') {
      const ctr = cellCenter(t.cell, this.cell);
      this.group.add(this._outline(ctr.x, ctr.z, this.cell, this.cell, y));
      const sp = stepProps(this.opt.set, 0, this.cell);
      const rotY = this.opt.set === 'casa' ? ridgeRotation(this.store.doc.objects, t.cell, this.cell, this.levelId) : 0;
      this._setGhost(makeObject('asset', { kind: sp.kind, scale: sp.scale, color: sp.color, levelId: this.levelId, x: ctr.x, z: ctr.z, rotY }));
    } else if (t.kind === 'grow') {
      const o = t.obj;
      const set = BUILD_SETS[t.stage.set];
      const w = set.fit ? o.scale.x * (set.unit || 1) : this.cell;
      this.group.add(this._outline(o.x, o.z, w, set.fit ? o.scale.z * (set.unit || 1) : w, this.vp.ctx.levelY(o.levelId), t.back ? '#b56b7a' : THEME.accent));
      const nx = nextStage(t.stage, t.back);
      if (nx) {
        const sp = stepProps(nx.set, nx.index, w);
        const scale = set.fit ? { x: o.scale.x, y: sp.scale.y, z: o.scale.z } : sp.scale;
        this._setGhost(makeObject('asset', { kind: sp.kind, scale, color: o.color, levelId: o.levelId, x: o.x, z: o.z, rotY: o.rotY }));
      }
    } else if (t.kind === 'none') {
      const ctr = cellCenter(t.cell, this.cell);
      this.group.add(this._outline(ctr.x, ctr.z, this.cell, this.cell, y, '#b56b7a'));
    }
  }

  _showWallDraft(path) {
    const key = 'd' + path.map((p) => `${p.x},${p.z}`).join(';');
    if (key === this._ghostKey) return;
    this._ghostKey = key;
    this.group.clear();
    this.ghost = null;
    const { points, closed } = simplifyPath(path);
    const y = this.levelY;
    const line = path.map((p) => new THREE.Vector3(p.x, y + 0.04, p.z));
    if (line.length >= 2) {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), new THREE.LineDashedMaterial({ color: THEME.accent, dashSize: 0.4, gapSize: 0.25, depthTest: false }));
      l.computeLineDistances();
      l.renderOrder = 31;
      l.raycast = () => {};
      this.group.add(l);
    }
    if (points.length >= 2) this._setGhost(this._wallObject(points, closed));
  }
}
