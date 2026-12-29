import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  ExternalLink,
  Pencil,
  RotateCcw,
  Tag,
  X,
} from 'lucide-react';
import {
  RETAIL_PRICES_STORAGE_KEY,
  RETAIL_PRICES_UPDATED_LABEL,
  RETAIL_PRICE_CATEGORIES,
  RETAIL_PRICE_ITEMS,
  RETAIL_SUPPLIERS,
  countPriceOverrides,
  filterRetailPriceRows,
  sanitizePriceOverrides,
  summarizeSupplierWins,
  type PriceOverridesMap,
  type RetailMaterialCategoryId,
  type RetailPriceSortMode,
  type RetailSupplierId,
} from '../data/retailPricesData';
import type { CalculatorTabId } from './BlueprintDiagram';

interface RetailPricesTableProps {
  externalSearchQuery?: string;
  onOpenCalculator: (tab: CalculatorTabId) => void;
}

interface EditingCell {
  itemId: string;
  supplierId: RetailSupplierId;
  value: string;
}

function loadOverrides(): PriceOverridesMap {
  try {
    const raw = localStorage.getItem(RETAIL_PRICES_STORAGE_KEY);
    if (!raw) return {};
    return sanitizePriceOverrides(JSON.parse(raw));
  } catch {
    return {};
  }
}

function formatPriceRub(amount: number): string {
  return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
}

