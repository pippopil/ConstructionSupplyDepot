import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Plus,
  Trash2,
  FileText,
  FileSpreadsheet,
  Printer,
  Check,
  Navigation,
  Calculator,
  Search,
  AlertCircle,
  Upload,
  CloudSun,
  Wind,
  Droplets,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XOctagon,
  PieChart as PieChartIcon,
  Download,
  Minus,
  Package,
  Archive,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import type {
  ConstructionSite,
  SavedEstimateBlock,
  SiteStage,
} from '../types/estimate';
import {
  aggregateEstimateLines,
  buildEstimateFilename,
  downloadTextFile,
  formatEstimateAsCsv,
  formatEstimateAsText,
} from '../utils/estimateExport';
import {
  evaluateConstructionWeather,
  extractRegionCandidates,
  mapWeatherCodeRu,
  parseCoordinates,
  buildWeatherProcurementTips,
  type WeatherForecastResponse,
} from '../utils/weatherRules';
import {
  buildSiteDistributionData,
  type SiteChartGrouping,
  type SiteChartMetric,
} from '../utils/siteAnalytics';
import { apiUrl } from '../utils/apiUrl';
import { SitesCoordinateMap } from './SitesCoordinateMap';

interface SitesViewProps {
  sites: ConstructionSite[];
  activeEstimateItems: SavedEstimateBlock[];
  onCreateSite: (site: Omit<ConstructionSite, 'id' | 'updatedAt'>) => string;
  onUpdateSite: (id: string, patch: Partial<Omit<ConstructionSite, 'id'>>) => void;
  onDeleteSite: (id: string) => void;
  onAttachActiveEstimate: (siteId: string) => void;
  onLoadSiteEstimateToActive: (items: SavedEstimateBlock[]) => void;
  onPrintSiteEstimate: (site: ConstructionSite) => void;
  onGoToCalculator: () => void;
  onExportBackup: () => void;
  onImportBackup: (rawText: string) => { ok: true } | { ok: false; error: string };
}

const STAGES: SiteStage[] = [
  'Планирование',
  'Фундамент',
  'Коробка и кровля',
  'Отделка',
  'Завершён',
];

