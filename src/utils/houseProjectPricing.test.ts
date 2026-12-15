import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHouseCostEstimate,
  buildBaselineHouseRoadmap,
  toProjectEstimateLines,
  buildHouseBudgetProgress,
  type HouseProjectParams,
} from './houseProjectPricing';

const BASE_PARAMS: HouseProjectParams = {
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

test('calculateHouseCostEstimate scales with area, finish level, region, and execution mode', () => {
  const base = calculateHouseCostEstimate(BASE_PARAMS);
  const turnkey = calculateHouseCostEstimate({ ...BASE_PARAMS, finishLevel: 'turnkey' });
  const moscowContractor = calculateHouseCostEstimate({
    ...BASE_PARAMS,
    regionTier: 'moscow_spb',
    executionMode: 'contractor',
  });
  const boxOnly = calculateHouseCostEstimate({ ...BASE_PARAMS, finishLevel: 'box' });

  assert.ok(base.totalMinRub < base.totalExpectedRub);
  assert.ok(base.totalExpectedRub < base.totalMaxRub);
  assert.equal(base.stages.length, 6);
  assert.equal(boxOnly.stages.length, 4);
  assert.ok(turnkey.totalExpectedRub > base.totalExpectedRub);
  assert.ok(moscowContractor.totalExpectedRub > base.totalExpectedRub * 1.3);
  assert.equal(base.materialsTotalRub + base.laborTotalRub, base.totalExpectedRub);
});

test('buildBaselineHouseRoadmap produces ordered steps with norms and checklists', () => {
  const estimate = calculateHouseCostEstimate(BASE_PARAMS);
  const steps = buildBaselineHouseRoadmap(BASE_PARAMS, estimate);
  assert.equal(steps.length, 7);
  assert.equal(steps[0].stepNumber, 1);
  assert.equal(steps[6].stepNumber, 7);
  assert.ok(steps.every((s) => s.checklist.length >= 2 && s.criticalNorm.length > 5));

  const boxEstimate = calculateHouseCostEstimate({ ...BASE_PARAMS, finishLevel: 'box' });
  const boxSteps = buildBaselineHouseRoadmap({ ...BASE_PARAMS, finishLevel: 'box' }, boxEstimate);
  assert.equal(boxSteps.length, 5);
});

test('toProjectEstimateLines formats approximate cost notes cleanly', () => {
  const estimate = calculateHouseCostEstimate(BASE_PARAMS);
  const lines = toProjectEstimateLines(estimate.estimatedMaterials);
  assert.equal(lines.length, estimate.estimatedMaterials.length);
  assert.ok(lines[0].note?.includes('₽'));
});

test('buildHouseBudgetProgress computes cumulative Plan vs Fact curves and remaining balance', () => {
  const estimate = calculateHouseCostEstimate(BASE_PARAMS);
  const steps = buildBaselineHouseRoadmap(BASE_PARAMS, estimate);
  const progress = buildHouseBudgetProgress(
    steps,
    {
      'baseline:1': 250000,
      'baseline:2': 1900000,
    },
    'baseline'
  );

  assert.equal(progress.filledStepsCount, 2);
  assert.equal(progress.actualTotalRub, 2150000);
  assert.equal(progress.points.length, steps.length);
  assert.equal(progress.points[1].cumulativeActualRub, 2150000);
  assert.equal(progress.remainingRub, progress.plannedTotalRub - 2150000);
});
