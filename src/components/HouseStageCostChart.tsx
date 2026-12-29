import React, { useMemo, useState } from 'react';
import { BarChart3, PieChart as PieChartIcon, X } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import {
  buildStageCostChartData,
  formatCompactRubAxis,
  formatRub,
  type HouseCostStage,
  type HouseStageChartDatum,
  type StageCostChartMetric,
} from '../utils/houseProjectPricing';

export type StageChartMode = 'bar' | 'donut';

interface HouseStageCostChartProps {
  stages: HouseCostStage[];
  selectedStageId: string | null;
  onSelectStage: (stageId: string | null) => void;
}

const METRIC_OPTIONS: Array<{ id: StageCostChartMetric; label: string }> = [
  { id: 'total', label: 'Всё' },
  { id: 'materials', label: 'Материалы' },
  { id: 'labor', label: 'Работы' },
];

const METRIC_TITLES: Record<StageCostChartMetric, string> = {
  total: 'Итого по смете',
  materials: 'Материалы',
  labor: 'Работы',
};

interface TooltipPayloadEntry {
  payload?: HouseStageChartDatum;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  metric: StageCostChartMetric;
}

const StageCostTooltip: React.FC<CustomTooltipProps> = ({ active, payload, metric }) => {
  const datum = payload?.[0]?.payload;
  if (!active || !datum) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-sm text-xs space-y-1.5 max-w-[260px]">
      <div className="font-semibold text-slate-900 leading-snug">{datum.title}</div>
      <div className="space-y-1 font-mono tabular-nums">
        {metric === 'total' && (
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-1">
            <span className="text-slate-500 font-sans">Всего:</span>
            <span className="font-bold text-slate-900">
              {formatRub(datum.totalRub)} ({datum.sharePercent}%)
            </span>
          </div>
        )}
        {(metric === 'total' || metric === 'materials') && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 font-sans text-slate-600">
              <span className="w-2 h-2 rounded-xs bg-[#1D4ED8] inline-block shrink-0" />
              Материалы:
            </span>
            <span className="font-medium text-[#1D4ED8]">
              {formatRub(datum.materialsRub)}
              {metric === 'materials' ? ` (${datum.sharePercent}%)` : ''}
            </span>
          </div>
        )}
        {(metric === 'total' || metric === 'labor') && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 font-sans text-slate-600">
              <span className="w-2 h-2 rounded-xs bg-[#C2410C] inline-block shrink-0" />
              Работы:
            </span>
            <span className="font-medium text-[#C2410C]">
              {formatRub(datum.laborRub)}
              {metric === 'labor' ? ` (${datum.sharePercent}%)` : ''}
            </span>
          </div>
        )}
      </div>
      {datum.durationWeeks > 0 && (
        <div className="text-[11px] text-slate-500 pt-0.5">
          Срок этапа: ~{datum.durationWeeks} нед.
        </div>
      )}
      <div className="text-[10px] text-slate-400">Нажмите для фиксации деталей этапа</div>
    </div>
  );
};