export const SitesView: React.FC<SitesViewProps> = ({
  sites,
  activeEstimateItems,
  onCreateSite,
  onUpdateSite,
  onDeleteSite,
  onAttachActiveEstimate,
  onLoadSiteEstimateToActive,
  onPrintSiteEstimate,
  onGoToCalculator,
  onExportBackup,
  onImportBackup,
}) => {
  const [selectedSiteId, setSelectedSiteId] = useState<string>(sites[0]?.id ?? '');
  const [isCreating, setIsCreating] = useState<boolean>(sites.length === 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<SiteStage | 'Все'>('Все');

  // Create form state
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newCoords, setNewCoords] = useState('');
  const [newStage, setNewStage] = useState<SiteStage>('Планирование');
  const [newNotes, setNewNotes] = useState('');
  const [attachCurrentOnCreate, setAttachCurrentOnCreate] = useState(
    activeEstimateItems.length > 0
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);

  // Edit notes / feedback state
  const [notesSavedNotice, setNotesSavedNotice] = useState(false);
  const [loadedNotice, setLoadedNotice] = useState(false);
  const [downloadedCsvNotice, setDownloadedCsvNotice] = useState(false);

  // Backup import/export feedback
  const backupInputRef = React.useRef<HTMLInputElement | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Weather widget state
  const [weatherRegionInput, setWeatherRegionInput] = useState('');
  const [weatherData, setWeatherData] = useState<WeatherForecastResponse | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  // Distribution chart state
  const [chartGrouping, setChartGrouping] = useState<SiteChartGrouping>('by_site');
  const [chartMetric, setChartMetric] = useState<SiteChartMetric>('materials_qty');

  const distributionData = buildSiteDistributionData(sites, chartGrouping, chartMetric);

  useEffect(() => {
    if (sites.length > 0 && !sites.some((s) => s.id === selectedSiteId)) {
      setSelectedSiteId(sites[0].id);
    }
  }, [sites, selectedSiteId]);

  const filteredSites = sites.filter((site) => {
    const stageOk = stageFilter === 'Все' || site.stage === stageFilter;
    if (!stageOk) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      site.name.toLowerCase().includes(q) ||
      site.address.toLowerCase().includes(q) ||
      site.notes.toLowerCase().includes(q)
    );
  });

  const activeSite = sites.find((s) => s.id === selectedSiteId) ?? null;

  const fetchSiteWeather = async (opts: { coords?: string; address?: string; manualRegion?: string }) => {
    const manual = opts.manualRegion?.trim();
    const parsedCoords = !manual ? parseCoordinates(opts.coords) : null;
    const addressCandidates = extractRegionCandidates(opts.address);
    const regionLabel = manual || addressCandidates[0] || opts.address?.trim() || '';

    if (!parsedCoords && regionLabel.length < 2) {
      setWeatherData(null);
      setWeatherError(null);
      return;
    }

    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const params = new URLSearchParams();
      if (parsedCoords) {
        params.set('lat', String(parsedCoords.lat));
        params.set('lon', String(parsedCoords.lon));
        if (regionLabel) {
          params.set('region', regionLabel);
        }
      } else {
        params.set('region', manual || opts.address || regionLabel);
      }

      const resp = await fetch(apiUrl(`/api/weather?${params.toString()}`));
      const payload = (await resp.json()) as WeatherForecastResponse & { error?: string };
      if (!resp.ok) {
        setWeatherData(null);
        setWeatherError(payload.error || 'Не удалось получить прогноз погоды.');
        return;
      }
      setWeatherData(payload);
    } catch {
      setWeatherData(null);
      setWeatherError('Ошибка сети при загрузке метеопрогноза.');
    } finally {
      setWeatherLoading(false);
    }
  };

  useEffect(() => {
    if (isCreating || !activeSite) return;
    const candidates = extractRegionCandidates(activeSite.address);
    setWeatherRegionInput(candidates[0] || activeSite.address || '');
    void fetchSiteWeather({
      coords: activeSite.coordinates,
      address: activeSite.address,
    });
  }, [activeSite?.id, isCreating]);

  const handleDetectGps = (target: 'create' | 'edit') => {
    if (!navigator.geolocation) {
      setGeoError('Геолокация не поддерживается вашим браузером.');
      return;
    }
    setGeoError(null);
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
        if (target === 'create') {
          setNewCoords(coords);
        } else if (activeSite) {
          onUpdateSite(activeSite.id, { coordinates: coords });
        }
        setGeoLoading(false);
      },
      () => {
        setGeoError('Не удалось получить координаты. Введите адрес или координаты вручную.');
        setGeoLoading(false);
      },
      { timeout: 6000 }
    );
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (trimmedName.length < 2) {
      setFormError('Укажите название объекта (минимум 2 символа).');
      return;
    }

    setFormError(null);
    const createdId = onCreateSite({
      name: trimmedName,
      address: newAddress.trim(),
      coordinates: newCoords.trim() || undefined,
      stage: newStage,
      notes: newNotes.trim(),
      estimates: attachCurrentOnCreate
        ? activeEstimateItems.map((item) => ({ ...item }))
        : [],
    });

    setNewName('');
    setNewAddress('');
    setNewCoords('');
    setNewStage('Планирование');
    setNewNotes('');
    setIsCreating(false);
    setSelectedSiteId(createdId);
  };

  const handleExportSiteTxt = (site: ConstructionSite) => {
    const content = formatEstimateAsText(site.estimates, {
      siteName: site.name,
      address: site.address || site.coordinates,
      notes: site.notes,
    });
    downloadTextFile(buildEstimateFilename(site.name, 'txt'), content);
  };

  const handleExportSiteCsv = (site: ConstructionSite) => {
    const csv = formatEstimateAsCsv(site.estimates, {
      siteName: site.name,
      address: site.address || site.coordinates,
      notes: site.notes,
      includeUsage: true,
    });
    downloadTextFile(buildEstimateFilename(site.name, 'csv'), csv, 'text/csv;charset=utf-8');
    setDownloadedCsvNotice(true);
    setTimeout(() => setDownloadedCsvNotice(false), 2000);
  };

  const handleRemoveBlockFromSite = (site: ConstructionSite, blockId: string) => {
    onUpdateSite(site.id, {
      estimates: site.estimates.filter((b) => b.id !== blockId),
    });
  };

  const handleUpdateLineUsedQty = (
    site: ConstructionSite,
    blockId: string,
    lineIndex: number,
    nextUsed: number
  ) => {
    const nextEstimates = site.estimates.map((block) => {
      if (block.id !== blockId) return block;
      return {
        ...block,
        lines: block.lines.map((line, idx) => {
          if (idx !== lineIndex) return line;
          const clamped = Math.max(0, Math.min(line.quantity, Math.round(nextUsed * 100) / 100));
          return { ...line, usedQuantity: clamped };
        }),
      };
    });
    onUpdateSite(site.id, { estimates: nextEstimates });
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = onImportBackup(text);
      if (result.ok) {
        setBackupNotice({ type: 'ok', text: 'База объектов и смет успешно восстановлена из файла.' });
      } else {
        setBackupNotice({ type: 'err', text: result.error });
      }
    } catch {
      setBackupNotice({ type: 'err', text: 'Не удалось прочитать выбранный файл.' });
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Объекты и локации
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Сохраняйте адреса и координаты строительных участков, прикрепляйте расчётные сметы и ведите полевые заметки по каждому объекту.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsCreating(true);
            setFormError(null);
          }}
          className="px-4 py-2.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Добавить объект
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['Все', ...STAGES] as const).map((st) => {
            const active = stageFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {st}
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
            aria-label="Поиск объектов по названию или адресу"
            placeholder="Поиск по объектам..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
          />
        </div>
      </div>

      {/* Interactive Coordinate Map of Active Construction Sites */}
      {sites.length > 0 && (
        <SitesCoordinateMap
          sites={sites}
          selectedSiteId={isCreating ? null : activeSite?.id ?? null}
          onSelectSite={(siteId) => {
            setIsCreating(false);
            setSelectedSiteId(siteId);
          }}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Saved Sites List + Recharts Distribution Chart */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Сохранённые локации ({filteredSites.length})
              </span>
            </div>

            {sites.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900">Нет сохранённых объектов</p>
                <p className="text-xs text-slate-500">
                  Создайте первый объект в форме справа, чтобы привязывать к нему сметы и заметки.
                </p>
              </div>
            ) : filteredSites.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                По фильтру ничего не найдено.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {filteredSites.map((site) => {
                  const isSelected = !isCreating && activeSite?.id === site.id;
                  return (
                    <div
                      key={site.id}
                      className={`p-3.5 transition-colors flex items-start justify-between gap-2 ${
                        isSelected ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsCreating(false);
                          setSelectedSiteId(site.id);
                        }}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className={`text-sm font-semibold truncate ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                          {site.name}
                        </div>
                        <div
                          className={`text-xs mt-1 truncate ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {site.address || site.coordinates || 'Адрес не указан'}
                        </div>
                        <div
                          className={`text-xs mt-1 flex items-center gap-1.5 font-mono tabular-nums ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          <span>{site.stage}</span>
                          <span aria-hidden="true">·</span>
                          <span>Смет: {site.estimates.length}</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteSite(site.id)}
                        aria-label={`Удалить объект «${site.name}»`}
                        className={`p-1.5 rounded shrink-0 ${
                          isSelected
                            ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                            : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recharts Distribution Pie Chart */}
          <div
            data-testid="sites-distribution-chart"
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <PieChartIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
                <h2 className="text-sm font-bold text-slate-900">Распределение смет</h2>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setChartGrouping('by_site')}
                className={`py-1 px-2 text-xs font-medium rounded-md transition-colors ${
                  chartGrouping === 'by_site'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                По объектам
              </button>
              <button
                type="button"
                onClick={() => setChartGrouping('by_stage')}
                className={`py-1 px-2 text-xs font-medium rounded-md transition-colors ${
                  chartGrouping === 'by_stage'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                По этапам
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setChartMetric('materials_qty')}
                className={`py-1 px-2 text-[11px] font-medium rounded-md transition-colors ${
                  chartMetric === 'materials_qty'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Объём материалов
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('positions_count')}
                className={`py-1 px-2 text-[11px] font-medium rounded-md transition-colors ${
                  chartMetric === 'positions_count'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Число позиций
              </button>
            </div>

            {distributionData.length === 0 ? (
              <div className="py-6 px-3 text-center space-y-2 border border-dashed border-slate-200 rounded-md">
                <p className="text-xs text-slate-600">
                  Привяжите хотя бы одну смету к объекту, чтобы построить круговую диаграмму.
                </p>
                <button
                  type="button"
                  onClick={onGoToCalculator}
                  className="text-xs font-semibold text-[#C2410C] hover:underline"
                >
                  Перейти в калькулятор
                </button>
              </div>
            ) : (
              <>
                <div className="w-full h-[200px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={distributionData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={2}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      >
                        {distributionData.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: unknown, _name: unknown, item: { payload?: { percent?: number } }) => {
                          const unitLabel = chartMetric === 'materials_qty' ? 'ед.' : 'поз.';
                          const pct = item?.payload?.percent ?? 0;
                          return [`${val} ${unitLabel} (${pct}%)`, 'Доля'];
                        }}
                        contentStyle={{
                          borderRadius: '8px',
                          borderColor: '#E2E8F0',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
                  {distributionData.map((slice) => (
                    <div
                      key={slice.key}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: slice.color }}
                          aria-hidden="true"
                        />
                        <span className="font-medium text-slate-800 truncate">{slice.name}</span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-700 whitespace-nowrap shrink-0">
                        <span className="font-semibold text-slate-900">{slice.value}</span>{' '}
                        <span className="text-slate-500">
                          {chartMetric === 'materials_qty' ? 'ед.' : 'поз.'} · {slice.percent}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Local Workspace JSON Backup Export / Import */}
          <div
            data-testid="workspace-backup-card"
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Archive className="w-4 h-4 text-[#C2410C] shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Резервная копия базы</h2>
                <p className="text-[11px] text-slate-500">
                  Экспорт и перенос объектов, смет и проекта дома в файл .json
                </p>
              </div>
            </div>

            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleBackupFileChange}
              className="sr-only"
              aria-label="Загрузить резервную копию базы в формате JSON"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onExportBackup();
                  setBackupNotice({ type: 'ok', text: 'Файл резервной копии сохранён.' });
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#C2410C]" />
                Скачать .json
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Восстановить
              </button>
            </div>

            {backupNotice && (
              <div
                role={backupNotice.type === 'err' ? 'alert' : 'status'}
                className={`rounded-md border px-2.5 py-2 text-[11px] ${
                  backupNotice.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {backupNotice.text}
              </div>
            )}
          </div>
        </div>

        {/* Right: Create Form OR Selected Site Detail */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6">
          {isCreating || !activeSite ? (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">Новый строительный объект</h2>
                {sites.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsCreating(false)}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Отмена
                  </button>
                )}
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="site-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Название объекта *
                  </label>
                  <input
                    id="site-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Например: Гараж на ул. Садовой"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                  />
                </div>

                <div>
                  <label htmlFor="site-stage" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Этап строительства
                  </label>
                  <select
                    id="site-stage"
                    value={newStage}
                    onChange={(e) => setNewStage(e.target.value as SiteStage)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="site-address" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Адрес или ориентир локации
                  </label>
                  <input
                    id="site-address"
                    type="text"
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    placeholder="Город, улица, номер участка..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                  />
                </div>

                <div>
                  <label htmlFor="site-coords" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Координаты GPS (необязательно)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="site-coords"
                      type="text"
                      value={newCoords}
                      onChange={(e) => setNewCoords(e.target.value)}
                      placeholder="55.7558, 37.6173"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
                    />
                    <button
                      type="button"
                      onClick={() => handleDetectGps('create')}
                      disabled={geoLoading}
                      aria-label="Определить текущие GPS координаты"
                      className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      GPS
                    </button>
                  </div>
                </div>
              </div>

              {geoError && <p className="text-xs text-amber-700">{geoError}</p>}

              <div>
                <label htmlFor="site-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Заметки по объекту (подъезд, контакты, особенности грунта)
                </label>
                <textarea
                  id="site-notes"
                  rows={3}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Например: ширина ворот 3.2 м, нужен миксер с лотком 6 м..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                />
              </div>

              {activeEstimateItems.length > 0 && (
                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={attachCurrentOnCreate}
                    onChange={(e) => setAttachCurrentOnCreate(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                  />
                  Прикрепить текущую смету из корзины ({activeEstimateItems.length} уч.)
                </label>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors"
                >
                  Сохранить объект
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              {/* Header & Metadata */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-[#C2410C]" />
                    <span>{activeSite.address || 'Адрес не указан'}</span>
                    {activeSite.coordinates && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{activeSite.coordinates}</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900">{activeSite.name}</h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label htmlFor="active-site-stage" className="sr-only">
                    Этап объекта
                  </label>
                  <select
                    id="active-site-stage"
                    value={activeSite.stage}
                    onChange={(e) =>
                      onUpdateSite(activeSite.id, { stage: e.target.value as SiteStage })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Editable Address / Coordinates / Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="edit-site-address" className="block text-xs font-medium text-slate-700 mb-1">
                    Адрес / локация
                  </label>
                  <input
                    id="edit-site-address"
                    type="text"
                    value={activeSite.address}
                    onChange={(e) => onUpdateSite(activeSite.id, { address: e.target.value })}
                    placeholder="Введите адрес..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="edit-site-coords" className="block text-xs font-medium text-slate-700 mb-1">
                    Координаты GPS
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="edit-site-coords"
                      type="text"
                      value={activeSite.coordinates ?? ''}
                      onChange={(e) => onUpdateSite(activeSite.id, { coordinates: e.target.value })}
                      placeholder="55.7558, 37.6173"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleDetectGps('edit')}
                      disabled={geoLoading}
                      aria-label="Обновить GPS координаты объекта"
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      GPS
                    </button>
                  </div>
                </div>
              </div>

              {/* Compact Weather & Exterior Work Suitability Widget */}
              <div
                data-testid="site-weather-widget"
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <CloudSun className="w-4 h-4 text-[#C2410C] shrink-0" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Погода для наружных работ
                      </h3>
                      <p className="text-xs text-slate-500">
                        {weatherData
                          ? `Локация: ${weatherData.locationName}`
                          : 'Укажите регион или координаты для оценки условий заливки бетона'}
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void fetchSiteWeather({
                        manualRegion: weatherRegionInput,
                        coords: activeSite.coordinates,
                        address: activeSite.address,
                      });
                    }}
                    className="flex items-center gap-1.5 w-full sm:w-auto"
                  >
                    <label htmlFor="site-weather-region" className="sr-only">
                      Город или регион для прогноза погоды
                    </label>
                    <input
                      id="site-weather-region"
                      type="text"
                      value={weatherRegionInput}
                      onChange={(e) => setWeatherRegionInput(e.target.value)}
                      placeholder="Город или регион..."
                      className="flex-1 sm:w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
                    />
                    <button
                      type="submit"
                      disabled={weatherLoading}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
                      Обновить
                    </button>
                  </form>
                </div>

                {weatherLoading && !weatherData ? (
                  <div className="text-xs text-slate-500 py-2">
                    Загружаем актуальный прогноз погоды...
                  </div>
                ) : weatherError ? (
                  <div
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-center justify-between gap-3"
                  >
                    <span>{weatherError}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void fetchSiteWeather({
                          manualRegion: weatherRegionInput || undefined,
                          coords: activeSite.coordinates,
                          address: activeSite.address,
                        })
                      }
                      className="font-semibold underline shrink-0"
                    >
                      Повторить
                    </button>
                  </div>
                ) : weatherData && weatherData.daily.length > 0 ? (
                  (() => {
                    const today = weatherData.daily[0];
                    const evaluation = evaluateConstructionWeather({
                      tempMinC: Math.min(today.tempMinC, weatherData.current.temperatureC),
                      tempMaxC: Math.max(today.tempMaxC, weatherData.current.temperatureC),
                      precipMm: Math.max(today.precipMm, weatherData.current.precipMm),
                      windMs: Math.max(today.windMaxMs, weatherData.current.windMs),
                    });

                    const statusIcon =
                      evaluation.status === 'optimal' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      ) : evaluation.status === 'caution' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      ) : (
                        <XOctagon className="w-4 h-4 text-red-700 shrink-0" />
                      );

                    const statusColor =
                      evaluation.status === 'optimal'
                        ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                        : evaluation.status === 'caution'
                          ? 'text-amber-900 bg-amber-50 border-amber-200'
                          : 'text-red-900 bg-red-50 border-red-200';

                    return (
                      <div className="space-y-3">
                        {/* Current readout + concrete/exterior advice */}
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                          <div className="md:col-span-4 bg-white border border-slate-200 rounded-md p-3 flex flex-col justify-between">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                                {weatherData.current.temperatureC > 0 ? '+' : ''}
                                {weatherData.current.temperatureC}°C
                              </span>
                              <span className="text-xs font-medium text-slate-600">
                                {mapWeatherCodeRu(weatherData.current.weatherCode)}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Wind className="w-3.5 h-3.5 text-slate-400" />
                                {weatherData.current.windMs} м/с
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Droplets className="w-3.5 h-3.5 text-slate-400" />
                                {weatherData.current.precipMm} мм
                              </span>
                            </div>
                          </div>

                          <div className={`md:col-span-8 border rounded-md p-3 space-y-1.5 ${statusColor}`}>
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              {statusIcon}
                              <span>{evaluation.statusLabel}</span>
                            </div>
                            <p className="text-xs leading-relaxed">
                              <span className="font-semibold">Бетон:</span> {evaluation.concreteAdvice}
                            </p>
                            <p className="text-xs leading-relaxed opacity-90">
                              <span className="font-semibold">Фасад и кровля:</span> {evaluation.exteriorAdvice}
                            </p>
                          </div>
                        </div>

                        {/* 4-day outlook */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {weatherData.daily.slice(0, 4).map((day, idx) => {
                            const dayEval = evaluateConstructionWeather({
                              tempMinC: day.tempMinC,
                              tempMaxC: day.tempMaxC,
                              precipMm: day.precipMm,
                              windMs: day.windMaxMs,
                            });
                            const dayTitle =
                              idx === 0
                                ? 'Сегодня'
                                : idx === 1
                                  ? 'Завтра'
                                  : new Intl.DateTimeFormat('ru-RU', {
                                      weekday: 'short',
                                      day: 'numeric',
                                      month: 'short',
                                    }).format(new Date(`${day.date}T12:00:00`));
                            const shortVerdict =
                              dayEval.status === 'optimal'
                                ? 'Допуск'
                                : dayEval.status === 'caution'
                                  ? 'Осторожно'
                                  : 'Риск';
                            const verdictTextColor =
                              dayEval.status === 'optimal'
                                ? 'text-emerald-700'
                                : dayEval.status === 'caution'
                                  ? 'text-amber-700'
                                  : 'text-red-700';

                            return (
                              <div
                                key={day.date}
                                className="bg-white border border-slate-200 rounded-md px-2.5 py-2 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1 text-[11px]">
                                  <span className="font-semibold text-slate-800 capitalize truncate">
                                    {dayTitle}
                                  </span>
                                  <span className={`font-semibold ${verdictTextColor}`}>
                                    {shortVerdict}
                                  </span>
                                </div>
                                <div className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                                  {day.tempMinC > 0 ? '+' : ''}
                                  {day.tempMinC}…{day.tempMaxC > 0 ? '+' : ''}
                                  {day.tempMaxC}°C
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                                  {day.precipMm} мм · {day.windMaxMs} м/с
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Weather-aware material procurement & storage tips */}
                        {(() => {
                          const siteMaterials = activeSite.estimates.flatMap((b) =>
                            b.lines.map((l) => l.name)
                          );
                          const procurementTips = buildWeatherProcurementTips(
                            weatherData,
                            siteMaterials
                          );
                          if (procurementTips.length === 0) return null;
                          return (
                            <div
                              data-testid="weather-procurement-tips"
                              className="space-y-1.5 pt-1"
                            >
                              <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                                Подсказки по закупке и хранению с учётом прогноза
                              </div>
                              <div className="grid grid-cols-1 gap-1.5">
                                {procurementTips.map((tip) => (
                                  <div
                                    key={tip.id}
                                    className={`rounded-md border px-3 py-2 text-xs ${
                                      tip.severity === 'critical'
                                        ? 'border-red-200 bg-red-50/80 text-red-900'
                                        : tip.severity === 'warning'
                                          ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                                          : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                                    }`}
                                  >
                                    <div className="font-semibold">{tip.title}</div>
                                    <div className="text-[11px] opacity-90 mt-0.5 leading-relaxed">
                                      {tip.description}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-xs text-slate-500">
                    Введите название города/региона выше или укажите GPS-координаты объекта, чтобы загрузить прогноз.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="edit-site-notes" className="text-xs font-medium text-slate-700">
                    Полевые заметки по объекту
                  </label>
                  {notesSavedNotice && (
                    <span className="text-xs text-emerald-700 flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      Сохранено
                    </span>
                  )}
                </div>
                <textarea
                  id="edit-site-notes"
                  rows={3}
                  value={activeSite.notes}
                  onChange={(e) => {
                    onUpdateSite(activeSite.id, { notes: e.target.value });
                    setNotesSavedNotice(true);
                    setTimeout(() => setNotesSavedNotice(false), 1500);
                  }}
                  placeholder="Заметки, телефоны доставки, особенности участка..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
                />
              </div>

              {/* Attached Estimates Section */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Привязанная смета ({activeSite.estimates.length})
                  </h3>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeEstimateItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onAttachActiveEstimate(activeSite.id)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Добавить из корзины ({activeEstimateItems.length})
                      </button>
                    )}

                    {activeSite.estimates.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onLoadSiteEstimateToActive(activeSite.estimates);
                            setLoadedNotice(true);
                            setTimeout(() => setLoadedNotice(false), 2000);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {loadedNotice ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          {loadedNotice ? 'В корзине' : 'В смету'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportSiteTxt(activeSite)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Скачать .txt
                        </button>
                        <button
                          type="button"
                          data-testid="btn-site-export-csv"
                          onClick={() => handleExportSiteCsv(activeSite)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {downloadedCsvNotice ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                          )}
                          {downloadedCsvNotice ? 'CSV скачан' : 'Скачать .csv'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintSiteEstimate(activeSite)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          PDF / Печать
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {activeSite.estimates.length === 0 ? (
                  <div className="border border-dashed border-slate-300 rounded-lg p-6 text-center space-y-3">
                    <p className="text-sm text-slate-600">
                      К этому объекту ещё не привязаны расчёты материалов.
                    </p>
                    <button
                      type="button"
                      onClick={onGoToCalculator}
                      className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
                    >
                      <Calculator className="w-3.5 h-3.5 text-[#C2410C]" />
                      Рассчитать в калькуляторе
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Consolidated material table */}
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                        Сводная потребность по объекту
                      </div>
                      <div className="divide-y divide-slate-100">
                        {aggregateEstimateLines(activeSite.estimates).map((row, idx) => (
                          <div
                            key={idx}
                            className="px-4 py-2 flex items-baseline justify-between gap-4 text-sm"
                          >
                            <span className="text-slate-800 font-medium">{row.name}</span>
                            <span className="font-mono tabular-nums font-semibold text-[#C2410C] whitespace-nowrap">
                              {row.totalQuantity} {row.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Individual blocks with stock / actual usage tracking */}
                    <div className="space-y-3">
                      {activeSite.estimates.map((block) => (
                        <div key={block.id} className="border border-slate-200 rounded-lg overflow-hidden">
                          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-slate-900">{block.title}</div>
                              <div className="text-xs text-slate-500 font-mono tabular-nums">
                                {block.objectTypeLabel} · {block.dimensionsSummary}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveBlockFromSite(activeSite, block.id)}
                              aria-label={`Удалить расчёт «${block.title}» из объекта`}
                              className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="divide-y divide-slate-100">
                            {block.lines.map((line, i) => {
                              const usedQty = Math.max(0, Math.min(line.quantity, line.usedQuantity ?? 0));
                              const remainingQty = Math.max(
                                0,
                                Math.round((line.quantity - usedQty) * 100) / 100
                              );
                              const pct =
                                line.quantity > 0 ? Math.min(100, Math.round((usedQty / line.quantity) * 100)) : 0;
                              const step = line.quantity >= 100 ? 10 : line.quantity >= 20 ? 5 : 1;

                              return (
                                <div key={i} className="px-4 py-2.5 space-y-1.5 text-xs">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-slate-800 font-medium">{line.name}</span>
                                    <span className="font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                      {line.quantity} {line.unit}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                                      <Package className="w-3 h-3 text-slate-400 shrink-0" />
                                      <span>
                                        Израсходовано:{' '}
                                        <strong className="text-slate-800">{usedQty}</strong> · Остаток:{' '}
                                        <strong
                                          className={
                                            remainingQty === 0 ? 'text-emerald-700' : 'text-[#C2410C]'
                                          }
                                        >
                                          {remainingQty} {line.unit}
                                        </strong>
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateLineUsedQty(activeSite, block.id, i, usedQty - step)
                                        }
                                        aria-label={`Уменьшить расход ${line.name}`}
                                        className="w-6 h-6 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center"
                                      >
                                        <Minus className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateLineUsedQty(activeSite, block.id, i, usedQty + step)
                                        }
                                        aria-label={`Увеличить расход ${line.name}`}
                                        className="w-6 h-6 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center"
                                      >
                                        <Plus className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateLineUsedQty(
                                            activeSite,
                                            block.id,
                                            i,
                                            usedQty >= line.quantity ? 0 : line.quantity
                                          )
                                        }
                                        className={`px-2 h-6 rounded border text-[10px] font-semibold transition-colors ${
                                          usedQty >= line.quantity
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                                        }`}
                                      >
                                        {usedQty >= line.quantity ? 'Готово' : 'Всё'}
                                      </button>
                                    </div>
                                  </div>

                                  {usedQty > 0 && (
                                    <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full transition-all ${
                                          pct >= 100 ? 'bg-emerald-600' : 'bg-[#C2410C]'
                                        }`}
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
