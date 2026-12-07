import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEstimatePdfHtml, escapeHtml } from './estimatePdf';
import type { SavedEstimateBlock } from '../types/estimate';

test('escapeHtml neutralizes unsafe markup characters', () => {
  assert.equal(
    escapeHtml('<script>alert("x")</script> & \'test\''),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;test&#39;'
  );
});

test('buildEstimatePdfHtml creates supplier-ready HTML without oklch styles', () => {
  const blocks: SavedEstimateBlock[] = [
    {
      id: 'b1',
      title: 'Ленточный фундамент',
      objectTypeLabel: 'Фундамент (бетон)',
      dimensionsSummary: '10×8 м + перемычки 8 м, лента 40×120 см (M300)',
      createdAt: '2026-12-07T00:00:00.000Z',
      lines: [
        { name: 'Бетон товарный М300 (В22.5)', quantity: 22.18, unit: 'м³', note: 'запас 5%' },
        { name: 'Арматура рифлёная А500С Ø12 мм', quantity: 191, unit: 'пог. м' },
      ],
    },
  ];

  const html = buildEstimatePdfHtml(blocks, {
    siteName: 'Участок Север <1>',
    address: 'г. Казань',
    dateLabel: '07.12.2026',
  });

  assert.match(html, /СТРОЙБАЗА · ЗАЯВКА ПОСТАВЩИКУ/);
  assert.match(html, /1\. Сводная ведомость к закупке/);
  assert.match(html, /Бетон товарный М300 \(В22\.5\)/);
  assert.match(html, /22\.18 м³/);
  assert.match(html, /Участок Север &lt;1&gt;/);
  assert.doesNotMatch(html, /oklch/i);
});
