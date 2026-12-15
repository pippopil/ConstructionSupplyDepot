import type { HouseFloors } from './houseProjectPricing';

export type FootprintShapeType = 'rectangle' | 'l_shape' | 'u_shape' | 't_shape' | 'complex';

export interface FootprintZone {
  id: string;
  label: string;
  lengthM: number;
  widthM: number;
  operation: 'add' | 'subtract';
  /** Optional plan-grid origin (meters) for exact overlap/cutout union & perimeter calculation */
  xM?: number;
  yM?: number;
  /** Number of heated levels for this zone (e.g. 2 for main house, 1 for attached garage) */
  floorsCount?: number;
}

export interface FootprintAnalysis {
  shapeType: FootprintShapeType;
  zones: FootprintZone[];
  grossBoundingM2?: number;
  netFootprintM2: number;
  approxPerimeterM: number;
  totalFloorsAreaM2: number;
  roomsAreaSumM2?: number;
  calculationNote: string;
}

export const SHAPE_TYPE_LABELS: Record<FootprintShapeType, string> = {
  rectangle: 'Прямоугольник',
  l_shape: 'Г-образная (L-форма)',
  u_shape: 'П-образная (U-форма)',
  t_shape: 'Т-образная (T-форма)',
  complex: 'Сложный контур (многосекционный)',
};

export function getDefaultFloorMultiplier(floors: HouseFloors): number {
  if (floors === '2') return 1.9;
  if (floors === '1.5') return 1.62;
  return 1.0;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Exact 2D rectilinear union/difference over coordinate-compressed grid cells.
 * Prevents double-counting overlapping wings and gives true outer perimeter.
 */
function computePlanarGridUnion(
  positionedZones: Array<FootprintZone & { xM: number; yM: number }>
): { netFootprintM2: number; perimeterM: number; boundingM2: number } {
  const xsSet = new Set<number>();
  const ysSet = new Set<number>();

  for (const z of positionedZones) {
    if (z.lengthM <= 0 || z.widthM <= 0) continue;
    xsSet.add(round2(z.xM));
    xsSet.add(round2(z.xM + z.lengthM));
    ysSet.add(round2(z.yM));
    ysSet.add(round2(z.yM + z.widthM));
  }

  const xs = Array.from(xsSet).sort((a, b) => a - b);
  const ys = Array.from(ysSet).sort((a, b) => a - b);
  if (xs.length < 2 || ys.length < 2) {
    return { netFootprintM2: 0, perimeterM: 0, boundingM2: 0 };
  }

  const cols = xs.length - 1;
  const rows = ys.length - 1;
  const grid: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));

  for (let r = 0; r < rows; r++) {
    const cy = (ys[r] + ys[r + 1]) / 2;
    for (let c = 0; c < cols; c++) {
      const cx = (xs[c] + xs[c + 1]) / 2;
      let inside = false;
      for (const z of positionedZones) {
        if (z.lengthM <= 0 || z.widthM <= 0) continue;
        const inZone = cx >= z.xM && cx <= z.xM + z.lengthM && cy >= z.yM && cy <= z.yM + z.widthM;
        if (inZone) {
          inside = z.operation === 'add';
        }
      }
      grid[r][c] = inside;
    }
  }

  let netFootprintM2 = 0;
  let perimeterM = 0;
  let minFilledX = Infinity;
  let maxFilledX = -Infinity;
  let minFilledY = Infinity;
  let maxFilledY = -Infinity;

  for (let r = 0; r < rows; r++) {
    const cellH = ys[r + 1] - ys[r];
    for (let c = 0; c < cols; c++) {
      if (!grid[r][c]) continue;
      const cellW = xs[c + 1] - xs[c];
      netFootprintM2 += cellW * cellH;

      minFilledX = Math.min(minFilledX, xs[c]);
      maxFilledX = Math.max(maxFilledX, xs[c + 1]);
      minFilledY = Math.min(minFilledY, ys[r]);
      maxFilledY = Math.max(maxFilledY, ys[r + 1]);

      if (r === 0 || !grid[r - 1][c]) perimeterM += cellW;
      if (r === rows - 1 || !grid[r + 1][c]) perimeterM += cellW;
      if (c === 0 || !grid[r][c - 1]) perimeterM += cellH;
      if (c === cols - 1 || !grid[r][c + 1]) perimeterM += cellH;
    }
  }

  const boundingM2 =
    Number.isFinite(minFilledX) && Number.isFinite(maxFilledX)
      ? (maxFilledX - minFilledX) * (maxFilledY - minFilledY)
      : 0;

  return {
    netFootprintM2: round1(netFootprintM2),
    perimeterM: round1(perimeterM),
    boundingM2: round1(boundingM2),
  };
}

