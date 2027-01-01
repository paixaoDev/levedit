import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KITS, kitDoc, makeSet } from '../src/kits.js';
import { ASSET_KINDS, normalizeDoc } from '../src/model.js';
import { computeJunctions } from '../src/builders/corridorPath.js';
import { worldTransform } from '../src/levels.js';

test('todo objeto dos kits e dos conjuntos é um tipo de asset conhecido', () => {
  for (const kit of Object.values(KITS)) {
    for (const k of kit.kinds) assert.ok(ASSET_KINDS[k], `${kit.name}: ${k}`);
    for (const s of Object.values(kit.sets)) for (const p of s.pieces) assert.ok(ASSET_KINDS[p.kind], `${s.name}: ${p.kind}`);
  }
});

test('conjunto: peças presas na principal e no lugar certo mesmo com a principal girada', () => {
  const objs = makeSet('house', 'bathroom', { x: 10, z: 5, levelId: 'l0' });
  const [main, ...kids] = objs;
  assert.equal(main.kind, 'bathtub');
  assert.ok(kids.length >= 2 && kids.every((k) => k.parentId === main.id));
  const doc = { levels: [{ id: 'l0', elevation: 0 }], objects: objs };
  const toilet = kids.find((k) => k.kind === 'toilet');
  const w = worldTransform(toilet, doc);
  // no desenho do conjunto o vaso fica em (-0.95, 1.3) do centro, virado para +x
  assert.ok(Math.abs(w.x - (10 - 0.95)) < 1e-6 && Math.abs(w.z - (5 + 1.3)) < 1e-6, `${w.x},${w.z}`);
  assert.ok(Math.abs(w.rotY - Math.PI / 2) < 1e-6);
});

test('mapa com kit guarda o kit e passa pela normalização', () => {
  for (const id of Object.keys(KITS)) {
    const d = normalizeDoc(kitDoc(id, { starter: true }));
    assert.equal(d.kit, id);
    assert.ok(d.objects.length > 10);
    const ids = new Set(d.objects.map((o) => o.id));
    for (const o of d.objects) if (o.parentId) assert.ok(ids.has(o.parentId));
  }
  assert.equal(kitDoc('house', { starter: false }).objects.length, 0);
});

test('casa pronta: banheiro só abre para a sala e a entrada abre a sala', () => {
  const doc = kitDoc('house');
  const j = computeJunctions({ doc, levelY: () => 0 });
  const by = (n) => doc.objects.find((o) => o.name === n);
  const banho = by('Banheiro'), sala = by('Sala');
  const froms = j.get(banho.id).cuts.map((c) => c.from);
  assert.deepEqual(froms, [sala.id]);
  assert.ok(j.get(sala.id).cuts.some((c) => c.from === by('Entrada').id), 'porta da frente');
  assert.ok(j.get(sala.id).cuts.some((c) => c.from === by('Cozinha').id), 'sala-cozinha');
});
