// Painéis: níveis, lista de objetos, opções da ferramenta e propriedades.
import { el, field, group } from './fields.js';
import { DECO_TYPES, ASSET_KINDS, AGENT_MODES, BEHAVIORS, BREAKABLE_KINDS, itemGroups, makeLevel, normalizeObject, makeObject } from '../model.js';
import { GOALS, GROUP, rulesUsing, describeRule, targetName } from '../logic/schema.js';
import { OBJECT_SCRIPT_EXAMPLES } from '../logic/script.js';
import { ASSET_ICONS } from '../builders/assets.js';
import { KITS, kitOf, kindColor } from '../kits.js';
import { setByPath } from '../util.js';
import { objectLevelIds, assetHeight, suggestChildHeight, worldTransform, toParentLocal, withDescendants, wallHeightOf } from '../levels.js';
import { samplePath, pathLength } from '../math/curve.js';
import { JOIN_STYLES, markEdited } from '../builders/corridorPath.js';
import { TOOL_INFO } from '../editor/tools.js';
import { circleOf, circlePoints } from '../editor/polar.js';
import { roofFields, lightFields } from './lighting.js';
import { TOOL_ICONS, UI_ICONS, svgIcon } from './icons.js';

const TYPE_ICON = { corridor: 'corridor', wall: 'wall', area: 'area', connector: 'connector', asset: 'asset', agent: 'agent', light: 'light', item: 'item', zone: 'zone' };
const iconBtn = (icon, tip, onclick, cls = '') => el('button', { class: `icon-btn sm ${cls}`, type: 'button', 'data-tip': tip, 'aria-label': tip, onclick, html: svgIcon(UI_ICONS[icon] || icon) });

const TYPE_LABEL = { corridor: 'Corredor', wall: 'Parede', area: 'Área', connector: 'Conector', asset: 'Asset', agent: 'Agente', light: 'Luz', item: 'Item', zone: 'Zona' };
const GROUP_ORDER = ['corridor', 'area', 'wall', 'connector', 'asset', 'light', 'agent', 'item', 'zone'];
const GROUP_LABEL = { corridor: 'Corredores', area: 'Áreas', wall: 'Paredes', connector: 'Escadas e rampas', asset: 'Assets', light: 'Luzes', agent: 'Agentes', item: 'Itens', zone: 'Zonas de gatilho' };

const PARAM_LABELS = {
  speed: 'Velocidade', sprint: 'Mult. corrida', jump: 'Força do pulo', gravity: 'Gravidade', eyeHeight: 'Altura olhos',
  sensitivity: 'Sensibilidade', health: 'Vida', fireRate: 'Tiros/seg', damage: 'Dano', doubleJump: 'Pulo duplo',
  airControl: 'Controle no ar', cameraDistance: 'Dist. câmera', stompDamage: 'Dano do pisão', maxSpeed: 'Vel. máxima',
  accel: 'Aceleração', brake: 'Freio', turnRate: 'Giro', grip: 'Aderência', ramDamage: 'Dano impacto',
  range: 'Alcance visão', projectileSpeed: 'Vel. projétil', accuracy: 'Precisão', jumpy: 'Saltitante',
};
const PARAM_RANGES = {
  grip: [0.05, 1, 0.01], airControl: [0, 1, 0.05], accuracy: [0, 1, 0.05], sensitivity: [0.1, 3, 0.1],
};

const RULE_PRESETS = {
  limpo: { label: 'Limpo', proc: { gapChance: 0, heightVar: 0, jitter: 0 }, mode: 'continuous' },
  ruinas: { label: 'Ruínas', proc: { gapChance: 0.18, gapLength: 2, heightVar: 0.55, jitter: 0.12 }, mode: 'blocks' },
  organico: { label: 'Orgânico', proc: { gapChance: 0, heightVar: 0.25, jitter: 0.6 }, mode: 'continuous' },
  muralha: { label: 'Muralha', proc: { gapChance: 0.03, gapLength: 1, heightVar: 0.12, jitter: 0, segment: 2 }, mode: 'blocks' },
  portas: { label: 'Com portas', proc: { gapChance: 0.06, gapLength: 2, heightVar: 0, jitter: 0 }, mode: 'continuous' },
};

export class Panels {
  constructor(app) {
    this.app = app;
    this.store = app.store;
    this.closedGroups = new Set(['Decoração', 'Piso', 'Regras procedurais', 'Verticalidade', 'Transformação', 'Junções', 'Script (avançado)']);
    this.closedTypes = new Set();
    this.$levels = document.getElementById('levels');
    this.$outliner = document.getElementById('outliner');
    this.$props = document.getElementById('props');
    this.$tool = document.getElementById('tool-options');
    this.$count = document.getElementById('obj-count');
    this.gesture = false;
    document.getElementById('lvl-add-up').addEventListener('click', () => this.addLevel(1));
    document.getElementById('lvl-add-down').addEventListener('click', () => this.addLevel(-1));
    const other = document.getElementById('other-levels');
    other.addEventListener('change', () => this.store.mutate((d) => { d.settings.otherLevels = other.value; }, { ids: [], record: false }));
    this.$other = other;
  }

  renderAll() {
    this.renderLevels();
    this.renderOutliner();
    this.renderProps();
    this.renderToolOptions();
  }

  // ------------------------------------------------------------ níveis
  addLevel(dir) {
    const lv = this.store.doc.levels;
    const ys = lv.map((l) => l.elevation);
    const y = dir > 0 ? Math.max(...ys) + 4 : Math.min(...ys) - 4;
    const n = lv.length;
    const l = makeLevel(dir > 0 ? `Nível ${n}` : `Subsolo ${lv.filter((x) => x.elevation < 0).length + 1}`, y);
    this.store.mutate((d) => { d.levels.push(l); d.activeLevelId = l.id; }, { all: true, structure: true });
  }

  renderLevels() {
    const doc = this.store.doc;
    this.$other.value = doc.settings.otherLevels;
    this.$levels.innerHTML = '';
    const sorted = [...doc.levels].sort((a, b) => b.elevation - a.elevation);
    for (const l of sorted) {
      const count = doc.objects.filter((o) => objectLevelIds(o, doc).has(l.id)).length;
      const active = doc.activeLevelId === l.id;
      const eye = el('button', {
        class: `eye ${l.visible ? '' : 'off'}`, type: 'button', 'data-tip': l.visible ? 'Ocultar andar' : 'Mostrar andar', 'aria-label': l.visible ? 'Ocultar andar' : 'Mostrar andar',
        html: svgIcon(l.visible ? UI_ICONS.eye : UI_ICONS.eyeOff),
        onclick: (e) => { e.stopPropagation(); this.store.mutate((d) => { d.levels.find((x) => x.id === l.id).visible = !l.visible; }, { ids: [], structure: true }); },
      });
      const name = el('input', { class: 'lvl-name', value: l.name, 'aria-label': 'Nome do andar', readonly: !active });
      name.addEventListener('change', () => this.store.mutate((d) => { d.levels.find((x) => x.id === l.id).name = name.value; }, { ids: [], structure: true }));
      const elev = el('input', { class: 'elev', type: 'number', step: 0.5, value: l.elevation, 'aria-label': 'Altura do andar (m)', title: 'Altura (m)' });
      elev.addEventListener('change', () => this.store.mutate((d) => { d.levels.find((x) => x.id === l.id).elevation = +elev.value; }, { all: true, structure: true }));
      const del = el('button', {
        class: 'eye del', type: 'button', 'data-tip': 'Excluir andar', 'aria-label': 'Excluir andar', html: svgIcon(UI_ICONS.trash),
        onclick: (e) => { e.stopPropagation(); this.deleteLevel(l, count); },
      });
      const li = el('li', { class: `${active ? 'active' : ''} ${l.visible ? '' : 'hidden-lvl'}` }, eye,
        el('div', { class: 'lvl-main' }, name, el('span', { class: 'lvl-meta' }, count ? `${count} ${count === 1 ? 'objeto' : 'objetos'}` : 'vazio')),
        el('label', { class: 'elev-wrap' }, elev, el('span', {}, 'm')), del);
      li.addEventListener('click', (e) => {
        if (e.target.tagName === 'INPUT' && active) return;
        this.app.setActiveLevel(l.id);
      });
      this.$levels.append(li);
    }
  }

