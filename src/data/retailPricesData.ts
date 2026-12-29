export type RetailSupplierId = 'petrovich' | 'lemana_pro' | 'maxidom' | 'vseinstrumenti';

export type RetailMaterialCategoryId = 'gasblock' | 'rebar' | 'insulation' | 'mixes';

export type RetailPriceSortMode = 'default' | 'spread_desc' | 'price_asc';

export interface RetailSupplierMeta {
  id: RetailSupplierId;
  name: string;
  shortName: string;
  regionNote: string;
  url: string;
}

export interface RetailPriceItem {
  id: string;
  category: RetailMaterialCategoryId;
  name: string;
  spec: string;
  unit: string;
  prices: Record<RetailSupplierId, number>;
  calculatorTarget?: 'masonry' | 'foundation' | 'roofing' | 'drywall' | 'timber';
}

export type PriceOverridesMap = Record<string, Partial<Record<RetailSupplierId, number>>>;

export interface EvaluatedPriceRow {
  item: RetailPriceItem;
  effectivePrices: Record<RetailSupplierId, number>;
  overriddenSuppliers: RetailSupplierId[];
  minPrice: number;
  maxPrice: number;
  avgPrice: number;
  spreadRub: number;
  spreadPercent: number;
  bestSupplierIds: RetailSupplierId[];
}

export interface SupplierWinSummary {
  supplier: RetailSupplierMeta;
  winCount: number;
}

export const RETAIL_PRICES_STORAGE_KEY = 'stroybaza_retail_price_overrides_v1';
export const RETAIL_PRICES_UPDATED_LABEL = 'РФ, ориентир 2025–2026';

export const RETAIL_SUPPLIERS: RetailSupplierMeta[] = [
  {
    id: 'petrovich',
    name: 'СТД «Петрович»',
    shortName: 'Петрович',
    regionNote: 'МСК / СПб / ЦФО',
    url: 'https://petrovich.ru',
  },
  {
    id: 'lemana_pro',
    name: 'Лемана ПРО',
    shortName: 'Лемана ПРО',
    regionNote: 'Сеть по РФ',
    url: 'https://lemanapro.ru',
  },
  {
    id: 'maxidom',
    name: 'Максидом',
    shortName: 'Максидом',
    regionNote: 'СПб / МСК / Регионы',
    url: 'https://www.maxidom.ru',
  },
  {
    id: 'vseinstrumenti',
    name: 'ВсеИнструменты.ру',
    shortName: 'ВсеИнструменты',
    regionNote: 'Онлайн по РФ',
    url: 'https://www.vseinstrumenti.ru',
  },
];

export const RETAIL_PRICE_CATEGORIES: Array<{
  id: RetailMaterialCategoryId | 'all';
  label: string;
}> = [
  { id: 'all', label: 'Все' },
  { id: 'gasblock', label: 'Газобетон' },
  { id: 'rebar', label: 'Арматура' },
  { id: 'insulation', label: 'Утеплитель' },
  { id: 'mixes', label: 'Смеси и крепёж' },
];