/**
 * Computes net footprint area, total multi-floor area, and exterior perimeter
 * for both algebraic zone decompositions and 2D positioned blocks.
 */
export function computeCompositeFootprint(
  zones: readonly FootprintZone[],
  floors: HouseFloors = '1'
): {
  addedM2: number;
  subtractedM2: number;
  netFootprintM2: number;
  totalFloorsAreaM2: number;
  approxPerimeterM: number;
  grossBoundingM2: number;
} {
  const validZones = zones.filter(
    (z) => Number.isFinite(z.lengthM) && Number.isFinite(z.widthM) && z.lengthM > 0 && z.widthM > 0
  );
  if (validZones.length === 0) {
    return {
      addedM2: 0,
      subtractedM2: 0,
      netFootprintM2: 0,
      totalFloorsAreaM2: 0,
      approxPerimeterM: 0,
      grossBoundingM2: 0,
    };
  }

  const defaultMult = getDefaultFloorMultiplier(floors);
  const allPositioned = validZones.every(
    (z) => typeof z.xM === 'number' && Number.isFinite(z.xM) && typeof z.yM === 'number' && Number.isFinite(z.yM)
  );

  let addedM2 = 0;
  let subtractedM2 = 0;
  let totalFloorsRaw = 0;
  let hasCustomFloorZone = false;

  for (const z of validZones) {
    const zoneArea = z.lengthM * z.widthM;
    const mult =
      typeof z.floorsCount === 'number' && Number.isFinite(z.floorsCount) && z.floorsCount > 0
        ? z.floorsCount
        : defaultMult;
    if (typeof z.floorsCount === 'number' && Number.isFinite(z.floorsCount) && z.floorsCount > 0) {
      hasCustomFloorZone = true;
    }

    if (z.operation === 'add') {
      addedM2 += zoneArea;
      totalFloorsRaw += zoneArea * mult;
    } else {
      subtractedM2 += zoneArea;
      totalFloorsRaw -= zoneArea * mult;
    }
  }

  if (allPositioned) {
    const positioned = validZones as Array<FootprintZone & { xM: number; yM: number }>;
    const union = computePlanarGridUnion(positioned);
    // If zones have different per-zone floors (e.g. 2-story core + 1-story wing), scale accurately
    let totalFloorsAreaM2 = round1(union.netFootprintM2 * defaultMult);
    if (hasCustomFloorZone) {
      const algNet = Math.max(1, addedM2 - subtractedM2);
      const ratio = union.netFootprintM2 / algNet;
      totalFloorsAreaM2 = Math.max(0, Math.round(totalFloorsRaw * Math.min(1.05, ratio)));
    } else {
      totalFloorsAreaM2 = Math.round(union.netFootprintM2 * defaultMult);
    }

    return {
      addedM2: round1(addedM2),
      subtractedM2: round1(subtractedM2),
      netFootprintM2: union.netFootprintM2,
      totalFloorsAreaM2,
      approxPerimeterM: union.perimeterM,
      grossBoundingM2: union.boundingM2,
    };
  }

  const netFootprintM2 = round1(Math.max(0, addedM2 - subtractedM2));
  const totalFloorsAreaM2 = Math.max(
    0,
    Math.round(hasCustomFloorZone ? totalFloorsRaw : netFootprintM2 * defaultMult)
  );

  // Estimate perimeter for non-positioned decomposed zones:
  // A single rectangle has 2*(L+W); L/U shapes have roughly ~1.18x the square perimeter of the same area
  let approxPerimeterM = 0;
  if (validZones.length === 1) {
    approxPerimeterM = round1(2 * (validZones[0].lengthM + validZones[0].widthM));
  } else {
    const complexityFactor = subtractedM2 > 0 || validZones.length >= 3 ? 1.24 : 1.16;
    approxPerimeterM = round1(4 * Math.sqrt(Math.max(1, netFootprintM2)) * complexityFactor);
  }

  return {
    addedM2: round1(addedM2),
    subtractedM2: round1(subtractedM2),
    netFootprintM2,
    totalFloorsAreaM2,
    approxPerimeterM,
    grossBoundingM2: round1(addedM2),
  };
}

