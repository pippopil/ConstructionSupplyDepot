import React, { useState } from 'react';
import { Search, CheckCircle2, XCircle, HelpCircle, Globe, Loader2, ExternalLink, AlertTriangle } from 'lucide-react';
import {
  CONSTRUCTION_LIFEHACKS,
  LIFEHACK_CATEGORIES,
  type LifehackCategory,
} from '../data/lifehacksData';
import { apiUrl } from '../utils/apiUrl';

export const LifehacksView: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<LifehackCategory>('Все');
  const [searchQuery, setSearchQuery] = useState('');

  // Live advice state
  const [question, setQuestion] = useState('');
  const [isLoadingAdvice, setIsLoadingAdvice] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);
  const [adviceResult, setAdviceResult] = useState<{
    question: string;
    recommendation: string;
    comparison: string;
    howToDoBetter: string;
    sources: Array<{ title: string; url: string }>;
  } | null>(null);

  const filteredLifehacks = CONSTRUCTION_LIFEHACKS.filter((item) => {
    const catOk = selectedCategory === 'Все' || item.category === selectedCategory;
    if (!catOk) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.choiceQuestion.toLowerCase().includes(q) ||
      item.betterOption.toLowerCase().includes(q) ||
      item.avoidOption.toLowerCase().includes(q) ||
      item.explanation.toLowerCase().includes(q) ||
      item.howToDoRight.toLowerCase().includes(q)
    );
  });

  const handleAskAdvice = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 4) {
      setAdviceError('Сформулируйте вопрос подробнее (минимум 4 символа).');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setAdviceError(
        `Нет подключения к сети. Ниже в офлайн-базе уже собраны ${CONSTRUCTION_LIFEHACKS.length} проверенных сравнений.`
      );
      return;
    }
    setAdviceError(null);
    setIsLoadingAdvice(true);
    try {
      const res = await fetch(apiUrl('/api/advice'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось получить рекомендацию.');
      }
      setAdviceResult({
        question: q,
        recommendation: data.advice.recommendation,
        comparison: data.advice.comparison,
        howToDoBetter: data.advice.howToDoBetter,
        sources: data.sources ?? [],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка запроса.';
      setAdviceError(
        `${msg} Проверьте также офлайн-карточки (${CONSTRUCTION_LIFEHACKS.length} шт.) ниже.`
      );
    } finally {
      setIsLoadingAdvice(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Лайфхаки и практика строительства
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Что лучше применять на практике, как избежать скрытого брака и какие решения служат десятилетиями.
          </p>
        </div>
        <span
          data-testid="lifehacks-offline-count"
          className="text-xs font-mono tabular-nums text-slate-500 shrink-0"
        >
          Офлайн-база: {CONSTRUCTION_LIFEHACKS.length} решений
        </span>
      </div>

      {/* Live Advisor Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-start gap-3">
          <HelpCircle className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Спросить прораба: что лучше выбрать и как сделать надёжнее</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Например: «Что лучше для фасада из газобетона: минвата или пенопласт?» или «Чем крепить террасную доску из лиственницы?»
            </p>
          </div>
        </div>

        <form onSubmit={handleAskAdvice} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            aria-label="Вопрос прорабу по выбору материала или технологии"
            placeholder="Задайте вопрос по материалам, узлам или технологиям..."
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
          />
          <button
            type="submit"
            disabled={isLoadingAdvice}
            className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2"
          >
            {isLoadingAdvice ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
            {isLoadingAdvice ? 'Анализ...' : 'Подобрать решение'}
          </button>
        </form>

        {adviceError && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{adviceError}</span>
          </div>
        )}

        {adviceResult && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="text-xs text-slate-500">Ответ по запросу: «{adviceResult.question}»</div>
            <div className="space-y-2.5 text-sm text-slate-800">
              <div>
                <span className="font-bold text-slate-900">Вердикт: </span>
                {adviceResult.recommendation}
              </div>
              {adviceResult.comparison && (
                <div>
                  <span className="font-bold text-slate-900">Сравнение вариантов: </span>
                  {adviceResult.comparison}
                </div>
              )}
              {adviceResult.howToDoBetter && (
                <div className="p-3 rounded-md bg-white border border-slate-200">
                  <span className="font-bold text-[#C2410C]">Как сделать лучше: </span>
                  {adviceResult.howToDoBetter}
                </div>
              )}
            </div>
            {adviceResult.sources.length > 0 && (
              <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200/80">
                {adviceResult.sources.map((s, idx) => (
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
        )}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Категории лайфхаков">
          {LIFEHACK_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            const count =
              cat === 'Все'
                ? CONSTRUCTION_LIFEHACKS.length
                : CONSTRUCTION_LIFEHACKS.filter((item) => item.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Поиск среди лайфхаков"
            placeholder="Поиск по советам..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
          />
        </div>
      </div>

      {/* Lifehack Comparison Cards */}
      {filteredLifehacks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
          <p className="text-sm text-slate-600">
            По запросу «{searchQuery}» ничего не найдено в выбранной категории.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('Все');
              setSearchQuery('');
            }}
            className="text-xs font-semibold text-[#C2410C] hover:underline"
          >
            Показать все {CONSTRUCTION_LIFEHACKS.length} решений
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredLifehacks.map((item) => (
            <article key={item.id} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col gap-4">
              <div className="space-y-1">
                <div className="text-xs text-slate-500">
                  <span>{item.category}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{item.choiceQuestion}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-md bg-emerald-50/60 border border-emerald-200 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    Лучше применять
                  </div>
                  <p className="text-xs text-emerald-950 leading-relaxed">{item.betterOption}</p>
                </div>
                <div className="rounded-md bg-rose-50/60 border border-rose-200 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                    <XCircle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                    Ошибки и риски
                  </div>
                  <p className="text-xs text-rose-950 leading-relaxed">{item.avoidOption}</p>
                </div>
              </div>

              <div className="text-sm text-slate-700 leading-relaxed space-y-2">
                <p>{item.explanation}</p>
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-800">
                  <span className="font-semibold text-slate-900">Как сделать правильно: </span>
                  {item.howToDoRight}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
