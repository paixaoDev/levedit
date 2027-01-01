import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  stageOf, nextStage, stepProps, cellAt, cellCenter, cornerAt, assetInCell,
  ridgeRotation, ridgeUpdates, extendPath, simplifyPath, wallStageOf,
} from '../src/editor/build.js';

const asset = (kind, sy = 1, x = 2, z = 2, extra = {}) => ({ type: 'asset', kind, scale: { x: 1, y: sy, z: 1 }, x, z, levelId: 'L', ...extra });

test('clicar faz a casa crescer e volta ao começo depois da torre de vigia', () => {
  let st = stageOf(asset('cottage'));
  assert.deepEqual(st, { set: 'casa', index: 0 });
  const kinds = [];
  for (let i = 0; i < 4; i++) { st = nextStage(st); kinds.push(stepProps(st.set, st.index, 4).kind); }
  assert.deepEqual(kinds, ['townhouse', 'tower', 'watchtower', 'cottage']);
});

test('Shift+clique volta um passo e remove no primeiro', () => {
  assert.deepEqual(nextStage({ set: 'casa', index: 2 }, true), { set: 'casa', index: 1 });
  assert.equal(nextStage({ set: 'casa', index: 0 }, true), null);
});

test('assets postos à mão também entram nas sequências', () => {
  assert.deepEqual(stageOf(asset('tree', 1.6)), { set: 'verde', index: 2 });
  assert.deepEqual(stageOf(asset('cube', 3)), { set: 'bloco', index: 2 });
  assert.equal(stageOf(asset('lamp')), null);
  assert.equal(stageOf({ type: 'wall' }), null);
});

test('peças que ocupam a casa da grade seguem o tamanho dela', () => {
  assert.deepEqual(stepProps('casa', 0, 6).scale, { x: 1.5, y: 1, z: 1.5 });
  assert.deepEqual(stepProps('bloco', 1, 4).scale, { x: 4, y: 1.2, z: 4 });
  assert.deepEqual(stepProps('verde', 0, 4).scale, { x: 1.5, y: 1.5, z: 1.5 });
});

test('grade: casa, centro e canto', () => {
  assert.deepEqual(cellAt({ x: 5, z: -1 }, 4), { i: 1, j: -1 });
  assert.deepEqual(cellCenter({ i: 1, j: -1 }, 4), { x: 6, z: -2 });
  assert.deepEqual(cornerAt({ x: 5.9, z: -1.9 }, 4), { x: 4, z: -0 });
});

test('acha o asset da casa e ignora outro andar e objetos presos', () => {
  const objs = [asset('cottage', 1, 6, 2), asset('tower', 1, 2, 2, { levelId: 'M' }), asset('cube', 1, 2, 6, { parentId: 'x' })];
  assert.equal(assetInCell(objs, { i: 1, j: 0 }, 4, 'L'), objs[0]);
  assert.equal(assetInCell(objs, { i: 0, j: 0 }, 4, 'L'), null);
  assert.equal(assetInCell(objs, { i: 0, j: 1 }, 4, 'L'), null);
});

test('telhado segue a fileira de casas vizinhas', () => {
  const objs = [asset('cottage', 1, 2, 6), asset('cottage', 1, 2, 14)];
  assert.equal(ridgeRotation(objs, { i: 0, j: 2 }, 4, 'L'), Math.PI / 2);
  assert.equal(ridgeRotation([asset('cottage', 1, 6, 2)], { i: 0, j: 0 }, 4, 'L'), 0);
});

test('muro arrastado anda pela grade, volta apagando e fecha em anel', () => {
  const path = [{ x: 0, z: 0 }];
  extendPath(path, { x: 8, z: 4 }, 4); // diagonal: anda em L
  assert.deepEqual(path, [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 8, z: 0 }, { x: 8, z: 4 }]);
  extendPath(path, { x: 8, z: 0 }, 4); // volta: apaga o último trecho
  assert.equal(path.length, 3);
  extendPath(path, { x: 8, z: 8 }, 4);
  extendPath(path, { x: 0, z: 8 }, 4);
  extendPath(path, { x: 0, z: 4 }, 4);
  path.push({ x: 0, z: 0 });
  const s = simplifyPath(path);
  assert.equal(s.closed, true);
  assert.deepEqual(s.points, [{ x: 0, z: 0 }, { x: 8, z: 0 }, { x: 8, z: 8 }, { x: 0, z: 8 }]);
});

test('clicar no muro alterna mureta, muro e muralha', () => {
  assert.equal(wallStageOf({ type: 'wall', height: 2 }), 1);
  assert.equal(wallStageOf({ type: 'wall', height: 5 }), 2);
  assert.equal(wallStageOf({ type: 'asset' }), -1);
});

test('casa nova numa coluna gira a vizinha junto', () => {
  const objs = [{ ...asset('cottage', 1, 2, 2), id: 'a', rotY: 0 }, { ...asset('cottage', 1, 2, 6), id: 'b', rotY: 0 }, { ...asset('tower', 1, 2, 10), id: 't', rotY: 0 }];
  const ups = ridgeUpdates(objs, { i: 0, j: 1 }, 4, 'L');
  assert.deepEqual(ups.map((u) => u.id).sort(), ['a', 'b']);
  assert.ok(ups.every((u) => u.rotY === Math.PI / 2));
});
