import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateEstimateLines,
  formatEstimateAsText,
  buildEstimateFilename,
} from './estimateExport';
import type { SavedEstimateBlock } from '../types/estimate';

const SAMPLE_BLOCKS: SavedEstimateBlock[] = [
  {
    id: 'b1',
    title: 'Стена гостиной',
    objectTypeLabel: 'Кирпич и блоки',
    dimensionsSummary: '6×2.8 м, толщина 200 мм',
    createdAt: '2026-12-04T10:00:00Z',
    lines: [
      { name: 'Газоблок стеновой (600×200×250 мм)', quantity: 100, unit: 'шт.' },
      { name: 'Клей для газобетона', quantity: 4, unit: 'меш. (25 кг)', note: 'всего 76 кг' },
    ],
  },
  {
    id: 'b2',
    title: 'Стена спальни',
    objectTypeLabel: 'Кирпич и блоки',
    dimensionsSummary: '4×2.8 м, толщина 200 мм',
    createdAt: '2026-12-04T10:05:00Z',
    lines: [
      { name: 'Газоблок стеновой (600×200×250 мм)', quantity: 70, unit: 'шт.' },
      { name: 'Клей для газобетона', quantity: 3, unit: 'меш. (25 кг)', note: 'всего 55 кг' },
    ],
  },
];

test('aggregateEstimateLines sums identical materials and units across blocks', () => {
  const agg = aggregateEstimateLines(SAMPLE_BLOCKS);
  assert.equal(agg.length, 2);
  assert.equal(agg[0].totalQuantity, 170);
  assert.equal(agg[1].totalQuantity, 7);
});

test('formatEstimateAsText includes site metadata, breakdown, and consolidated summary', () => {
  const txt = formatEstimateAsText(SAMPLE_BLOCKS, {
    siteName: 'Дом в Истре',
    address: 'ул. Лесная, 14',
    notes: 'Разгрузка с восточной стороны',
    dateLabel: '04.12.2026',
  });

  assert.match(txt, /Объект: Дом в Истре/);
  assert.match(txt, /Локация \/ адрес: ул\. Лесная, 14/);
  assert.match(txt, /Заметки: Разгрузка с восточной стороны/);
  assert.match(txt, /Стена гостиной/);
  assert.match(txt, /СВОДНАЯ ВЕДОМОСТЬ К ЗАКУПКЕ/);
  assert.match(txt, /170 шт\./);
  assert.match(txt, /7 меш\. \(25 кг\)/);
});

test('buildEstimateFilename sanitizes Russian prefix and appends date and extension', () => {
  const fname = buildEstimateFilename('Дом в Истре!', 'txt');
  assert.match(fname, /^дом-в-истре-\d{4}-\d{2}-\d{2}\.txt$/);
});
