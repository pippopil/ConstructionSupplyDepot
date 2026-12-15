import React, { useState } from 'react';
import {
  X,
  Trash2,
  Printer,
  Copy,
  Check,
  Calculator,
  FileText,
  FileDown,
  Loader2,
  MapPin,
} from 'lucide-react';
import type { ConstructionSite, SavedEstimateBlock } from '../types/estimate';
import {
  aggregateEstimateLines,
  buildEstimateFilename,
  downloadTextFile,
  formatEstimateAsText,
} from '../utils/estimateExport';
import { exportEstimateToPdf } from '../utils/estimatePdf';

interface EstimateDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: SavedEstimateBlock[];
  sites: ConstructionSite[];
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onGoToCalculator: () => void;
  onPrintEstimate: () => void;
  onAttachToSite: (siteId: string) => void;
  onGoToSites: () => void;
}

export const EstimateDrawer: React.FC<EstimateDrawerProps> = ({
  isOpen,
  onClose,
  items,
  sites,
  onRemoveItem,
  onClearAll,
  onGoToCalculator,
  onPrintEstimate,
  onAttachToSite,
  onGoToSites,
}) => {
  const [copied, setCopied] = useState(false);
  const [downloadedTxt, setDownloadedTxt] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [downloadedPdf, setDownloadedPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [attachedNotice, setAttachedNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const totalLineItemsCount = items.reduce((acc, block) => acc + block.lines.length, 0);
  const aggregatedLines = aggregateEstimateLines(items);
  const targetSiteId = selectedSiteId || sites[0]?.id || '';

  const handleCopyText = async () => {
    const text = formatEstimateAsText(items);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadTxt = () => {
    const text = formatEstimateAsText(items);
    const filename = buildEstimateFilename('smeta-stroybaza', 'txt');
    downloadTextFile(filename, text);
    setDownloadedTxt(true);
    setTimeout(() => setDownloadedTxt(false), 2000);
  };

  const handleDownloadPdf = async () => {
    if (generatingPdf || items.length === 0) return;
    setGeneratingPdf(true);
    setPdfError(null);
    try {
      await exportEstimateToPdf(items);
      setDownloadedPdf(true);
      setTimeout(() => setDownloadedPdf(false), 2500);
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : 'Не удалось сформировать PDF-файл. Попробуйте «Печать».'
      );
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleAttach = () => {
    if (!targetSiteId) return;
    onAttachToSite(targetSiteId);
    const siteName = sites.find((s) => s.id === targetSiteId)?.name ?? 'объект';
    setAttachedNotice(`Смета привязана к объекту «${siteName}»`);
    setTimeout(() => setAttachedNotice(null), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Смета материалов проекта"
    >
      <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col pt-[max(env(safe-area-inset-top),var(--safe-area-inset-top,0px))] pb-[max(env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Смета материалов</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Объектов: {items.length} · Позиций материалов: {totalLineItemsCount}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть смету"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {items.length === 0 ? (
            <div className="border border-dashed border-slate-300 rounded-lg p-8 text-center space-y-4">
              <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                <Calculator className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">В смете пока нет расчётов</p>
                <p className="text-sm text-slate-500 max-w-sm mx-auto">
                  Выберите конструкцию в калькуляторе, укажите размеры объекта и нажмите «Добавить в смету».
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToCalculator();
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] transition-colors"
              >
                Перейти к расчёту
              </button>
            </div>
          ) : (
            <>
              {/* Attach to Construction Site */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <MapPin className="w-3.5 h-3.5 text-[#C2410C]" />
                    Сохранить смету к локации объекта
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToSites();
                    }}
                    className="text-xs text-[#1D4ED8] hover:underline whitespace-nowrap"
                  >
                    Открыть объекты
                  </button>
                </div>

                {sites.length > 0 ? (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <select
                      aria-label="Выберите строительный объект"
                      value={targetSiteId}
                      onChange={(e) => setSelectedSiteId(e.target.value)}
                      className="w-full sm:flex-1 min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      {sites.map((site) => (
                        <option key={site.id} value={site.id}>
                          {site.name} ({site.address || 'без адреса'})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAttach}
                      className="px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium whitespace-nowrap transition-colors shrink-0"
                    >
                      Привязать
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    У вас ещё нет сохранённых локаций. Создайте объект во вкладке «Объекты», чтобы прикрепить смету.
                  </p>
                )}

                {attachedNotice && (
                  <div className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    {attachedNotice}
                  </div>
                )}
              </div>

              {/* Consolidated Totals when multiple sections exist */}
              {items.length > 1 && aggregatedLines.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-900 text-white text-xs font-semibold flex items-center justify-between">
                    <span>Сводный итог к закупке</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {aggregatedLines.length} поз.
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {aggregatedLines.map((row, idx) => (
                      <div key={idx} className="px-4 py-2 flex items-baseline justify-between gap-4 text-xs">
                        <span className="text-slate-800 font-medium">{row.name}</span>
                        <span className="font-mono tabular-nums font-semibold text-[#C2410C] whitespace-nowrap shrink-0">
                          {row.totalQuantity} {row.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Individual Blocks */}
              {items.map((block) => (
                <div key={block.id} className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{block.title}</h3>
                      <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>{block.objectTypeLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{block.dimensionsSummary}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(block.id)}
                      aria-label={`Удалить «${block.title}» из сметы`}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {block.lines.map((line, i) => (
                      <div key={i} className="px-4 py-2.5 flex items-baseline justify-between gap-4 text-sm">
                        <div className="min-w-0">
                          <div className="text-slate-800 font-medium">{line.name}</div>
                          {line.note && <div className="text-xs text-slate-500">{line.note}</div>}
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap shrink-0">
                          {line.quantity} {line.unit}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 space-y-2.5">
            {pdfError && (
              <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
                {pdfError}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={onClearAll}
                className="px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
              >
                Очистить
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Скопировано' : 'Копировать'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  {downloadedTxt ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  {downloadedTxt ? 'Файл скачан' : 'Скачать .txt'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={generatingPdf}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  {generatingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : downloadedPdf ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  {generatingPdf ? 'Готовим PDF...' : downloadedPdf ? 'PDF скачан' : 'Скачать PDF'}
                </button>
                <button
                  type="button"
                  onClick={onPrintEstimate}
                  className="px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Печать
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
