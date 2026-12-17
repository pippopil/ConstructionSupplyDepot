import type { ConstructionGuide } from '../data/guidesData';
import type { ConstructionSite, SavedEstimateBlock } from '../types/estimate';
import type { FieldNote } from '../types/notes';
import type { AnalyzedHouseProject, HouseProjectParams } from './houseProjectPricing';
import { sanitizeNotesList } from './notesStorage';

export interface WorkspaceBackupHouseState {
  params: HouseProjectParams;
  analysis: AnalyzedHouseProject | null;
  completedStepMap: Record<string, boolean>;
  actualStepCosts?: Record<string, number>;
}

export interface WorkspaceBackupData {
  version: 1;
  exportedAt: string;
  estimateItems: SavedEstimateBlock[];
  sites: ConstructionSite[];
  savedGuides: ConstructionGuide[];
  completedSteps: Record<string, boolean>;
  houseState: WorkspaceBackupHouseState;
  notes?: FieldNote[];
}

const VALID_STAGES = new Set([
  'Планирование',
  'Фундамент',
  'Коробка и кровля',
  'Отделка',
  'Завершён',
]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function sanitizeEstimateBlock(raw: unknown): SavedEstimateBlock | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.title !== 'string') return null;
  const rawLines = Array.isArray(raw.lines) ? raw.lines : [];
  const lines = rawLines
    .filter((l): l is Record<string, unknown> => isPlainObject(l))
    .map((l) => {
      const qty = typeof l.quantity === 'number' && Number.isFinite(l.quantity) && l.quantity >= 0 ? l.quantity : 0;
      const usedQty =
        typeof l.usedQuantity === 'number' && Number.isFinite(l.usedQuantity) && l.usedQuantity >= 0
          ? l.usedQuantity
          : undefined;
      return {
        name: typeof l.name === 'string' ? l.name.slice(0, 240) : 'Материал',
        quantity: qty,
        unit: typeof l.unit === 'string' ? l.unit.slice(0, 40) : 'шт.',
        note: typeof l.note === 'string' ? l.note.slice(0, 240) : undefined,
        ...(usedQty !== undefined ? { usedQuantity: usedQty } : {}),
      };
    });

  return {
    id: raw.id.slice(0, 80),
    title: raw.title.slice(0, 200),
    objectTypeLabel: typeof raw.objectTypeLabel === 'string' ? raw.objectTypeLabel.slice(0, 80) : 'Расчёт',
    dimensionsSummary: typeof raw.dimensionsSummary === 'string' ? raw.dimensionsSummary.slice(0, 160) : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    lines,
  };
}

export function buildWorkspaceBackupJson(data: Omit<WorkspaceBackupData, 'version' | 'exportedAt'>): string {
  const payload: WorkspaceBackupData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    estimateItems: data.estimateItems,
    sites: data.sites,
    savedGuides: data.savedGuides,
    completedSteps: data.completedSteps,
    houseState: data.houseState,
    ...(Array.isArray(data.notes) ? { notes: data.notes } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackupJson(
  rawText: string,
  fallbackHouseParams: HouseProjectParams
): { ok: true; data: WorkspaceBackupData } | { ok: false; error: string } {
  if (!rawText || rawText.length > 5_000_000) {
    return { ok: false, error: 'Файл резервной копии пуст или превышает допустимый размер 5 МБ.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Некорректный JSON-файл резервной копии.' };
  }

  if (!isPlainObject(parsed) || parsed.version !== 1) {
    return { ok: false, error: 'Неподдерживаемый формат файла. Выберите файл экспорта из «СтройБазы».' };
  }

  const estimateItems = (Array.isArray(parsed.estimateItems) ? parsed.estimateItems : [])
    .map(sanitizeEstimateBlock)
    .filter((b): b is SavedEstimateBlock => b !== null)
    .slice(0, 200);

  const sites: ConstructionSite[] = (Array.isArray(parsed.sites) ? parsed.sites : [])
    .filter((s): s is Record<string, unknown> => isPlainObject(s) && typeof s.id === 'string' && typeof s.name === 'string')
    .slice(0, 100)
    .map((s) => ({
      id: String(s.id).slice(0, 80),
      name: String(s.name).slice(0, 200),
      address: typeof s.address === 'string' ? s.address.slice(0, 300) : '',
      coordinates: typeof s.coordinates === 'string' ? s.coordinates.slice(0, 80) : undefined,
      stage: VALID_STAGES.has(String(s.stage)) ? (String(s.stage) as ConstructionSite['stage']) : 'Планирование',
      notes: typeof s.notes === 'string' ? s.notes.slice(0, 4000) : '',
      estimates: (Array.isArray(s.estimates) ? s.estimates : [])
        .map(sanitizeEstimateBlock)
        .filter((b): b is SavedEstimateBlock => b !== null)
        .slice(0, 100),
      updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : new Date().toISOString(),
    }));

  const savedGuides: ConstructionGuide[] = (Array.isArray(parsed.savedGuides) ? parsed.savedGuides : [])
    .filter(
      (g): g is ConstructionGuide =>
        isPlainObject(g) &&
        typeof g.id === 'string' &&
        typeof g.title === 'string' &&
        Array.isArray(g.steps)
    )
    .slice(0, 100);

  const completedSteps: Record<string, boolean> = {};
  if (isPlainObject(parsed.completedSteps)) {
    for (const [k, v] of Object.entries(parsed.completedSteps)) {
      if (typeof v === 'boolean') {
        completedSteps[k.slice(0, 120)] = v;
      }
    }
  }

  const rawHouse = isPlainObject(parsed.houseState) ? parsed.houseState : {};
  const completedStepMap: Record<string, boolean> = {};
  if (isPlainObject(rawHouse.completedStepMap)) {
    for (const [k, v] of Object.entries(rawHouse.completedStepMap)) {
      if (typeof v === 'boolean') {
        completedStepMap[k.slice(0, 120)] = v;
      }
    }
  }

  const actualStepCosts: Record<string, number> = {};
  if (isPlainObject(rawHouse.actualStepCosts)) {
    for (const [k, v] of Object.entries(rawHouse.actualStepCosts)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        actualStepCosts[k.slice(0, 120)] = Math.round(v);
      }
    }
  }

  const rawParams = isPlainObject(rawHouse.params) ? rawHouse.params : {};
  const params: HouseProjectParams = {
    ...fallbackHouseParams,
    ...(typeof rawParams.projectName === 'string' ? { projectName: rawParams.projectName.slice(0, 200) } : {}),
    ...(typeof rawParams.areaM2 === 'number' && Number.isFinite(rawParams.areaM2)
      ? { areaM2: Math.min(800, Math.max(25, Math.round(rawParams.areaM2))) }
      : {}),
  };

  const notes = Array.isArray(parsed.notes) ? sanitizeNotesList(parsed.notes) : undefined;

  return {
    ok: true,
    data: {
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      estimateItems,
      sites,
      savedGuides,
      completedSteps,
      houseState: {
        params,
        analysis: isPlainObject(rawHouse.analysis)
          ? (rawHouse.analysis as unknown as AnalyzedHouseProject)
          : null,
        completedStepMap,
        actualStepCosts,
      },
      ...(notes !== undefined ? { notes } : {}),
    },
  };
}
