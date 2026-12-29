import React, { useState } from 'react';
import {
  Search,
  Globe,
  CheckSquare,
  Square,
  Wrench,
  Package,
  AlertTriangle,
  Bookmark,
  ExternalLink,
  Loader2,
  Trash2,
  FileDown,
  CheckCircle2,
} from 'lucide-react';
import { CURATED_GUIDES, type ConstructionGuide } from '../data/guidesData';
import { apiUrl } from '../utils/apiUrl';
import { exportGuideChecklistToPdf } from '../utils/guideChecklistPdf';

interface GuidesViewProps {
  savedGuides: ConstructionGuide[];
  completedSteps: Record<string, boolean>;
  onSaveGuide: (guide: ConstructionGuide) => void;
  onRemoveSavedGuide: (id: string) => void;
  onToggleStep: (guideId: string, stepIndex: number) => void;
}

const SUGGESTED_QUERIES = [
  'Укладка ламината по фанере',
  'Монтаж тёплого водяного пола под стяжку',
  'Утепление мансарды каменной ватой',
  'Монтаж металлочерепицы на стропильную крышу',
];

export const GuidesView: React.FC<GuidesViewProps> = ({
  savedGuides,
  completedSteps,
  onSaveGuide,
  onRemoveSavedGuide,
  onToggleStep,
}) => {
  const allGuides = [...savedGuides, ...CURATED_GUIDES];
  const categories = ['Все', ...Array.from(new Set(allGuides.map((g) => g.category)))];
  const [selectedCategory, setSelectedCategory] = useState<string>('Все');
  const [selectedGuideId, setSelectedGuideId] = useState<string>(allGuides[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [webQuery, setWebQuery] = useState('');
  const [isLoadingWeb, setIsLoadingWeb] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const [webPreviewGuide, setWebPreviewGuide] = useState<ConstructionGuide | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const filteredGuides = allGuides.filter((g) => {
    const catOk = selectedCategory === 'Все' || g.category === selectedCategory;
    if (!catOk) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      g.title.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q) ||
      g.summary.toLowerCase().includes(q)
    );
  });

  const activeGuide =
    webPreviewGuide ??
    filteredGuides.find((g) => g.id === selectedGuideId) ??
    filteredGuides[0] ??
    allGuides.find((g) => g.id === selectedGuideId) ??
    CURATED_GUIDES[0];

  const handleGenerateFromWeb = async (customPrompt?: string) => {
    const q = (customPrompt ?? webQuery).trim();
    if (q.length < 3) {
      setWebError('Введите описание объекта или вида работ (минимум 3 символа).');
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setWebError(
        `Нет подключения к сети. Ниже доступны ${CURATED_GUIDES.length} встроенных пошаговых инструкций без интернета.`
      );
      return;
    }

    setWebError(null);
    setIsLoadingWeb(true);
    try {
      const res = await fetch(apiUrl('/api/guides/generate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось получить инструкцию из сети.');
      }
      setWebPreviewGuide(data.guide);
      setWebQuery(q);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка при запросе инструкции.';
      setWebError(
        `${msg} Вы можете пользоваться встроенной офлайн-базой (${CURATED_GUIDES.length} инструкций) ниже.`
      );
    } finally {
      setIsLoadingWeb(false);
    }
  };

  const isGuideSaved = (id: string) => savedGuides.some((g) => g.id === id);

  const handleExportChecklistPdf = async () => {
    if (!activeGuide || isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfError(null);
    setPdfNotice(null);
    try {
      const filename = await exportGuideChecklistToPdf(activeGuide, completedSteps);
      setPdfNotice(`PDF чек-лист сохранён: ${filename}`);
      setTimeout(() => setPdfNotice(null), 3500);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Не удалось сформировать PDF чек-лист.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Web Search Banner */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 p-6 space-y-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Инструкции по строительству и ремонту
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Выберите проверенную технологию из базы или получите актуальную пошаговую инструкцию из сети под ваш конкретный объект.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleGenerateFromWeb();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={webQuery}
                onChange={(e) => setWebQuery(e.target.value)}
                aria-label="Запрос инструкции из сети по объекту"
                placeholder="Например: монтаж отмостки вокруг дома или укладка кварцвинила..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
              />
            </div>
            <button
              type="submit"
              disabled={isLoadingWeb}
              className="px-5 py-2.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
            >
              {isLoadingWeb ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
              {isLoadingWeb ? 'Поиск и сборка...' : 'Получить из сети'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Частые запросы:</span>
            {SUGGESTED_QUERIES.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => handleGenerateFromWeb(sq)}
                className="underline decoration-slate-300 hover:decoration-[#C2410C] hover:text-slate-900 transition-colors text-left"
              >
                {sq}
              </button>
            ))}
          </div>

          {webError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{webError}</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 relative min-h-[180px] bg-slate-100 border-t lg:border-t-0 lg:border-l border-slate-200">
          {heroImgFailed ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 p-6 text-slate-600">
              <Wrench className="w-7 h-7 text-slate-400" />
              <span className="text-xs font-medium text-center">Технологические карты и инструкции</span>
            </div>
          ) : (
            <img
              src="/src/assets/images/hero_construction_desk_1796395681227.webp"
              alt="Строительные чертежи, уровень и кирпич на рабочем столе инженера"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
        </div>
      </div>

      {/* Main 2-column Library + Guide Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Guides Sidebar List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Офлайн-библиотека</span>
              <span data-testid="guides-offline-count" className="font-mono tabular-nums">
                {CURATED_GUIDES.length} встроен.
                {savedGuides.length > 0 ? ` + ${savedGuides.length} сохр.` : ''}
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Фильтр инструкций"
                placeholder="Поиск по базе инструкций..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
              />
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Категории инструкций">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                const count =
                  cat === 'Все'
                    ? allGuides.length
                    : allGuides.filter((g) => g.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setWebPreviewGuide(null);
                      setSelectedCategory(cat);
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredGuides.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 space-y-2">
                <p>
                  По запросу «{searchQuery}» ничего не найдено в выбранной категории. Попробуйте
                  сбросить фильтр или «Получить из сети» выше.
                </p>
                {(selectedCategory !== 'Все' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('Все');
                      setSearchQuery('');
                    }}
                    className="text-xs font-semibold text-[#C2410C] hover:underline"
                  >
                    Показать все {allGuides.length} инструкций
                  </button>
                )}
              </div>
            ) : (
              filteredGuides.map((guide) => {
                const isSelected = activeGuide?.id === guide.id && !webPreviewGuide;
                const doneCount = guide.steps.filter((_, idx) => completedSteps[`${guide.id}:${idx}`]).length;
                return (
                  <div
                    key={guide.id}
                    className={`p-3.5 transition-colors flex items-start justify-between gap-2 ${
                      isSelected ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setWebPreviewGuide(null);
                        setSelectedGuideId(guide.id);
                      }}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className={`text-sm font-semibold ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                        {guide.title}
                      </div>
                      <div
                        className={`text-xs mt-1 flex flex-wrap items-center gap-1.5 ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        <span>{guide.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{guide.difficulty}</span>
                        {doneCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {doneCount}/{guide.steps.length}
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                    {guide.isWebGenerated && (
                      <button
                        type="button"
                        onClick={() => onRemoveSavedGuide(guide.id)}
                        aria-label={`Удалить сохранённую инструкцию «${guide.title}»`}
                        className={`p-1 rounded ${
                          isSelected
                            ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                            : 'text-slate-400 hover:text-red-600'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Guide Content */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          {isLoadingWeb ? (
            <div className="space-y-4 py-6" aria-busy="true" aria-label="Загрузка инструкции из сети">
              <div className="h-7 bg-slate-200 rounded w-2/3 animate-pulse" />
              <div className="h-4 bg-slate-100 rounded w-1/2 animate-pulse" />
              <div className="h-24 bg-slate-100 rounded w-full animate-pulse" />
              <div className="h-24 bg-slate-100 rounded w-full animate-pulse" />
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{activeGuide.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>Сложность: {activeGuide.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span>Срок: {activeGuide.estimatedTime}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{activeGuide.title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{activeGuide.summary}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="guide-export-pdf-btn"
                    onClick={handleExportChecklistPdf}
                    disabled={isExportingPdf}
                    aria-label="Скачать PDF чек-лист для контроля работ"
                    className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    {isExportingPdf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5" />
                    )}
                    {isExportingPdf ? 'Формируем PDF...' : 'PDF чек-лист'}
                  </button>

                  {activeGuide.isWebGenerated && !isGuideSaved(activeGuide.id) && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveGuide(activeGuide);
                        setSelectedGuideId(activeGuide.id);
                        setWebPreviewGuide(null);
                      }}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-[#C2410C]" />
                      Сохранить в базу
                    </button>
                  )}
                </div>
              </div>

              {pdfNotice && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                  <span>{pdfNotice}</span>
                </div>
              )}

              {pdfError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{pdfError}</span>
                </div>
              )}

              {/* Tools & Materials */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Wrench className="w-4 h-4 text-slate-600" />
                    Необходимый инструмент
                  </div>
                  <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                    {activeGuide.tools.map((tool, i) => (
                      <li key={i}>{tool}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Package className="w-4 h-4 text-slate-600" />
                    Материалы и расходники
                  </div>
                  <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                    {activeGuide.materials.map((mat, i) => (
                      <li key={i}>{mat}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Interactive Step-by-Step Stages */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">Пошаговая технология работ</h3>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    Выполнено: {activeGuide.steps.filter((_, i) => completedSteps[`${activeGuide.id}:${i}`]).length} из{' '}
                    {activeGuide.steps.length}
                  </span>
                </div>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {activeGuide.steps.map((step, idx) => {
                    const checked = Boolean(completedSteps[`${activeGuide.id}:${idx}`]);
                    return (
                      <div key={idx} className={`p-4 transition-colors ${checked ? 'bg-slate-50/70' : 'bg-white'}`}>
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => onToggleStep(activeGuide.id, idx)}
                            aria-label={`Отметить шаг «${step.title}»`}
                            aria-pressed={checked}
                            className="mt-0.5 text-slate-500 hover:text-[#C2410C] shrink-0"
                          >
                            {checked ? (
                              <CheckSquare className="w-5 h-5 text-emerald-600" />
                            ) : (
                              <Square className="w-5 h-5" />
                            )}
                          </button>
                          <div className="space-y-1.5 flex-1">
                            <div
                              className={`text-sm font-semibold ${
                                checked ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {step.title}
                            </div>
                            <p className="text-sm text-slate-700 leading-relaxed">{step.description}</p>
                            {step.criticalNorm && (
                              <div className="mt-2 px-3 py-2 rounded-md bg-amber-50/80 border border-amber-200 text-xs text-amber-950">
                                <span className="font-semibold">Норма и допуск: </span>
                                {step.criticalNorm}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Common Mistakes */}
              {activeGuide.commonMistakes.length > 0 && (
                <div className="bg-rose-50/60 border border-rose-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-rose-950">
                    <AlertTriangle className="w-4 h-4 text-rose-700" />
                    Частые ошибки, которых следует избегать
                  </div>
                  <ul className="space-y-1.5 text-sm text-rose-950 list-disc pl-5">
                    {activeGuide.commonMistakes.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Grounding Web Sources */}
              {activeGuide.sources && activeGuide.sources.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-semibold text-slate-600">Источники из сети:</div>
                  <div className="flex flex-wrap gap-3">
                    {activeGuide.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#1D4ED8] hover:underline flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        {src.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
