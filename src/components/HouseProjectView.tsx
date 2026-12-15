import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Sparkles,
  CheckSquare,
  Square,
  FileText,
  Trash2,
  Plus,
  Check,
  MapPin,
  AlertTriangle,
  AlertCircle,
  Loader2,
  Home,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import {
  WALL_MATERIAL_LABELS,
  FOUNDATION_LABELS,
  ROOF_LABELS,
  FINISH_LEVEL_LABELS,
  REGION_TIER_LABELS,
  EXECUTION_MODE_LABELS,
  calculateHouseCostEstimate,
  buildBaselineHouseRoadmap,
  buildHouseBudgetProgress,
  formatRub,
  toProjectEstimateLines,
  type AnalyzedHouseProject,
  type HouseExecutionMode,
  type HouseFinishLevel,
  type HouseFloors,
  type HouseFoundationType,
  type HouseProjectParams,
  type HouseRegionTier,
  type HouseRoofType,
  type HouseWallMaterial,
} from '../utils/houseProjectPricing';
import type { ConstructionSite, SavedEstimateBlock } from '../types/estimate';
import { apiUrl, isStandaloneNativeWithoutApi } from '../utils/apiUrl';
import {
  decodeBase64Utf8,
  inferProjectFileMimeType,
  isTextProjectMime,
  parseHouseBriefLocally,
} from '../utils/projectFile';

interface HouseProjectViewProps {
  params: HouseProjectParams;
  analysis: AnalyzedHouseProject | null;
  completedStepMap: Record<string, boolean>;
  actualStepCosts: Record<string, number>;
  onChangeParams: (next: HouseProjectParams) => void;
  onSetAnalysis: (analysis: AnalyzedHouseProject | null) => void;
  onToggleStepDone: (stepKey: string) => void;
  onChangeActualStepCost: (stepKey: string, amountRub: number) => void;
  onAddToEstimate: (block: Omit<SavedEstimateBlock, 'id' | 'createdAt'>) => void;
  onCreateSiteFromProject: (site: Omit<ConstructionSite, 'id' | 'updatedAt'>) => void;
}

const SAMPLE_BRIEFS = [
  {
    label: 'Газобетон 120 м² (1 эт.)',
    text: 'Одноэтажный дом 10×12 м из газобетона D400 толщиной 400 мм на монолитной плите 250 мм. Вальмовая крыша из металлочерепицы. 3 спальни, кухня-гостиная 34 м², 2 санузла, котельная. Предчистовая отделка с тёплым полом.',
  },
  {
    label: 'Каркасник 140 м² с мансардой',
    text: 'Каркасный дом 8×9 м с жилой мансардой на свайно-ростверковом фундаменте. Утепление стен 200 мм каменной ватой, гибкая черепица, отделка под ключ.',
  },
];

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_WIDTH_PX = 1600;
const COMPRESS_THRESHOLD_BYTES = 900 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('EMPTY_RESULT'));
      }
    };
    reader.onerror = () => reject(new Error('READ_ERROR'));
    reader.readAsDataURL(file);
  });
}

function optimizeImageDataUrl(dataUrl: string, mimeType: string, sizeBytes: number): Promise<{
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (sizeBytes <= COMPRESS_THRESHOLD_BYTES && mimeType === 'image/jpeg') {
    return Promise.resolve({ dataUrl, mimeType, sizeBytes });
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxSide = Math.max(img.width, img.height);
      if (maxSide <= MAX_IMAGE_WIDTH_PX && sizeBytes <= COMPRESS_THRESHOLD_BYTES) {
        resolve({ dataUrl, mimeType, sizeBytes });
        return;
      }
      const scale = maxSide > MAX_IMAGE_WIDTH_PX ? MAX_IMAGE_WIDTH_PX / maxSide : 1;
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl, mimeType, sizeBytes });
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outDataUrl = canvas.toDataURL('image/jpeg', 0.84);
      const commaIdx = outDataUrl.indexOf(',');
      const approxBytes = commaIdx !== -1 ? Math.round(((outDataUrl.length - commaIdx - 1) * 3) / 4) : sizeBytes;
      resolve({
        dataUrl: outDataUrl,
        mimeType: 'image/jpeg',
        sizeBytes: approxBytes,
      });
    };
    img.onerror = () => resolve({ dataUrl, mimeType, sizeBytes });
    img.src = dataUrl;
  });
}

