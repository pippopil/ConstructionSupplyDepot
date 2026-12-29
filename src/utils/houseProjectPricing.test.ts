import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHouseCostEstimate,
  buildBaselineHouseRoadmap,
  toProjectEstimateLines,
  buildHouseBudgetProgress,
  reconcileAnalyzedBudget,
  buildDisplayedHouseBudgetSummary,
  buildStageCostChartData,
  formatCompactRubAxis,
  type AnalyzedHouseProject,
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
  assert.ok(base.stages.every((s) => s.materialsRub + s.laborRub === s.totalRub));
});

test('contractor execution mode scales labor independently from materials', () => {
  const selfBuild = calculateHouseCostEstimate(BASE_PARAMS);
  const contractor = calculateHouseCostEstimate({ ...BASE_PARAMS, executionMode: 'contractor' });

  const matRatio = contractor.materialsTotalRub / selfBuild.materialsTotalRub;
  const labRatio = contractor.laborTotalRub / selfBuild.laborTotalRub;

  assert.ok(matRatio >= 1.04 && matRatio <= 1.09);
  assert.ok(labRatio >= 1.24 && labRatio <= 1.32);
  assert.ok(labRatio > matRatio + 0.15);
  assert.equal(contractor.materialsTotalRub + contractor.laborTotalRub, contractor.totalExpectedRub);
});

