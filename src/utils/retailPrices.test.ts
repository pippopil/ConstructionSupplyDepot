import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RETAIL_PRICE_ITEMS,
  RETAIL_SUPPLIERS,
  countPriceOverrides,
  evaluatePriceRow,
  filterRetailPriceRows,
  sanitizePriceOverrides,
  summarizeSupplierWins,
} from '../data/retailPricesData';

test('RETAIL_PRICE_ITEMS contains gasblock, rebar, and insulation with positive prices for all suppliers', () => {
  const categories = new Set(RETAIL_PRICE_ITEMS.map((item) => item.category));
  assert.ok(categories.has('gasblock'));
  assert.ok(categories.has('rebar'));
  assert.ok(categories.has('insulation'));

  const ids = new Set(RETAIL_PRICE_ITEMS.map((item) => item.id));
  assert.equal(ids.size, RETAIL_PRICE_ITEMS.length);

  for (const item of RETAIL_PRICE_ITEMS) {
    for (const sup of RETAIL_SUPPLIERS) {
      const p = item.prices[sup.id];
      assert.ok(Number.isFinite(p) && p > 0, `Invalid price for ${item.id} @ ${sup.id}`);
    }
  }
});

test('evaluatePriceRow applies overrides, computes min/max/spread, and handles ties accurately', () => {
  const gasblock = RETAIL_PRICE_ITEMS.find((i) => i.id === 'gb-d500-300')!;
  const baseEval = evaluatePriceRow(gasblock);

  assert.equal(baseEval.minPrice, 329);
  assert.equal(baseEval.maxPrice, 355);
  assert.equal(baseEval.spreadRub, 26);
  assert.deepEqual(baseEval.bestSupplierIds, ['petrovich']);
  assert.deepEqual(baseEval.overriddenSuppliers, []);

  // Tie between maxidom (overridden to 329) and petrovich (329)
  const tiedEval = evaluatePriceRow(gasblock, {
    'gb-d500-300': { maxidom: 329 },
  });
  assert.deepEqual(tiedEval.overriddenSuppliers, ['maxidom']);
  assert.deepEqual(tiedEval.bestSupplierIds, ['petrovich', 'maxidom']);

  // Override beats all
  const newWinner = evaluatePriceRow(gasblock, {
    'gb-d500-300': { lemana_pro: 310 },
  });
  assert.equal(newWinner.minPrice, 310);
  assert.deepEqual(newWinner.bestSupplierIds, ['lemana_pro']);
});

test('filterRetailPriceRows filters by category/query, sorts by spread/price, and summarizeSupplierWins counts ties', () => {
  const rebarRows = filterRetailPriceRows(RETAIL_PRICE_ITEMS, 'rebar', '');
  assert.equal(rebarRows.length, 3);
  assert.ok(rebarRows.every((r) => r.item.category === 'rebar'));

  const searchRows = filterRetailPriceRows(RETAIL_PRICE_ITEMS, 'all', 'базальт');
  assert.equal(searchRows.length, 2);

  const bySpread = filterRetailPriceRows(RETAIL_PRICE_ITEMS, 'all', '', {}, 'spread_desc');
  for (let i = 1; i < bySpread.length; i += 1) {
    assert.ok(bySpread[i - 1].spreadPercent >= bySpread[i].spreadPercent);
  }

  const byPrice = filterRetailPriceRows(RETAIL_PRICE_ITEMS, 'all', '', {}, 'price_asc');
  for (let i = 1; i < byPrice.length; i += 1) {
    assert.ok(byPrice[i - 1].minPrice <= byPrice[i].minPrice);
  }

  const wins = summarizeSupplierWins(byPrice);
  assert.equal(wins[0].supplier.id, 'petrovich');
  assert.ok(wins[0].winCount >= 8);
});

test('sanitizePriceOverrides drops unknown items, invalid suppliers, and non-positive or extreme values', () => {
  const sanitized = sanitizePriceOverrides({
    'gb-d500-300': { petrovich: 315.4, maxidom: -50, unknown: 100 },
    'non-existent': { petrovich: 200 },
    'rebar-a500c-12': { lemana_pro: 99999999, vseinstrumenti: 70 },
  });

  assert.deepEqual(sanitized, {
    'gb-d500-300': { petrovich: 315 },
    'rebar-a500c-12': { vseinstrumenti: 70 },
  });
  assert.equal(countPriceOverrides(sanitized), 2);
});