  deleteLevel(l, count) {
    const doc = this.store.doc;
    if (doc.levels.length <= 1) return this.app.toast('O level precisa de pelo menos um nível.');
    if (count && !window.confirm(`Excluir "${l.name}" e ${count} objeto(s) nele?`)) return;
    this.store.mutate((d) => {
      d.levels = d.levels.filter((x) => x.id !== l.id);
      d.objects = d.objects.filter((o) => o.levelId !== l.id);
      for (const o of d.objects) {
        if (o.topLevelId === l.id) { o.topLevelId = null; o.topOffset = 0; }
        if (o.endLevelId === l.id) o.endLevelId = null;
        if (o.toLevelId === l.id) o.toLevelId = o.levelId;
        if (o.fromLevelId === l.id) o.fromLevelId = o.levelId;
      }
      if (d.activeLevelId === l.id) d.activeLevelId = d.levels[0].id;
    }, { all: true, structure: true });
    this.store.select(null);
  }

  // ------------------------------------------------------------ objetos
  renderOutliner() {
    const doc = this.store.doc;
    this.$outliner.innerHTML = '';
    this.$count.textContent = String(doc.objects.length);
    const lvName = new Map(doc.levels.map((l) => [l.id, l.name]));
    for (const t of GROUP_ORDER) {
      const items = doc.objects.filter((o) => o.type === t);
      if (!items.length) continue;
      const closed = this.closedTypes.has(t);
      const head = el('li', { class: `group-label ${closed ? 'closed' : ''}`, onclick: () => { closed ? this.closedTypes.delete(t) : this.closedTypes.add(t); this.renderOutliner(); } },
        el('span', { class: 'chev', html: svgIcon(UI_ICONS.chevron) }), GROUP_LABEL[t], el('span', { class: 'n' }, String(items.length)));
      this.$outliner.append(head);
      if (closed) continue;
      for (const o of items) {
        const color = o.color || o.walls?.color || o.floor?.color || '#fff';
        const li = el('li', {
          class: `item ${this.store.isSelected(o.id) ? 'selected' : ''} ${objectLevelIds(o, doc).has(doc.activeLevelId) ? '' : 'dim'}`,
          title: o.name,
          onclick: (e) => { this.store.select(o.id, { add: e.shiftKey || e.ctrlKey || e.metaKey }); },
          ondblclick: () => this.app.focusSelection(),
        },
        el('span', { class: 'ico', style: `--c:${color}`, html: svgIcon(TOOL_ICONS[TYPE_ICON[o.type]]) }),
        el('span', { class: 'nm' }, o.name || TYPE_LABEL[o.type]),
        o.groupId ? el('span', { class: 'grp', title: 'Em grupo', html: svgIcon(UI_ICONS.link) }) : null,
        o.levelId !== doc.activeLevelId ? el('span', { class: 'lvl' }, lvName.get(o.levelId) || '') : null);
        this.$outliner.append(li);
      }
    }
    if (!doc.objects.length) this.$outliner.append(el('li', { class: 'empty' }, 'Nenhum objeto ainda. Escolha uma ferramenta à esquerda da cena para começar.'));
  }

  /** Troca o kit do mapa (entra no desfazer). */
  setKit(kit) {
    this.store.mutate((d) => { d.kit = kit; }, { ids: [] });
    const a = this.app.tools.options.asset;
    if (a.set && a.set.kit !== kit) a.set = null;
    this.renderToolOptions();
  }