test('buildBaselineHouseRoadmap produces ordered steps whose materials and labor sum to estimate totals', () => {
  const estimate = calculateHouseCostEstimate(BASE_PARAMS);
  const steps = buildBaselineHouseRoadmap(BASE_PARAMS, estimate);
  assert.equal(steps.length, 7);
  assert.equal(steps[0].stepNumber, 1);
  assert.equal(steps[6].stepNumber, 7);
  assert.ok(steps.every((s) => s.checklist.length >= 2 && s.criticalNorm.length > 5));
  assert.ok(steps.every((s) => (s.materialsCostRub ?? 0) + (s.laborCostRub ?? 0) === s.approxCostRub));

  const sumMat = steps.reduce((acc, s) => acc + (s.materialsCostRub ?? 0), 0);
  const sumLab = steps.reduce((acc, s) => acc + (s.laborCostRub ?? 0), 0);
  assert.equal(sumMat, estimate.materialsTotalRub);
  assert.equal(sumLab, estimate.laborTotalRub);
  assert.equal(sumMat + sumLab, estimate.totalExpectedRub);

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

test('calculateHouseCostEstimate accounts for composite L-shape area and increased exterior perimeter', () => {
  const compactRect = calculateHouseCostEstimate({
    ...BASE_PARAMS,
    areaM2: 80,
    foundationType: 'strip',
    shapeType: 'rectangle',
  });

  const lShape = calculateHouseCostEstimate({
    ...BASE_PARAMS,
    areaM2: 140, // Should be overridden by exact footprintZones net area (80 m2)
    foundationType: 'strip',
    shapeType: 'l_shape',
    footprintZones: [
      { id: 'z1', label: 'Основной', lengthM: 10, widthM: 6, operation: 'add', xM: 0, yM: 0 },
      { id: 'z2', label: 'Крыло', lengthM: 4, widthM: 5, operation: 'add', xM: 6, yM: 6 },
    ],
  });

  // Foundation and wall stages reflect longer exterior perimeter of L-shape compared to compact 80 m2 rectangle
  assert.ok(lShape.stages[0].totalRub > compactRect.stages[0].totalRub);
  assert.ok(lShape.stages[1].totalRub > compactRect.stages[1].totalRub);
  // Concrete volume scales from 80 m2 footprint, not stale 140 m2
  assert.equal(lShape.estimatedMaterials[0].quantity, compactRect.estimatedMaterials[0].quantity);
});

test('reconcileAnalyzedBudget & buildDisplayedHouseBudgetSummary keep Materials + Labor = Total in sync', () => {
  const reconciled = reconcileAnalyzedBudget({
    steps: [
      {
        stepNumber: 1,
        phase: 'Фундамент',
        title: 'Плита фундамента',
        description: 'Устройство плиты',
        duration: '2 недели',
        criticalNorm: 'СП 63',
        materialsCostRub: 800000,
        laborCostRub: 450000,
        approxCostRub: 999999, // intentionally mismatched to ensure reconciliation
        checklist: ['Проверить арматуру'],
      },
      {
        stepNumber: 2,
        phase: 'Коробка',
        title: 'Стены из газобетона',
        description: 'Кладка стен',
        duration: '4 недели',
        criticalNorm: 'СП 15',
        approxCostRub: 1000000, // legacy step without split
        checklist: ['Армопояс'],
      },
    ],
    rawTotalRub: 2000000,
  });

  assert.equal(reconciled.steps[0].approxCostRub, 1250000);
  assert.equal(
    (reconciled.steps[1].materialsCostRub ?? 0) + (reconciled.steps[1].laborCostRub ?? 0),
    1000000
  );
  assert.equal(
    reconciled.approxMaterialsPriceRub + reconciled.approxLaborPriceRub,
    reconciled.approxTotalPriceRub
  );
  assert.equal(reconciled.approxTotalPriceRub, 2250000);

  const estimate = calculateHouseCostEstimate(BASE_PARAMS);
  const baselineSteps = buildBaselineHouseRoadmap(BASE_PARAMS, estimate);

  const paramSummary = buildDisplayedHouseBudgetSummary(120, estimate, baselineSteps, null);
  assert.equal(paramSummary.source, 'parametric');
  assert.equal(paramSummary.materialsTotalRub + paramSummary.laborTotalRub, paramSummary.totalExpectedRub);
  assert.equal(paramSummary.stages.reduce((a, s) => a + s.totalRub, 0), paramSummary.totalExpectedRub);

  const analyzedProject: AnalyzedHouseProject = {
    projectTitle: 'Тестовый AI проект',
    summary: 'Описание',
    detectedParams: { areaM2: 100 },
    rooms: [],
    structuralNotes: [],
    steps: reconciled.steps,
    materialBreakdown: [],
    approxMaterialsPriceRub: reconciled.approxMaterialsPriceRub,
    approxLaborPriceRub: reconciled.approxLaborPriceRub,
    approxTotalPriceRub: reconciled.approxTotalPriceRub,
    risksAndTips: [],
    analyzedAt: '2026-12-15T10:00:00Z',
  };

  const aiSummary = buildDisplayedHouseBudgetSummary(100, estimate, baselineSteps, analyzedProject);
  assert.equal(aiSummary.source, 'analysis');
  assert.equal(aiSummary.materialsTotalRub, reconciled.approxMaterialsPriceRub);
  assert.equal(aiSummary.laborTotalRub, reconciled.approxLaborPriceRub);
  assert.equal(aiSummary.totalExpectedRub, 2250000);
  assert.equal(aiSummary.stages.length, 2);
  assert.equal(aiSummary.stages.reduce((a, s) => a + s.materialsRub, 0), aiSummary.materialsTotalRub);
  assert.equal(aiSummary.stages.reduce((a, s) => a + s.laborRub, 0), aiSummary.laborTotalRub);
});

test('buildStageCostChartData computes metric totals, shares, short labels, and handles zero/custom stages', () => {
  const estimate = calculateHouseCostEstimate(BASE_PARAMS);

  const totalChart = buildStageCostChartData(estimate.stages, 'total');
  assert.equal(totalChart.totalRub, estimate.totalExpectedRub);
  assert.equal(totalChart.data.length, estimate.stages.length);
  assert.equal(totalChart.data[0].shortLabel, 'Фундамент');
  assert.equal(totalChart.data[2].shortLabel, 'Кровля');
  assert.ok(
    totalChart.data.every((d) => d.materialsShareInStage + d.laborShareInStage === 100)
  );
  const sumShare = totalChart.data.reduce((a, d) => a + d.sharePercent, 0);
  assert.ok(sumShare >= 99.5 && sumShare <= 100.5);

  const matChart = buildStageCostChartData(estimate.stages, 'materials');
  assert.equal(matChart.totalRub, estimate.materialsTotalRub);
  assert.equal(matChart.data[0].value, estimate.stages[0].materialsRub);

  const labChart = buildStageCostChartData(estimate.stages, 'labor');
  assert.equal(labChart.totalRub, estimate.laborTotalRub);
  assert.equal(labChart.data[0].value, estimate.stages[0].laborRub);

  const zeroAndCustom = buildStageCostChartData(
    [
      {
        id: 'ai-step-1',
        title: 'Длинное название нестандартного этапа строительства дома (вариант 2)',
        description: '',
        materialsRub: 0,
        laborRub: 0,
        totalRub: 0,
        sharePercent: 0,
        durationWeeks: 0,
        keyMaterials: [],
      },
    ],
    'total'
  );
  assert.equal(zeroAndCustom.totalRub, 0);
  assert.equal(zeroAndCustom.data[0].sharePercent, 0);
  assert.equal(zeroAndCustom.data[0].materialsShareInStage, 0);
  assert.ok(zeroAndCustom.data[0].shortLabel.endsWith('…'));
  assert.ok(zeroAndCustom.data[0].shortLabel.length <= 15);

  assert.equal(formatCompactRubAxis(1500000), '1.5M');
  assert.equal(formatCompactRubAxis(2000000), '2M');
  assert.equal(formatCompactRubAxis(420000), '420k');
  assert.equal(formatCompactRubAxis(500), '500');
});

