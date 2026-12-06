export type ConverterCategoryId = 'length' | 'area' | 'volume_mix' | 'mass';

export interface UnitDefinition {
  id: string;
  label: string;
  shortLabel: string;
  /** Factor to convert 1 unit -> category base unit (m, m2, m3, kg) */
  toBaseFactor: number;
  note?: string;
}

export interface ConverterCategory {
  id: ConverterCategoryId;
  label: string;
  baseUnitLabel: string;
  units: UnitDefinition[];
}

export const CONVERTER_CATEGORIES: ConverterCategory[] = [
  {
    id: 'length',
    label: 'Длина и профиль',
    baseUnitLabel: 'м',
    units: [
      { id: 'm', label: 'Метры (м)', shortLabel: 'м', toBaseFactor: 1 },
      { id: 'cm', label: 'Сантиметры (см)', shortLabel: 'см', toBaseFactor: 0.01 },
      { id: 'mm', label: 'Миллиметры (мм)', shortLabel: 'мм', toBaseFactor: 0.001 },
      { id: 'ft', label: 'Футы (ft)', shortLabel: 'ft', toBaseFactor: 0.3048, note: '1 ft = 0.3048 м' },
      { id: 'in', label: 'Дюймы (in)', shortLabel: 'in', toBaseFactor: 0.0254, note: '1 in = 25.4 мм' },
      { id: 'yd', label: 'Ярды (yd)', shortLabel: 'yd', toBaseFactor: 0.9144 },
    ],
  },
  {
    id: 'area',
    label: 'Площадь',
    baseUnitLabel: 'м²',
    units: [
      { id: 'm2', label: 'Кв. метры (м²)', shortLabel: 'м²', toBaseFactor: 1 },
      { id: 'cm2', label: 'Кв. сантиметры (см²)', shortLabel: 'см²', toBaseFactor: 0.0001 },
      { id: 'sotka', label: 'Сотки (ар, 100 м²)', shortLabel: 'сотка', toBaseFactor: 100 },
      { id: 'sqft', label: 'Кв. футы (sq ft)', shortLabel: 'sq ft', toBaseFactor: 0.09290304 },
    ],
  },
  {
    id: 'volume_mix',
    label: 'Объём и смеси (м³ ↔ л ↔ кг)',
    baseUnitLabel: 'м³',
    units: [
      { id: 'm3', label: 'Кубометры (м³)', shortLabel: 'м³', toBaseFactor: 1 },
      { id: 'liter', label: 'Литры (л / дм³)', shortLabel: 'л', toBaseFactor: 0.001 },
      { id: 'bucket10', label: 'Ведро строительное (10 л)', shortLabel: 'вед. 10 л', toBaseFactor: 0.01 },
      {
        id: 'kg_dry_mix',
        label: 'Сухая смесь ЦПС (кг, ~1650 кг/м³)',
        shortLabel: 'кг ЦПС',
        toBaseFactor: 1 / 1650,
        note: 'насыпная плотность ~1650 кг/м³',
      },
      {
        id: 'kg_concrete',
        label: 'Готовый бетон (кг, ~2400 кг/м³)',
        shortLabel: 'кг бетона',
        toBaseFactor: 1 / 2400,
        note: 'тяжёлый бетон ~2400 кг/м³',
      },
      {
        id: 'kg_cement',
        label: 'Цемент ПЦ (кг, ~1300 кг/м³)',
        shortLabel: 'кг цемента',
        toBaseFactor: 1 / 1300,
        note: 'насыпная плотность ~1300 кг/м³',
      },
      {
        id: 'kg_sand',
        label: 'Песок строительный (кг, ~1550 кг/м³)',
        shortLabel: 'кг песка',
        toBaseFactor: 1 / 1550,
      },
      {
        id: 'kg_gravel',
        label: 'Щебень фракция 5–20 (кг, ~1450 кг/м³)',
        shortLabel: 'кг щебня',
        toBaseFactor: 1 / 1450,
      },
      {
        id: 'kg_pine',
        label: 'Пиломатериал сосна (кг, ~520 кг/м³)',
        shortLabel: 'кг сосны',
        toBaseFactor: 1 / 520,
      },
    ],
  },
  {
    id: 'mass',
    label: 'Масса и фасовка',
    baseUnitLabel: 'кг',
    units: [
      { id: 'kg', label: 'Килограммы (кг)', shortLabel: 'кг', toBaseFactor: 1 },
      { id: 'g', label: 'Граммы (г)', shortLabel: 'г', toBaseFactor: 0.001 },
      { id: 'ton', label: 'Тонны (т)', shortLabel: 'т', toBaseFactor: 1000 },
      { id: 'bag25', label: 'Мешок 25 кг (шт.)', shortLabel: 'меш. 25 кг', toBaseFactor: 25 },
      { id: 'bag50', label: 'Мешок 50 кг (шт.)', shortLabel: 'меш. 50 кг', toBaseFactor: 50 },
      { id: 'lb', label: 'Фунты (lb)', shortLabel: 'lb', toBaseFactor: 0.45359237 },
    ],
  },
];

export interface UnitConversionResult {
  value: number;
  formatted: string;
  fromUnit: UnitDefinition;
  toUnit: UnitDefinition;
}

export function formatConvertedNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) < 1e-9) return '0';
  const abs = Math.abs(n);
  if (abs >= 1000) {
    return Number(n.toFixed(2)).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  }
  if (abs >= 1) {
    return Number(n.toFixed(3)).toLocaleString('ru-RU', { maximumFractionDigits: 3 });
  }
  return Number(n.toFixed(4)).toLocaleString('ru-RU', { maximumFractionDigits: 4 });
}

export function convertConstructionUnit(params: {
  categoryId: ConverterCategoryId;
  fromUnitId: string;
  toUnitId: string;
  value: number;
}): UnitConversionResult {
  const category =
    CONVERTER_CATEGORIES.find((c) => c.id === params.categoryId) ?? CONVERTER_CATEGORIES[0];
  const fromUnit =
    category.units.find((u) => u.id === params.fromUnitId) ?? category.units[0];
  const toUnit =
    category.units.find((u) => u.id === params.toUnitId) ?? category.units[1] ?? category.units[0];

  const safeValue = Number.isFinite(params.value) ? Math.max(0, params.value) : 0;
  const baseValue = safeValue * fromUnit.toBaseFactor;
  const converted = baseValue / toUnit.toBaseFactor;

  return {
    value: converted,
    formatted: formatConvertedNumber(converted),
    fromUnit,
    toUnit,
  };
}

export function getAllCategoryConversions(params: {
  categoryId: ConverterCategoryId;
  fromUnitId: string;
  value: number;
}): Array<{ unit: UnitDefinition; value: number; formatted: string }> {
  const category =
    CONVERTER_CATEGORIES.find((c) => c.id === params.categoryId) ?? CONVERTER_CATEGORIES[0];
  return category.units
    .filter((u) => u.id !== params.fromUnitId)
    .map((unit) => {
      const res = convertConstructionUnit({
        categoryId: category.id,
        fromUnitId: params.fromUnitId,
        toUnitId: unit.id,
        value: params.value,
      });
      return {
        unit,
        value: res.value,
        formatted: res.formatted,
      };
    });
}
