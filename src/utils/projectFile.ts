import {
  buildBaselineHouseRoadmap,
  calculateHouseCostEstimate,
  FOUNDATION_LABELS,
  ROOF_LABELS,
  WALL_MATERIAL_LABELS,
  type AnalyzedHouseProject,
  type HouseFinishLevel,
  type HouseFloors,
  type HouseFoundationType,
  type HouseProjectParams,
  type HouseRoofType,
  type HouseWallMaterial,
} from './houseProjectPricing';
import {
  computeCompositeFootprint,
  parseCompositeDimensionsFromText,
  reconcileAnalyzedAreaM2,
} from './houseGeometry';

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jpe': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
};

const SUPPORTED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
]);

export function inferProjectFileMimeType(fileName: string, rawMimeType?: string): string | null {
  const normalizedRaw = (rawMimeType ?? '').toLowerCase().split(';')[0].trim();

  if (normalizedRaw === 'image/jpg' || normalizedRaw === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (SUPPORTED_MIMES.has(normalizedRaw)) {
    return normalizedRaw;
  }

  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx !== -1 ? fileName.slice(dotIdx).toLowerCase() : '';
  if (ext && EXT_TO_MIME[ext]) {
    return EXT_TO_MIME[ext];
  }

  return null;
}

export function isBinaryProjectMime(mimeType: string): boolean {
  return (
    mimeType === 'image/jpeg' ||
    mimeType === 'image/png' ||
    mimeType === 'image/webp' ||
    mimeType === 'application/pdf'
  );
}

export function isTextProjectMime(mimeType: string): boolean {
  return (
    mimeType === 'text/plain' ||
    mimeType === 'text/markdown' ||
    mimeType === 'text/csv' ||
    mimeType === 'application/json'
  );
}

export function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export function parseHouseBriefLocally(
  rawText: string,
  fileName: string | undefined,
  currentParams: HouseProjectParams
): AnalyzedHouseProject {
  const sourceText = `${fileName ? `${fileName}\n` : ''}${rawText}`.trim();
  const lower = sourceText.toLowerCase();

  // Extract floors
  let floors: HouseFloors = currentParams.floors;
  if (/мансард|1[.,]5\s*эт|полутор/i.test(lower)) {
    floors = '1.5';
  } else if (/2[\s-]*этаж|двухэтаж|2\s*эт\b/i.test(lower)) {
    floors = '2';
  } else if (/1[\s-]*этаж|одноэтаж|1\s*эт\b/i.test(lower)) {
    floors = '1';
  }

  // Extract area (explicit total m2 OR composite multi-wing/cutout dimensions)
  let areaM2 = currentParams.areaM2;
  let explicitTotalAreaFound = false;
  const compositeDims = parseCompositeDimensionsFromText(sourceText);

  const explicitTotalMatch = sourceText.match(
    /(?:общ\S*\s+площад\S*|площад\S*\s+дома|итого|дом)\s*[:—-]?\s*(\d{2,3}(?:[.,]\d)?)\s*(?:м²|м2|кв\.?\s*м)/i
  );
  const genericAreaMatch = !explicitTotalMatch && !compositeDims
    ? sourceText.match(/(\d{2,3}(?:[.,]\d)?)\s*(?:м²|м2|кв\.?\s*м)/i)
    : null;
  const areaMatch = explicitTotalMatch || genericAreaMatch;

  if (areaMatch) {
    const parsed = Math.round(parseFloat(areaMatch[1].replace(',', '.')));
    if (parsed >= 25 && parsed <= 800) {
      areaM2 = parsed;
      explicitTotalAreaFound = true;
    }
  } else if (compositeDims) {
    const geom = computeCompositeFootprint(compositeDims.zones, floors);
    if (geom.totalFloorsAreaM2 >= 25 && geom.totalFloorsAreaM2 <= 800) {
      areaM2 = geom.totalFloorsAreaM2;
      explicitTotalAreaFound = true;
    }
  }

  // Extract wall material
  let wallMaterial: HouseWallMaterial = currentParams.wallMaterial;
  if (/газобетон|газоблок|пеноблок|ytong|bonolit/i.test(lower)) {
    wallMaterial = 'gasblock';
  } else if (/каркас/i.test(lower)) {
    wallMaterial = 'frame';
  } else if (/брус|бревн|оцилиндр/i.test(lower)) {
    wallMaterial = 'timber';
  } else if (/кирпич|керамоблок|поротерм|теплая керамика|тёплая керамика/i.test(lower)) {
    wallMaterial = 'brick';
  }

  // Extract foundation type
  let foundationType: HouseFoundationType = currentParams.foundationType;
  if (/плит|ушп|dow/i.test(lower)) {
    foundationType = 'slab';
  } else if (/лент|мзлф/i.test(lower)) {
    foundationType = 'strip';
  } else if (/свай|ростверк|винтов|тисэ/i.test(lower)) {
    foundationType = 'pile_grill';
  }

  // Extract roof type
  let roofType: HouseRoofType = currentParams.roofType;
  if (/фальц/i.test(lower)) {
    roofType = 'seam';
  } else if (/гибк|битум|мягк|шинглас|shinglas/i.test(lower)) {
    roofType = 'shingles';
  } else if (/металлочереп|профлист|профнастил/i.test(lower)) {
    roofType = 'metal_tile';
  }

  // Extract finish level
  let finishLevel: HouseFinishLevel = currentParams.finishLevel;
  if (/под\s*ключ|чистов/i.test(lower)) {
    finishLevel = 'turnkey';
  } else if (/предчистов|white\s*box|вайт\s*бокс/i.test(lower)) {
    finishLevel = 'whitebox';
  } else if (/коробк|теплый контур|тёплый контур/i.test(lower)) {
    finishLevel = 'box';
  }

  // Extract mentioned rooms with optional areas
  const roomKeywords = [
    { key: 'кухня-гостиная', regex: /кухн[яи]-гостин\S*(?:\s+(\d{1,3})\s*(?:м²|м2|кв\.?\s*м))?/i },
    { key: 'гостиная', regex: /гостин\S*(?:\s+(\d{1,3})\s*(?:м²|м2|кв\.?\s*м))?/i },
    { key: 'кухня', regex: /(?<!-)кухн\S*(?:\s+(\d{1,3})\s*(?:м²|м2|кв\.?\s*м))?/i },
    { key: 'спальня', regex: /(?:(\d+)\s+)?спал\S*(?:\s+(\d{1,3})\s*(?:м²|м2|кв\.?\s*м))?/i },
    { key: 'санузел', regex: /(?:(\d+)\s+)?сануз\S*(?:\s+(\d{1,3})\s*(?:м²|м2|кв\.?\s*м))?/i },
    { key: 'котельная', regex: /котельн\S*(?:\s+(\d{1,3})\s*(?:м²|м2|кв\.?\s*м))?/i },
    { key: 'терраса', regex: /террас\S*(?:\s+(\d{1,3})\s*(?:м²|м2|кв\.?\s*м))?/i },
  ];

  const rooms: Array<{ name: string; areaM2: number }> = [];
  for (const item of roomKeywords) {
    const m = sourceText.match(item.regex);
    if (!m) continue;
    const count = item.key === 'спальня' || item.key === 'санузел' ? Number(m[1] || 0) : 0;
    const areaVal = Number(m[2] || m[1] || 0);
    if (count > 1 && count <= 6 && !Number.isNaN(count)) {
      for (let i = 1; i <= count; i++) {
        rooms.push({ name: `${item.key[0].toUpperCase()}${item.key.slice(1)} ${i}`, areaM2: 0 });
      }
    } else {
      rooms.push({
        name: `${item.key[0].toUpperCase()}${item.key.slice(1)}`,
        areaM2: Number.isFinite(areaVal) && areaVal > 0 && areaVal < areaM2 ? areaVal : 0,
      });
    }
  }

  const reconciled = reconcileAnalyzedAreaM2({
    rawAreaM2: explicitTotalAreaFound ? areaM2 : undefined,
    floors,
    rooms,
    footprintAnalysis: compositeDims
      ? {
          shapeType: compositeDims.shapeType,
          zones: compositeDims.zones,
        }
      : undefined,
  });

  if (reconciled.areaM2 !== undefined) {
    areaM2 = reconciled.areaM2;
  }

  const nextParams: HouseProjectParams = {
    ...currentParams,
    areaM2,
    floors,
    wallMaterial,
    foundationType,
    roofType,
    finishLevel,
    shapeType: reconciled.footprintAnalysis?.shapeType,
    footprintZones:
      reconciled.footprintAnalysis && reconciled.footprintAnalysis.zones.length > 0
        ? reconciled.footprintAnalysis.zones
        : undefined,
  };

  const estimate = calculateHouseCostEstimate(nextParams);
  const steps = buildBaselineHouseRoadmap(nextParams, estimate);
  const titleBase =
    fileName && !/^(IMG_|PHOTO_|PXL_|Screenshot)/i.test(fileName)
      ? fileName.replace(/\.[^.]+$/, '')
      : `Дом ${areaM2} м² (${WALL_MATERIAL_LABELS[wallMaterial].split(' ')[0].toLowerCase()})`;

  return {
    projectTitle: titleBase,
    summary: `Локальный инженерный разбор: дом ${areaM2} м² (${floors === '1.5' ? '1 этаж + мансарда' : `${floors} эт.`}), стены — ${WALL_MATERIAL_LABELS[wallMaterial]}, фундамент — ${FOUNDATION_LABELS[foundationType]}, кровля — ${ROOF_LABELS[roofType]}.`,
    detectedParams: {
      projectName: titleBase,
      areaM2,
      floors,
      wallMaterial,
      foundationType,
      roofType,
      finishLevel,
      shapeType: nextParams.shapeType,
      footprintZones: nextParams.footprintZones,
    },
    footprintAnalysis: reconciled.footprintAnalysis,
    rooms: rooms.slice(0, 12),
    structuralNotes: [
      `Несущий контур: ${WALL_MATERIAL_LABELS[wallMaterial]}`,
      `Основание: ${FOUNDATION_LABELS[foundationType]}`,
      `Кровельная система: ${ROOF_LABELS[roofType]}`,
    ],
    steps,
    materialBreakdown: estimate.estimatedMaterials.map((m) => ({
      name: m.name,
      quantity: m.quantity,
      unit: m.unit,
      approxCostRub: m.approxCostRub,
    })),
    approxMaterialsPriceRub: estimate.materialsTotalRub,
    approxLaborPriceRub: estimate.laborTotalRub,
    approxTotalPriceRub: estimate.totalExpectedRub,
    risksAndTips: [
      'Расчёт сформирован на устройстве по тексту и параметрам без облачного ИИ-анализа изображений.',
      'Перед закупкой материалов сверьте объёмы по рабочим чертежам КЖ/КР и уточните геологию грунта на участке.',
    ],
    analyzedAt: new Date().toISOString(),
    sourceLabel: fileName ? `${fileName} (офлайн-расчёт)` : 'Текстовое описание (офлайн-расчёт)',
  };
}