export const RETAIL_PRICE_ITEMS: RetailPriceItem[] = [
  {
    id: 'gb-d500-300',
    category: 'gasblock',
    name: 'Газоблок D500 600×300×250 мм',
    spec: 'Несущие стены · ~22 шт./м³',
    unit: 'шт.',
    prices: {
      petrovich: 329,
      lemana_pro: 339,
      maxidom: 355,
      vseinstrumenti: 348,
    },
    calculatorTarget: 'masonry',
  },
  {
    id: 'gb-d500-200',
    category: 'gasblock',
    name: 'Газоблок D500 600×200×250 мм',
    spec: 'Стеновой · ~33 шт./м³',
    unit: 'шт.',
    prices: {
      petrovich: 212,
      lemana_pro: 218,
      maxidom: 229,
      vseinstrumenti: 224,
    },
    calculatorTarget: 'masonry',
  },
  {
    id: 'gb-d500-100',
    category: 'gasblock',
    name: 'Газоблок D500 600×100×250 мм',
    spec: 'Перегородочный · ~67 шт./м³',
    unit: 'шт.',
    prices: {
      petrovich: 118,
      lemana_pro: 122,
      maxidom: 134,
      vseinstrumenti: 129,
    },
    calculatorTarget: 'masonry',
  },
  {
    id: 'gb-d400-400',
    category: 'gasblock',
    name: 'Газоблок D400 600×400×250 мм',
    spec: 'Энергоэффект. стены · ~17 шт./м³',
    unit: 'шт.',
    prices: {
      petrovich: 449,
      lemana_pro: 462,
      maxidom: 479,
      vseinstrumenti: 472,
    },
    calculatorTarget: 'masonry',
  },
  {
    id: 'rebar-a500c-12',
    category: 'rebar',
    name: 'Арматура А500С Ø12 мм',
    spec: 'ГОСТ 34028 · 0.888 кг/м',
    unit: 'пог. м',
    prices: {
      petrovich: 74,
      lemana_pro: 76,
      maxidom: 84,
      vseinstrumenti: 89,
    },
    calculatorTarget: 'foundation',
  },
  {
    id: 'rebar-a500c-10',
    category: 'rebar',
    name: 'Арматура А500С Ø10 мм',
    spec: 'ГОСТ 34028 · 0.617 кг/м',
    unit: 'пог. м',
    prices: {
      petrovich: 54,
      lemana_pro: 56,
      maxidom: 61,
      vseinstrumenti: 64,
    },
    calculatorTarget: 'foundation',
  },
  {
    id: 'rebar-a500c-8',
    category: 'rebar',
    name: 'Арматура А500С Ø8 мм',
    spec: 'Штроба и хомуты · 0.395 кг/м',
    unit: 'пог. м',
    prices: {
      petrovich: 36,
      lemana_pro: 38,
      maxidom: 42,
      vseinstrumenti: 45,
    },
    calculatorTarget: 'masonry',
  },
  {
    id: 'ins-basalt-50',
    category: 'insulation',
    name: 'Базальтовая вата 50 мм (плиты)',
    spec: 'Плотность 30–37 кг/м³ · ~4.8 м²',
    unit: 'уп.',
    prices: {
      petrovich: 1640,
      lemana_pro: 1690,
      maxidom: 1790,
      vseinstrumenti: 1750,
    },
    calculatorTarget: 'roofing',
  },
  {
    id: 'ins-basalt-100',
    category: 'insulation',
    name: 'Базальтовая вата 100 мм (плиты)',
    spec: 'Кровля и каркас · ~2.88 м²',
    unit: 'уп.',
    prices: {
      petrovich: 1720,
      lemana_pro: 1780,
      maxidom: 1890,
      vseinstrumenti: 1840,
    },
    calculatorTarget: 'roofing',
  },
  {
    id: 'ins-xps-50',
    category: 'insulation',
    name: 'ЭППС 50 мм (1185×585 мм)',
    spec: 'Цоколь, отмостка, УШП · 0.69 м²',
    unit: 'лист',
    prices: {
      petrovich: 309,
      lemana_pro: 315,
      maxidom: 339,
      vseinstrumenti: 328,
    },
    calculatorTarget: 'foundation',
  },
  {
    id: 'ins-roll-50',
    category: 'insulation',
    name: 'Минвата рулонная 50 мм',
    spec: 'Перекрытия и полы · ~14–16 м²',
    unit: 'рул.',
    prices: {
      petrovich: 1650,
      lemana_pro: 1590,
      maxidom: 1740,
      vseinstrumenti: 1690,
    },
    calculatorTarget: 'drywall',
  },
  {
    id: 'mix-glue-gb-25',
    category: 'mixes',
    name: 'Клей для газобетона (25 кг)',
    spec: 'Тонкошовная кладка · ~16–20 кг/м³',
    unit: 'меш.',
    prices: {
      petrovich: 355,
      lemana_pro: 369,
      maxidom: 389,
      vseinstrumenti: 395,
    },
    calculatorTarget: 'masonry',
  },
  {
    id: 'wire-bind-12',
    category: 'mixes',
    name: 'Проволока вязальная Ø1.2 мм',
    spec: 'Обожжённая для арматуры · 100 м',
    unit: 'бухта',
    prices: {
      petrovich: 269,
      lemana_pro: 285,
      maxidom: 299,
      vseinstrumenti: 259,
    },
    calculatorTarget: 'foundation',
  },
];

