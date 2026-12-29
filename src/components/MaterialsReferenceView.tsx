import React, { useState, useMemo } from 'react';
import {
  Search,
  Calculator,
  AlertCircle,
  Check,
  Globe,
  Loader2,
  ExternalLink,
  AlertTriangle,
  Layers,
} from 'lucide-react';
import {
  MATERIAL_CATEGORIES,
  MATERIALS_CATALOG,
  type MaterialCategoryId,
  type MaterialSpecItem,
} from '../data/materialsCatalog';
import type { CalculatorTabId } from './BlueprintDiagram';
import { apiUrl } from '../utils/apiUrl';
import { RetailPricesTable } from './RetailPricesTable';
import { RETAIL_PRICE_ITEMS } from '../data/retailPricesData';

interface MaterialsReferenceViewProps {
  onOpenCalculator: (tab: CalculatorTabId) => void;
}

export const MaterialsReferenceView: React.FC<MaterialsReferenceViewProps> = ({
  onOpenCalculator,
}) => {
  const [activeCategory, setActiveCategory] = useState<MaterialCategoryId | 'all' | 'prices'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Web lookup for any uncommon material
  const [webMaterialResult, setWebMaterialResult] = useState<{
    material: MaterialSpecItem;
    sources: Array<{ title: string; url: string }>;
  } | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const activeCategoryMeta = useMemo(
    () => MATERIAL_CATEGORIES.find((c) => c.id === activeCategory),
    [activeCategory]
  );

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MATERIALS_CATALOG.filter((item) => {
      const catOk = activeCategory === 'all' || item.category === activeCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.standardOrType.toLowerCase().includes(q) ||
        item.sizes.some((s) => s.toLowerCase().includes(q)) ||
        item.applications.some((a) => a.toLowerCase().includes(q)) ||
        item.specs.some((sp) => sp.label.toLowerCase().includes(q) || sp.value.toLowerCase().includes(q))
      );
    });
  }, [activeCategory, searchQuery]);

  const handleWebLookup = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setLookupError('Введите название материала в строку поиска выше.');
      return;
    }
    setLookupError(null);
    setIsLookingUp(true);
    try {
      const res = await fetch(apiUrl('/api/materials/lookup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось получить данные из сети.');
      }
      setWebMaterialResult({
        material: data.material,
        sources: data.sources ?? [],
      });
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Ошибка поиска материала.');
    } finally {
      setIsLookingUp(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Справочник строительных материалов
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Размеры, ГОСТы, прочность, расход и точная область применения: от пиломатериалов, блоков и кирпича до сухих смесей, красок и всех видов гвоздей и саморезов.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setWebMaterialResult(null);
              }}
              aria-label="Поиск материала по названию, размеру или ГОСТ"
              placeholder="Поиск: ершёные, 50×150, C2TE..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
            />
          </div>
          {searchQuery.trim().length >= 2 && (
            <button
              type="button"
              onClick={handleWebLookup}
              disabled={isLookingUp}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              {isLookingUp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
              Найти в сети
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Категории материалов">
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === 'all'}
          onClick={() => setActiveCategory('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            activeCategory === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Все разделы ({MATERIALS_CATALOG.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === 'prices'}
          data-testid="materials-tab-prices"
          onClick={() => setActiveCategory('prices')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            activeCategory === 'prices'
              ? 'bg-[#C2410C] text-white'
              : 'bg-white border border-orange-200 text-[#9A3412] hover:bg-orange-50'
          }`}
        >
          Цены поставщиков ({RETAIL_PRICE_ITEMS.length})
        </button>
        {MATERIAL_CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {cat.shortLabel}
            </button>
          );
        })}
      </div>

      {lookupError && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{lookupError}</span>
        </div>
      )}

      {/* Web-fetched Material Card (if requested) */}
      {webMaterialResult && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#C2410C]">Справка из сети по запросу «{searchQuery}»</div>
          <MaterialCard
            item={webMaterialResult.material}
            onOpenCalculator={onOpenCalculator}
            sources={webMaterialResult.sources}
          />
        </div>
      )}

      {/* Category Visual Banner when specific category with photo is selected */}
      {activeCategoryMeta && activeCategoryMeta.imagePath && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-4 aspect-[4/3] md:aspect-auto bg-slate-100">
            <ResilientImage
              src={activeCategoryMeta.imagePath}
              alt={activeCategoryMeta.label}
              title={activeCategoryMeta.shortLabel}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-8 p-5 flex flex-col justify-center space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900">{activeCategoryMeta.label}</h2>
            <p className="text-sm text-slate-600">{activeCategoryMeta.description}</p>
          </div>
        </div>
      )}

      {/* Retail Price Comparison Table on "Prices" and "All" views */}
      {(activeCategory === 'prices' || activeCategory === 'all') && (
        <RetailPricesTable
          externalSearchQuery={searchQuery}
          onOpenCalculator={onOpenCalculator}
        />
      )}

      {/* Visual Reference Gallery strip on "All" view */}
      {activeCategory === 'all' && !searchQuery && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {MATERIAL_CATEGORIES.filter((c) => c.imagePath).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className="group text-left bg-white border border-slate-200 rounded-lg overflow-hidden hover:border-slate-300 transition-colors"
            >
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <ResilientImage
                  src={cat.imagePath!}
                  alt={cat.label}
                  title={cat.shortLabel}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
              </div>
              <div className="p-3.5">
                <div className="text-sm font-bold text-slate-900">{cat.shortLabel}</div>
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{cat.description}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Material Spec Cards (hidden when focused exclusively on "Prices" tab) */}
      {activeCategory !== 'prices' && (
        filteredMaterials.length === 0 && !webMaterialResult ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-lg p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              В оффлайн-справочнике материал «{searchQuery}» не найден
            </p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Нажмите кнопку ниже, чтобы получить технические характеристики, размеры и область применения из сети.
            </p>
            <button
              type="button"
              onClick={handleWebLookup}
              disabled={isLookingUp}
              className="px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors inline-flex items-center gap-2"
            >
              {isLookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
              Найти «{searchQuery}» в сети
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {filteredMaterials.map((item) => (
              <MaterialCard key={item.id} item={item} onOpenCalculator={onOpenCalculator} />
            ))}
          </div>
        )
      )}
    </div>
  );
};

interface MaterialCardProps {
  item: MaterialSpecItem;
  onOpenCalculator: (tab: CalculatorTabId) => void;
  sources?: Array<{ title: string; url: string }>;
}

const MaterialCard: React.FC<MaterialCardProps> = ({ item, onOpenCalculator, sources }) => {
  return (
    <article className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="text-xs text-slate-500">{item.standardOrType}</div>
            <h3 className="text-base font-bold text-slate-900 mt-0.5">{item.name}</h3>
          </div>
          {item.calculatorTarget && (
            <button
              type="button"
              onClick={() => onOpenCalculator(item.calculatorTarget!)}
              className="px-3 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Calculator className="w-3.5 h-3.5 text-[#C2410C]" />
              Рассчитать
            </button>
          )}
        </div>

        {/* Standard Sizes */}
        {item.sizes.length > 0 && (
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-600">Основные размеры и форматы</div>
            <ul className="space-y-0.5 text-xs font-mono tabular-nums text-slate-800">
              {item.sizes.map((size, i) => (
                <li key={i}>• {size}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Specs Table */}
        {item.specs.length > 0 && (
          <div className="border border-slate-200/80 rounded-md overflow-hidden">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {item.specs.map((sp, i) => (
                  <tr key={i} className="bg-slate-50/40">
                    <td className="px-3 py-2 text-slate-600 font-medium w-[44%]">{sp.label}</td>
                    <td className="px-3 py-2 text-slate-900 font-mono tabular-nums text-right">
                      {sp.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Applications */}
        {item.applications.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600">Где применяется</div>
            <ul className="space-y-1 text-sm text-slate-700">
              {item.applications.map((app, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{app}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Restrictions & Pro Tip */}
      <div className="space-y-2.5 pt-3 border-t border-slate-100">
        <div className="rounded-md bg-rose-50/60 border border-rose-200/80 p-3 text-xs text-rose-950 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Ограничения: </span>
            {item.avoidWhen}
          </div>
        </div>
        {item.proTip && (
          <div className="text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-slate-900">Совет мастера: </span>
            {item.proTip}
          </div>
        )}
        {sources && sources.length > 0 && (
          <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100">
            {sources.map((s, idx) => (
              <a
                key={idx}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-[#1D4ED8] hover:underline flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                {s.title}
              </a>
            ))}
          </div>
        )}
      </div>
    </article>
  );
};

interface ResilientImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
}

const ResilientImage: React.FC<ResilientImageProps> = ({ src, alt, title, className }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 p-4 text-slate-600">
        <Layers className="w-7 h-7 text-slate-400" />
        <span className="text-xs font-medium text-center">{title}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
