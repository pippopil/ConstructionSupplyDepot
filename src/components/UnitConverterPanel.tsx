import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Ruler } from 'lucide-react';
import {
  CONVERTER_CATEGORIES,
  convertConstructionUnit,
  getAllCategoryConversions,
  type ConverterCategoryId,
} from '../utils/unitConverter';

export const UnitConverterPanel: React.FC = () => {
  const [categoryId, setCategoryId] = useState<ConverterCategoryId>('volume_mix');
  const [fromUnitId, setFromUnitId] = useState<string>('m3');
  const [toUnitId, setToUnitId] = useState<string>('kg_dry_mix');
  const [rawValue, setRawValue] = useState<string>('1');

  const activeCategory = useMemo(
    () => CONVERTER_CATEGORIES.find((c) => c.id === categoryId) ?? CONVERTER_CATEGORIES[0],
    [categoryId]
  );

  const numericValue = useMemo(() => {
    const parsed = parseFloat(rawValue.replace(',', '.'));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [rawValue]);

  const directResult = useMemo(
    () =>
      convertConstructionUnit({
        categoryId,
        fromUnitId,
        toUnitId,
        value: numericValue,
      }),
    [categoryId, fromUnitId, toUnitId, numericValue]
  );

  const allEquivalents = useMemo(
    () =>
      getAllCategoryConversions({
        categoryId,
        fromUnitId,
        value: numericValue,
      }),
    [categoryId, fromUnitId, numericValue]
  );

  const handleCategoryChange = (nextId: ConverterCategoryId) => {
    setCategoryId(nextId);
    const cat = CONVERTER_CATEGORIES.find((c) => c.id === nextId) ?? CONVERTER_CATEGORIES[0];
    setFromUnitId(cat.units[0].id);
    if (nextId === 'length') {
      setToUnitId('ft');
    } else if (nextId === 'volume_mix') {
      setToUnitId('kg_dry_mix');
    } else {
      setToUnitId(cat.units[1]?.id ?? cat.units[0].id);
    }
  };

  const handleSwapUnits = () => {
    setFromUnitId(toUnitId);
    setToUnitId(fromUnitId);
  };

  return (
    <section
      id="unit-converter"
      data-testid="unit-converter"
      aria-labelledby="unit-converter-heading"
      className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-start gap-2.5">
          <Ruler className="w-4 h-4 text-[#C2410C] mt-1 shrink-0" />
          <div>
            <h2 id="unit-converter-heading" className="text-base font-bold text-slate-900">
              Конвертер строительных единиц
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Быстрый перевод метров в футы и дюймы, кубометров в литры, вёдра и массу строительных смесей
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Категория конвертера">
          {CONVERTER_CATEGORIES.map((cat) => {
            const active = cat.id === categoryId;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main conversion bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-2">
          <label htmlFor="conv-value" className="block text-xs font-medium text-slate-700 mb-1">
            Значение
          </label>
          <input
            id="conv-value"
            type="number"
            min={0}
            step="any"
            value={rawValue}
            onChange={(e) => setRawValue(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
          />
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="conv-from" className="block text-xs font-medium text-slate-700 mb-1">
            Из единицы
          </label>
          <select
            id="conv-from"
            value={fromUnitId}
            onChange={(e) => setFromUnitId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
          >
            {activeCategory.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-1 flex justify-center">
          <button
            type="button"
            onClick={handleSwapUnits}
            aria-label="Поменять единицы местами"
            title="Поменять местами"
            className="w-full lg:w-10 h-[38px] rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="conv-to" className="block text-xs font-medium text-slate-700 mb-1">
            В единицу
          </label>
          <select
            id="conv-to"
            value={toUnitId}
            onChange={(e) => setToUnitId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
          >
            {activeCategory.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2">
            <div className="text-[11px] text-slate-500">Результат перевода</div>
            <div
              data-testid="unit-converter-result"
              className="text-lg font-bold font-mono tabular-nums text-[#C2410C] truncate"
            >
              {directResult.formatted} {directResult.toUnit.shortLabel}
            </div>
          </div>
        </div>
      </div>

      {/* All equivalents reference strip */}
      <div className="pt-1">
        <div className="text-[11px] font-medium text-slate-500 mb-2">
          Эквиваленты для {numericValue} {directResult.fromUnit.shortLabel}:
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {allEquivalents.map((row) => (
            <button
              key={row.unit.id}
              type="button"
              onClick={() => setToUnitId(row.unit.id)}
              className={`text-left rounded-md border px-3 py-2 transition-colors ${
                row.unit.id === toUnitId
                  ? 'border-[#C2410C]/50 bg-orange-50/40'
                  : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
              }`}
            >
              <div className="text-xs text-slate-500 truncate">{row.unit.label}</div>
              <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {row.formatted} {row.unit.shortLabel}
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
