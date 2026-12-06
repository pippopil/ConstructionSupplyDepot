import React from 'react';
import type { SavedEstimateBlock } from '../types/estimate';
import { aggregateEstimateLines } from '../utils/estimateExport';

interface EstimatePrintSheetProps {
  items: SavedEstimateBlock[];
  siteName?: string;
  address?: string;
  notes?: string;
}

export const EstimatePrintSheet: React.FC<EstimatePrintSheetProps> = ({
  items,
  siteName,
  address,
  notes,
}) => {
  const aggregated = aggregateEstimateLines(items);
  const dateLabel = new Date().toLocaleDateString('ru-RU');

  return (
    <section
      aria-label="Печатная форма сметы"
      className="hidden print:block bg-white text-slate-900 p-6 space-y-6"
    >
      <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4">
        <div>
          <div className="text-xl font-bold">Смета строительных материалов</div>
          <div className="text-xs text-slate-600 mt-1">Сформировано в приложении СтройБаза · {dateLabel}</div>
        </div>
        <div className="text-right text-xs text-slate-700 font-mono tabular-nums">
          <div>Участков: {items.length}</div>
          <div>Позиций к закупке: {aggregated.length}</div>
        </div>
      </div>

      {(siteName || address || notes) && (
        <div className="border border-slate-300 rounded p-3.5 text-sm space-y-1">
          {siteName && (
            <div>
              <span className="font-semibold">Объект: </span>
              {siteName}
            </div>
          )}
          {address && (
            <div>
              <span className="font-semibold">Локация / адрес: </span>
              {address}
            </div>
          )}
          {notes && (
            <div>
              <span className="font-semibold">Заметки: </span>
              {notes}
            </div>
          )}
        </div>
      )}

      {aggregated.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-base font-bold">Сводная ведомость к закупке</h2>
          <table className="w-full text-sm border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-3 py-2 text-left font-semibold">Материал</th>
                <th className="border border-slate-300 px-3 py-2 text-right font-semibold">Итого</th>
              </tr>
            </thead>
            <tbody>
              {aggregated.map((row, idx) => (
                <tr key={idx}>
                  <td className="border border-slate-300 px-3 py-1.5">{row.name}</td>
                  <td className="border border-slate-300 px-3 py-1.5 text-right font-mono tabular-nums font-semibold">
                    {row.totalQuantity} {row.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-base font-bold">Разбивка по участкам</h2>
          {items.map((block, idx) => (
            <div key={block.id} className="border border-slate-300 rounded overflow-hidden break-inside-avoid">
              <div className="bg-slate-100 px-3 py-2 border-b border-slate-300 flex items-center justify-between text-xs">
                <span className="font-bold text-sm">
                  {idx + 1}. {block.title}
                </span>
                <span className="font-mono text-slate-700">
                  {block.objectTypeLabel} · {block.dimensionsSummary}
                </span>
              </div>
              <table className="w-full text-xs">
                <tbody>
                  {block.lines.map((line, i) => (
                    <tr key={i} className="border-b border-slate-200 last:border-b-0">
                      <td className="px-3 py-1.5">
                        <span className="font-medium">{line.name}</span>
                        {line.note && <span className="text-slate-500 ml-2">({line.note})</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                        {line.quantity} {line.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