  // ------------------------------------------------------------ opções de ferramenta
  renderToolOptions() {
    const tools = this.app.tools;
    const t = tools.tool;
    const opt = tools.options[t];
    const box = this.$tool;
    box.innerHTML = '';
    if (t === 'select') return;
    const set = (k, v) => tools.setOption(t, k, v);
    box.append(el('div', { class: 'tool-head' },
      el('span', { class: 'badge', html: svgIcon(TOOL_ICONS[t]) }),
      el('div', {}, el('div', { class: 'eyebrow' }, 'Desenhando'), el('div', { class: 'title' }, TOOL_INFO[t].label)),
      el('button', { class: 'btn ghost small', type: 'button', onclick: () => tools.setTool('select'), 'data-tip': 'Voltar a selecionar', 'data-key': 'Esc / V' }, 'Concluir')));
    // grade polar das salas circulares (vale para Parede e Área)
    const polarFields = () => [
      el('p', { class: 'info' }, 'Dentro de uma sala circular os pontos encaixam em anéis e raios; dois pontos no mesmo anel viram arco. Alt solta o ímã.'),
      field(tools.options.polar, { key: 'step', label: 'Entre anéis (m)', type: 'range', min: 0.5, max: 6, step: 0.25 }, (k, v) => tools.setOption('polar', k, v)),
      field(tools.options.polar, { key: 'divisions', label: 'Divisões da volta', type: 'range', min: 4, max: 72, step: 1 }, (k, v) => tools.setOption('polar', k, v)),
    ];
    const levelOpts = () => ({ '': '— mesmo nível —', ...Object.fromEntries(this.store.doc.levels.filter((l) => l.id !== this.store.doc.activeLevelId).map((l) => [l.id, `${l.name} (${l.elevation} m)`])) });
    const onF = (k, v) => set(k, v);
    const add = (...nodes) => box.append(...nodes.filter(Boolean));
    if (t === 'corridor') {
      add(
        field(opt, { key: 'width', label: 'Largura', type: 'range', min: 1, max: 20, step: 0.5 }, onF),
        field(opt, { key: 'smooth', label: 'Curvatura', type: 'range', min: 0, max: 1, step: 0.05 }, onF),
        field(opt, { key: 'endLevelId', label: 'Sobe/desce p/', type: 'select', options: levelOpts }, onF),
        field(opt, { key: 'rampStyle', label: 'Transição', type: 'select', options: { ramp: 'Rampa suave', stairs: 'Degraus' }, show: (o) => !!o.endLevelId }, onF),
        field(opt, { key: 'deco', label: 'Decoração', type: 'select', options: DECO_TYPES }, onF),
      );
    } else if (t === 'wall') {
      box.append(
        field(opt, { key: 'height', label: 'Altura', type: 'range', min: 0.2, max: 10, step: 0.1 }, onF),
        field(opt, { key: 'smooth', label: 'Curvatura', type: 'range', min: 0, max: 1, step: 0.05 }, onF),
        ...polarFields(),
      );
    } else if (t === 'area') {
      box.append(
        field(opt, { key: 'shape', label: 'Forma', type: 'select', options: { free: 'Livre (contorno)', circle: 'Sala circular' } }, onF),
        field(opt, { key: 'smooth', label: 'Curvatura', type: 'range', min: 0, max: 1, step: 0.05, show: (x) => x.shape !== 'circle' }, onF),
        opt.shape === 'circle' ? el('p', { class: 'info' }, 'Clique no centro e depois no raio (ou arraste do centro até o raio).') : null,
        ...polarFields(),
      );
    } else if (t === 'connector') {
      box.append(field(opt, { key: 'style', label: 'Tipo', type: 'select', options: { stairs: 'Escada', ramp: 'Rampa' } }, onF));
    } else if (t === 'asset') {
      const doc = this.store.doc;
      const kit = kitOf(doc);
      // kit do mapa: escolhe quais objetos aparecem primeiro (e os conjuntos prontos)
      box.append(field({ kit: doc.kit || '' }, { key: 'kit', label: 'Kit do mapa', type: 'select', options: { '': 'Nenhum', ...Object.fromEntries(Object.entries(KITS).map(([id, k]) => [id, k.name])) } },
        (k, v) => this.setKit(v || null)));
      const kindBtn = (k) => el('button', {
        type: 'button', class: opt.kind === k && !opt.set ? 'active' : '', title: ASSET_KINDS[k],
        onclick: () => {
          Object.assign(tools.options.asset, { customId: null, set: null, label: ASSET_KINDS[k] });
          if (kindColor(k, null)) tools.options.asset.color = kindColor(k);
          set('kind', k);
        },
        html: `<svg viewBox="0 0 24 24"><path d="${ASSET_ICONS[k]}"/></svg><span>${ASSET_KINDS[k]}</span>`,
      });
      const kitKinds = new Set(Object.values(KITS).flatMap((k) => k.kinds));
      const base = Object.keys(ASSET_KINDS).filter((k) => k !== 'custom' && !kitKinds.has(k));
      const label = (txt) => el('div', { class: 'pal-label' }, txt);
      const pal = el('div', { class: 'palette' });
      if (kit) {
        const sets = el('div', { class: 'palette wide' });
        for (const [sid, sd] of Object.entries(kit.sets)) {
          sets.append(el('button', {
            type: 'button', class: opt.set?.id === sid && opt.set?.kit === doc.kit ? 'active' : '', title: `${sd.name}: ${sd.pieces.map((p) => ASSET_KINDS[p.kind]).join(', ')}`,
            onclick: () => { tools.options.asset.set = { kit: doc.kit, id: sid }; set('kind', sd.pieces[0].kind); },
            html: `<svg viewBox="0 0 24 24"><path d="${ASSET_ICONS[sd.icon]}"/></svg><span>${sd.name}</span>`,
          }));
        }
        box.append(label('Conjuntos prontos'), sets, label(`Objetos · ${kit.name}`));
        for (const k of kit.kinds) pal.append(kindBtn(k));
        box.append(pal);
        const rest = el('div', { class: 'palette' });
        for (const k of [...base, ...Object.entries(KITS).filter(([id]) => id !== doc.kit).flatMap(([, x]) => x.kinds)]) if (!kit.kinds.includes(k)) rest.append(kindBtn(k));
        box.append(el('details', { class: 'pal-more' }, el('summary', {}, 'Outros objetos'), rest));
      } else {
        for (const k of base) pal.append(kindBtn(k));
        box.append(pal);
        for (const kd of Object.values(KITS)) {
          const p2 = el('div', { class: 'palette' });
          for (const k of kd.kinds) if (!base.includes(k)) p2.append(kindBtn(k));
          box.append(el('details', { class: 'pal-more' }, el('summary', {}, kd.name), p2));
        }
      }
      const custom = el('div', { class: 'palette' });
      for (const [cid, ca] of Object.entries(this.store.doc.customAssets || {})) {
        custom.append(el('button', {
          type: 'button', class: opt.kind === 'custom' && opt.customId === cid ? 'active' : '', title: ca.name,
          onclick: () => { Object.assign(tools.options.asset, { customId: cid, set: null, label: ca.name }); set('kind', 'custom'); },
          html: `<svg viewBox="0 0 24 24"><path d="${ASSET_ICONS.custom}"/></svg><span>${ca.name.slice(0, 12)}</span>`,
        }));
      }
      if (custom.childElementCount) box.append(label('Modelos importados'), custom);
      if (!opt.set) box.append(field(opt, { key: 'color', label: 'Cor', type: 'color' }, onF));
      else box.append(el('p', { class: 'info' }, 'Cada peça vem com a sua cor e fica presa na principal: mover ou girar a principal leva o conjunto.'));
      box.append(el('div', { class: 'props-actions' }, el('button', { class: 'btn small', onclick: () => this.app.importModel(), html: `${svgIcon(UI_ICONS.upload)}<span>Importar modelo GLB…</span>` })));
    } else if (t === 'agent') {
      const pal = el('div', { class: 'palette wide' });
      for (const role of ['player', 'enemy']) {
        for (const [mode, def] of Object.entries(AGENT_MODES[role])) {
          const label = `${role === 'player' ? 'Player' : 'Inimigo'} ${def.label}`;
          pal.append(el('button', {
            type: 'button', class: opt.role === role && opt.mode === mode ? 'active' : '',
            onclick: () => { tools.options.agent.role = role; set('mode', mode); },
            html: `<svg viewBox="0 0 24 24"><path d="${mode === 'car' ? ASSET_ICONS.car : mode === 'arcade' ? 'M12 4l7 4v8l-7 4-7-4V8z M9 11h.01 M15 11h.01' : 'M12 3a3 3 0 1 0 0.01 0z M8 21v-7a4 4 0 0 1 8 0v7'}"/></svg><span>${label}</span>`,
          }));
        }
      }
      box.append(pal);
    } else if (t === 'light') {
      box.append(...lightFields((f) => field(opt, f, onF), { placing: true }));
    } else if (t === 'item') {
      const pal = el('div', { class: 'palette' });
      const ICON = {
        key: TOOL_ICONS.item, coin: 'M12 4a8 8 0 1 0 .01 0z M12 8v8', gem: 'M6 9l6-6 6 6-6 12z M6 9h12', star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
        health: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z', orb: 'M12 5a7 7 0 1 0 .01 0z', crate: 'M4 5h16v14H4z M4 12h16 M9 5v14 M15 5v14', vase: 'M9 3h6 M10 3v3c-4 2-5 6-3 11 1 2 9 2 10 0 2-5 1-9-3-11V3',
      };
      for (const g of itemGroups(this.store.doc)) {
        pal.append(el('button', {
          type: 'button', class: opt.kind === g.id ? 'active' : '', title: g.name,
          onclick: () => {
            Object.assign(tools.options.item, { color: g.color, hp: 0, dropKind: 'coin', dropCount: 0 }, BREAKABLE_KINDS[g.id] || {});
            set('kind', g.id);
          },
          html: `<svg viewBox="0 0 24 24"><path d="${ICON[g.id] || ICON.orb}"/></svg><span>${g.name}</span>`,
        }));
      }
      box.append(pal, field(opt, { key: 'color', label: 'Cor', type: 'color' }, onF),
        el('p', { class: 'info' }, 'O player pega o item ao encostar. Caixa e Vaso são quebráveis: soltam outros itens quando o player bate. Nas regras, cada tipo é um grupo ("pegar qualquer Moeda").'));
    } else if (t === 'zone') {
      box.append(
        field(opt, { key: 'w', label: 'Largura', type: 'range', min: 0.5, max: 30, step: 0.5 }, onF),
        field(opt, { key: 'd', label: 'Profundidade', type: 'range', min: 0.5, max: 30, step: 0.5 }, onF),
        field(opt, { key: 'usable', label: 'Usável (F)', type: 'bool', text: 'alavanca/botão' }, onF),
        el('p', { class: 'info' }, 'Zonas são invisíveis no jogo. Elas disparam regras quando o player entra, sai ou aperta F dentro delas.'),
      );
    }
  }

  /** Abre um grupo do painel de propriedades (ex.: o script do objeto). */
  openGroup(title) {
    this.closedGroups.delete(title);
    this.renderProps();
    requestAnimationFrame(() => [...this.$props.querySelectorAll('details.group')].find((d) => d.querySelector('summary span')?.textContent === title)?.scrollIntoView({ block: 'nearest' }));
  }

  /** Regras que usam o objeto + atalho para criar uma nova a partir dele. */
  logicFields(o) {
    const doc = this.store.doc;
    const nameOf = (id) => targetName(doc, id);
    const gref = o.type === 'item' ? `${GROUP}${o.kind}` : null;
    const used = [...new Set([...rulesUsing(doc.logic, o.id), ...(gref ? rulesUsing(doc.logic, gref) : [])])];
    const isEnemy = o.type === 'agent' && o.role === 'enemy';
    const gname = gref ? targetName(doc, gref) : '';
    // chave e caixa: regra deste item; moeda, gema, estrela...: regra do grupo inteiro
    const own = o.type === 'item' && (o.kind === 'key' || +o.hp > 0);
    const preset = o.type === 'item' ? { when: { type: +o.hp > 0 ? 'break' : 'pickup', target: own ? o.id : gref }, once: own, do: [] }
      : o.type === 'zone' ? { when: { type: o.usable ? 'use' : 'enter', target: o.id }, once: !o.usable, do: [] }
      : isEnemy ? { when: { type: 'kill', target: o.id }, do: [] }
      : o.type === 'asset' ? { when: { type: 'start', target: null }, do: [{ type: 'open', target: o.id }] }
      : { do: [] };
    const label = o.type === 'item' ? (+o.hp > 0 ? 'Quando quebrar este item…' : own ? 'Quando pegar este item…' : `Quando pegar ${gname}…`) : o.type === 'zone' ? (o.usable ? 'Quando usar esta zona…' : 'Quando entrar nesta zona…') : isEnemy ? 'Quando derrotar este inimigo…' : 'Regra que mexe neste objeto…';
    return [
      used.length ? el('ul', { class: 'rule-list' }, ...used.map((r) => el('li', {}, el('button', {
        class: 'btn ghost small', type: 'button', onclick: () => this.app.logic.open({ tab: 'simple', ruleId: r.id }),
      }, el('b', {}, r.name), el('span', { class: 'muted' }, describeRule(r, nameOf)))))) : el('p', { class: 'info' }, 'Nenhuma regra usa este objeto ainda.'),
      el('div', { class: 'props-actions' }, el('button', {
        class: 'btn small primary', type: 'button',
        onclick: () => { const r = this.app.logic.addRule({ name: `${o.name}: regra`, ...preset }); this.app.logic.open({ tab: 'simple', ruleId: r.id }); },
        html: `${svgIcon(UI_ICONS.plus)}<span>${label}</span>`,
      })),
    ];
  }

