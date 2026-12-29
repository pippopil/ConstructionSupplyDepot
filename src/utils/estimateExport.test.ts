import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateEstimateLines,
  filterEstimateBlocks,
  formatEstimateAsText,
  formatEstimateAsCsv,
  buildEstimateFilename,
  getEstimateCategories,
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
  const csvName = buildEstimateFilename('Дом в Истре!', 'csv');
  assert.match(csvName, /^дом-в-истре-\d{4}-\d{2}-\d{2}\.csv$/);
});

test('formatEstimateAsCsv emits UTF-8 BOM, CRLF, semicolon columns, metadata, and consolidated summary', () => {
  const csv = formatEstimateAsCsv(SAMPLE_BLOCKS, {
    siteName: 'Дом в Истре',
    address: 'ул. Лесная, 14',
    notes: 'Разгрузка; "восток"\nпосле 9:00',
    dateLabel: '25.12.2026',
  });

  assert.ok(csv.startsWith('\uFEFF'), 'CSV should start with UTF-8 BOM for Excel');
  assert.ok(csv.includes('\r\n'), 'CSV should use CRLF line endings');
  assert.ok(csv.includes('Объект;Дом в Истре'));
  assert.ok(csv.includes('Локация / адрес;ул. Лесная, 14'));
  assert.ok(csv.includes('Заметки;"Разгрузка; ""восток""\nпосле 9:00"'));
  assert.ok(csv.includes('№;Участок / конструкция;Тип работ;Габариты;Материал;Количество;Ед. изм.;Примечание'));
  assert.ok(csv.includes('1;Стена гостиной;Кирпич и блоки;6×2.8 м, толщина 200 мм;Газоблок стеновой (600×200×250 мм);100;шт.;'));
  assert.ok(csv.includes('2. СВОДНАЯ ВЕДОМОСТЬ К ЗАКУПКЕ'));
  assert.ok(csv.includes('1;Газоблок стеновой (600×200×250 мм);170;шт.'));
  assert.ok(csv.includes('2;Клей для газобетона;7;меш. (25 кг)'));
});

test('formatEstimateAsCsv formats decimals with comma, sanitizes formula injection, and includes stock usage', () => {
  const blocks: SavedEstimateBlock[] = [
    {
      id: 'b3',
      title: '=SUM(A1:A5)',
      objectTypeLabel: 'Фундамент',
      dimensionsSummary: '10×8 м',
      createdAt: '2026-12-25T10:00:00Z',
      lines: [
        {
          name: 'Бетон М300',
          quantity: 12.5,
          unit: 'м³',
          usedQuantity: 4.25,
          note: '+проверить арматуру',
        },
      ],
    },
  ];

  const csv = formatEstimateAsCsv(blocks, { dateLabel: '25.12.2026', includeUsage: true });
  assert.ok(csv.includes("'=SUM(A1:A5)"));
  assert.ok(csv.includes("'+проверить арматуру"));
  assert.ok(csv.includes('Израсходовано;Остаток;Примечание'));
  assert.ok(csv.includes(';12,5;м³;4,25;8,25;'));
  assert.ok(csv.includes('1;Бетон М300;12,5;м³'));
});

test('formatEstimateAsCsv handles empty estimate safely', () => {
  const csv = formatEstimateAsCsv([], { dateLabel: '25.12.2026' });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Позиции сметы отсутствуют.'));
});

test('getEstimateCategories counts unique categories and sorts alphabetically in Russian', () => {
  const mixed: SavedEstimateBlock[] = [
    ...SAMPLE_BLOCKS,
    {
      id: 'b3',
      title: 'Кровля дома',
      objectTypeLabel: 'Кровля и стропила',
      dimensionsSummary: 'скаты 113.85 м²',
      createdAt: '2026-12-25T10:00:00Z',
      lines: [{ name: 'Металлочерепица', quantity: 140.42, unit: 'м²' }],
    },
  ];
  const cats = getEstimateCategories(mixed);
  assert.deepEqual(cats, [
    { label: 'Кирпич и блоки', count: 2 },
    { label: 'Кровля и стропила', count: 1 },
  ]);
});

test('filterEstimateBlocks filters by category, trims to matching lines on material search, and keeps full block on header match', () => {
  const mixed: SavedEstimateBlock[] = [
    ...SAMPLE_BLOCKS,
    {
      id: 'b3',
      title: 'Кровля дома',
      objectTypeLabel: 'Кровля и стропила',
      dimensionsSummary: 'скаты 113.85 м²',
      createdAt: '2026-12-25T10:00:00Z',
      lines: [
        { name: 'Металлочерепица', quantity: 140.42, unit: 'м²' },
        { name: 'Саморезы кровельные', quantity: 1002, unit: 'шт.' },
      ],
    },
  ];

  // Category filter only
  const roofOnly = filterEstimateBlocks(mixed, '', 'Кровля и стропила');
  assert.equal(roofOnly.length, 1);
  assert.equal(roofOnly[0].id, 'b3');
  assert.equal(roofOnly[0].lines.length, 2);

  // Material query narrows lines inside matching blocks
  const glueOnly = filterEstimateBlocks(mixed, 'КЛЕЙ', 'Все');
  assert.equal(glueOnly.length, 2);
  assert.equal(glueOnly[0].lines.length, 1);
  assert.equal(glueOnly[0].lines[0].name, 'Клей для газобетона');
  assert.equal(glueOnly[1].lines[0].name, 'Клей для газобетона');

  // Block header / dimension match keeps all lines of that block
  const livingRoom = filterEstimateBlocks(mixed, 'гостиной', 'Кирпич и блоки');
  assert.equal(livingRoom.length, 1);
  assert.equal(livingRoom[0].lines.length, 2);

  // Combined query + category mismatch returns empty
  const noMatch = filterEstimateBlocks(mixed, 'саморезы', 'Кирпич и блоки');
  assert.equal(noMatch.length, 0);
});