export function createShapePresetZones(shape: FootprintShapeType): FootprintZone[] {
  if (shape === 'l_shape') {
    return [
      { id: 'main', label: 'Основной корпус', lengthM: 10, widthM: 6, operation: 'add', xM: 0, yM: 0 },
      { id: 'wing', label: 'Боковое крыло', lengthM: 4, widthM: 5, operation: 'add', xM: 6, yM: 6 },
    ];
  }
  if (shape === 'u_shape') {
    return [
      { id: 'center', label: 'Центральный корпус', lengthM: 12, widthM: 6, operation: 'add', xM: 0, yM: 0 },
      { id: 'left_wing', label: 'Левое крыло', lengthM: 4, widthM: 5, operation: 'add', xM: 0, yM: 6 },
      { id: 'right_wing', label: 'Правое крыло', lengthM: 4, widthM: 5, operation: 'add', xM: 8, yM: 6 },
    ];
  }
  if (shape === 't_shape') {
    return [
      { id: 'front', label: 'Фасадный корпус', lengthM: 12, widthM: 6, operation: 'add', xM: 0, yM: 0 },
      { id: 'stem', label: 'Выступ в глубину', lengthM: 5, widthM: 5, operation: 'add', xM: 3.5, yM: 6 },
    ];
  }
  if (shape === 'complex') {
    return [
      { id: 'outer', label: 'Общий контур 12×10', lengthM: 12, widthM: 10, operation: 'add', xM: 0, yM: 0 },
      { id: 'cutout', label: 'Вырез под террасу / нишу', lengthM: 4, widthM: 3, operation: 'subtract', xM: 8, yM: 7 },
    ];
  }
  return [{ id: 'rect', label: 'Основной прямоугольник', lengthM: 10, widthM: 12, operation: 'add', xM: 0, yM: 0 }];
}

/**
 * Parses composite rectangular expressions from a text project brief, e.g.:
 * - "Г-образный дом 10×8 + 4×5"
 * - "12×10 м с вырезом террасы 4×3 м"
 * - "два блока 8×6 и 5×4"
 */
export function parseCompositeDimensionsFromText(
  sourceText: string
): { zones: FootprintZone[]; netFootprintM2: number; shapeType: FootprintShapeType } | null {
  const dimPattern = /(\d{1,2}(?:[.,]\d)?)\s*[×xх*]\s*(\d{1,2}(?:[.,]\d)?)/gi;
  const matches: Array<{ lengthM: number; widthM: number; index: number; raw: string }> = [];

  let match: RegExpExecArray | null;
  while ((match = dimPattern.exec(sourceText)) !== null) {
    const a = parseFloat(match[1].replace(',', '.'));
    const b = parseFloat(match[2].replace(',', '.'));
    // Ignore tiny cross-sections like wall thickness "400x250" or lumber "50x200"
    if (a >= 2 && a <= 45 && b >= 2 && b <= 45) {
      matches.push({ lengthM: a, widthM: b, index: match.index, raw: match[0] });
    }
  }

  if (matches.length === 0) return null;

  const zones: FootprintZone[] = matches.map((m, idx) => {
    const contextBefore = sourceText
      .slice(Math.max(0, m.index - 36), m.index)
      .toLowerCase();
    const isSubtract =
      idx > 0 &&
      /(?:вырез|минус|-\s*$|без\s+|вычест|открыт\S*\s+террас|крыльц|ниша|внутренн\S*\s+двор)/i.test(
        contextBefore
      );
    return {
      id: `txt-${idx + 1}`,
      label: isSubtract ? `Вырез ${idx}` : idx === 0 ? 'Основной контур' : `Крыло / блок ${idx + 1}`,
      lengthM: m.lengthM,
      widthM: m.widthM,
      operation: isSubtract ? 'subtract' : 'add',
    };
  });

  const lower = sourceText.toLowerCase();
  let shapeType: FootprintShapeType = zones.length === 1 ? 'rectangle' : 'complex';
  if (/г-образ|l-образ/i.test(lower)) shapeType = 'l_shape';
  else if (/п-образ|u-образ/i.test(lower)) shapeType = 'u_shape';
  else if (/т-образ|t-образ/i.test(lower)) shapeType = 't_shape';
  else if (zones.length === 2) shapeType = 'l_shape';
  else if (zones.length === 3 && zones.every((z) => z.operation === 'add')) shapeType = 'u_shape';

  const calc = computeCompositeFootprint(zones, '1');
  if (calc.netFootprintM2 < 12) return null;

  return {
    zones,
    netFootprintM2: calc.netFootprintM2,
    shapeType,
  };
}

