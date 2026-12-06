import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertConstructionUnit,
  getAllCategoryConversions,
} from './unitConverter';

test('convertConstructionUnit converts meters to feet and inches accurately', () => {
  const mToFt = convertConstructionUnit({
    categoryId: 'length',
    fromUnitId: 'm',
    toUnitId: 'ft',
    value: 3,
  });
  assert.ok(Math.abs(mToFt.value - 9.84252) < 0.001);

  const inToMm = convertConstructionUnit({
    categoryId: 'length',
    fromUnitId: 'in',
    toUnitId: 'mm',
    value: 2,
  });
  assert.ok(Math.abs(inToMm.value - 50.8) < 0.001);
});

test('convertConstructionUnit converts m3 to liters and dry mix kg', () => {
  const m3ToL = convertConstructionUnit({
    categoryId: 'volume_mix',
    fromUnitId: 'm3',
    toUnitId: 'liter',
    value: 1.5,
  });
  assert.equal(m3ToL.value, 1500);

  const m3ToDryMixKg = convertConstructionUnit({
    categoryId: 'volume_mix',
    fromUnitId: 'm3',
    toUnitId: 'kg_dry_mix',
    value: 1,
  });
  assert.ok(Math.abs(m3ToDryMixKg.value - 1650) < 0.01);

  const kgToM3 = convertConstructionUnit({
    categoryId: 'volume_mix',
    fromUnitId: 'kg_concrete',
    toUnitId: 'm3',
    value: 2400,
  });
  assert.ok(Math.abs(kgToM3.value - 1) < 0.0001);
});

test('getAllCategoryConversions excludes source unit and returns formatted rows', () => {
  const rows = getAllCategoryConversions({
    categoryId: 'mass',
    fromUnitId: 'ton',
    value: 1,
  });
  assert.ok(rows.every((r) => r.unit.id !== 'ton'));
  const bag25 = rows.find((r) => r.unit.id === 'bag25');
  assert.equal(bag25?.value, 40);
});
