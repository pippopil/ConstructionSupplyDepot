import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorkspaceBackupJson, parseWorkspaceBackupJson } from './backupExport';
import type { HouseProjectParams } from './houseProjectPricing';

const FALLBACK_PARAMS: HouseProjectParams = {
  projectName: 'Тестовый дом',
  areaM2: 120,
  floors: '1',
  wallMaterial: 'gasblock',
  foundationType: 'slab',
  roofType: 'metal_tile',
  finishLevel: 'whitebox',
  regionTier: 'regional',
  executionMode: 'self_build',
};

test('buildWorkspaceBackupJson and parseWorkspaceBackupJson round-trip sites, usedQuantity, and actualStepCosts', () => {
  const json = buildWorkspaceBackupJson({
    estimateItems: [
      {
        id: 'e1',
        title: 'Фундамент',
        objectTypeLabel: 'Бетон',
        dimensionsSummary: '10×10 м',
        createdAt: '2026-12-15T10:00:00.000Z',
        lines: [{ name: 'Бетон М300', quantity: 20, unit: 'м³', usedQuantity: 12 }],
      },
    ],
    sites: [
      {
        id: 's1',
        name: 'Участок 7',
        address: 'Казань',
        coordinates: '55.79, 49.12',
        stage: 'Фундамент',
        notes: 'Проверка',
        estimates: [],
        updatedAt: '2026-12-15T10:00:00.000Z',
      },
    ],
    savedGuides: [],
    completedSteps: { 'g1:0': true },
    houseState: {
      params: { ...FALLBACK_PARAMS, areaM2: 150 },
      analysis: null,
      completedStepMap: { 'baseline:1': true },
      actualStepCosts: { 'baseline:1': 240000 },
    },
    notes: [
      {
        id: 'n1',
        title: 'Замер окна',
        content: '1500×1500 мм',
        category: 'measure',
        siteId: 's1',
        pinned: true,
        createdAt: '2026-12-15T10:00:00.000Z',
        updatedAt: '2026-12-15T10:00:00.000Z',
      },
    ],
  });

  const parsed = parseWorkspaceBackupJson(json, FALLBACK_PARAMS);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.estimateItems[0].lines[0].usedQuantity, 12);
    assert.equal(parsed.data.sites[0].stage, 'Фундамент');
    assert.equal(parsed.data.houseState.params.areaM2, 150);
    assert.equal(parsed.data.houseState.actualStepCosts?.['baseline:1'], 240000);
    assert.equal(parsed.data.notes?.length, 1);
    assert.equal(parsed.data.notes?.[0].title, 'Замер окна');
  }
});

test('parseWorkspaceBackupJson rejects malformed or invalid version payloads', () => {
  assert.equal(parseWorkspaceBackupJson('{bad json', FALLBACK_PARAMS).ok, false);
  assert.equal(parseWorkspaceBackupJson(JSON.stringify({ version: 99 }), FALLBACK_PARAMS).ok, false);
});