  /** Script próprio do objeto (modo avançado). */
  scriptFields(o) {
    const kind = o.type === 'agent' ? o.role : o.type;
    const ta = el('textarea', { class: 'code', rows: 9, spellcheck: 'false', 'aria-label': `Script de ${o.name}`, placeholder: "me.on('tick', (_, s) => { ... });" });
    ta.value = o.script || '';
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); }
      e.stopPropagation();
    });
    ta.addEventListener('change', () => this.change(o.id, 'script', ta.value, true));
    return [
      el('p', { class: 'info' }, '"me" é este objeto. Roda isolado só no modo Testar, junto com as regras.'),
      field(o, { key: 'scriptEnabled', label: 'Ligado', type: 'bool' }, (k, v, f) => this.change(o.id, k, v, f)),
      ta,
      el('div', { class: 'props-actions' },
        el('button', { class: 'btn small', type: 'button', onclick: () => { if (!o.script?.trim() || window.confirm('Trocar o script pelo exemplo?')) { this.change(o.id, 'script', OBJECT_SCRIPT_EXAMPLES[kind] || OBJECT_SCRIPT_EXAMPLES.asset, true); this.renderProps(); } } }, 'Exemplo'),
        el('button', { class: 'btn small ghost', type: 'button', onclick: () => this.app.logic.open({ tab: 'advanced' }) }, 'Referência da API')),
    ];
  }

  // ------------------------------------------------------------ propriedades
  renderProps() {
    const box = this.$props;
    box.innerHTML = '';
    const o = this.store.get(this.store.selection);
    if (!o) return this.renderDocProps(box);
    if (this.store.multi.size > 1) return this.renderMulti(box);
    const onChange = (key, value, final) => this.change(o.id, key, value, final);
    const F = (f) => field(o, f, onChange);
    const doc = this.store.doc;
    const levels = Object.fromEntries(doc.levels.map((l) => [l.id, `${l.name} (${l.elevation} m)`]));
    const levelsOpt = { '': '— nenhum —', ...levels };
    const G = (title, fields, open) => {
      const g = group(title, fields, open ?? !this.closedGroups.has(title));
      g.addEventListener('toggle', () => { if (g.open) this.closedGroups.delete(title); else this.closedGroups.add(title); });
      return g;
    };

    const nameIn = el('input', { class: 'obj-name', value: o.name || '', 'aria-label': 'Nome', spellcheck: 'false' });
    nameIn.addEventListener('change', () => onChange('name', nameIn.value, true));
    const lvlSel = el('select', { class: 'obj-level', 'aria-label': 'Andar' }, ...Object.entries(levels).map(([v, label]) => el('option', { value: v, selected: v === o.levelId }, label)));
    lvlSel.addEventListener('change', () => onChange('levelId', lvlSel.value, true));
    const kind = TYPE_LABEL[o.type] + (o.type === 'agent' ? (o.role === 'player' ? ' · player' : ' · inimigo') : '');
    box.append(el('div', { class: 'obj-head' },
      el('span', { class: 'badge', style: `--c:${o.color || o.walls?.color || o.floor?.color || '#fff'}`, html: svgIcon(TOOL_ICONS[TYPE_ICON[o.type]]) }),
      el('div', { class: 'obj-id' }, el('div', { class: 'eyebrow' }, kind), nameIn),
      el('div', { class: 'obj-tools' },
        iconBtn('copy', 'Duplicar', () => this.app.duplicateSelection()),
        iconBtn('focus', 'Focar na cena', () => this.app.focusSelection()),
        iconBtn('trash', 'Excluir', () => this.store.removeObject(o.id), 'danger')),
    ));
    const meta = (text) => el('div', { class: 'obj-meta' }, el('span', { class: 'chip-in' }, el('span', { class: 'chip-ico', html: svgIcon('M3 8l9-5 9 5-9 5z M3 13l9 5 9-5') }), lvlSel), text ? el('span', { class: 'muted' }, text) : null);
    const actions = null;

    const isCor = o.type === 'corridor' || o.type === 'area'; // só abrem onde há ligação
    const procFields = () => [
      el('div', { class: 'props-actions' }, ...Object.entries(RULE_PRESETS).filter(([k]) => !(isCor && k === 'portas')).map(([, p]) => el('button', { class: 'btn small', onclick: () => this.applyPreset(o.id, p) }, p.label)),
        el('button', { class: 'btn small', 'data-tip': 'Nova semente aleatória', onclick: () => this.change(o.id, 'proc.seed', Math.floor(Math.random() * 9999), true), html: `${svgIcon(UI_ICONS.dice)}<span>Sortear</span>` })),
      F({ key: 'proc.segment', label: 'Segmento (m)', type: 'range', min: 0.25, max: 4, step: 0.25 }),
      F({ key: 'proc.seed', label: 'Semente', type: 'number', step: 1 }),
      isCor ? el('p', { class: 'info' }, o.type === 'area' ? 'Áreas só abrem passagem onde chega um corredor ou encosta outra área.' : 'Corredores só abrem passagem onde outro corredor se liga.') : null,
      isCor ? null : F({ key: 'proc.gapChance', label: 'Chance de vão', type: 'range', min: 0, max: 0.6, step: 0.01 }),
      isCor ? null : F({ key: 'proc.gapLength', label: 'Tamanho vão', type: 'range', min: 1, max: 8, step: 1 }),
      F({ key: 'proc.heightVar', label: 'Variação altura', type: 'range', min: 0, max: 1, step: 0.01 }),
      F({ key: 'proc.jitter', label: 'Irregularidade', type: 'range', min: 0, max: 2, step: 0.01 }),
    ];
    const decoFields = (sides) => [
      F({ key: 'deco.type', label: 'Tipo', type: 'select', options: DECO_TYPES }),
      F({ key: 'deco.side', label: 'Lado', type: 'select', options: sides, show: (x) => x.deco.type !== 'none' }),
      F({ key: 'deco.density', label: 'Densidade', type: 'range', min: 0, max: 1, step: 0.01, show: (x) => !['none', 'sidewalk', 'hedge'].includes(x.deco.type) }),
      F({ key: 'deco.inset', label: 'Recuo', type: 'range', min: 0, max: 3, step: 0.05, show: (x) => x.deco.type !== 'none' }),
      F({ key: 'deco.color', label: 'Cor', type: 'color', show: (x) => x.deco.type !== 'none' }),
      F({ key: 'deco.seed', label: 'Semente', type: 'number', step: 1, show: (x) => x.deco.type !== 'none' }),
    ];

    if (o.type === 'corridor') {
      const samples = samplePath(o.points, { closed: o.closed, smooth: o.smooth, spacing: 0.5 });
      box.append(meta(`${pathLength(samples, o.closed).toFixed(1)} m · ${o.points.length} nós`));
      box.append(el('div', { class: 'quick' },
        F({ key: 'width', label: 'Largura', type: 'range', min: 1, max: 30, step: 0.5 }),
        F({ key: 'walls.height', label: 'Altura', type: 'range', min: 0.2, max: 12, step: 0.1, show: (x) => !x.topLevelId }),
        this.topFields(o, F),
        F({ key: 'walls.color', label: 'Cor', type: 'color' }),
      ));
      const gi = this.groupInfo(o);
      if (gi) box.append(gi);
      const jn = this.app.vp.ctx.junctions?.().get(o.id);
      const cutsFrom = (jn?.cuts || []).map((c) => this.store.get(c.from)?.name).filter(Boolean);
      box.append(G('Junções', [
        el('p', { class: 'info' }, 'Comece ou termine um corredor sobre outro para ramificar.'),
        F({ key: 'joins.start', label: jn?.trims.start ? 'Início (ligado)' : 'Início', type: 'select', options: JOIN_STYLES }),
        F({ key: 'joins.end', label: jn?.trims.end ? 'Fim (ligado)' : 'Fim', type: 'select', options: JOIN_STYLES }),
        cutsFrom.length ? el('p', { class: 'info' }, `Saídas neste corredor: ${cutsFrom.join(', ')}`) : null,
      ]));
      box.append(G('Forma', [
        F({ key: 'smooth', label: 'Curvatura', type: 'range', min: 0, max: 1, step: 0.05 }),
        F({ key: 'closed', label: 'Em loop', type: 'bool' }),
        el('p', { class: 'info' }, 'Arraste as bolinhas nas quinas de um nó para mudar a largura só ali.'),
        el('div', { class: 'props-actions' },
          el('button', { class: 'btn small', onclick: () => this.reverseCorridor(o.id), html: `${svgIcon(UI_ICONS.swap)}<span>Inverter sentido</span>` }),
          el('button', { class: 'btn small', 'data-tip': 'Volta todos os nós para a largura padrão', onclick: () => this.change(o.id, 'points', o.points.map(({ x, z }) => ({ x, z })), true), html: `${svgIcon(UI_ICONS.reset)}<span>Resetar larguras</span>` })),
      ]));
      box.append(G('Verticalidade', [
        F({ key: 'endLevelId', label: 'Termina no nível', type: 'select', options: levelsOpt }),
        F({ key: 'rampStyle', label: 'Transição', type: 'select', options: { ramp: 'Rampa suave', stairs: 'Degraus' }, show: (x) => !!x.endLevelId }),
        F({ key: 'stepHeight', label: 'Altura degrau', type: 'range', min: 0.1, max: 1, step: 0.05, show: (x) => x.endLevelId && x.rampStyle === 'stairs' }),
      ]));
      box.append(G('Piso', [
        F({ key: 'floor.enabled', label: 'Piso', type: 'bool' }),
        F({ key: 'floor.thickness', label: 'Espessura', type: 'range', min: 0.05, max: 2, step: 0.05, show: (x) => x.floor.enabled }),
        F({ key: 'floor.color', label: 'Cor', type: 'color', show: (x) => x.floor.enabled }),
      ]));
      box.append(G('Paredes', [
        F({ key: 'walls.left', label: 'Esquerda', type: 'bool' }),
        F({ key: 'walls.right', label: 'Direita', type: 'bool' }),
        F({ key: 'walls.thickness', label: 'Espessura', type: 'range', min: 0.05, max: 2, step: 0.05 }),
        F({ key: 'walls.mode', label: 'Modo', type: 'select', options: { continuous: 'Contínua', blocks: 'Blocos' } }),
        F({ key: 'walls.capStart', label: 'Fechar início', type: 'bool' }),
        F({ key: 'walls.capEnd', label: 'Fechar fim', type: 'bool' }),
      ]));
      box.append(G('Teto e luz', roofFields(F)));
      box.append(G('Regras procedurais', procFields()));
      box.append(G('Decoração', decoFields({ both: 'Ambos', left: 'Esquerda', right: 'Direita' })));
    } else if (o.type === 'wall') {
      box.append(meta(`${o.points.length} nós`));
      box.append(el('div', { class: 'quick' },
        F({ key: 'height', label: 'Altura', type: 'range', min: 0.2, max: 12, step: 0.1, show: (x) => !x.topLevelId }),
        this.topFields(o, F),
        F({ key: 'color', label: 'Cor', type: 'color' }),
      ));
      box.append(G('Forma', [
        F({ key: 'smooth', label: 'Curvatura', type: 'range', min: 0, max: 1, step: 0.05 }),
        F({ key: 'closed', label: 'Fechada', type: 'bool' }),
        F({ key: 'thickness', label: 'Espessura', type: 'range', min: 0.05, max: 3, step: 0.05 }),
        F({ key: 'mode', label: 'Modo', type: 'select', options: { continuous: 'Contínua', blocks: 'Blocos' } }),
      ]));
      box.append(G('Regras procedurais', procFields()));
    } else if (o.type === 'area') {
      const circ = circleOf(o);
      box.append(meta(circ ? `Círculo · raio ${circ.r.toFixed(2)} m` : `${o.points.length} nós`));
      box.append(el('div', { class: 'quick' },
        circ ? field({ radius: circ.r }, { key: 'radius', label: 'Raio', type: 'range', min: 0.5, max: 60, step: 0.25 }, (k, v, final) => this.setRadius(o.id, v, final)) : null,
        circ ? null : F({ key: 'smooth', label: 'Curvatura', type: 'range', min: 0, max: 1, step: 0.05 }),
        F({ key: 'floor.color', label: 'Cor do piso', type: 'color', show: (x) => x.floor.enabled }),
      ));
      const ja = this.app.vp.ctx.junctions?.().get(o.id);
      const fromNames = [...new Set((ja?.cuts || []).map((c) => this.store.get(c.from)?.name).filter(Boolean))];
      box.append(G('Portas', [
        el('p', { class: 'info' }, 'Termine um corredor dentro ou na borda da área para abrir uma porta.'),
        F({ key: 'joins.areas', label: 'Com áreas vizinhas', type: 'select', options: JOIN_STYLES }),
        F({ key: 'doorWidth', label: 'Largura da porta', type: 'range', min: 0.8, max: 6, step: 0.1, show: (x) => x.joins.areas !== 'none' }),
        fromNames.length ? el('p', { class: 'info' }, `Ligada a: ${fromNames.join(', ')}`) : null,
      ]));
      box.append(G('Piso', [
        F({ key: 'floor.enabled', label: 'Piso', type: 'bool' }),
        F({ key: 'floor.thickness', label: 'Espessura', type: 'range', min: 0.05, max: 4, step: 0.05, show: (x) => x.floor.enabled }),
      ]));
      box.append(G('Paredes', [
        F({ key: 'walls.enabled', label: 'Paredes', type: 'bool' }),
        F({ key: 'walls.height', label: 'Altura', type: 'range', min: 0.2, max: 12, step: 0.1, show: (x) => x.walls.enabled && !x.topLevelId }),
        ...(o.walls.enabled ? this.topFields(o, F) : []),
        F({ key: 'walls.thickness', label: 'Espessura', type: 'range', min: 0.05, max: 2, step: 0.05, show: (x) => x.walls.enabled }),
        F({ key: 'walls.mode', label: 'Modo', type: 'select', options: { continuous: 'Contínua', blocks: 'Blocos' }, show: (x) => x.walls.enabled }),
        F({ key: 'walls.color', label: 'Cor', type: 'color', show: (x) => x.walls.enabled }),
      ]));
      box.append(G('Teto e luz', roofFields(F)));
      box.append(G('Regras procedurais', procFields()));
      box.append(G('Decoração', decoFields({ inside: 'Dentro', outside: 'Fora', both: 'Ambos' })));
    } else if (o.type === 'connector') {
      box.append(meta());
      box.append(G('Conexão', [
        F({ key: 'style', label: 'Tipo', type: 'select', options: { stairs: 'Escada', ramp: 'Rampa' } }),
        F({ key: 'fromLevelId', label: 'De', type: 'select', options: levels }),
        F({ key: 'toLevelId', label: 'Para', type: 'select', options: levels }),
        F({ key: 'width', label: 'Largura', type: 'range', min: 0.5, max: 12, step: 0.25 }),
        F({ key: 'slope', label: 'Comprimento/altura', type: 'range', min: 0.8, max: 6, step: 0.1 }),
        F({ key: 'stepHeight', label: 'Altura degrau', type: 'range', min: 0.1, max: 0.6, step: 0.05, show: (x) => x.style === 'stairs' }),
        F({ key: 'rails', label: 'Corrimão', type: 'bool' }),
        F({ key: 'color', label: 'Cor', type: 'color' }),
      ]));
      box.append(G('Transformação', this.transformFields(o, F)));
    } else if (o.type === 'asset') {
      box.append(meta());
      const kinds = { ...ASSET_KINDS };
      if (!Object.keys(doc.customAssets || {}).length) delete kinds.custom;
      box.append(G('Asset', [
        F({ key: 'kind', label: 'Tipo', type: 'select', options: kinds }),
        F({ key: 'customId', label: 'Modelo', type: 'select', options: () => Object.fromEntries(Object.entries(doc.customAssets || {}).map(([k, v]) => [k, v.name])), show: (x) => x.kind === 'custom' }),
        F({ key: 'color', label: 'Cor', type: 'color' }),
        F({ key: 'collider', label: 'Colisão', type: 'bool' }),
      ]));
      box.append(G('Jogo', [
        F({ key: 'startState', label: 'No começo', type: 'select', options: { normal: 'Normal', hidden: 'Escondido', open: 'Aberto' }, tip: 'Como o objeto começa no modo Testar; regras abrem, fecham, mostram e escondem' }),
        ...this.logicFields(o),
      ]));
      box.append(G('Script (avançado)', this.scriptFields(o)));
      box.append(G('Andares', this.topFields(o, F)));
      box.append(G('Preso a outro objeto', this.attachFields(o)));
      box.append(G('Transformação', [
        ...this.transformFields(o, F),
        F({ key: 'y', label: 'Altura da base (Y)', type: 'number', step: 0.1 }),
        F({ key: 'scale.x', label: 'Escala X', type: 'range', min: 0.1, max: 10, step: 0.05 }),
        F({ key: 'scale.y', label: 'Escala Y', type: 'range', min: 0.1, max: 10, step: 0.05, show: (x) => !x.topLevelId }),
        F({ key: 'scale.z', label: 'Escala Z', type: 'range', min: 0.1, max: 10, step: 0.05 }),
      ]));
    } else if (o.type === 'light') {
      box.append(meta());
      box.append(G('Luz', lightFields(F)));
      box.append(G('Transformação', this.transformFields(o, F).slice(0, 1)));
    } else if (o.type === 'agent') {
      box.append(meta());
      const modes = Object.fromEntries(Object.entries(AGENT_MODES[o.role]).map(([k, v]) => [k, v.label]));
      const paths = { '': '— nenhum —', ...Object.fromEntries(doc.objects.filter((x) => ['corridor', 'wall', 'area'].includes(x.type)).map((x) => [x.id, x.name])) };
      const g = [
        F({ key: 'mode', label: o.role === 'player' ? 'Gameplay' : 'Tipo', type: 'select', options: modes }),
        F({ key: 'color', label: 'Cor', type: 'color' }),
      ];
      if (o.role === 'enemy') {
        g.push(F({ key: 'behavior', label: 'Comportamento', type: 'select', options: BEHAVIORS }));
        g.push(F({ key: 'pathId', label: 'Caminho', type: 'select', options: paths, show: (x) => x.behavior === 'patrol' }));
        g.push(F({ key: 'guardRadius', label: 'Raio de guarda', type: 'range', min: 2, max: 40, step: 0.5, show: (x) => x.behavior === 'guard' }));
        g.push(F({ key: 'active', label: 'Acordado', type: 'bool', text: 'desligado: dorme até uma regra despertar' }));
      } else {
        g.push(el('div', { class: 'props-actions' }, el('button', { class: 'btn small primary', onclick: () => this.app.startPlay(o.id), html: `${svgIcon(UI_ICONS.play, 'solid')}<span>Testar com este player</span>` })));
      }
      box.append(G('Agente', g));
      const params = Object.keys(AGENT_MODES[o.role][o.mode].params).map((k) => {
        const v = o.params[k];
        if (typeof v === 'boolean') return F({ key: `params.${k}`, label: PARAM_LABELS[k] || k, type: 'bool' });
        const r = PARAM_RANGES[k];
        return r ? F({ key: `params.${k}`, label: PARAM_LABELS[k] || k, type: 'range', min: r[0], max: r[1], step: r[2] })
          : F({ key: `params.${k}`, label: PARAM_LABELS[k] || k, type: 'number', step: 0.5, min: 0 });
      });
      box.append(G('Gameplay', params));
      if (o.role === 'enemy') box.append(G('Lógica', this.logicFields(o)));
      box.append(G('Script (avançado)', this.scriptFields(o)));
      box.append(G('Transformação', this.transformFields(o, F)));
    } else if (o.type === 'item') {
      box.append(meta());
      const groups = Object.fromEntries(itemGroups(doc).map((g) => [g.id, g.name]));
      if (!groups[o.kind]) groups[o.kind] = `${o.kind} (removido)`;
      const breakable = +o.hp > 0;
      box.append(el('div', { class: 'quick' },
        F({ key: 'kind', label: 'Grupo', type: 'select', options: groups }),
        F({ key: 'amount', label: 'Vida recuperada', type: 'number', step: 1, min: 0, show: (x) => x.kind === 'health' && !(+x.hp > 0) }),
        F({ key: 'color', label: 'Cor', type: 'color' }),
        F({ key: 'y', label: 'Altura', type: 'range', min: 0.2, max: 4, step: 0.05, show: (x) => !(+x.hp > 0) }),
        F({ key: 'hidden', label: 'Escondido', type: 'bool', text: 'aparece só quando uma regra mostrar' }),
        el('p', { class: 'info' }, breakable
          ? 'Quebrável: o player não pega, ele bate (tiro, pulo em cima ou batida de carro). Regras podem usar "Quebrar um item".'
          : `As regras podem valer para o grupo inteiro: "Pegar qualquer ${groups[o.kind] || 'item'}", "ter 5 de ${groups[o.kind] || 'um grupo'}".`),
      ));
      box.append(G('Quebrável', [
        F({ key: 'hp', label: 'Resistência (HP)', type: 'number', step: 5, min: 0 }),
        el('p', { class: 'info' }, '0 = item normal, que o player pega. Acima de 0, cada ataque tira HP e no zero ele quebra.'),
        F({ key: 'dropKind', label: 'Solta itens do grupo', type: 'select', options: groups, show: (x) => +x.hp > 0 }),
        F({ key: 'dropCount', label: 'Quantos', type: 'number', step: 1, min: 0, show: (x) => +x.hp > 0 }),
      ], breakable));
      box.append(G('Lógica', this.logicFields(o)));
      box.append(G('Script (avançado)', this.scriptFields(o)));
      box.append(G('Transformação', this.transformFields(o, F)));
    } else if (o.type === 'zone') {
      box.append(meta(`${o.w} × ${o.d} m`));
      box.append(el('div', { class: 'quick' },
        F({ key: 'w', label: 'Largura', type: 'range', min: 0.5, max: 40, step: 0.5 }),
        F({ key: 'd', label: 'Profundidade', type: 'range', min: 0.5, max: 40, step: 0.5 }),
        F({ key: 'h', label: 'Altura', type: 'range', min: 0.5, max: 12, step: 0.5 }),
        F({ key: 'usable', label: 'Usável (F)', type: 'bool', text: 'mostra o botão Usar' }),
        F({ key: 'useLabel', label: 'Texto do botão', type: 'text', show: (x) => x.usable }),
        F({ key: 'color', label: 'Cor no editor', type: 'color' }),
      ));
      box.append(G('Lógica', this.logicFields(o)));
      box.append(G('Script (avançado)', this.scriptFields(o)));
      box.append(G('Transformação', this.transformFields(o, F)));
    }
  }

  transformFields(o, F) {
    return [
      el('div', { class: 'field' }, el('label', {}, o.parentId ? 'Posição X / Z (no pai)' : 'Posição X / Z'), el('div', { class: 'vec' }, ...['x', 'z'].map((k) => {
        const i = el('input', { type: 'number', step: 0.5, value: +o[k].toFixed(2) });
        i.addEventListener('change', () => this.change(o.id, k, +i.value, true));
        return i;
      }))),
      F({ key: 'rotY', label: 'Rotação (°)', type: 'range', min: -180, max: 180, step: 1, deg: true }),
    ];
  }

  renderDocProps(box) {
    const doc = this.store.doc;
    const s = doc.settings;
    const onChange = (key, value) => {
      this.store.mutate((d) => setByPath(d.settings, key, value), { all: key === 'gridSize', ids: [], structure: true });
    };
    const has = (t) => doc.objects.some((o) => o.type === t);
    const hasPlayer = doc.objects.some((o) => o.type === 'agent' && o.role === 'player');
    const touch = document.body.classList.contains('touch');
    const step = (n, done, title, text, tool, key) => el('li', { class: `step ${done ? 'done' : ''}` },
      el('span', { class: 'num' }, done ? '✓' : String(n)),
      el('div', {}, el('div', { class: 'step-title' }, title), el('div', { class: 'step-text' }, text)),
      tool ? el('button', {
        class: 'btn small', type: 'button', 'data-tip': TOOL_INFO[tool].label, 'data-key': key,
        onclick: () => this.app.tools.setTool(tool), html: svgIcon(TOOL_ICONS[tool]),
      }) : el('button', { class: 'btn small primary', type: 'button', onclick: () => this.app.startPlay(), html: svgIcon(UI_ICONS.play, 'solid') }));
    box.append(el('div', { class: 'welcome' },
      el('div', { class: 'eyebrow' }, 'Comece por aqui'),
      el('h3', {}, 'Monte seu level em 3 passos'),
      el('ol', { class: 'steps' },
        step(1, has('corridor') || has('area'), 'Desenhe o caminho', touch ? 'Corredor ou Área: toque para pôr pontos e aperte Concluir. As paredes surgem sozinhas.' : 'Corredor (C) ou Área (A): clique para pôr pontos, Enter termina. As paredes surgem sozinhas.', 'corridor', 'C'),
        step(2, hasPlayer, 'Coloque agentes', 'Um player e alguns inimigos com a ferramenta Agente (P).', 'agent', 'P'),
        step(3, false, 'Teste', 'Aperte Testar para jogar o level.', null),
      ),
      touch ? el('p', { class: 'tip-line' }, 'Toque em um objeto para editá-lo · 1 dedo gira a câmera, 2 dedos movem e dão zoom') : el('p', { class: 'tip-line' }, 'Clique em um objeto para editá-lo · ', el('kbd', {}, '?'), ' mostra todos os atalhos'),
    ));
    const L = doc.logic;
    const scripts = doc.objects.filter((o) => o.script?.trim()).length + (L.scriptEnabled && L.script?.trim() ? 1 : 0);
    box.append(el('div', { class: 'callout logic-card' },
      el('div', { class: 'step-title', html: `${svgIcon(UI_ICONS.logic)}<span>Lógica do jogo</span>` }),
      el('p', {}, `${GOALS[L.goal.type]?.label || ''} · ${L.rules.length} ${L.rules.length === 1 ? 'regra' : 'regras'}${scripts ? ` · ${scripts} script${scripts > 1 ? 's' : ''}` : ''}`),
      el('div', { class: 'props-actions' },
        el('button', { class: 'btn small primary', type: 'button', onclick: () => this.app.logic.open({ tab: 'simple' }), html: `${svgIcon(UI_ICONS.bolt)}<span>Regras (simples)</span>` }),
        el('button', { class: 'btn small', type: 'button', onclick: () => this.app.logic.open({ tab: 'advanced' }), html: `${svgIcon(UI_ICONS.code)}<span>Script (avançado)</span>` }))));
    const counts = {};
    for (const o of doc.objects) counts[o.type] = (counts[o.type] || 0) + 1;
    const settings = group('Ajustes do level', [
      field(s, { key: 'gridSize', label: 'Grade', type: 'select', options: { 0.5: '0,5 m', 1: '1 m', 2: '2 m', 4: '4 m' } }, (k, v) => onChange(k, +v)),
      field(s, { key: 'snap', label: 'Ímã na grade', type: 'bool' }, onChange),
      field(s, { key: 'solidGround', label: 'Chão sólido', type: 'bool', text: 'no modo jogo' }, onChange),
      Object.keys(counts).length ? el('p', { class: 'info' }, Object.entries(counts).map(([k, v]) => `${v} ${TYPE_LABEL[k].toLowerCase()}`).join(' · ')) : null,
    ], true);
    box.append(settings);
  }

  renderMulti(box) {
    const objs = this.store.selectedObjects;
    const cors = objs.filter((x) => x.type === 'corridor');
    box.append(el('div', { class: 'obj-head' },
      el('span', { class: 'badge multi' }, String(objs.length)),
      el('div', { class: 'obj-id' }, el('div', { class: 'eyebrow' }, 'Seleção'), el('div', { class: 'title' }, `${objs.length} objetos`)),
      el('div', { class: 'obj-tools' }, iconBtn('trash', 'Excluir todos', () => { for (const x of objs) this.store.removeObject(x.id); }, 'danger'))));
    box.append(el('div', { class: 'chips' }, ...objs.map((x) => el('span', { class: 'chip-tag', html: `${svgIcon(TOOL_ICONS[TYPE_ICON[x.type]])}` }, x.name))));
    box.append(el('div', { class: 'callout' },
      el('div', { class: 'step-title' }, 'Agrupar e conectar'),
      el('p', {}, cors.length < 2 ? 'Selecione dois ou mais corredores (Shift+clique) para agrupar.' : 'Corredores do grupo compartilham paredes, piso e regras, e as pontas mais próximas se conectam.'),
      el('div', { class: 'props-actions' },
        el('button', { class: 'btn small primary', disabled: cors.length < 2, 'data-tip': 'Agrupar e conectar', 'data-key': 'Ctrl G', onclick: () => this.app.groupSelection(), html: `${svgIcon(UI_ICONS.link)}<span>Agrupar</span>` }),
        el('button', { class: 'btn small', onclick: () => this.app.ungroupSelection() }, 'Desagrupar'))));
  }

  groupInfo(o) {
    if (!o.groupId) return null;
    const members = this.store.doc.objects.filter((x) => x.groupId === o.groupId);
    return el('div', { class: 'callout row' },
      el('span', { class: 'callout-ico', html: svgIcon(UI_ICONS.link) }),
      el('span', { class: 'grow' }, `Em grupo com ${members.length - 1} ${members.length - 1 === 1 ? 'corredor' : 'corredores'}`),
      el('button', { class: 'btn ghost small', onclick: () => { this.store.select(null); for (const m of members) this.store.select(m.id, { add: true }); } }, 'Selecionar'),
      el('button', { class: 'btn ghost small', onclick: () => this.change(o.id, 'groupId', null, true) }, 'Sair'));
  }

  /** Raio de uma sala circular (mantém o centro). */
  setRadius(id, r, final) {
    const c = circleOf(this.store.get(id));
    if (!c || !(r > 0)) return;
    const record = !this.gesture;
    this.gesture = !final;
    this.store.mutate((d) => {
      const t = d.objects.find((x) => x.id === id);
      t.points = circlePoints(c.cx, c.cz, Math.max(0.5, r));
      markEdited(d, t);
    }, { ids: [id], record });
    if (final) this.renderProps();
  }

  reverseCorridor(id) {
    const o = this.store.get(id);
    const pts = [...o.points].reverse().map((p) => {
      const q = { x: p.x, z: p.z };
      if (p.wr) q.wl = p.wr;
      if (p.wl) q.wr = p.wl;
      return q;
    });
    this.store.mutate((d) => {
      const t = d.objects.find((x) => x.id === id);
      t.points = pts;
      t.joins = { start: t.joins?.end || 'door', end: t.joins?.start || 'door' };
      if (t.endLevelId) { const lv = t.levelId; t.levelId = t.endLevelId; t.endLevelId = lv; }
    }, { ids: [id], structure: true });
  }

  applyPreset(id, p) {
    const ids = this.groupIds(id);
    this.store.mutate((d) => {
      for (const o of d.objects.filter((x) => ids.includes(x.id))) {
        Object.assign(o.proc, p.proc);
        if (o.type === 'wall') o.mode = p.mode;
        else o.walls.mode = p.mode;
      }
    }, { ids });
    this.renderProps();
  }

  /** Encaixe vertical: andar do topo + ajuste (assets, paredes, corredores, áreas). */
  topFields(o, F) {
    const doc = this.store.doc;
    const isAsset = o.type === 'asset';
    const baseY = isAsset ? worldTransform(o, doc, this.app.vp.ctx.levelY).y : this.app.vp.ctx.levelY(o.levelId);
    const above = Object.fromEntries(doc.levels.filter((l) => l.elevation > baseY + 1e-3)
      .sort((a, b) => a.elevation - b.elevation).map((l) => [l.id, `${l.name} (${l.elevation} m)`]));
    const h = isAsset ? this.assetHeightOf(o) : wallHeightOf(o);
    const n = objectLevelIds(o, doc).size;
    return [
      F({ key: 'topLevelId', label: 'Vai até o andar', type: 'select', options: { '': '— altura livre —', ...above }, tip: 'O topo encaixa na altura do andar escolhido e acompanha se ele mudar' }),
      F({ key: 'topOffset', label: 'Ajuste no topo (m)', type: 'number', step: 0.25, show: (x) => !!x.topLevelId }),
      el('p', { class: 'info' }, o.topLevelId
        ? `Altura ${(+h).toFixed(2)} m · aparece em ${n} andares. Arraste a alça do topo para trocar de andar (Alt solta o ímã).`
        : 'Arraste a alça do topo: a altura encaixa em cada andar (Alt solta o ímã).'),
    ];
  }

  /** Prender um asset a outro: ele passa a andar, girar e subir junto com o pai. */
  attachFields(o) {
    const doc = this.store.doc;
    const blocked = withDescendants(doc, [o.id]);
    const parents = Object.fromEntries(doc.objects.filter((x) => x.type === 'asset' && !blocked.has(x.id)).map((x) => [x.id, x.name]));
    const sel = el('select', { id: 'attach-parent' }, el('option', { value: '' }, '— solto —'),
      ...Object.entries(parents).map(([v, label]) => el('option', { value: v, selected: v === o.parentId }, label)));
    sel.addEventListener('change', () => this.attach(o.id, sel.value || null));
    const kids = doc.objects.filter((x) => x.parentId === o.id);
    const out = [el('div', { class: 'field field-select' }, el('label', { for: 'attach-parent' }, 'Preso a'), sel)];
    if (o.parentId) out.push(el('p', { class: 'info' }, 'Posição, altura e rotação são relativas ao objeto pai: ele carrega este junto. Arraste a alça da base para subir ou descer (encaixa nos andares e no topo do pai).'));
    if (kids.length) {
      out.push(el('div', { class: 'attach-list' }, el('span', { class: 'muted' }, 'Presos aqui:'),
        ...kids.map((k) => el('button', { class: 'btn ghost small', type: 'button', onclick: () => this.store.select(k.id) }, k.name))));
    }
    out.push(el('div', { class: 'props-actions' },
      el('button', { class: 'btn small', type: 'button', onclick: () => this.addAttachedPlatform(o.id), 'data-tip': 'Plataforma presa a este objeto, entre os andares' }, '+ Plataforma presa')));
    return out;
  }

  assetHeightOf(o) {
    return this.app.vp.objects.get(o.id)?.userData.height ?? assetHeight(o, this.app.vp.ctx.levelY);
  }

  /** Prende/solta mantendo o objeto no mesmo lugar do mundo. */
  attach(id, parentId) {
    this.store.mutate((d) => {
      const o = d.objects.find((x) => x.id === id);
      if (!o) return;
      const levelY = (lid) => d.levels.find((l) => l.id === lid)?.elevation ?? 0;
      const w = worldTransform(o, d, levelY);
      const p = parentId ? d.objects.find((x) => x.id === parentId) : null;
      if (p) {
        const pw = worldTransform(p, d, levelY);
        const loc = toParentLocal(pw, w.x, w.z);
        Object.assign(o, { parentId, x: loc.x, z: loc.z, y: w.y - pw.y, rotY: w.rotY - pw.rotY, levelId: p.levelId });
      } else {
        Object.assign(o, { parentId: null, x: w.x, z: w.z, rotY: w.rotY, y: w.y - levelY(o.levelId) });
      }
    }, { ids: [id], structure: true });
    this.renderProps();
  }

  /** Cria uma plataforma presa na frente do objeto, no meio do primeiro vão entre andares. */
  addAttachedPlatform(parentId) {
    const doc = this.store.doc;
    const p = this.store.get(parentId);
    if (!p) return;
    const fp = this.app.vp.objects.get(parentId)?.userData.footprint || { x0: -0.5, x1: 0.5, z0: -0.5, z1: 0.5 };
    const h = suggestChildHeight(p, doc);
    const width = Math.max(1, Math.min(4, (fp.x1 - fp.x0) * 0.6));
    const depth = 1.4, thick = 0.2;
    const n = doc.objects.filter((x) => x.parentId === parentId).length + 1;
    // 'platform' é uma laje 4 x 0,4 x 4
    const c = makeObject('asset', {
      name: `Plataforma ${n} (${p.name})`, kind: 'platform', color: p.color, levelId: p.levelId, parentId,
      x: (fp.x0 + fp.x1) / 2, z: fp.z1 + depth / 2, y: Math.max(0, h - thick), rotY: 0,
      scale: { x: width / 4, y: thick / 0.4, z: depth / 4 },
    });
    this.store.addObject(c);
  }

  /** ids do grupo de um objeto (ou só ele). */
  groupIds(id) {
    const o = this.store.get(id);
    if (!o?.groupId) return [id];
    return this.store.doc.objects.filter((x) => x.groupId === o.groupId).map((x) => x.id);
  }

  change(id, key, value, final) {
    const o = this.store.get(id);
    if (!o) return;
    // estilo compartilhado no grupo
    const shared = /^(walls|floor|proc|deco|roof)\./.test(key) || key === 'smooth';
    const targets = shared ? this.groupIds(id) : [id];
    const record = !this.gesture;
    this.gesture = !final;
    const structural = ['name', 'levelId', 'mode', 'behavior', 'kind', 'usable', 'startState', 'hidden', 'active', 'endLevelId', 'rampStyle', 'style', 'deco.type', 'floor.enabled', 'walls.enabled', 'customId', 'roof.enabled', 'shadows', 'topLevelId', 'hp'].includes(key);
    this.store.mutate((d) => {
      for (const t of d.objects.filter((x) => targets.includes(x.id))) {
        if (key === 'levelId' && t.type === 'connector') {
          if (t.fromLevelId === t.levelId) t.fromLevelId = value;
        }
        setByPath(t, key, value);
        if (t.points && /^(width|smooth|walls\.)/.test(key)) markEdited(d, t);
        if (key === 'mode' && t.type === 'agent') { t.params = {}; normalizeObject(t); }
        if (key === 'topLevelId' && !value) t.topOffset = 0;
        if (key === 'kind' && t.type === 'item') {
          // trocar o grupo pinta o item com a cor do grupo; caixa e vaso já vêm quebráveis
          const gr = itemGroups(d).find((x) => x.id === value);
          if (gr) t.color = gr.color;
          if (BREAKABLE_KINDS[value] && !(+t.hp > 0)) Object.assign(t, BREAKABLE_KINDS[value]);
          else if (!BREAKABLE_KINDS[value] && BREAKABLE_KINDS[o.kind]) t.hp = 0;
        }
        if (key === 'kind' && t.type === 'asset' && value === 'custom' && !t.customId) t.customId = Object.keys(d.customAssets || {})[0] || null;
      }
    }, { ids: targets, record, structure: (structural || key === 'groupId' || key.startsWith('joins')) && final });
    if ((structural || key === 'groupId') && final) this.renderProps();
  }
}