export const HouseStageCostChart: React.FC<HouseStageCostChartProps> = ({
  stages,
  selectedStageId,
  onSelectStage,
}) => {
  const [chartMode, setChartMode] = useState<StageChartMode>('bar');
  const [metric, setMetric] = useState<StageCostChartMetric>('total');

  const summary = useMemo(() => buildStageCostChartData(stages, metric), [stages, metric]);
  const selectedDatum = useMemo(
    () => summary.data.find((d) => d.id === selectedStageId) ?? null,
    [summary.data, selectedStageId]
  );

  const handleToggleStage = (stageId: string | undefined) => {
    if (!stageId) return;
    onSelectStage(selectedStageId === stageId ? null : stageId);
  };

  if (summary.data.length === 0 || summary.totalRub <= 0) {
    return null;
  }

  return (
    <div
      data-testid="house-stage-cost-chart"
      className="px-4 py-3.5 border-b border-slate-200 bg-white space-y-3"
    >
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Срез затрат"
          data-testid="stage-chart-metric-group"
          className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
        >
          {METRIC_OPTIONS.map((opt) => {
            const active = metric === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                data-testid={`stage-chart-metric-${opt.id}`}
                onClick={() => setMetric(opt.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Тип диаграммы"
          data-testid="stage-chart-mode-group"
          className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
        >
          <button
            type="button"
            aria-pressed={chartMode === 'bar'}
            data-testid="stage-chart-mode-bar"
            onClick={() => setChartMode('bar')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
              chartMode === 'bar'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Столбцы
          </button>
          <button
            type="button"
            aria-pressed={chartMode === 'donut'}
            data-testid="stage-chart-mode-donut"
            onClick={() => setChartMode('donut')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
              chartMode === 'donut'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            <PieChartIcon className="w-3.5 h-3.5" />
            Доли
          </button>
        </div>
      </div>

      {/* Chart Area */}
      {chartMode === 'bar' ? (
        <div className="w-full h-[230px] sm:h-[250px] min-w-0" data-testid="stage-chart-bar-canvas">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={summary.data}
              margin={{ top: 10, right: 8, left: 0, bottom: 20 }}
              barCategoryGap="22%"
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 10, fill: '#475569' }}
                tickLine={false}
                axisLine={{ stroke: '#CBD5E1' }}
                interval={0}
                angle={summary.data.length > 5 ? -28 : 0}
                textAnchor={summary.data.length > 5 ? 'end' : 'middle'}
                height={summary.data.length > 5 ? 48 : 28}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickLine={false}
                axisLine={false}
                width={48}
                tickFormatter={formatCompactRubAxis}
              />
              <RechartsTooltip
                cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                content={<StageCostTooltip metric={metric} />}
              />

              {metric === 'total' && (
                <>
                  <Bar
                    dataKey="materialsRub"
                    stackId="cost"
                    name="Материалы"
                    maxBarSize={54}
                    animationDuration={300}
                    cursor="pointer"
                    onClick={(_entry, idx) => handleToggleStage(summary.data[idx]?.id)}
                  >
                    {summary.data.map((entry) => {
                      const dimmed = selectedStageId !== null && selectedStageId !== entry.id;
                      return (
                        <Cell
                          key={`mat-${entry.id}`}
                          fill="#1D4ED8"
                          fillOpacity={dimmed ? 0.3 : 1}
                        />
                      );
                    })}
                  </Bar>
                  <Bar
                    dataKey="laborRub"
                    stackId="cost"
                    name="Работы"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={54}
                    animationDuration={300}
                    cursor="pointer"
                    onClick={(_entry, idx) => handleToggleStage(summary.data[idx]?.id)}
                  >
                    {summary.data.map((entry) => {
                      const dimmed = selectedStageId !== null && selectedStageId !== entry.id;
                      return (
                        <Cell
                          key={`lab-${entry.id}`}
                          fill="#C2410C"
                          fillOpacity={dimmed ? 0.3 : 1}
                        />
                      );
                    })}
                  </Bar>
                </>
              )}

              {metric === 'materials' && (
                <Bar
                  dataKey="materialsRub"
                  name="Материалы"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={54}
                  animationDuration={300}
                  cursor="pointer"
                  onClick={(_entry, idx) => handleToggleStage(summary.data[idx]?.id)}
                >
                  {summary.data.map((entry) => {
                    const dimmed = selectedStageId !== null && selectedStageId !== entry.id;
                    return (
                      <Cell
                        key={`only-mat-${entry.id}`}
                        fill="#1D4ED8"
                        fillOpacity={dimmed ? 0.3 : 1}
                      />
                    );
                  })}
                </Bar>
              )}

              {metric === 'labor' && (
                <Bar
                  dataKey="laborRub"
                  name="Работы"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={54}
                  animationDuration={300}
                  cursor="pointer"
                  onClick={(_entry, idx) => handleToggleStage(summary.data[idx]?.id)}
                >
                  {summary.data.map((entry) => {
                    const dimmed = selectedStageId !== null && selectedStageId !== entry.id;
                    return (
                      <Cell
                        key={`only-lab-${entry.id}`}
                        fill="#C2410C"
                        fillOpacity={dimmed ? 0.3 : 1}
                      />
                    );
                  })}
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div
          className="grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-4 items-center"
          data-testid="stage-chart-donut-canvas"
        >
          <div className="relative w-full h-[215px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={summary.data}
                  dataKey="value"
                  nameKey="shortLabel"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={2}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  animationDuration={300}
                  cursor="pointer"
                  onClick={(_entry, idx) => handleToggleStage(summary.data[idx]?.id)}
                >
                  {summary.data.map((entry) => {
                    const dimmed = selectedStageId !== null && selectedStageId !== entry.id;
                    return (
                      <Cell
                        key={entry.id}
                        fill={entry.color}
                        fillOpacity={dimmed ? 0.28 : 1}
                      />
                    );
                  })}
                </Pie>
                <RechartsTooltip content={<StageCostTooltip metric={metric} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <span className="text-[10px] font-medium text-slate-500 leading-tight">
                {selectedDatum ? selectedDatum.shortLabel : METRIC_TITLES[metric]}
              </span>
              <span className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatCompactRubAxis(selectedDatum ? selectedDatum.value : summary.totalRub)} ₽
              </span>
              {selectedDatum && (
                <span className="text-[10px] font-mono tabular-nums text-[#C2410C] font-semibold">
                  {selectedDatum.sharePercent}%
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1 min-w-0">
            {summary.data.map((entry) => {
              const isSelected = selectedStageId === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleToggleStage(entry.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-left transition-colors ${
                    isSelected
                      ? 'bg-orange-50/80 ring-1 ring-[#C2410C]/40'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: entry.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium text-slate-800">{entry.shortLabel}</span>
                  </span>
                  <span className="font-mono tabular-nums whitespace-nowrap shrink-0 text-[11px]">
                    <span className="font-semibold text-slate-900">{entry.sharePercent}%</span>{' '}
                    <span className="text-slate-500">· {formatCompactRubAxis(entry.value)} ₽</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected stage detail strip */}
      {selectedDatum && (
        <div
          data-testid="stage-chart-selected-detail"
          className="rounded-md border border-[#C2410C]/25 bg-orange-50/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
              <span>{selectedDatum.title}</span>
              <span className="font-mono tabular-nums font-normal text-slate-500">
                ({selectedDatum.sharePercent}% от «{METRIC_TITLES[metric]}»)
              </span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-700 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span>
                Итого: <strong className="text-slate-900">{formatRub(selectedDatum.totalRub)}</strong>
              </span>
              <span className="text-[#1D4ED8]">
                Мат.: {formatRub(selectedDatum.materialsRub)} ({selectedDatum.materialsShareInStage}%)
              </span>
              <span className="text-[#C2410C]">
                Раб.: {formatRub(selectedDatum.laborRub)} ({selectedDatum.laborShareInStage}%)
              </span>
              {selectedDatum.durationWeeks > 0 && (
                <span className="text-slate-500">~{selectedDatum.durationWeeks} нед.</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectStage(null)}
            aria-label="Снять выделение этапа"
            className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-white transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