export const RetailPricesTable: React.FC<RetailPricesTableProps> = ({
  externalSearchQuery = '',
  onOpenCalculator,
}) => {
  const [category, setCategory] = useState<RetailMaterialCategoryId | 'all'>('all');
  const [sortMode, setSortMode] = useState<RetailPriceSortMode>('default');
  const [overrides, setOverrides] = useState<PriceOverridesMap>(() => loadOverrides());
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(RETAIL_PRICES_STORAGE_KEY, JSON.stringify(overrides));
    } catch {
      // Ignore storage quota errors
    }
  }, [overrides]);

  const rows = useMemo(
    () => filterRetailPriceRows(RETAIL_PRICE_ITEMS, category, externalSearchQuery, overrides, sortMode),
    [category, externalSearchQuery, overrides, sortMode]
  );

  const supplierWins = useMemo(() => summarizeSupplierWins(rows), [rows]);
  const overridesCount = useMemo(() => countPriceOverrides(overrides), [overrides]);
  const activeWins = supplierWins.filter((entry) => entry.winCount > 0);

  const startEditing = (itemId: string, supplierId: RetailSupplierId, currentPrice: number) => {
    setEditingCell({ itemId, supplierId, value: String(currentPrice) });
  };

  const cancelEditing = () => {
    setEditingCell(null);
  };

  const commitEditing = () => {
    if (!editingCell) return;
    const parsed = Math.round(Number(editingCell.value.replace(/\s+/g, '').replace(',', '.')));
    const baseItem = RETAIL_PRICE_ITEMS.find((i) => i.id === editingCell.itemId);
    if (baseItem && Number.isFinite(parsed) && parsed > 0 && parsed <= 1_000_000) {
      setOverrides((prev) => {
        const next: PriceOverridesMap = { ...prev };
        const basePrice = baseItem.prices[editingCell.supplierId];
        if (parsed === basePrice) {
          if (next[editingCell.itemId]) {
            const cleaned = { ...next[editingCell.itemId] };
            delete cleaned[editingCell.supplierId];
            if (Object.keys(cleaned).length === 0) {
              delete next[editingCell.itemId];
            } else {
              next[editingCell.itemId] = cleaned;
            }
          }
        } else {
          next[editingCell.itemId] = {
            ...(next[editingCell.itemId] ?? {}),
            [editingCell.supplierId]: parsed,
          };
        }
        return next;
      });
    }
    setEditingCell(null);
  };

  const handleResetOverrides = () => {
    setOverrides({});
    setEditingCell(null);
  };

  return (
    <section
      data-testid="retail-prices-section"
      aria-label="Сравнение розничных цен на стройматериалы"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <Tag className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Сравнение розничных цен поставщиков
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {RETAIL_PRICES_UPDATED_LABEL} · нажмите на любую цену, чтобы внести актуальную котировку
            </p>
          </div>
        </div>

        {overridesCount > 0 && (
          <button
            type="button"
            data-testid="retail-prices-reset-btn"
            onClick={handleResetOverrides}
            className="self-start sm:self-auto px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Сбросить правки ({overridesCount})
          </button>
        )}
      </div>

      {/* Filters & Sort */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label="Категории цен"
          data-testid="retail-price-categories"
          className="flex flex-wrap gap-1.5"
        >
          {RETAIL_PRICE_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                data-testid={`retail-price-cat-${cat.id}`}
                onClick={() => setCategory(cat.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600 shrink-0">
          <span className="whitespace-nowrap">Сортировка:</span>
          <select
            aria-label="Сортировка таблицы цен"
            data-testid="retail-price-sort"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as RetailPriceSortMode)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
          >
            <option value="default">По категориям</option>
            <option value="spread_desc">По разбросу цен</option>
            <option value="price_asc">Сначала дешевле</option>
          </select>
        </label>
      </div>

      {/* Supplier best-price summary bar */}
      {rows.length > 0 && activeWins.length > 0 && (
        <div
          data-testid="retail-price-leaders"
          className="px-4 sm:px-5 py-2 bg-emerald-50/40 border-b border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700"
        >
          <span className="font-semibold text-emerald-900">Лучшая цена чаще всего:</span>
          {activeWins.map((entry) => (
            <span key={entry.supplier.id} className="font-mono tabular-nums whitespace-nowrap">
              <span className="font-sans font-medium text-slate-800">{entry.supplier.shortName}</span>{' '}
              — {entry.winCount} поз.
            </span>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <div
          data-testid="retail-prices-empty"
          className="px-5 py-8 text-center text-sm text-slate-500"
        >
          По фильтру «{externalSearchQuery}» позиции не найдены в таблице цен.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs border-collapse" data-testid="retail-prices-table">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600">
                  <th className="text-left font-semibold px-4 py-2.5 min-w-[240px]">
                    Материал / ед.
                  </th>
                  {RETAIL_SUPPLIERS.map((sup) => (
                    <th key={sup.id} className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">
                      <a
                        href={sup.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-[#1D4ED8] transition-colors"
                        title={`${sup.name} (${sup.regionNote})`}
                      >
                        {sup.shortName}
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </a>
                    </th>
                  ))}
                  <th className="text-right font-semibold px-4 py-2.5 whitespace-nowrap">
                    Разброс
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.item.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">{row.item.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {row.item.spec} · за 1 {row.item.unit}
                          </div>
                        </div>
                        {row.item.calculatorTarget && (
                          <button
                            type="button"
                            onClick={() => onOpenCalculator(row.item.calculatorTarget!)}
                            title="Открыть в калькуляторе"
                            aria-label={`Рассчитать «${row.item.name}» в калькуляторе`}
                            className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 hover:text-[#C2410C] shrink-0 transition-colors"
                          >
                            <Calculator className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>

                    {RETAIL_SUPPLIERS.map((sup) => {
                      const price = row.effectivePrices[sup.id];
                      const isBest = row.bestSupplierIds.includes(sup.id);
                      const isOverridden = row.overriddenSuppliers.includes(sup.id);
                      const isEditing =
                        editingCell?.itemId === row.item.id &&
                        editingCell?.supplierId === sup.id;

                      return (
                        <td
                          key={sup.id}
                          className={`px-2 py-1.5 text-right align-middle whitespace-nowrap ${
                            isBest ? 'bg-emerald-50/60' : ''
                          }`}
                        >
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1 justify-end">
                              <input
                                type="number"
                                min={1}
                                max={1000000}
                                autoFocus
                                aria-label={`Цена ${row.item.name} у поставщика ${sup.shortName}`}
                                data-testid={`price-edit-input-${row.item.id}-${sup.id}`}
                                value={editingCell.value}
                                onChange={(e) =>
                                  setEditingCell({ ...editingCell, value: e.target.value })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitEditing();
                                  if (e.key === 'Escape') cancelEditing();
                                }}
                                onBlur={commitEditing}
                                className="w-20 rounded border border-[#C2410C] bg-white px-1.5 py-1 text-right font-mono tabular-nums text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/25"
                              />
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  commitEditing();
                                }}
                                aria-label="Сохранить цену"
                                className="p-1 text-emerald-700 hover:bg-emerald-100 rounded"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  cancelEditing();
                                }}
                                aria-label="Отменить правку"
                                className="p-1 text-slate-500 hover:bg-slate-200 rounded"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              data-testid={`price-cell-${row.item.id}-${sup.id}`}
                              onClick={() => startEditing(row.item.id, sup.id, price)}
                              title={
                                isOverridden
                                  ? 'Пользовательская цена · нажмите для изменения'
                                  : 'Нажмите, чтобы внести актуальную цену'
                              }
                              className={`group inline-flex items-center justify-end gap-1 px-2 py-1 rounded font-mono tabular-nums transition-colors ${
                                isBest
                                  ? 'text-emerald-900 font-bold hover:bg-emerald-100/70'
                                  : 'text-slate-800 hover:bg-slate-100'
                              }`}
                            >
                              {isOverridden && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[#C2410C] shrink-0"
                                  aria-label="Изменено"
                                />
                              )}
                              <span>{formatPriceRub(price)}</span>
                              <Pencil className="w-2.5 h-2.5 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                            </button>
                          )}
                        </td>
                      );
                    })}

                    <td className="px-4 py-2.5 text-right align-middle whitespace-nowrap font-mono tabular-nums">
                      <div className="font-semibold text-slate-800">
                        {row.spreadRub > 0 ? `+${formatPriceRub(row.spreadRub)}` : '—'}
                      </div>
                      {row.spreadPercent > 0 && (
                        <div className="text-[10px] text-slate-500">{row.spreadPercent}%</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards (2×2 supplier grid, zero horizontal overflow) */}
          <div className="md:hidden divide-y divide-slate-100" data-testid="retail-prices-mobile-list">
            {rows.map((row) => (
              <div key={row.item.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{row.item.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {row.item.spec} · за 1 {row.item.unit}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-[11px] font-semibold text-slate-700">
                      разбр. {row.spreadPercent}%
                    </div>
                    <div className="text-[10px] text-slate-500">
                      +{formatPriceRub(row.spreadRub)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {RETAIL_SUPPLIERS.map((sup) => {
                    const price = row.effectivePrices[sup.id];
                    const isBest = row.bestSupplierIds.includes(sup.id);
                    const isOverridden = row.overriddenSuppliers.includes(sup.id);
                    const isEditing =
                      editingCell?.itemId === row.item.id &&
                      editingCell?.supplierId === sup.id;

                    if (isEditing) {
                      return (
                        <div
                          key={sup.id}
                          className="rounded-md border border-[#C2410C] bg-orange-50/40 px-2.5 py-1.5 space-y-1"
                        >
                          <div className="text-[10px] font-medium text-slate-600">{sup.shortName}</div>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={1000000}
                              autoFocus
                              value={editingCell.value}
                              onChange={(e) =>
                                setEditingCell({ ...editingCell, value: e.target.value })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEditing();
                                if (e.key === 'Escape') cancelEditing();
                              }}
                              onBlur={commitEditing}
                              className="w-full min-w-0 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono tabular-nums text-xs text-slate-900"
                            />
                          </div>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={sup.id}
                        type="button"
                        onClick={() => startEditing(row.item.id, sup.id, price)}
                        className={`text-left rounded-md border px-2.5 py-1.5 transition-colors ${
                          isBest
                            ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                            : 'bg-slate-50/60 border-slate-200 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <div className="text-[10px] text-slate-500 flex items-center justify-between gap-1">
                          <span className="truncate">{sup.shortName}</span>
                          {isOverridden && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#C2410C] shrink-0"
                              aria-label="Изменено"
                            />
                          )}
                        </div>
                        <div
                          className={`font-mono tabular-nums text-xs mt-0.5 ${
                            isBest ? 'font-bold text-emerald-900' : 'font-semibold text-slate-900'
                          }`}
                        >
                          {formatPriceRub(price)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Footer footnote */}
      <div className="px-4 sm:px-5 py-2.5 border-t border-slate-100 bg-slate-50/60 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>
          Цены носят справочный характер и зависят от региона, бренда и объёма заказа (самовывоз / доставка).
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2 h-2 rounded-xs bg-emerald-500/80 inline-block" />
          минимум по строке
        </span>
      </div>
    </section>
  );
};