const OUTDOOR_ROOM_PATTERN = /(террас|крыльц|балкон|лоджи|веранд|навес|отмост)/i;

/**
 * Reconciles AI-extracted house area against geometric zones and extracted room list.
 * Specifically catches bounding-box overestimation on L/U/T/stepped floor plans.
 */
export function reconcileAnalyzedAreaM2(input: {
  rawAreaM2?: number;
  floors?: HouseFloors;
  rooms?: Array<{ name: string; areaM2: number }>;
  footprintAnalysis?: {
    shapeType?: string;
    zones?: Array<{
      label?: string;
      lengthM?: number;
      widthM?: number;
      operation?: string;
      floorsCount?: number;
    }>;
    grossBoundingM2?: number;
    calculationNote?: string;
  };
}): {
  areaM2: number | undefined;
  footprintAnalysis: FootprintAnalysis | undefined;
} {
  const floors: HouseFloors = input.floors ?? '1';
  const validShapeTypes = new Set<FootprintShapeType>([
    'rectangle',
    'l_shape',
    'u_shape',
    't_shape',
    'complex',
  ]);

  const rawShape = input.footprintAnalysis?.shapeType;
  const shapeType: FootprintShapeType =
    rawShape && validShapeTypes.has(rawShape as FootprintShapeType)
      ? (rawShape as FootprintShapeType)
      : 'rectangle';

  const rawZones = Array.isArray(input.footprintAnalysis?.zones)
    ? input.footprintAnalysis!.zones
        .filter(
          (z) =>
            typeof z?.lengthM === 'number' &&
            Number.isFinite(z.lengthM) &&
            z.lengthM >= 1 &&
            z.lengthM <= 60 &&
            typeof z?.widthM === 'number' &&
            Number.isFinite(z.widthM) &&
            z.widthM >= 1 &&
            z.widthM <= 60
        )
        .map((z, idx) => ({
          id: `ai-${idx + 1}`,
          label:
            typeof z.label === 'string' && z.label.trim()
              ? z.label.trim()
              : z.operation === 'subtract'
                ? `Вырез ${idx + 1}`
                : `Участок ${idx + 1}`,
          lengthM: round1(z.lengthM!),
          widthM: round1(z.widthM!),
          operation: (z.operation === 'subtract' ? 'subtract' : 'add') as 'add' | 'subtract',
          floorsCount:
            typeof z.floorsCount === 'number' && Number.isFinite(z.floorsCount) && z.floorsCount > 0
              ? z.floorsCount
              : undefined,
        }))
    : [];

  const rooms = Array.isArray(input.rooms) ? input.rooms : [];
  let indoorRoomsSum = 0;
  let validIndoorCount = 0;
  for (const r of rooms) {
    if (typeof r.areaM2 === 'number' && Number.isFinite(r.areaM2) && r.areaM2 > 0) {
      if (!OUTDOOR_ROOM_PATTERN.test(r.name)) {
        indoorRoomsSum += r.areaM2;
        validIndoorCount += 1;
      }
    }
  }
  indoorRoomsSum = round1(indoorRoomsSum);

  const rawAreaValid =
    typeof input.rawAreaM2 === 'number' && Number.isFinite(input.rawAreaM2) && input.rawAreaM2 >= 20
      ? Math.max(25, Math.min(800, Math.round(input.rawAreaM2)))
      : undefined;

  if (rawZones.length > 0) {
    const geom = computeCompositeFootprint(rawZones, floors);
    const grossBounding =
      typeof input.footprintAnalysis?.grossBoundingM2 === 'number' &&
      Number.isFinite(input.footprintAnalysis.grossBoundingM2) &&
      input.footprintAnalysis.grossBoundingM2 > 0
        ? round1(input.footprintAnalysis.grossBoundingM2)
        : geom.grossBoundingM2;

    const isComposite = shapeType !== 'rectangle' || rawZones.length > 1 || geom.subtractedM2 > 0;
    let resolvedArea = rawAreaValid;

    if (geom.totalFloorsAreaM2 >= 25 && geom.totalFloorsAreaM2 <= 800) {
      if (resolvedArea === undefined) {
        resolvedArea = geom.totalFloorsAreaM2;
      } else if (isComposite) {
        const expectedBoundingFloorsArea = Math.round(grossBounding * getDefaultFloorMultiplier(floors));
        const looksLikeBoundingBox =
          geom.subtractedM2 > 2 &&
          Math.abs(resolvedArea - expectedBoundingFloorsArea) <= Math.max(6, expectedBoundingFloorsArea * 0.08) &&
          geom.totalFloorsAreaM2 < expectedBoundingFloorsArea * 0.94;

        const diffRatio = Math.abs(resolvedArea - geom.totalFloorsAreaM2) / Math.max(1, geom.totalFloorsAreaM2);
        const roomsSupportZones =
          validIndoorCount >= 3 &&
          Math.abs(indoorRoomsSum - geom.totalFloorsAreaM2) < Math.abs(indoorRoomsSum - resolvedArea);

        if (looksLikeBoundingBox || diffRatio > 0.14 || roomsSupportZones) {
          resolvedArea = geom.totalFloorsAreaM2;
        }
      }
    }

    const zonesFormula = rawZones
      .map((z) => `${z.operation === 'subtract' ? '−' : '+'}${z.lengthM}×${z.widthM} м`)
      .join(' ');
    const defaultNote = isComposite
      ? `Составная схема (${SHAPE_TYPE_LABELS[shapeType]}): ${zonesFormula} → пятно ${geom.netFootprintM2} м², периметр ~${geom.approxPerimeterM} м.`
      : `Прямоугольный контур: ${rawZones[0].lengthM}×${rawZones[0].widthM} м = ${geom.netFootprintM2} м².`;

    return {
      areaM2: resolvedArea,
      footprintAnalysis: {
        shapeType,
        zones: rawZones,
        grossBoundingM2: grossBounding > geom.netFootprintM2 ? grossBounding : undefined,
        netFootprintM2: geom.netFootprintM2,
        approxPerimeterM: geom.approxPerimeterM,
        totalFloorsAreaM2: geom.totalFloorsAreaM2,
        roomsAreaSumM2: indoorRoomsSum > 0 ? indoorRoomsSum : undefined,
        calculationNote:
          typeof input.footprintAnalysis?.calculationNote === 'string' &&
          input.footprintAnalysis.calculationNote.trim()
            ? input.footprintAnalysis.calculationNote.trim()
            : defaultNote,
      },
    };
  }

  // Fallback check when no geometric zones were returned, but many room areas ARE present:
  // Catch cases where bounding-box area exceeds room sum by >35% on single-story non-rectangular plans
  if (validIndoorCount >= 4 && indoorRoomsSum >= 25) {
    const estimatedTotalFromRooms = Math.round(indoorRoomsSum * 1.06);
    if (
      rawAreaValid === undefined ||
      (floors === '1' && rawAreaValid > indoorRoomsSum * 1.38 && estimatedTotalFromRooms <= 800)
    ) {
      return {
        areaM2: Math.max(25, Math.min(800, estimatedTotalFromRooms)),
        footprintAnalysis: {
          shapeType,
          zones: [],
          netFootprintM2: Math.round(indoorRoomsSum * 1.08),
          approxPerimeterM: round1(4 * Math.sqrt(Math.max(1, indoorRoomsSum * 1.08)) * 1.15),
          totalFloorsAreaM2: Math.max(25, Math.min(800, estimatedTotalFromRooms)),
          roomsAreaSumM2: indoorRoomsSum,
          calculationNote: `Уточнено по сумме площадей ${validIndoorCount} помещений (${indoorRoomsSum} м² + перегородки).`,
        },
      };
    }
  }

  return {
    areaM2: rawAreaValid,
    footprintAnalysis:
      indoorRoomsSum > 0
        ? {
            shapeType,
            zones: [],
            netFootprintM2:
              rawAreaValid !== undefined
                ? Math.round(rawAreaValid / getDefaultFloorMultiplier(floors))
                : Math.round(indoorRoomsSum),
            approxPerimeterM: 0,
            totalFloorsAreaM2: rawAreaValid ?? Math.round(indoorRoomsSum),
            roomsAreaSumM2: indoorRoomsSum,
            calculationNote: `Сумма внутренних помещений: ${indoorRoomsSum} м².`,
          }
        : undefined,
  };
}
