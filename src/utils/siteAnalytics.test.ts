import test from 'node:test';
import assert from 'node:assert/strict';
import type { ConstructionSite } from '../types/estimate';
import { buildSiteDistributionData } from './siteAnalytics';

const MOCK_SITES: ConstructionSite[] = [
  {
    id: 's1',
    name: 'Дом',
    address: 'Покровское',
    stage: 'Коробка и кровля',
    notes: '',
    updatedAt: '2026-01-01',
    estimates: [
      {
        id: 'b1',
        title: 'Стена',
        objectTypeLabel: 'Кирпич и блоки',
        dimensionsSummary: '6x2.8 м',
        createdAt: '2026-01-01',
        lines: [
          { name: 'Газоблок', quantity: 100, unit: 'шт.' },
          { name: 'Клей', quantity: 4, unit: 'меш.' },
        ],
      },
    ],
  },
  {
    id: 's2',
    name: 'Гараж',
    address: 'Истра',
    stage: 'Фундамент',
    notes: '',
    updatedAt: '2026-01-01',
    estimates: [
      {
        id: 'b2',
        title: 'Плита',
        objectTypeLabel: 'Бетон',
        dimensionsSummary: '6x4 м',
        createdAt: '2026-01-01',
        lines: [
          { name: 'Бетон M300', quantity: 6, unit: 'м³' },
          { name: 'Арматура', quantity: 90, unit: 'пог. м' },
          { name: 'Опалубка', quantity: 8, unit: 'шт.' },
        ],
      },
    ],
  },
  {
    id: 's3',
    name: 'Беседка',
    address: 'Истра',
    stage: 'Фундамент',
    notes: '',
    updatedAt: '2026-01-01',
    estimates: [],
  },
];

test('buildSiteDistributionData aggregates material quantities and positions by site', () => {
  const byQty = buildSiteDistributionData(MOCK_SITES, 'by_site', 'materials_qty');
  assert.equal(byQty.length, 2);
  assert.equal(byQty[0].name, 'Дом');
  assert.equal(byQty[0].value, 104);
  assert.equal(byQty[1].name, 'Гараж');
  assert.equal(byQty[1].value, 104);
  assert.equal(byQty[0].percent, 50);

  const byPositions = buildSiteDistributionData(MOCK_SITES, 'by_site', 'positions_count');
  assert.equal(byPositions[0].name, 'Гараж');
  assert.equal(byPositions[0].value, 3);
});

test('buildSiteDistributionData aggregates correctly by construction stage', () => {
  const byStage = buildSiteDistributionData(MOCK_SITES, 'by_stage', 'positions_count');
  assert.equal(byStage.length, 2);
  assert.equal(byStage[0].name, 'Фундамент');
  assert.equal(byStage[0].value, 3);
  assert.equal(byStage[0].sitesCount, 2);
  assert.equal(byStage[1].name, 'Коробка и кровля');
  assert.equal(byStage[1].value, 2);
});