export const HouseProjectView: React.FC<HouseProjectViewProps> = ({
  params,
  analysis,
  completedStepMap,
  actualStepCosts,
  onChangeParams,
  onSetAnalysis,
  onToggleStepDone,
  onChangeActualStepCost,
  onAddToEstimate,
  onCreateSiteFromProject,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [briefText, setBriefText] = useState('');
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataBase64: string;
    previewUrl?: string;
  } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [addedToEstimate, setAddedToEstimate] = useState(false);
  const [createdSiteNotice, setCreatedSiteNotice] = useState(false);

  const parametricEstimate = useMemo(() => calculateHouseCostEstimate(params), [params]);
  const baselineSteps = useMemo(
    () => buildBaselineHouseRoadmap(params, parametricEstimate),
    [params, parametricEstimate]
  );

  const activeSteps = analysis ? analysis.steps : baselineSteps;
  const activeMaterials =
    analysis && analysis.materialBreakdown.length > 0
      ? analysis.materialBreakdown
      : parametricEstimate.estimatedMaterials;

  const displayedTotalExpected =
    analysis && analysis.approxTotalPriceRub > 0
      ? analysis.approxTotalPriceRub
      : parametricEstimate.totalExpectedRub;
  const displayedMin = Math.round((displayedTotalExpected * 0.9) / 10000) * 10000;
  const displayedMax = Math.round((displayedTotalExpected * 1.15) / 10000) * 10000;
  const displayedPerM2 = Math.round(displayedTotalExpected / Math.max(25, params.areaM2));

  const stepScopeKey = analysis ? `ai:${analysis.analyzedAt}` : 'baseline';
  const completedCount = activeSteps.filter(
    (s) => Boolean(completedStepMap[`${stepScopeKey}:${s.stepNumber}`])
  ).length;
  const progressPercent =
    activeSteps.length > 0 ? Math.round((completedCount / activeSteps.length) * 100) : 0;

  const budgetProgress = useMemo(
    () => buildHouseBudgetProgress(activeSteps, actualStepCosts, stepScopeKey),
    [activeSteps, actualStepCosts, stepScopeKey]
  );

  const [offlineFallbackReady, setOfflineFallbackReady] = useState(false);

  const applyAnalyzedProject = (analyzed: AnalyzedHouseProject) => {
    onSetAnalysis(analyzed);
    const dp = analyzed.detectedParams;
    onChangeParams({
      ...params,
      projectName: dp.projectName || analyzed.projectTitle || params.projectName,
      areaM2: dp.areaM2 ?? params.areaM2,
      floors: dp.floors ?? params.floors,
      wallMaterial: dp.wallMaterial ?? params.wallMaterial,
      foundationType: dp.foundationType ?? params.foundationType,
      roofType: dp.roofType ?? params.roofType,
      finishLevel: dp.finishLevel ?? params.finishLevel,
    });
  };

  const runOfflineLocalCalculation = () => {
    let textPayload = briefText.trim();
    if (selectedFile && isTextProjectMime(selectedFile.mimeType)) {
      try {
        textPayload = [textPayload, decodeBase64Utf8(selectedFile.dataBase64)].filter(Boolean).join('\n');
      } catch {
        // Ignore UTF-8 decode issues
      }
    }
    const localResult = parseHouseBriefLocally(textPayload, selectedFile?.name, params);
    applyAnalyzedProject(localResult);
    setAnalyzeError(null);
    setOfflineFallbackReady(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzeError(null);
    setOfflineFallbackReady(false);

    if (file.size > MAX_UPLOAD_BYTES) {
      setAnalyzeError('Файл слишком большой. Максимальный размер — 8 МБ.');
      return;
    }

    const resolvedMime = inferProjectFileMimeType(file.name, file.type);
    if (!resolvedMime) {
      setAnalyzeError(
        `Формат файла «${file.name}» не поддерживается. Загрузите PNG, JPG, WEBP, PDF или текстовую спецификацию (TXT, MD, JSON, CSV).`
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      let finalDataUrl = rawDataUrl;
      let finalMime = resolvedMime;
      let finalSize = file.size;

      if (resolvedMime.startsWith('image/')) {
        const optimized = await optimizeImageDataUrl(rawDataUrl, resolvedMime, file.size);
        finalDataUrl = optimized.dataUrl;
        finalMime = optimized.mimeType;
        finalSize = optimized.sizeBytes;
      }

      const commaIdx = finalDataUrl.indexOf(',');
      const base64 = commaIdx !== -1 ? finalDataUrl.slice(commaIdx + 1) : '';
      if (!base64) {
        setAnalyzeError('Не удалось прочитать содержимое файла.');
        return;
      }

      setSelectedFile({
        name: file.name,
        mimeType: finalMime,
        sizeBytes: finalSize,
        dataBase64: base64,
        previewUrl: finalMime.startsWith('image/') ? finalDataUrl : undefined,
      });
    } catch {
      setAnalyzeError('Ошибка чтения файла с устройства.');
    }
  };

  const handleAnalyzeProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfflineFallbackReady(false);

    if (!selectedFile && briefText.trim().length < 10) {
      setAnalyzeError(
        'Загрузите файл проекта (планировку, PDF или спецификацию) либо введите описание будущего дома от 10 символов.'
      );
      return;
    }

    // Standalone Android APK without a configured external backend URL or offline browser cannot reach /api/*
    if (isStandaloneNativeWithoutApi() || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      const hasTextInput =
        briefText.trim().length >= 10 || (selectedFile !== null && isTextProjectMime(selectedFile.mimeType));
      if (hasTextInput) {
        runOfflineLocalCalculation();
        return;
      }
      setOfflineFallbackReady(true);
      setAnalyzeError(
        isStandaloneNativeWithoutApi()
          ? 'В автономной Android-сборке (APK) не подключён внешний сервер для ИИ-распознавания фото и PDF. Добавьте краткое текстовое описание дома выше или рассчитайте смету и шаги по параметрам на устройстве.'
          : 'Нет подключения к интернету для облачного ИИ-анализа изображения. Добавьте текстовое описание или выполните расчёт по параметрам на устройстве.'
      );
      return;
    }

    setIsAnalyzing(true);
    setAnalyzeError(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120000);

    try {
      const resp = await fetch(apiUrl('/api/project/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          description: briefText.trim(),
          regionLabel: REGION_TIER_LABELS[params.regionTier],
          file: selectedFile
            ? {
                name: selectedFile.name,
                mimeType: selectedFile.mimeType,
                dataBase64: selectedFile.dataBase64,
              }
            : undefined,
        }),
      });

      const rawText = await resp.text();
      let payload: { analysis?: AnalyzedHouseProject; error?: string } | null = null;
      if (rawText) {
        try {
          payload = JSON.parse(rawText) as { analysis?: AnalyzedHouseProject; error?: string };
        } catch {
          payload = null;
        }
      }

      if (!resp.ok || !payload?.analysis) {
        setOfflineFallbackReady(true);
        if (payload?.error) {
          setAnalyzeError(payload.error);
        } else if (resp.status === 404) {
          setAnalyzeError(
            'Сервер анализа недоступен по текущему адресу (404). Используйте текстовое описание или расчёт по параметрам ниже.'
          );
        } else if (resp.status === 413) {
          setAnalyzeError('Загруженный файл превышает допустимый размер для передачи на сервер. Попробуйте уменьшить изображение или рассчитайте смету по параметрам.');
        } else if (resp.status === 502 || resp.status === 503 || resp.status === 504) {
          setAnalyzeError(
            `Сервис облачного ИИ-анализа временно перегружен (код ${resp.status}). Повторите запрос или рассчитайте смету по параметрам на устройстве.`
          );
        } else {
          setAnalyzeError(`Не удалось выполнить разбор проекта (HTTP ${resp.status}). Вы можете выполнить расчёт по параметрам ниже.`);
        }
        return;
      }

      applyAnalyzedProject(payload.analysis);
    } catch (err) {
      setOfflineFallbackReady(true);
      if (err instanceof DOMException && err.name === 'AbortError') {
        setAnalyzeError('Превышено время ожидания ответа от сервера анализа. Повторите попытку или рассчитайте по параметрам.');
      } else {
        setAnalyzeError(
          'Нет связи с сервером анализа проекта. Проверьте интернет или выполните автономный расчёт по параметрам на устройстве.'
        );
      }
    } finally {
      clearTimeout(timeoutId);
      setIsAnalyzing(false);
    }
  };

  const handlePushMaterialsToEstimate = () => {
    onAddToEstimate({
      title: analysis ? analysis.projectTitle : params.projectName || 'Проект жилого дома',
      objectTypeLabel: 'Проект дома',
      dimensionsSummary: `${params.areaM2} м², ${params.floors} эт., ${WALL_MATERIAL_LABELS[params.wallMaterial]}`,
      lines: toProjectEstimateLines(activeMaterials),
    });
    setAddedToEstimate(true);
    setTimeout(() => setAddedToEstimate(false), 2000);
  };

  const handleSaveAsSite = () => {
    const title = analysis ? analysis.projectTitle : params.projectName || `Дом ${params.areaM2} м²`;
    const notesParts = [
      `Параметры: ${params.areaM2} м², ${params.floors} эт., стены — ${WALL_MATERIAL_LABELS[params.wallMaterial]}, фундамент — ${FOUNDATION_LABELS[params.foundationType]}, кровля — ${ROOF_LABELS[params.roofType]}.`,
      `Ориентировочный бюджет: ~${formatRub(displayedTotalExpected)} (${formatRub(displayedMin)} – ${formatRub(displayedMax)}).`,
    ];
    if (analysis?.summary) {
      notesParts.push(`Разбор проекта: ${analysis.summary}`);
    }

    const REGION_DEFAULT_CITIES: Record<HouseProjectParams['regionTier'], string> = {
      moscow_spb: 'Москва',
      regional: 'Казань',
      south_siberia: 'Краснодар',
    };

    onCreateSiteFromProject({
      name: title,
      address: REGION_DEFAULT_CITIES[params.regionTier],
      stage: 'Планирование',
      notes: notesParts.join('\n'),
      estimates: [
        {
          id: `proj-est-${Date.now()}`,
          title: 'Укрупнённая смета по проекту дома',
          objectTypeLabel: 'Проект дома',
          dimensionsSummary: `${params.areaM2} м², ~${formatRub(displayedTotalExpected)}`,
          createdAt: new Date().toISOString(),
          lines: toProjectEstimateLines(activeMaterials),
        },
      ],
    });
    setCreatedSiteNotice(true);
    setTimeout(() => setCreatedSiteNotice(false), 2400);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Проект строительства дома с нуля
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Загрузите планировку или описание проекта для автоматического разбора, либо соберите конфигурацию дома вручную — получите пошаговую инструкцию и расчёт ориентировочной цены.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePushMaterialsToEstimate}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            {addedToEstimate ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Plus className="w-3.5 h-3.5 text-[#C2410C]" />
            )}
            {addedToEstimate ? 'Добавлено в смету' : 'Материалы в смету'}
          </button>
          <button
            type="button"
            onClick={handleSaveAsSite}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            {createdSiteNotice ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <MapPin className="w-3.5 h-3.5" />
            )}
            {createdSiteNotice ? 'Сохранено в «Объекты»' : 'Создать объект'}
          </button>
        </div>
      </div>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Project Upload + Parametric House Configurator */}
        <div className="lg:col-span-5 space-y-5">
          {/* Upload & AI Analysis Card */}
          <form
            onSubmit={handleAnalyzeProject}
            data-testid="project-upload-card"
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#C2410C] shrink-0" />
                <h2 className="text-base font-bold text-slate-900">Загрузка и разбор проекта</h2>
              </div>
              {analysis && (
                <button
                  type="button"
                  onClick={() => onSetAnalysis(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Сбросить разбор
                </button>
              )}
            </div>

            {/* File Drop / Picker */}
            <div>
              <input
                ref={fileInputRef}
                id="house-project-file"
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.md,.json,.csv"
                onChange={handleFileChange}
                className="sr-only"
              />
              {!selectedFile ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50/70 hover:bg-slate-50 hover:border-[#C2410C]/60 px-4 py-4 text-center transition-colors"
                >
                  <Upload className="w-5 h-5 text-slate-500 mx-auto mb-1.5" />
                  <div className="text-xs font-semibold text-slate-800">
                    Загрузить чертёж, план этажа, PDF или спецификацию
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    PNG, JPG, WEBP, PDF, TXT, MD (до 8 МБ)
                  </div>
                </button>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedFile.previewUrl ? (
                      <img
                        src={selectedFile.previewUrl}
                        alt={selectedFile.name}
                        className="w-11 h-11 rounded object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-[#C2410C]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {(selectedFile.sizeBytes / 1024).toFixed(1)} КБ
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    aria-label="Удалить загруженный файл"
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="project-brief-input" className="text-xs font-medium text-slate-700">
                  Описание или требования к проекту
                </label>
              </div>
              <textarea
                id="project-brief-input"
                rows={3}
                value={briefText}
                onChange={(e) => setBriefText(e.target.value)}
                placeholder="Опишите размеры дома, этажность, материал стен, тип фундамента, кровлю и пожелания..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SAMPLE_BRIEFS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => setBriefText(sample.text)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 transition-colors"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            {analyzeError && (
              <div
                role="alert"
                className={`rounded-lg border px-3 py-2.5 text-xs space-y-2 ${
                  offlineFallbackReady
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      offlineFallbackReady ? 'text-amber-600' : 'text-red-600'
                    }`}
                  />
                  <span>{analyzeError}</span>
                </div>
                {offlineFallbackReady && (
                  <button
                    type="button"
                    onClick={runOfflineLocalCalculation}
                    className="w-full py-2 px-3 rounded-md bg-white border border-amber-300 hover:bg-amber-100/60 text-amber-950 font-semibold text-xs transition-colors"
                  >
                    Рассчитать смету и шаги по параметрам (офлайн)
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isAnalyzing}
              className="w-full py-2.5 px-4 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Разбираем проект и считаем этапы...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Разобрать проект и рассчитать смету
                </>
              )}
            </button>
          </form>

          {/* Parametric House Configurator (From Scratch) */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Home className="w-4 h-4 text-[#C2410C] shrink-0" />
              <h2 className="text-base font-bold text-slate-900">Параметры дома с нуля</h2>
            </div>

            <div>
              <label htmlFor="house-project-name" className="block text-xs font-medium text-slate-700 mb-1">
                Название проекта
              </label>
              <input
                id="house-project-name"
                type="text"
                value={params.projectName}
                onChange={(e) => onChangeParams({ ...params, projectName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label htmlFor="house-area" className="block text-xs font-medium text-slate-700 mb-1">
                  Площадь дома (м²)
                </label>
                <input
                  id="house-area"
                  type="number"
                  min={25}
                  max={800}
                  step={5}
                  value={params.areaM2}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val)) {
                      onChangeParams({ ...params, areaM2: Math.max(25, Math.min(800, val)) });
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1">Этажность</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['1', '1.5', '2'] as HouseFloors[]).map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => onChangeParams({ ...params, floors: fl })}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                        params.floors === fl
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {fl === '1.5' ? '1+манс' : `${fl} эт.`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="house-wall" className="block text-xs font-medium text-slate-700 mb-1">
                Материал несущих стен
              </label>
              <select
                id="house-wall"
                value={params.wallMaterial}
                onChange={(e) =>
                  onChangeParams({ ...params, wallMaterial: e.target.value as HouseWallMaterial })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {(Object.keys(WALL_MATERIAL_LABELS) as HouseWallMaterial[]).map((key) => (
                  <option key={key} value={key}>
                    {WALL_MATERIAL_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="house-foundation" className="block text-xs font-medium text-slate-700 mb-1">
                  Фундамент
                </label>
                <select
                  id="house-foundation"
                  value={params.foundationType}
                  onChange={(e) =>
                    onChangeParams({
                      ...params,
                      foundationType: e.target.value as HouseFoundationType,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {(Object.keys(FOUNDATION_LABELS) as HouseFoundationType[]).map((key) => (
                    <option key={key} value={key}>
                      {FOUNDATION_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="house-roof" className="block text-xs font-medium text-slate-700 mb-1">
                  Кровля
                </label>
                <select
                  id="house-roof"
                  value={params.roofType}
                  onChange={(e) =>
                    onChangeParams({ ...params, roofType: e.target.value as HouseRoofType })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {(Object.keys(ROOF_LABELS) as HouseRoofType[]).map((key) => (
                    <option key={key} value={key}>
                      {ROOF_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="house-finish" className="block text-xs font-medium text-slate-700 mb-1">
                Комплектация и отделка
              </label>
              <select
                id="house-finish"
                value={params.finishLevel}
                onChange={(e) =>
                  onChangeParams({ ...params, finishLevel: e.target.value as HouseFinishLevel })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {(Object.keys(FINISH_LEVEL_LABELS) as HouseFinishLevel[]).map((key) => (
                  <option key={key} value={key}>
                    {FINISH_LEVEL_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="house-region" className="block text-xs font-medium text-slate-700 mb-1">
                  Регион строительства
                </label>
                <select
                  id="house-region"
                  value={params.regionTier}
                  onChange={(e) =>
                    onChangeParams({ ...params, regionTier: e.target.value as HouseRegionTier })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {(Object.keys(REGION_TIER_LABELS) as HouseRegionTier[]).map((key) => (
                    <option key={key} value={key}>
                      {REGION_TIER_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="house-exec" className="block text-xs font-medium text-slate-700 mb-1">
                  Способ строительства
                </label>
                <select
                  id="house-exec"
                  value={params.executionMode}
                  onChange={(e) =>
                    onChangeParams({
                      ...params,
                      executionMode: e.target.value as HouseExecutionMode,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {(Object.keys(EXECUTION_MODE_LABELS) as HouseExecutionMode[]).map((key) => (
                    <option key={key} value={key}>
                      {EXECUTION_MODE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Approximate Price Breakdown, Uploaded Project Summary, Step-by-Step Guide */}
        <div className="lg:col-span-7 space-y-5">
          {/* Approximate Cost KPI Cards */}
          <div
            data-testid="house-cost-kpis"
            className="grid grid-cols-2 sm:grid-cols-4 gap-3"
          >
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 col-span-2 sm:col-span-2">
              <div className="text-xs text-slate-500">
                {analysis ? 'Ориентир бюджета (по разбору проекта)' : 'Ориентир бюджета строительства'}
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#C2410C]">
                ~{formatRub(displayedTotalExpected)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                диапазон {formatRub(displayedMin)} – {formatRub(displayedMax)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-xs text-slate-500">Цена за м²</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatRub(displayedPerM2)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                на {params.areaM2} м²
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-xs text-slate-500">Ориентир срока</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                ~{parametricEstimate.estimatedDurationMonths} мес.
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                этапов: {activeSteps.length}
              </div>
            </div>
          </div>

          {/* Parsed Project Breakdown (when uploaded & analyzed) */}
          {analysis && (
            <div
              data-testid="analyzed-project-summary"
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="text-xs font-semibold text-[#C2410C]">
                    Разбор загруженного проекта · {analysis.sourceLabel}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">{analysis.projectTitle}</h2>
                </div>
              </div>

              {analysis.summary && (
                <p className="text-sm text-slate-700 leading-relaxed">{analysis.summary}</p>
              )}

              {analysis.rooms.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold text-slate-800 mb-2">
                    Экспликация помещений из проекта ({analysis.rooms.length})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {analysis.rooms.map((room, idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 flex items-baseline justify-between gap-2 text-xs"
                      >
                        <span className="text-slate-700 truncate">{room.name}</span>
                        {room.areaM2 > 0 && (
                          <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                            {room.areaM2} м²
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {analysis.structuralNotes.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold text-slate-800 mb-1.5">Конструктивные решения</h3>
                  <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                    {analysis.structuralNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.risksAndTips.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>На что обратить внимание перед стартом</span>
                  </div>
                  <ul className="space-y-1 text-xs text-amber-900/90 list-disc pl-4">
                    {analysis.risksAndTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Parametric Stage Cost Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Распределение цены по укрупнённым этапам
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Материалы {formatRub(parametricEstimate.materialsTotalRub)} · Работы {formatRub(parametricEstimate.laborTotalRub)}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {parametricEstimate.stages.map((stage) => (
                <div key={stage.id} className="px-4 py-3 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="text-sm font-semibold text-slate-900">{stage.title}</div>
                    <div className="font-mono tabular-nums text-sm font-bold text-slate-900 whitespace-nowrap shrink-0">
                      {formatRub(stage.totalRub)}{' '}
                      <span className="text-xs font-normal text-slate-500">({stage.sharePercent}%)</span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#C2410C]"
                      style={{ width: `${Math.min(100, Math.max(4, stage.sharePercent))}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>
                      Материалы: {formatRub(stage.materialsRub)} · Работы: {formatRub(stage.laborRub)}
                    </span>
                    <span>~{stage.durationWeeks} нед.</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cumulative Budget Plan vs Fact Chart */}
          <div
            data-testid="house-budget-chart"
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#C2410C] shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Финансовый контроль (План / Факт)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Вносите фактические траты на шагах ниже, чтобы видеть накопительный расход
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0F172A] inline-block" />
                  План
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#C2410C] inline-block" />
                  Факт
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2">
                <div className="text-[11px] text-slate-500">План по шагам</div>
                <div className="text-xs sm:text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatRub(budgetProgress.plannedTotalRub)}
                </div>
              </div>
              <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2">
                <div className="text-[11px] text-slate-500">Внесено по факту</div>
                <div className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#C2410C] mt-0.5">
                  {formatRub(budgetProgress.actualTotalRub)}
                </div>
              </div>
              <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2">
                <div className="text-[11px] text-slate-500">
                  {budgetProgress.remainingRub >= 0 ? 'Остаток сметы' : 'Перерасход'}
                </div>
                <div
                  className={`text-xs sm:text-sm font-bold font-mono tabular-nums mt-0.5 ${
                    budgetProgress.remainingRub >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {formatRub(Math.abs(budgetProgress.remainingRub))}
                </div>
              </div>
            </div>

            {budgetProgress.points.length > 0 && (
              <div className="w-full h-[190px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={budgetProgress.points}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="stepLabel"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickLine={false}
                      axisLine={{ stroke: '#CBD5E1' }}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={false}
                      width={54}
                      tickFormatter={(v: number) =>
                        v >= 1_000_000
                          ? `${(v / 1_000_000).toFixed(1)}M`
                          : v >= 1000
                            ? `${Math.round(v / 1000)}k`
                            : String(v)
                      }
                    />
                    <RechartsTooltip
                      formatter={(val: unknown, name: unknown) => [
                        formatRub(Number(val) || 0),
                        name === 'cumulativePlannedRub' ? 'План (накоп.)' : 'Факт (накоп.)',
                      ]}
                      contentStyle={{
                        borderRadius: '8px',
                        borderColor: '#E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativePlannedRub"
                      stroke="#0F172A"
                      strokeWidth={2}
                      fill="#0F172A"
                      fillOpacity={0.08}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativeActualRub"
                      stroke="#C2410C"
                      strokeWidth={2}
                      fill="#C2410C"
                      fillOpacity={0.18}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Step-by-Step Construction Roadmap */}
          <div
            data-testid="house-roadmap"
            className="bg-white border border-slate-200 rounded-lg overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Пошаговая инструкция постройки дома
                </h3>
                <p className="text-xs text-slate-500">
                  Отмечайте выполненные этапы — прогресс сохраняется автоматически
                </p>
              </div>
              <div className="text-xs font-mono tabular-nums font-semibold text-slate-800">
                Готовность: {completedCount}/{activeSteps.length} ({progressPercent}%)
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {activeSteps.map((step) => {
                const key = `${stepScopeKey}:${step.stepNumber}`;
                const isDone = Boolean(completedStepMap[key]);
                const actualCost = actualStepCosts[key] ?? 0;
                return (
                  <div
                    key={key}
                    className={`p-4 space-y-2.5 transition-colors ${isDone ? 'bg-slate-50/70' : ''}`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => onToggleStepDone(key)}
                        className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                      >
                        {isDone ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                        )}
                        <div>
                          <div className="text-[11px] font-medium text-slate-500 font-mono tabular-nums">
                            Шаг {step.stepNumber} · {step.phase} · {step.duration}
                          </div>
                          <div
                            className={`text-sm font-bold mt-0.5 ${
                              isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                            }`}
                          >
                            {step.title}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 pl-6.5 sm:pl-0 shrink-0">
                        {step.approxCostRub > 0 && (
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#C2410C] whitespace-nowrap">
                            ~{formatRub(step.approxCostRub)}
                          </span>
                        )}
                        <label htmlFor={`actual-cost-${step.stepNumber}`} className="sr-only">
                          Фактический расход на шаге {step.stepNumber}, ₽
                        </label>
                        <input
                          id={`actual-cost-${step.stepNumber}`}
                          type="number"
                          min={0}
                          step={10000}
                          value={actualCost > 0 ? actualCost : ''}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            onChangeActualStepCost(key, Number.isFinite(val) ? val : 0);
                          }}
                          placeholder="Факт ₽"
                          className="w-28 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30"
                        />
                      </div>
                    </div>

                    {step.description && (
                      <p className="text-xs text-slate-700 leading-relaxed pl-6.5">
                        {step.description}
                      </p>
                    )}

                    {step.criticalNorm && (
                      <div className="ml-6.5 rounded-md bg-slate-50 border border-slate-200 px-3 py-1.5 text-[11px] text-slate-700">
                        <span className="font-semibold text-slate-900">Норматив / допуск:</span>{' '}
                        {step.criticalNorm}
                      </div>
                    )}

                    {step.checklist.length > 0 && (
                      <ul className="pl-10 space-y-1 text-xs text-slate-600 list-disc">
                        {step.checklist.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Enlarged Material Breakdown */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Укрупнённая потребность в материалах
              </h3>
              <button
                type="button"
                onClick={handlePushMaterialsToEstimate}
                className="text-xs font-semibold text-[#C2410C] hover:underline whitespace-nowrap"
              >
                + В общую смету
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {activeMaterials.map((item, idx) => (
                <div
                  key={idx}
                  className="px-4 py-2.5 flex items-baseline justify-between gap-4 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-900">{item.name}</div>
                    {'note' in item && typeof item.note === 'string' && item.note && (
                      <div className="text-[11px] text-slate-500 mt-0.5">{item.note}</div>
                    )}
                  </div>
                  <div className="text-right font-mono tabular-nums whitespace-nowrap shrink-0">
                    <span className="font-semibold text-slate-900">
                      {item.quantity} {item.unit}
                    </span>
                    {item.approxCostRub > 0 && (
                      <span className="text-slate-500 ml-2">· ~{formatRub(item.approxCostRub)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