export function evaluatePriceRow(
  item: RetailPriceItem,
  overrides: PriceOverridesMap = {}
): EvaluatedPriceRow {
  const itemOverrides = overrides[item.id] ?? {};
  const overriddenSuppliers: RetailSupplierId[] = [];
  const effectivePrices = { ...item.prices };

  for (const supplier of RETAIL_SUPPLIERS) {
    const custom = itemOverrides[supplier.id];
    if (typeof custom === 'number' && Number.isFinite(custom) && custom > 0) {
      effectivePrices[supplier.id] = Math.round(custom);
      overriddenSuppliers.push(supplier.id);
    }
  }

  const values = RETAIL_SUPPLIERS.map((s) => effectivePrices[s.id]);
  const minPrice = Math.min(...values);
  const maxPrice = Math.max(...values);
  const avgPrice = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const spreadRub = maxPrice - minPrice;
  const spreadPercent = minPrice > 0 ? Math.round((spreadRub / minPrice) * 1000) / 10 : 0;
  const bestSupplierIds = RETAIL_SUPPLIERS.filter((s) => effectivePrices[s.id] === minPrice).map(
    (s) => s.id
  );

  return {
    item,
    effectivePrices,
    overriddenSuppliers,
    minPrice,
    maxPrice,
    avgPrice,
    spreadRub,
    spreadPercent,
    bestSupplierIds,
  };
}

export function filterRetailPriceRows(
  items: RetailPriceItem[],
  category: RetailMaterialCategoryId | 'all',
  query: string,
  overrides: PriceOverridesMap = {},
  sortMode: RetailPriceSortMode = 'default'
): EvaluatedPriceRow[] {
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!normalizedQuery) return true;
    const catLabel =
      RETAIL_PRICE_CATEGORIES.find((c) => c.id === item.category)?.label.toLowerCase() ?? '';
    return (
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.spec.toLowerCase().includes(normalizedQuery) ||
      item.unit.toLowerCase().includes(normalizedQuery) ||
      catLabel.includes(normalizedQuery)
    );
  });

  const rows = filtered.map((item) => evaluatePriceRow(item, overrides));

  if (sortMode === 'spread_desc') {
    return [...rows].sort((a, b) => b.spreadPercent - a.spreadPercent || b.spreadRub - a.spreadRub);
  }
  if (sortMode === 'price_asc') {
    return [...rows].sort((a, b) => a.minPrice - b.minPrice);
  }
  return rows;
}

export function summarizeSupplierWins(rows: EvaluatedPriceRow[]): SupplierWinSummary[] {
  const counts: Record<RetailSupplierId, number> = {
    petrovich: 0,
    lemana_pro: 0,
    maxidom: 0,
    vseinstrumenti: 0,
  };

  for (const row of rows) {
    for (const id of row.bestSupplierIds) {
      counts[id] += 1;
    }
  }

  return RETAIL_SUPPLIERS.map((supplier) => ({
    supplier,
    winCount: counts[supplier.id],
  })).sort((a, b) => b.winCount - a.winCount);
}

export function countPriceOverrides(overrides: PriceOverridesMap): number {
  let count = 0;
  for (const entry of Object.values(overrides)) {
    if (!entry) continue;
    for (const value of Object.values(entry)) {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        count += 1;
      }
    }
  }
  return count;
}

export function sanitizePriceOverrides(raw: unknown): PriceOverridesMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const validItemIds = new Set(RETAIL_PRICE_ITEMS.map((i) => i.id));
  const validSupplierIds = new Set(RETAIL_SUPPLIERS.map((s) => s.id));
  const result: PriceOverridesMap = {};

  for (const [itemId, supplierMap] of Object.entries(raw as Record<string, unknown>)) {
    if (!validItemIds.has(itemId) || !supplierMap || typeof supplierMap !== 'object') continue;
    const cleaned: Partial<Record<RetailSupplierId, number>> = {};
    for (const [supplierId, val] of Object.entries(supplierMap as Record<string, unknown>)) {
      if (
        validSupplierIds.has(supplierId as RetailSupplierId) &&
        typeof val === 'number' &&
        Number.isFinite(val) &&
        val > 0 &&
        val <= 1_000_000
      ) {
        cleaned[supplierId as RetailSupplierId] = Math.round(val);
      }
    }
    if (Object.keys(cleaned).length > 0) {
      result[itemId] = cleaned;
    }
  }

  return result;
}
