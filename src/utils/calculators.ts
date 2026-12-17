export interface EstimateLineItem {
  name: string;
  quantity: number;
  unit: string;
  note?: string;
  usedQuantity?: number;
}

export interface MasonryUnitSpec {
  id: string;
  label: string;
  category: 'brick' | 'block';
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  defaultJointMm: number;
  unitsPerPallet: number;
  /** Consumption of dry glue/mortar in kg per m3 of masonry */
  binderKgPerM3: number;
  binderName: string;
  bagWeightKg: number;
}

export const MASONRY_UNITS: MasonryUnitSpec[] = [
  {
    id: 'brick_1nf',
    label: 'Кирпич одинарный 1NF (250×120×65 мм)',
    category: 'brick',
    lengthMm: 250,
    widthMm: 120,
    heightMm: 65,
    defaultJointMm: 10,
    unitsPerPallet: 420,
    binderKgPerM3: 410,
    binderName: 'Кладочный раствор М150',
    bagWeightKg: 25,
  },
  {
    id: 'brick_14nf',
    label: 'Кирпич полуторный 1.4NF (250×120×88 мм)',
    category: 'brick',
    lengthMm: 250,
    widthMm: 120,
    heightMm: 88,
    defaultJointMm: 10,
    unitsPerPallet: 320,
    binderKgPerM3: 360,
    binderName: 'Кладочный раствор М150',
    bagWeightKg: 25,
  },
  {
    id: 'brick_21nf',
    label: 'Кирпич двойной 2.1NF (250×120×138 мм)',
    category: 'brick',
    lengthMm: 250,
    widthMm: 120,
    heightMm: 138,
    defaultJointMm: 10,
    unitsPerPallet: 240,
    binderKgPerM3: 290,
    binderName: 'Кладочный раствор М150',
    bagWeightKg: 25,
  },
  {
    id: 'gasblock_600_250_100',
    label: 'Газоблок перегородочный (600×100×250 мм)',
    category: 'block',
    lengthMm: 600,
    widthMm: 100,
    heightMm: 250,
    defaultJointMm: 2,
    unitsPerPallet: 120,
    binderKgPerM3: 25,
    binderName: 'Клей для газобетона',
    bagWeightKg: 25,
  },
  {
    id: 'gasblock_600_250_200',
    label: 'Газоблок стеновой (600×200×250 мм)',
    category: 'block',
    lengthMm: 600,
    widthMm: 200,
    heightMm: 250,
    defaultJointMm: 2,
    unitsPerPallet: 60,
    binderKgPerM3: 25,
    binderName: 'Клей для газобетона',
    bagWeightKg: 25,
  },
  {
    id: 'gasblock_600_250_300',
    label: 'Газоблок несущий (600×300×250 мм)',
    category: 'block',
    lengthMm: 600,
    widthMm: 300,
    heightMm: 250,
    defaultJointMm: 2,
    unitsPerPallet: 40,
    binderKgPerM3: 25,
    binderName: 'Клей для газобетона',
    bagWeightKg: 25,
  },
  {
    id: 'gasblock_600_250_400',
    label: 'Газоблок энергоэффективный (600×400×250 мм)',
    category: 'block',
    lengthMm: 600,
    widthMm: 400,
    heightMm: 250,
    defaultJointMm: 2,
    unitsPerPallet: 30,
    binderKgPerM3: 25,
    binderName: 'Клей для газобетона',
    bagWeightKg: 25,
  },
  {
    id: 'keramzit_390_190_188',
    label: 'Керамзитоблок / Шлакоблок (390×190×188 мм)',
    category: 'block',
    lengthMm: 390,
    widthMm: 190,
    heightMm: 188,
    defaultJointMm: 10,
    unitsPerPallet: 60,
    binderKgPerM3: 210,
    binderName: 'Кладочный раствор М150',
    bagWeightKg: 25,
  },
  {
    id: 'pgp_667_500_80',
    label: 'Плита пазогребневая ПГП (667×80×500 мм)',
    category: 'block',
    lengthMm: 667,
    widthMm: 80,
    heightMm: 500,
    defaultJointMm: 2,
    unitsPerPallet: 30,
    binderKgPerM3: 19,
    binderName: 'Гипсовый монтажный клей',
    bagWeightKg: 25,
  },
];

export type BrickThicknessMode = '0.5' | '1' | '1.5' | '2';

export interface MasonryInput {
  wallLengthM: number;
  wallHeightM: number;
  openingsAreaM2: number;
  unitId: string;
  brickThickness: BrickThicknessMode;
  jointMm: number;
  reservePercent: number;
}

export interface MasonryResult {
  grossAreaM2: number;
  netAreaM2: number;
  wallThicknessMm: number;
  wallVolumeM3: number;
  unitsExact: number;
  unitsWithReserve: number;
  palletsCount: number;
  binderKg: number;
  binderBags: number;
  binderName: string;
  reinforcementMeters: number;
  rowsCount: number;
  summaryLines: EstimateLineItem[];
}

export function calculateMasonry(input: MasonryInput): MasonryResult {
  const unit = MASONRY_UNITS.find((u) => u.id === input.unitId) ?? MASONRY_UNITS[0];
  const length = Math.max(0.1, input.wallLengthM);
  const height = Math.max(0.1, input.wallHeightM);
  const grossAreaM2 = round2(length * height);
  const openings = Math.max(0, Math.min(input.openingsAreaM2, grossAreaM2));
  const netAreaM2 = round2(Math.max(0, grossAreaM2 - openings));
  const jointMm = Math.max(0, input.jointMm);
  const reserve = Math.max(0, input.reservePercent);

  let wallThicknessMm = unit.widthMm;
  let unitsPerM2SingleLayer =
    1 / (((unit.lengthMm + jointMm) / 1000) * ((unit.heightMm + jointMm) / 1000));
  let layers = 1;

  if (unit.category === 'brick') {
    if (input.brickThickness === '0.5') {
      wallThicknessMm = 120;
      layers = 1;
    } else if (input.brickThickness === '1') {
      wallThicknessMm = 250;
      layers = 2;
    } else if (input.brickThickness === '1.5') {
      wallThicknessMm = 380;
      layers = 3;
    } else {
      wallThicknessMm = 510;
      layers = 4;
    }
  }

  const wallVolumeM3 = round2(netAreaM2 * (wallThicknessMm / 1000));
  const unitsExact = Math.ceil(netAreaM2 * unitsPerM2SingleLayer * layers);
  const unitsWithReserve = Math.ceil(unitsExact * (1 + reserve / 100));
  const palletsCount = Math.ceil(unitsWithReserve / unit.unitsPerPallet);

  const binderKg = Math.ceil(wallVolumeM3 * unit.binderKgPerM3 * (1 + reserve / 100));
  const binderBags = Math.ceil(binderKg / unit.bagWeightKg);

  const rowsCount = Math.ceil((height * 1000) / (unit.heightMm + jointMm));
  const reinforcedRows = unit.category === 'block' ? Math.floor(rowsCount / 3) : Math.floor(rowsCount / 4);
  const strandsPerRow = wallThicknessMm >= 200 ? 2 : 1;
  const reinforcementMeters = Math.ceil(reinforcedRows * length * strandsPerRow);

  const summaryLines: EstimateLineItem[] = [
    {
      name: unit.label,
      quantity: unitsWithReserve,
      unit: 'шт.',
      note: `${palletsCount} подд., запас ${reserve}%`,
    },
    {
      name: unit.binderName,
      quantity: binderBags,
      unit: `меш. (${unit.bagWeightKg} кг)`,
      note: `всего ${binderKg} кг`,
    },
    {
      name: unit.category === 'block' ? 'Арматура Ø8 мм (штроба)' : 'Кладочная сетка / арматура',
      quantity: reinforcementMeters,
      unit: 'пог. м',
      note: unit.category === 'block' ? 'армирование каждый 3-й ряд' : 'армирование каждый 4-й ряд',
    },
  ];

  return {
    grossAreaM2,
    netAreaM2,
    wallThicknessMm,
    wallVolumeM3,
    unitsExact,
    unitsWithReserve,
    palletsCount,
    binderKg,
    binderBags,
    binderName: unit.binderName,
    reinforcementMeters,
    rowsCount,
    summaryLines,
  };
}

export type ConcreteMode = 'slab' | 'strip_foundation' | 'screed';
export type ConcreteGrade = 'M150' | 'M200' | 'M250' | 'M300';

export interface ConcreteInput {
  mode: ConcreteMode;
  lengthM: number;
  widthM: number;
  thicknessCm: number;
  grade: ConcreteGrade;
  bagWeightKg: 25 | 40 | 50;
  reservePercent: number;
}

export interface ConcreteResult {
  areaM2: number;
  volumeM3: number;
  volumeWithReserveM3: number;
  cementKg: number;
  cementBags50kg: number;
  sandKg: number;
  sandM3: number;
  gravelKg: number;
  gravelM3: number;
  waterLiters: number;
  dryMixKg: number;
  dryMixBags: number;
  rebarMeters: number;
  damperTapeMeters: number;
  summaryLines: EstimateLineItem[];
}

const CONCRETE_RECIPES_PER_M3: Record<
  ConcreteGrade,
  { cementKg: number; sandKg: number; gravelKg: number; waterL: number }
> = {
  M150: { cementKg: 220, sandKg: 820, gravelKg: 1180, waterL: 175 },
  M200: { cementKg: 270, sandKg: 780, gravelKg: 1160, waterL: 180 },
  M250: { cementKg: 325, sandKg: 740, gravelKg: 1130, waterL: 185 },
  M300: { cementKg: 375, sandKg: 700, gravelKg: 1100, waterL: 190 },
};

export function calculateConcreteOrScreed(input: ConcreteInput): ConcreteResult {
  const length = Math.max(0.1, input.lengthM);
  const width = Math.max(0.1, input.widthM);
  const thicknessM = Math.max(0.01, input.thicknessCm / 100);
  const reserve = Math.max(0, input.reservePercent);

  const areaM2 = round2(length * width);
  const volumeM3 = round2(areaM2 * thicknessM);
  const volumeWithReserveM3 = round2(volumeM3 * (1 + reserve / 100));

  const recipe = CONCRETE_RECIPES_PER_M3[input.grade];
  const cementKg = Math.ceil(volumeWithReserveM3 * recipe.cementKg);
  const cementBags50kg = Math.ceil(cementKg / 50);
  const sandKg = Math.ceil(volumeWithReserveM3 * recipe.sandKg);
  const sandM3 = round2(sandKg / 1550);
  const gravelKg = Math.ceil(volumeWithReserveM3 * recipe.gravelKg);
  const gravelM3 = round2(gravelKg / 1450);
  const waterLiters = Math.ceil(volumeWithReserveM3 * recipe.waterL);

  // Dry mix ЦПС M150/M300 consumption ~1900 kg per 1 m3 of finished screed
  const dryMixKg = Math.ceil(volumeWithReserveM3 * 1900);
  const dryMixBags = Math.ceil(dryMixKg / input.bagWeightKg);

  let rebarMeters = 0;
  let damperTapeMeters = 0;

  if (input.mode === 'slab') {
    // 200x200mm mesh in 2 layers
    const barsAlongLength = Math.ceil(width / 0.2) + 1;
    const barsAlongWidth = Math.ceil(length / 0.2) + 1;
    rebarMeters = Math.ceil((barsAlongLength * length + barsAlongWidth * width) * 2 * 1.05);
  } else if (input.mode === 'strip_foundation') {
    // 4 longitudinal Ø12 bars along perimeter length + transverse frames every 0.4m
    const stirrupPerim = 2 * (Math.max(0.1, width - 0.08) + Math.max(0.1, thicknessM - 0.08));
    const stirrupsCount = Math.ceil(length / 0.4);
    rebarMeters = Math.ceil(length * 4 * 1.08 + stirrupsCount * stirrupPerim);
  } else {
    // Screed: perimeter damper tape + optional steel mesh 100x100
    damperTapeMeters = Math.ceil(2 * (length + width) * 1.05);
  }

  const summaryLines: EstimateLineItem[] =
    input.mode === 'screed'
      ? [
          {
            name: `Сухая смесь ЦПС ${input.grade} для стяжки`,
            quantity: dryMixBags,
            unit: `меш. (${input.bagWeightKg} кг)`,
            note: `объём ${volumeWithReserveM3} м³, вес ${dryMixKg} кг`,
          },
          {
            name: 'Демпферная лента по периметру',
            quantity: damperTapeMeters,
            unit: 'пог. м',
            note: 'компенсационный шов вдоль стен',
          },
        ]
      : [
          {
            name: `Бетон товарный ${input.grade} (или самомес)`,
            quantity: volumeWithReserveM3,
            unit: 'м³',
            note: `цемент ПЦ500: ${cementBags50kg} меш., песок: ${sandM3} м³, щебень: ${gravelM3} м³`,
          },
          {
            name: 'Арматура Ø12 мм (каркас)',
            quantity: rebarMeters,
            unit: 'пог. м',
            note: 'включая перехлёст 5–8%',
          },
        ];

  return {
    areaM2,
    volumeM3,
    volumeWithReserveM3,
    cementKg,
    cementBags50kg,
    sandKg,
    sandM3,
    gravelKg,
    gravelM3,
    waterLiters,
    dryMixKg,
    dryMixBags,
    rebarMeters,
    damperTapeMeters,
    summaryLines,
  };
}

export type DrywallMode = 'partition_single' | 'partition_double' | 'lining';

export interface DrywallInput {
  wallLengthM: number;
  wallHeightM: number;
  openingsAreaM2: number;
  mode: DrywallMode;
  sheetHeightM: 2.5 | 3.0;
  studSpacingMm: 400 | 600;
  reservePercent: number;
}

export interface DrywallResult {
  netAreaM2: number;
  layersTotal: number;
  gklSheets: number;
  pnProfileMeters: number;
  pnProfiles3m: number;
  psProfileMeters: number;
  psProfiles3m: number;
  insulationM2: number;
  insulationPacks: number;
  screwsGkl: number;
  screwsMetal: number;
  dowelNails: number;
  jointTapeMeters: number;
  puttyKg: number;
  summaryLines: EstimateLineItem[];
}

export function calculateDrywall(input: DrywallInput): DrywallResult {
  const length = Math.max(0.2, input.wallLengthM);
  const height = Math.max(0.5, input.wallHeightM);
  const grossArea = length * height;
  const openings = Math.max(0, Math.min(input.openingsAreaM2, grossArea));
  const netAreaM2 = round2(Math.max(0, grossArea - openings));
  const reserve = Math.max(0, input.reservePercent);

  const layersTotal =
    input.mode === 'partition_double' ? 4 : input.mode === 'partition_single' ? 2 : 1;

  const sheetArea = 1.2 * input.sheetHeightM;
  const gklSheets = Math.ceil((netAreaM2 * layersTotal * (1 + reserve / 100)) / sheetArea);

  const pnProfileMeters = round2(2 * (length + height));
  const pnProfiles3m = Math.ceil(pnProfileMeters / 3);

  const studSpacingM = input.studSpacingMm / 1000;
  const studsCount = Math.floor(length / studSpacingM) + 1;
  const psProfileMeters = round2(studsCount * height * (1 + reserve / 100));
  const psProfiles3m = Math.ceil(psProfileMeters / 3);

  const insulationM2 = input.mode === 'lining' ? 0 : round2(netAreaM2 * 1.05);
  const insulationPacks = input.mode === 'lining' ? 0 : Math.ceil(insulationM2 / 5.76);

  const screwsGkl = Math.ceil(netAreaM2 * layersTotal * 28);
  const screwsMetal = Math.ceil(studsCount * 4);
  const dowelNails = Math.ceil(pnProfileMeters / 0.5);

  const jointTapeMeters = Math.ceil(netAreaM2 * layersTotal * 1.15);
  const puttyKg = Math.ceil(netAreaM2 * layersTotal * 0.45);

  const summaryLines: EstimateLineItem[] = [
    {
      name: `Лист ГКЛ 1200×${Math.round(input.sheetHeightM * 1000)}×12.5 мм`,
      quantity: gklSheets,
      unit: 'лист.',
      note: `${layersTotal} сл., чистая площадь ${netAreaM2} м²`,
    },
    {
      name: 'Профиль направляющий ПН (3 м)',
      quantity: pnProfiles3m,
      unit: 'шт.',
      note: `${pnProfileMeters} пог. м по периметру`,
    },
    {
      name: 'Профиль стоечный ПС (3 м)',
      quantity: psProfiles3m,
      unit: 'шт.',
      note: `шаг ${input.studSpacingMm} мм, всего ${psProfileMeters} пог. м`,
    },
    {
      name: 'Саморезы по ГКЛ (3.5×25 / 3.5×35)',
      quantity: screwsGkl,
      unit: 'шт.',
      note: 'фосфатированные с потайной головкой',
    },
    {
      name: 'Шпаклёвка для швов + серпянка',
      quantity: puttyKg,
      unit: 'кг',
      note: `лента-серпянка ${jointTapeMeters} пог. м`,
    },
  ];

  if (insulationPacks > 0) {
    summaryLines.push({
      name: 'Минвата акустическая 50 мм (пачка ~5.76 м²)',
      quantity: insulationPacks,
      unit: 'упак.',
      note: `${insulationM2} м²`,
    });
  }

  return {
    netAreaM2,
    layersTotal,
    gklSheets,
    pnProfileMeters,
    pnProfiles3m,
    psProfileMeters,
    psProfiles3m,
    insulationM2,
    insulationPacks,
    screwsGkl,
    screwsMetal,
    dowelNails,
    jointTapeMeters,
    puttyKg,
    summaryLines,
  };
}

export interface PlasterPaintInput {
  roomLengthM: number;
  roomWidthM: number;
  roomHeightM: number;
  openingsAreaM2: number;
  includeCeiling: boolean;
  plasterThicknessMm: number;
  plasterType: 'gypsum' | 'cement';
  paintLayers: 1 | 2 | 3;
  paintCoverageM2PerL: number;
  reservePercent: number;
}

export interface PlasterPaintResult {
  wallAreaM2: number;
  ceilingAreaM2: number;
  totalAreaM2: number;
  plasterKg: number;
  plasterBags30kg: number;
  puttyKg: number;
  primerLiters: number;
  paintLiters: number;
  beaconsCount3m: number;
  summaryLines: EstimateLineItem[];
}

export function calculatePlasterAndPaint(input: PlasterPaintInput): PlasterPaintResult {
  const l = Math.max(0.5, input.roomLengthM);
  const w = Math.max(0.5, input.roomWidthM);
  const h = Math.max(0.5, input.roomHeightM);
  const perimeter = 2 * (l + w);
  const grossWalls = perimeter * h;
  const openings = Math.max(0, Math.min(input.openingsAreaM2, grossWalls));
  const wallAreaM2 = round2(Math.max(0, grossWalls - openings));
  const ceilingAreaM2 = input.includeCeiling ? round2(l * w) : 0;
  const totalAreaM2 = round2(wallAreaM2 + ceilingAreaM2);
  const reserve = Math.max(0, input.reservePercent);

  const ratePer10mm = input.plasterType === 'gypsum' ? 8.5 : 16;
  const plasterKg = Math.ceil(
    totalAreaM2 * (Math.max(1, input.plasterThicknessMm) / 10) * ratePer10mm * (1 + reserve / 100)
  );
  const plasterBags30kg = Math.ceil(plasterKg / 30);

  // Putty ~1.2 kg/m2 (2 thin coats)
  const puttyKg = Math.ceil(totalAreaM2 * 1.2 * (1 + reserve / 100));
  // Primer ~0.15 L/m2
  const primerLiters = Math.ceil(totalAreaM2 * 0.15 * (1 + reserve / 100));
  // Paint
  const coverage = Math.max(2, input.paintCoverageM2PerL);
  const paintLiters = Math.ceil(
    ((totalAreaM2 * input.paintLayers) / coverage) * (1 + reserve / 100)
  );
  // Plastering beacons 3m every 1.4m along perimeter
  const beaconsCount3m = Math.ceil((perimeter / 1.4) * Math.ceil(h / 3));

  const summaryLines: EstimateLineItem[] = [
    {
      name: input.plasterType === 'gypsum' ? 'Штукатурка гипсовая (30 кг)' : 'Штукатурка цементная (30 кг)',
      quantity: plasterBags30kg,
      unit: 'меш.',
      note: `слой ${input.plasterThicknessMm} мм, всего ${plasterKg} кг`,
    },
    {
      name: 'Маяки штукатурные (3 м)',
      quantity: beaconsCount3m,
      unit: 'шт.',
      note: 'шаг установки ~1.4 м',
    },
    {
      name: 'Шпаклёвка финишная (2 слоя)',
      quantity: puttyKg,
      unit: 'кг',
      note: `площадь ${totalAreaM2} м²`,
    },
    {
      name: 'Грунтовка глубокого проникновения',
      quantity: primerLiters,
      unit: 'л',
      note: 'перед штукатуркой и покраской',
    },
    {
      name: `Краска интерьерная (${input.paintLayers} сл.)`,
      quantity: paintLiters,
      unit: 'л',
      note: `укрывистость ${coverage} м²/л`,
    },
  ];

  return {
    wallAreaM2,
    ceilingAreaM2,
    totalAreaM2,
    plasterKg,
    plasterBags30kg,
    puttyKg,
    primerLiters,
    paintLiters,
    beaconsCount3m,
    summaryLines,
  };
}

export interface TileInput {
  areaLengthM: number;
  areaWidthM: number;
  tileLengthCm: number;
  tileWidthCm: number;
  jointMm: number;
  layout: 'straight' | 'diagonal';
  reservePercent: number;
}

export interface TileResult {
  areaM2: number;
  tilesExact: number;
  tilesWithReserve: number;
  glueKg: number;
  glueBags25kg: number;
  groutKg: number;
  spacersCount: number;
  summaryLines: EstimateLineItem[];
}

export function calculateTile(input: TileInput): TileResult {
  const areaM2 = round2(Math.max(0.1, input.areaLengthM) * Math.max(0.1, input.areaWidthM));
  const tileL = Math.max(0.05, input.tileLengthCm / 100);
  const tileW = Math.max(0.05, input.tileWidthCm / 100);
  const tileArea = tileL * tileW;

  const tilesExact = Math.ceil(areaM2 / tileArea);
  const effectiveReserve = Math.max(0, input.reservePercent) + (input.layout === 'diagonal' ? 5 : 0);
  const tilesWithReserve = Math.ceil(tilesExact * (1 + effectiveReserve / 100));

  // Glue consumption ~4.5 kg/m2 for medium format
  const glueKg = Math.ceil(areaM2 * 4.5 * 1.05);
  const glueBags25kg = Math.ceil(glueKg / 25);

  // Grout consumption formula: ((L+W)/(L*W)) * tile_thickness(8mm) * joint(mm) * 1.6
  const Lmm = input.tileLengthCm * 10;
  const Wmm = input.tileWidthCm * 10;
  const joint = Math.max(1, input.jointMm);
  const groutPerM2 = ((Lmm + Wmm) / (Lmm * Wmm)) * 8 * joint * 1.6;
  const groutKg = round2(Math.max(1, areaM2 * groutPerM2 * 1.1));

  // Spacers / SVP ~ 4 per tile average
  const spacersCount = Math.ceil(tilesWithReserve * 4);

  const summaryLines: EstimateLineItem[] = [
    {
      name: `Плитка ${input.tileLengthCm}×${input.tileWidthCm} см`,
      quantity: tilesWithReserve,
      unit: 'шт.',
      note: `${areaM2} м², учтён запас ${effectiveReserve}%`,
    },
    {
      name: 'Плиточный клей С1/С2 (25 кг)',
      quantity: glueBags25kg,
      unit: 'меш.',
      note: `всего ~${glueKg} кг`,
    },
    {
      name: `Затирка для швов (${joint} мм)`,
      quantity: Math.ceil(groutKg),
      unit: 'кг',
      note: `расчёт по формуле шва ~${groutKg} кг`,
    },
    {
      name: 'Крестики / зажимы СВП',
      quantity: spacersCount,
      unit: 'шт.',
      note: 'в расчёте ~4 шт. на плитку',
    },
  ];

  return {
    areaM2,
    tilesExact,
    tilesWithReserve,
    glueKg,
    glueBags25kg,
    groutKg,
    spacersCount,
    summaryLines,
  };
}

export interface TimberInput {
  mode: 'volume_convert' | 'joists_or_rafters';
  thicknessMm: number;
  widthMm: number;
  lengthM: number;
  quantityMode: 'by_pieces' | 'by_m3';
  inputValue: number;
  areaLengthM: number;
  spacingMm: number;
  includeBatten: boolean;
}

export interface TimberResult {
  pieceVolumeM3: number;
  piecesPerM3: number;
  totalPieces: number;
  totalVolumeM3: number;
  totalLinearMeters: number;
  surfaceAreaM2: number;
  antisepticLiters: number;
  battenPieces: number;
  nailsOrScrewsCount: number;
  summaryLines: EstimateLineItem[];
}

export function calculateTimber(input: TimberInput): TimberResult {
  const tM = Math.max(0.01, input.thicknessMm / 1000);
  const wM = Math.max(0.01, input.widthMm / 1000);
  const lenM = Math.max(0.5, input.lengthM);

  const pieceVolumeM3 = tM * wM * lenM;
  const piecesPerM3 = round2(1 / pieceVolumeM3);

  let totalPieces = 0;
  let totalVolumeM3 = 0;
  let battenPieces = 0;

  if (input.mode === 'volume_convert') {
    const val = Math.max(0.01, input.inputValue);
    if (input.quantityMode === 'by_pieces') {
      totalPieces = Math.ceil(val);
      totalVolumeM3 = round2(totalPieces * pieceVolumeM3);
    } else {
      totalVolumeM3 = round2(val);
      totalPieces = Math.ceil(val / pieceVolumeM3);
    }
  } else {
    const areaLen = Math.max(0.5, input.areaLengthM);
    const spacingM = Math.max(0.2, input.spacingMm / 1000);
    totalPieces = Math.floor(areaLen / spacingM) + 1;
    totalVolumeM3 = round2(totalPieces * pieceVolumeM3);

    if (input.includeBatten) {
      // Batten 25x100 along span every 300mm
      const rows = Math.floor(lenM / 0.3) + 1;
      const battenMeters = rows * areaLen;
      battenPieces = Math.ceil(battenMeters / 6);
    }
  }

  const totalLinearMeters = round2(totalPieces * lenM);
  const surfaceAreaM2 = round2(totalPieces * 2 * (tM + wM) * lenM);
  const antisepticLiters = Math.ceil(surfaceAreaM2 * 0.25);
  const nailsOrScrewsCount = Math.ceil(totalPieces * 8 + battenPieces * 24);

  const summaryLines: EstimateLineItem[] = [
    {
      name: `Доска / брус ${input.thicknessMm}×${input.widthMm}×${Math.round(lenM * 1000)} мм`,
      quantity: totalPieces,
      unit: 'шт.',
      note: `${totalVolumeM3} м³ (${totalLinearMeters} пог. м)`,
    },
    {
      name: 'Огнебиозащита / антисептик',
      quantity: antisepticLiters,
      unit: 'л',
      note: `обработка площади ${surfaceAreaM2} м² (в 2 слоя)`,
    },
    {
      name: 'Гвозди ершёные / конструкционные саморезы',
      quantity: nailsOrScrewsCount,
      unit: 'шт.',
      note: 'крепление узлов и обрешётки',
    },
  ];

  if (battenPieces > 0) {
    summaryLines.push({
      name: 'Доска обрешётки 25×100×6000 мм',
      quantity: battenPieces,
      unit: 'шт.',
      note: 'шаг обрешётки 300 мм',
    });
  }

  return {
    pieceVolumeM3: Number(pieceVolumeM3.toFixed(4)),
    piecesPerM3,
    totalPieces,
    totalVolumeM3,
    totalLinearMeters,
    surfaceAreaM2,
    antisepticLiters,
    battenPieces,
    nailsOrScrewsCount,
    summaryLines,
  };
}

export type RoomLightingType =
  | 'living'
  | 'bedroom'
  | 'kitchen'
  | 'kids'
  | 'bathroom'
  | 'office'
  | 'corridor'
  | 'workshop';

export interface RoomLightingPreset {
  id: RoomLightingType;
  label: string;
  defaultLux: number;
  normNote: string;
}

export const ROOM_LIGHTING_PRESETS: RoomLightingPreset[] = [
  { id: 'living', label: 'Гостиная / зал', defaultLux: 150, normNote: 'СП 52.13330: жилая комната — 150 лк' },
  { id: 'bedroom', label: 'Спальня', defaultLux: 150, normNote: 'СП 52.13330: спальня — 150 лк' },
  { id: 'kitchen', label: 'Кухня / столовая', defaultLux: 200, normNote: 'СП 52.13330: кухня — 150–200 лк' },
  { id: 'kids', label: 'Детская комната', defaultLux: 200, normNote: 'СП 52.13330: детская — 200 лк' },
  { id: 'bathroom', label: 'Ванная / санузел', defaultLux: 150, normNote: 'Влажное помещение (IP44+) — 150 лк' },
  { id: 'office', label: 'Кабинет / рабочая зона', defaultLux: 300, normNote: 'СП 52.13330: кабинет — 300 лк' },
  { id: 'corridor', label: 'Коридор / прихожая', defaultLux: 75, normNote: 'СП 52.13330: коридоры — 50–75 лк' },
  { id: 'workshop', label: 'Мастерская / гараж', defaultLux: 300, normNote: 'Техническая рабочая зона — 300 лк' },
];

export type WallToneReflectance = 'light' | 'medium' | 'dark';

export interface LightingInput {
  roomType: RoomLightingType;
  roomLengthM: number;
  roomWidthM: number;
  ceilingHeightM: number;
  targetLux: number;
  lampLumens: number;
  lampPowerW: number;
  wallTone: WallToneReflectance;
  safetyFactor?: number;
}

export interface LightingResult {
  areaM2: number;
  designHeightM: number;
  roomIndex: number;
  utilizationFactor: number;
  requiredTotalLumens: number;
  fixturesCount: number;
  gridCols: number;
  gridRows: number;
  actualLux: number;
  totalPowerW: number;
  specificPowerWPerM2: number;
  cableMeters: number;
  summaryLines: EstimateLineItem[];
}

export function calculateLighting(input: LightingInput): LightingResult {
  const length = Math.max(0.5, input.roomLengthM);
  const width = Math.max(0.5, input.roomWidthM);
  const height = Math.max(1.8, input.ceilingHeightM);
  const targetLux = Math.max(20, input.targetLux);
  const lampLumens = Math.max(100, input.lampLumens);
  const lampPowerW = Math.max(1, input.lampPowerW);
  const safetyFactor = Math.max(1.0, input.safetyFactor ?? 1.2);

  const areaM2 = round2(length * width);
  // Working plane ~0.8 m above floor
  const designHeightM = round2(Math.max(0.8, height - 0.8));
  const roomIndex = round2(areaM2 / (designHeightM * (length + width)));

  const reflectanceConfig: Record<
    WallToneReflectance,
    { base: number; min: number; max: number }
  > = {
    light: { base: 0.56, min: 0.42, max: 0.72 },
    medium: { base: 0.46, min: 0.33, max: 0.6 },
    dark: { base: 0.36, min: 0.25, max: 0.48 },
  };
  const rc = reflectanceConfig[input.wallTone];
  const rawEta = rc.base + (Math.min(roomIndex, 3.5) - 1.0) * 0.08;
  const utilizationFactor = round2(Math.max(rc.min, Math.min(rc.max, rawEta)));

  const requiredTotalLumens = Math.ceil((targetLux * areaM2 * safetyFactor) / utilizationFactor);
  const fixturesCount = Math.max(1, Math.ceil(requiredTotalLumens / lampLumens));

  // Find balanced rectangular grid matching room proportions where cols * rows >= fixturesCount
  const aspect = length / width;
  const allowSingleLine = fixturesCount < 4 || Math.min(length, width) < 2.0;
  let bestCols = fixturesCount;
  let bestRows = 1;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let rows = 1; rows <= fixturesCount; rows++) {
    const cols = Math.ceil(fixturesCount / rows);
    if (!allowSingleLine && (rows === 1 || cols === 1)) {
      continue;
    }
    const excess = cols * rows - fixturesCount;
    const ratioPenalty = Math.abs(cols / rows - aspect);
    const score = excess * 0.45 + ratioPenalty * 2.5;
    if (score < bestScore) {
      bestScore = score;
      bestCols = cols;
      bestRows = rows;
    }
  }

  const actualLux = Math.round((fixturesCount * lampLumens * utilizationFactor) / (areaM2 * safetyFactor));
  const totalPowerW = Math.round(fixturesCount * lampPowerW);
  const specificPowerWPerM2 = round2(totalPowerW / areaM2);
  const cableMeters = Math.ceil((length + width) * 1.4 + fixturesCount * 1.5);

  const preset = ROOM_LIGHTING_PRESETS.find((p) => p.id === input.roomType) ?? ROOM_LIGHTING_PRESETS[0];

  const summaryLines: EstimateLineItem[] = [
    {
      name: `Светильник / лампа LED (${lampLumens} лм, ${lampPowerW} Вт)`,
      quantity: fixturesCount,
      unit: 'шт.',
      note: `${preset.label}: сетка ${bestCols}×${bestRows}, расчёт ${actualLux} лк`,
    },
    {
      name: 'Кабель силовой ВВГнг-LS 3×1.5 мм²',
      quantity: cableMeters,
      unit: 'пог. м',
      note: `линия освещения ${totalPowerW} Вт (${specificPowerWPerM2} Вт/м²)`,
    },
    {
      name: 'Клеммы соединительные WAGO 221 (2- или 3-конт.)',
      quantity: fixturesCount * 2,
      unit: 'шт.',
      note: 'подключение фазы и нуля на каждую точку',
    },
  ];

  return {
    areaM2,
    designHeightM,
    roomIndex,
    utilizationFactor,
    requiredTotalLumens,
    fixturesCount,
    gridCols: bestCols,
    gridRows: bestRows,
    actualLux,
    totalPowerW,
    specificPowerWPerM2,
    cableMeters,
    summaryLines,
  };
}

export type FoundationType = 'strip' | 'slab';
export type FoundationConcreteGrade = 'M200' | 'M250' | 'M300' | 'M350';

export interface FoundationConcreteInput {
  foundationType: FoundationType;
  // Strip foundation dimensions
  houseLengthM: number;
  houseWidthM: number;
  internalWallsLengthM: number;
  stripWidthCm: number;
  stripHeightCm: number;
  // Monolithic slab dimensions
  slabLengthM: number;
  slabWidthM: number;
  slabThicknessCm: number;
  ribsLengthM: number;
  ribsWidthCm: number;
  ribsExtraDepthCm: number;
  // Concrete & reserve (5-10%)
  concreteGrade: FoundationConcreteGrade;
  reservePercent: number;
}

export interface FoundationConcreteResult {
  foundationType: FoundationType;
  concreteGrade: FoundationConcreteGrade;
  footprintAreaM2: number;
  outerPerimeterM: number;
  totalLinearLengthM: number;
  baseVolumeM3: number;
  reservePercentApplied: number;
  reserveVolumeM3: number;
  volumeWithReserveM3: number;
  recommendedOrderM3: number;
  mixerTrucks7m3: number;
  cementBags50kg: number;
  sandM3: number;
  gravelM3: number;
  waterLiters: number;
  rebar12Meters: number;
  rebar8Meters: number;
  formworkAreaM2: number;
  formworkTimberM3: number;
  waterproofingM2: number;
  summaryLines: EstimateLineItem[];
}

const FOUNDATION_CONCRETE_RECIPES: Record<
  FoundationConcreteGrade,
  { label: string; cementKg: number; sandKg: number; gravelKg: number; waterL: number }
> = {
  M200: { label: 'М200 (В15)', cementKg: 270, sandKg: 780, gravelKg: 1160, waterL: 180 },
  M250: { label: 'М250 (В20)', cementKg: 325, sandKg: 740, gravelKg: 1130, waterL: 185 },
  M300: { label: 'М300 (В22.5)', cementKg: 375, sandKg: 700, gravelKg: 1100, waterL: 190 },
  M350: { label: 'М350 (В25)', cementKg: 420, sandKg: 660, gravelKg: 1080, waterL: 195 },
};

export function calculateFoundationConcrete(
  input: FoundationConcreteInput
): FoundationConcreteResult {
  const reservePercentApplied = round2(Math.min(10, Math.max(5, input.reservePercent)));
  const recipe = FOUNDATION_CONCRETE_RECIPES[input.concreteGrade];

  let footprintAreaM2 = 0;
  let outerPerimeterM = 0;
  let totalLinearLengthM = 0;
  let baseVolumeM3 = 0;
  let formworkAreaM2 = 0;
  let rebar12Meters = 0;
  let rebar8Meters = 0;
  let waterproofingM2 = 0;

  if (input.foundationType === 'strip') {
    const lengthM = Math.max(1, input.houseLengthM);
    const widthM = Math.max(1, input.houseWidthM);
    const internalM = Math.max(0, input.internalWallsLengthM);
    const stripWidthM = Math.max(0.15, input.stripWidthCm / 100);
    const stripHeightM = Math.max(0.2, input.stripHeightCm / 100);

    footprintAreaM2 = round2(lengthM * widthM);
    outerPerimeterM = round2(2 * (lengthM + widthM));
    totalLinearLengthM = round2(outerPerimeterM + internalM);
    baseVolumeM3 = round2(totalLinearLengthM * stripWidthM * stripHeightM);
    formworkAreaM2 = round2(totalLinearLengthM * stripHeightM * 2);

    // 4 longitudinal Ø12 bars for width <= 40cm, 6 bars for wider strips (+8% overlap)
    const longitudinalCount = stripWidthM > 0.42 ? 6 : 4;
    rebar12Meters = Math.ceil(totalLinearLengthM * longitudinalCount * 1.08);

    // Transverse Ø8 frames (хомуты) spaced every 0.4m
    const stirrupPerim =
      2 * (Math.max(0.1, stripWidthM - 0.08) + Math.max(0.1, stripHeightM - 0.08)) + 0.15;
    const stirrupsCount = Math.ceil(totalLinearLengthM / 0.4) + 1;
    rebar8Meters = Math.ceil(stirrupsCount * stirrupPerim);

    // Cushion waterproofing strip width + turn-ups
    waterproofingM2 = Math.ceil(totalLinearLengthM * (stripWidthM + 0.3) * 1.1);
  } else {
    const lengthM = Math.max(1, input.slabLengthM);
    const widthM = Math.max(1, input.slabWidthM);
    const thicknessM = Math.max(0.1, input.slabThicknessCm / 100);
    const ribsLenM = Math.max(0, input.ribsLengthM);
    const ribsWidthM = Math.max(0.15, input.ribsWidthCm / 100);
    const ribsExtraM = Math.max(0, input.ribsExtraDepthCm / 100);

    footprintAreaM2 = round2(lengthM * widthM);
    outerPerimeterM = round2(2 * (lengthM + widthM));
    totalLinearLengthM = outerPerimeterM;

    const slabVol = footprintAreaM2 * thicknessM;
    const ribsVol = ribsLenM * ribsWidthM * ribsExtraM;
    baseVolumeM3 = round2(slabVol + ribsVol);
    formworkAreaM2 = round2(outerPerimeterM * (thicknessM + ribsExtraM));

    // Double-layer Ø12 mesh 200x200mm (+6% overlap) + rib longitudinal bars
    const barsAlongLength = Math.ceil(widthM / 0.2) + 1;
    const barsAlongWidth = Math.ceil(lengthM / 0.2) + 1;
    const meshMeters = (barsAlongLength * lengthM + barsAlongWidth * widthM) * 2 * 1.06;
    const ribBarsMeters = ribsLenM > 0 && ribsExtraM > 0 ? ribsLenM * 4 * 1.08 : 0;
    rebar12Meters = Math.ceil(meshMeters + ribBarsMeters);

    // Edge U-pins & support chairs Ø8 every 0.4m around perimeter + rib stirrups
    const edgePins = Math.ceil(outerPerimeterM / 0.4) * (thicknessM * 2 + 0.4);
    const ribStirrups =
      ribsLenM > 0 && ribsExtraM > 0
        ? Math.ceil(ribsLenM / 0.4) * (2 * (ribsWidthM + ribsExtraM) + 0.15)
        : 0;
    rebar8Meters = Math.ceil(edgePins + ribStirrups);

    waterproofingM2 = Math.ceil((lengthM + 0.6) * (widthM + 0.6) * 1.12);
  }

  const reserveVolumeM3 = round2(baseVolumeM3 * (reservePercentApplied / 100));
  const volumeWithReserveM3 = round2(baseVolumeM3 + reserveVolumeM3);
  const recommendedOrderM3 = round2(Math.ceil(volumeWithReserveM3 * 2) / 2);
  const mixerTrucks7m3 = Math.max(1, Math.ceil(volumeWithReserveM3 / 7));

  const cementKg = Math.ceil(volumeWithReserveM3 * recipe.cementKg);
  const cementBags50kg = Math.ceil(cementKg / 50);
  const sandM3 = round2((volumeWithReserveM3 * recipe.sandKg) / 1550);
  const gravelM3 = round2((volumeWithReserveM3 * recipe.gravelKg) / 1450);
  const waterLiters = Math.ceil(volumeWithReserveM3 * recipe.waterL);

  // 25mm formwork board (0.025 m3 per m2 of shield) + 15% for stakes & bracing
  const formworkTimberM3 = round2(formworkAreaM2 * 0.025 * 1.15);

  const typeLabel = input.foundationType === 'strip' ? 'ленточный фундамент' : 'монолитная плита';

  const summaryLines: EstimateLineItem[] = [
    {
      name: `Бетон товарный ${recipe.label} (${typeLabel})`,
      quantity: volumeWithReserveM3,
      unit: 'м³',
      note: `чистый объём ${baseVolumeM3} м³ + запас ${reservePercentApplied}% (+${reserveVolumeM3} м³); заказ кратно 0.5 м³: ${recommendedOrderM3} м³ (${mixerTrucks7m3} микс. по 7 м³)`,
    },
    {
      name: 'Арматура рифлёная А500С Ø12 мм',
      quantity: rebar12Meters,
      unit: 'пог. м',
      note:
        input.foundationType === 'strip'
          ? 'продольные пояса с перехлёстом 8%'
          : 'двухслойная сетка 200×200 мм с нахлёстом 6%',
    },
    {
      name: 'Арматура Ø8 мм (хомуты / П-элементы)',
      quantity: rebar8Meters,
      unit: 'пог. м',
      note: 'шаг установки 400 мм',
    },
    {
      name: 'Доска обрезная для опалубки 25×150 мм',
      quantity: formworkTimberM3,
      unit: 'м³',
      note: `площадь щитов ${formworkAreaM2} м² + 15% на колья и распорки`,
    },
    {
      name: 'Гидроизоляция / техническая плёнка 200 мкм',
      quantity: waterproofingM2,
      unit: 'м²',
      note: 'отсечка капиллярной влаги и защита от утечки цементного молока',
    },
  ];

  return {
    foundationType: input.foundationType,
    concreteGrade: input.concreteGrade,
    footprintAreaM2,
    outerPerimeterM,
    totalLinearLengthM,
    baseVolumeM3,
    reservePercentApplied,
    reserveVolumeM3,
    volumeWithReserveM3,
    recommendedOrderM3,
    mixerTrucks7m3,
    cementBags50kg,
    sandM3,
    gravelM3,
    waterLiters,
    rebar12Meters,
    rebar8Meters,
    formworkAreaM2,
    formworkTimberM3,
    waterproofingM2,
    summaryLines,
  };
}

export type RoofingMaterialKind = 'metal_tile' | 'corrugated' | 'standing_seam';
export type RoofingAreaInputMode = 'by_footprint' | 'by_slope_area';
export type RoofGeometryType = 'gable' | 'single_slope';

export type WindRegionId = 'Ia' | 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI' | 'VII';
export type WindTerrainType = 'A' | 'B' | 'C';
export type SnowRegionId = 'none' | 'I' | 'II' | 'III' | 'IV' | 'V';
export type RafterSectionId = '40x150' | '50x150' | '50x200' | '50x250' | '100x200';

export interface WindRegionSpec {
  id: WindRegionId;
  label: string;
  w0Kpa: number;
  citiesHint: string;
}

export const WIND_REGIONS: WindRegionSpec[] = [
  { id: 'Ia', label: 'Iа · 0.17 кПа (долины / штиль)', w0Kpa: 0.17, citiesHint: 'Закрытые долины, Красноярск (защищ.)' },
  { id: 'I', label: 'I · 0.23 кПа (ЦФО, Москва, СПб)', w0Kpa: 0.23, citiesHint: 'Москва, СПб, Тула, Тверь' },
  { id: 'II', label: 'II · 0.30 кПа (Поволжье, Сибирь)', w0Kpa: 0.30, citiesHint: 'Казань, Нижний Новгород, Новосибирск' },
  { id: 'III', label: 'III · 0.38 кПа (Юг, Урал, Дон)', w0Kpa: 0.38, citiesHint: 'Ростов-на-Дону, Краснодар, Екатеринбург' },
  { id: 'IV', label: 'IV · 0.48 кПа (Степи, Балтика)', w0Kpa: 0.48, citiesHint: 'Калининград, Ставрополь, Астрахань' },
  { id: 'V', label: 'V · 0.60 кПа (Морское побережье)', w0Kpa: 0.60, citiesHint: 'Новороссийск, Сочи (берег), Мурманск' },
  { id: 'VI', label: 'VI · 0.73 кПа (Открытые мысы / горы)', w0Kpa: 0.73, citiesHint: 'Камчатка, Норильск, горные плато' },
  { id: 'VII', label: 'VII · 0.85 кПа (Штормовая зона)', w0Kpa: 0.85, citiesHint: 'Курилы, Чукотка, открытые перевалы' },
];

export interface WindTerrainSpec {
  id: WindTerrainType;
  label: string;
  shortLabel: string;
  k5: number;
  k10: number;
  k20: number;
}

export const WIND_TERRAINS: WindTerrainSpec[] = [
  { id: 'A', label: 'A · Открытая местность (поле, берег)', shortLabel: 'Открытая (A)', k5: 0.75, k10: 1.0, k20: 1.25 },
  { id: 'B', label: 'B · Пригород, ИЖС, низкая застройка', shortLabel: 'Пригород (B)', k5: 0.50, k10: 0.65, k20: 0.85 },
  { id: 'C', label: 'C · Плотная застройка / лесной массив', shortLabel: 'Застройка (C)', k5: 0.40, k10: 0.40, k20: 0.55 },
];

export interface SnowRegionSpec {
  id: SnowRegionId;
  label: string;
  sgDesignKpa: number;
}

export const SNOW_REGIONS: SnowRegionSpec[] = [
  { id: 'none', label: 'Без снега (0 кПа · юг / только ветер)', sgDesignKpa: 0 },
  { id: 'I', label: 'I · 0.56 кПа (Крым, Кубань)', sgDesignKpa: 0.56 },
  { id: 'II', label: 'II · 0.84 кПа (Ростов, Волгоград)', sgDesignKpa: 0.84 },
  { id: 'III', label: 'III · 1.50 кПа (Москва, ЦФО, СПб)', sgDesignKpa: 1.50 },
  { id: 'IV', label: 'IV · 2.00 кПа (Поволжье, Урал)', sgDesignKpa: 2.00 },
  { id: 'V', label: 'V · 2.50 кПа (Сибирь, Пермь, Киров)', sgDesignKpa: 2.50 },
];

export interface RafterSectionSpec {
  id: RafterSectionId;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const RAFTER_SECTIONS: RafterSectionSpec[] = [
  { id: '40x150', label: '40 × 150 мм (лёгкие навесы / малые пролёты)', widthMm: 40, heightMm: 150 },
  { id: '50x150', label: '50 × 150 мм (стандарт пролёта до 4 м)', widthMm: 50, heightMm: 150 },
  { id: '50x200', label: '50 × 200 мм (основное сечение ИЖС)', widthMm: 50, heightMm: 200 },
  { id: '50x250', label: '50 × 250 мм (длинные пролёты / ветреные зоны)', widthMm: 50, heightMm: 250 },
  { id: '100x200', label: '100 × 200 мм (усиленный брус / сдвоенная доска)', widthMm: 100, heightMm: 200 },
];

export interface RoofingProfileSpec {
  id: string;
  kind: RoofingMaterialKind;
  label: string;
  totalWidthMm: number;
  workingWidthMm: number;
  defaultOverlapPercent: number;
}

export const ROOFING_PROFILES: RoofingProfileSpec[] = [
  {
    id: 'metal_tile_monterrey',
    kind: 'metal_tile',
    label: 'Металлочерепица «Монтеррей» (1180 / 1100 мм)',
    totalWidthMm: 1180,
    workingWidthMm: 1100,
    defaultOverlapPercent: 12,
  },
  {
    id: 'metal_tile_quinta',
    kind: 'metal_tile',
    label: 'Металлочерепица «Квинта / Каскад» (1150 / 1080 мм)',
    totalWidthMm: 1150,
    workingWidthMm: 1080,
    defaultOverlapPercent: 12,
  },
  {
    id: 'corrugated_c20',
    kind: 'corrugated',
    label: 'Профнастил С-20 / МП-20 (1150 / 1100 мм)',
    totalWidthMm: 1150,
    workingWidthMm: 1100,
    defaultOverlapPercent: 10,
  },
  {
    id: 'corrugated_c21',
    kind: 'corrugated',
    label: 'Профнастил С-21 (1051 / 1000 мм)',
    totalWidthMm: 1051,
    workingWidthMm: 1000,
    defaultOverlapPercent: 10,
  },
  {
    id: 'corrugated_hc35',
    kind: 'corrugated',
    label: 'Профнастил НС-35 усиленный (1060 / 1000 мм)',
    totalWidthMm: 1060,
    workingWidthMm: 1000,
    defaultOverlapPercent: 10,
  },
  {
    id: 'standing_seam_click',
    kind: 'standing_seam',
    label: 'Кликфальц PRO / фальцевая кровля (540 / 510 мм)',
    totalWidthMm: 540,
    workingWidthMm: 510,
    defaultOverlapPercent: 6,
  },
];

export interface RoofingInput {
  profileId: string;
  areaInputMode: RoofingAreaInputMode;
  roofGeometry: RoofGeometryType;
  houseLengthM: number;
  houseWidthM: number;
  overhangCm: number;
  directSlopesAreaM2: number;
  pitchDeg: number;
  overlapPercent: number;
  sheetLengthM: number;
  // Engineering wind, snow & rafter framing parameters (optional for backwards compat)
  windZone?: WindRegionId;
  terrainType?: WindTerrainType;
  snowZone?: SnowRegionId;
  buildingHeightM?: number;
  rafterSectionId?: RafterSectionId;
  rafterSpacingMm?: number;
  hasCollarTieOrPurlin?: boolean;
}

export interface RoofingResult {
  profile: RoofingProfileSpec;
  pitchDeg: number;
  slopeFactor: number;
  horizontalAreaM2: number;
  slopesAreaM2: number;
  rafterLengthM: number;
  ridgeHeightM: number;
  ridgeLengthM: number;
  overlapPercentApplied: number;
  usefulAreaWithOverlapM2: number;
  sheetsCount: number;
  purchaseTotalAreaM2: number;
  membraneM2: number;
  membraneRolls75m2: number;
  screwsPerM2: number;
  screwsCount: number;
  ridgeElements2m: number;
  flashingElements2m: number;
  battenThicknessMm: number;
  battenTimberM3: number;
  // Wind, snow & rafter engineering outputs
  windRegion: WindRegionSpec;
  terrain: WindTerrainSpec;
  snowRegion: SnowRegionSpec;
  rafterSection: RafterSectionSpec;
  rafterSpacingMm: number;
  hasCollarTieOrPurlin: boolean;
  kTerrain: number;
  cWindPressure: number;
  cWindUplift: number;
  windPressureDesignKpa: number;
  windUpliftDesignKpa: number;
  windPeakKgM2: number;
  snowSlopeFactorMu: number;
  snowDesignSlopeKpa: number;
  totalNormalDesignKpa: number;
  effectiveSpanM: number;
  bendingStressMpa: number;
  allowableStressMpa: number;
  stressUtilizationPct: number;
  deflectionMm: number;
  deflectionAllowMm: number;
  deflectionUtilizationPct: number;
  maxUtilizationPct: number;
  isRafterSafe: boolean;
  raftersCount: number;
  rafterBoards6mCount: number;
  rafterVolumeM3: number;
  mauerlatVolumeM3: number;
  collarAndRidgeVolumeM3: number;
  totalFramingTimberM3: number;
  windAnchorKits: number;
  mauerlatAnchorsCount: number;
  antisepticLiters: number;
  summaryLines: EstimateLineItem[];
}

function interpolateTerrainFactor(terrain: WindTerrainSpec, zMeters: number): number {
  const z = Math.min(25, Math.max(3, zMeters));
  if (z <= 5) {
    return terrain.k5;
  }
  if (z <= 10) {
    return round2(terrain.k5 + ((z - 5) / 5) * (terrain.k10 - terrain.k5));
  }
  return round2(terrain.k10 + ((Math.min(20, z) - 10) / 10) * (terrain.k20 - terrain.k10));
}

function getWindAeroCoeffs(pitchDeg: number): { cPressure: number; cUplift: number } {
  // Aerodynamic pressure coefficients aligned with СП 20.13330 gable/monoslope roof zones
  let cPressure = 0;
  if (pitchDeg > 15 && pitchDeg <= 30) {
    cPressure = ((pitchDeg - 15) / 15) * 0.35;
  } else if (pitchDeg > 30 && pitchDeg <= 60) {
    cPressure = 0.35 + ((pitchDeg - 30) / 30) * 0.45;
  } else if (pitchDeg > 60) {
    cPressure = 0.8;
  }

  let cUplift = 0.95;
  if (pitchDeg > 15 && pitchDeg <= 35) {
    cUplift = 0.95 - ((pitchDeg - 15) / 20) * 0.3;
  } else if (pitchDeg > 35) {
    cUplift = Math.max(0.5, 0.65 - ((pitchDeg - 35) / 30) * 0.15);
  }

  return {
    cPressure: round2(cPressure),
    cUplift: round2(cUplift),
  };
}

export function calculateRoofing(input: RoofingInput): RoofingResult {
  const profile =
    ROOFING_PROFILES.find((p) => p.id === input.profileId) ?? ROOFING_PROFILES[0];
  const pitchDeg = Math.min(65, Math.max(5, input.pitchDeg));
  const pitchRad = (pitchDeg * Math.PI) / 180;
  const cosPitch = Math.cos(pitchRad);
  const slopeFactor = round2(1 / cosPitch);
  const overlapPercentApplied = round2(Math.min(35, Math.max(0, input.overlapPercent)));
  const sheetLengthM = Math.min(8, Math.max(1.2, input.sheetLengthM));

  const windRegion = WIND_REGIONS.find((w) => w.id === input.windZone) ?? WIND_REGIONS[2]; // default II (0.30 кПа)
  const terrain = WIND_TERRAINS.find((t) => t.id === input.terrainType) ?? WIND_TERRAINS[1]; // default B
  const snowRegion = SNOW_REGIONS.find((s) => s.id === input.snowZone) ?? SNOW_REGIONS[3]; // default III (1.50 кПа)
  const rafterSection = RAFTER_SECTIONS.find((r) => r.id === input.rafterSectionId) ?? RAFTER_SECTIONS[2]; // default 50x200
  const rafterSpacingMm = Math.min(1200, Math.max(300, Math.round(input.rafterSpacingMm ?? 600)));
  const hasCollarTieOrPurlin = Boolean(input.hasCollarTieOrPurlin);
  const buildingHeightM = Math.min(20, Math.max(2.5, input.buildingHeightM ?? 6));

  let horizontalAreaM2 = 0;
  let slopesAreaM2 = 0;
  let rafterLengthM = 0;
  let ridgeHeightM = 0;
  let ridgeLengthM = 0;
  let clearSlopeSpanM = 0;

  if (input.areaInputMode === 'by_footprint') {
    const lengthM = Math.max(2, input.houseLengthM);
    const widthM = Math.max(2, input.houseWidthM);
    const overhangM = Math.max(0, input.overhangCm / 100);
    const totalLengthM = lengthM + overhangM * 2;
    const totalWidthM = widthM + overhangM * 2;

    horizontalAreaM2 = round2(totalLengthM * totalWidthM);
    slopesAreaM2 = round2(horizontalAreaM2 * slopeFactor);
    ridgeLengthM = round2(totalLengthM);

    const runTotalM = input.roofGeometry === 'gable' ? totalWidthM / 2 : totalWidthM;
    const runWallM = input.roofGeometry === 'gable' ? widthM / 2 : widthM;
    rafterLengthM = round2(runTotalM * slopeFactor);
    clearSlopeSpanM = round2(Math.max(1.2, runWallM * slopeFactor));
    ridgeHeightM = round2(runTotalM * Math.tan(pitchRad));
  } else {
    slopesAreaM2 = round2(Math.max(2, input.directSlopesAreaM2));
    horizontalAreaM2 = round2(slopesAreaM2 / slopeFactor);
    const approxSide = Math.sqrt(horizontalAreaM2);
    ridgeLengthM = round2(approxSide * 1.1);
    const runM = input.roofGeometry === 'gable' ? approxSide / 2 : approxSide;
    rafterLengthM = round2(runM * slopeFactor);
    clearSlopeSpanM = round2(Math.max(1.2, rafterLengthM * 0.88));
    ridgeHeightM = round2(runM * Math.tan(pitchRad));
  }

  // Required useful coverage including user-defined overlap & cutting waste %
  const usefulAreaWithOverlapM2 = round2(slopesAreaM2 * (1 + overlapPercentApplied / 100));

  const workingWidthM = profile.workingWidthMm / 1000;
  const totalWidthM = profile.totalWidthMm / 1000;
  const usefulPerSheetM2 = workingWidthM * sheetLengthM;
  const totalPerSheetM2 = totalWidthM * sheetLengthM;

  const sheetsCount = Math.max(1, Math.ceil(usefulAreaWithOverlapM2 / usefulPerSheetM2));
  const purchaseTotalAreaM2 = round2(sheetsCount * totalPerSheetM2);

  // Underlayment membrane (75 m2 per roll, 15% overlap between strips; 20% at high wind >= V)
  const isHighWindZone = windRegion.w0Kpa >= 0.6;
  const isMediumHighWind = windRegion.w0Kpa >= 0.38;
  const membraneOverlapFactor = isHighWindZone ? 1.2 : 1.15;
  const membraneM2 = Math.ceil(slopesAreaM2 * membraneOverlapFactor);
  const membraneRolls75m2 = Math.max(1, Math.ceil(membraneM2 / 75));

  // Wind pressure & uplift (СП 20.13330)
  const zEff = buildingHeightM + ridgeHeightM * 0.5;
  const kTerrain = interpolateTerrainFactor(terrain, zEff);
  const { cPressure: cWindPressure, cUplift: cWindUplift } = getWindAeroCoeffs(pitchDeg);
  const gammaWind = 1.4;
  const windNormPressureKpa = windRegion.w0Kpa * kTerrain * cWindPressure;
  const windPressureDesignKpa = round2(windNormPressureKpa * gammaWind);
  const windNormUpliftKpa = windRegion.w0Kpa * kTerrain * cWindUplift;
  const windUpliftDesignKpa = round2(windNormUpliftKpa * gammaWind);
  const windPeakKgM2 = Math.round(Math.max(windPressureDesignKpa, windUpliftDesignKpa) * 101.97);

  // Snow shedding coefficient μ(α) per СП 20.13330
  let snowSlopeFactorMu = 1;
  if (pitchDeg > 30 && pitchDeg < 60) {
    snowSlopeFactorMu = round2((60 - pitchDeg) / 30);
  } else if (pitchDeg >= 60) {
    snowSlopeFactorMu = 0;
  }
  const snowDesignSlopeKpa = round2(snowRegion.sgDesignKpa * snowSlopeFactorMu * cosPitch * cosPitch);

  // Dead weight of roof assembly + rafter (kPa)
  const deadDesignKpa = 0.5 * cosPitch;
  const deadServiceKpa = 0.42 * cosPitch;
  const totalNormalDesignKpa = round2(deadDesignKpa + snowDesignSlopeKpa + windPressureDesignKpa);
  const totalNormalServiceKpa =
    deadServiceKpa + (snowDesignSlopeKpa / 1.4) + windNormPressureKpa;

  // Rafter structural verification (СП 64.13330 — Сосна 2 сорт: Ru = 13 МПа, E = 10 000 МПа)
  const effectiveSpanM = round2(
    hasCollarTieOrPurlin ? Math.max(1.0, clearSlopeSpanM * 0.58) : clearSlopeSpanM
  );
  const spacingM = rafterSpacingMm / 1000;
  const qDesignLinearNm = totalNormalDesignKpa * 1000 * spacingM; // N/m
  const qServiceLinearNm = totalNormalServiceKpa * 1000 * spacingM; // N/m

  const bM = rafterSection.widthMm / 1000;
  const hM = rafterSection.heightMm / 1000;
  const sectionModulusM3 = (bM * hM * hM) / 6;
  const momentOfInertiaM4 = (bM * hM * hM * hM) / 12;

  const maxBendingMomentNm = (qDesignLinearNm * effectiveSpanM * effectiveSpanM) / 8;
  const bendingStressMpa = round2(maxBendingMomentNm / sectionModulusM3 / 1e6);
  const allowableStressMpa = 13.0;
  const stressUtilizationPct = Math.round((bendingStressMpa / allowableStressMpa) * 100);

  const eModulusPa = 10_000 * 1e6;
  const deflectionM =
    (5 * qServiceLinearNm * Math.pow(effectiveSpanM, 4)) /
    (384 * eModulusPa * momentOfInertiaM4);
  const deflectionMm = round2(deflectionM * 1000);
  const deflectionAllowMm = round2((effectiveSpanM * 1000) / 200);
  const deflectionUtilizationPct = Math.round((deflectionMm / Math.max(0.1, deflectionAllowMm)) * 100);
  const maxUtilizationPct = Math.max(stressUtilizationPct, deflectionUtilizationPct);
  const isRafterSafe = maxUtilizationPct <= 100;

  // Roofing EPDM screws (wind-adjusted: 8 base -> 9 for III-IV -> 11 for V-VII; standing seam uses hidden clips)
  const screwsPerM2 =
    profile.kind === 'standing_seam'
      ? isHighWindZone
        ? 6
        : 5
      : isHighWindZone
        ? 11
        : isMediumHighWind
          ? 9
          : 8;
  const screwsCount = Math.ceil(slopesAreaM2 * screwsPerM2 * 1.1);

  // Standard 2.0m flashing trims (useful length 1.9m considering 100mm end overlap)
  const ridgeElements2m =
    input.roofGeometry === 'gable' ? Math.max(1, Math.ceil(ridgeLengthM / 1.9)) : 0;
  const totalPerimeterTrimM =
    input.roofGeometry === 'gable'
      ? ridgeLengthM * 2 + rafterLengthM * 4
      : ridgeLengthM * 2 + rafterLengthM * 2;
  const flashingElements2m = Math.max(2, Math.ceil(totalPerimeterTrimM / 1.9));

  // Batten thickness upgrades to 32x100 in wind zones >= IV or wide rafter spacing (> 600mm)
  const battenThicknessMm = windRegion.w0Kpa >= 0.48 || rafterSpacingMm > 600 ? 32 : 25;
  const battenStepM = profile.kind === 'standing_seam' ? 0.25 : 0.35;
  const battenLinearM = Math.ceil((slopesAreaM2 / battenStepM) * 1.08);
  const battenTimberM3 = round2(battenLinearM * (battenThicknessMm / 1000) * 0.1 + slopesAreaM2 * 0.004);

  // Rafters, wall plates (mauerlat) & ridge/collar ties framing BOM
  const rafterRowsPerSlope = Math.ceil(ridgeLengthM / spacingM) + 1;
  const slopesCount = input.roofGeometry === 'gable' ? 2 : 1;
  const raftersCount = rafterRowsPerSlope * slopesCount;
  const rafterTotalLinearM = raftersCount * rafterLengthM * 1.08;
  const rafterBoards6mCount = Math.max(2, Math.ceil(rafterTotalLinearM / 6));
  const rafterVolumeM3 = round2(rafterTotalLinearM * bM * hM);

  const mauerlatLengthM = ridgeLengthM * 2; // two supporting longitudinal walls
  const mauerlatVolumeM3 = round2(mauerlatLengthM * 0.15 * 0.15 * 1.05);

  // Ridge purlin / wall strut + collar ties if gable or intermediate support selected
  const ridgeAndPurlinLinearM =
    (input.roofGeometry === 'gable' ? ridgeLengthM : 0) +
    (hasCollarTieOrPurlin ? ridgeLengthM * slopesCount : 0);
  const collarTieCount = hasCollarTieOrPurlin && input.roofGeometry === 'gable' ? rafterRowsPerSlope : 0;
  const collarTieLinearM = collarTieCount * Math.max(2, clearSlopeSpanM * 0.9);
  const collarAndRidgeVolumeM3 = round2(
    ridgeAndPurlinLinearM * 0.1 * 0.2 * 1.05 + collarTieLinearM * 0.05 * 0.15 * 1.08
  );
  const totalFramingTimberM3 = round2(
    rafterVolumeM3 + mauerlatVolumeM3 + collarAndRidgeVolumeM3 + battenTimberM3
  );

  // Anti-uplift hardware (reinforced corner brackets + threaded anchor studs M12)
  const upliftMultiplier = windRegion.w0Kpa >= 0.48 ? 2 : 1;
  const windAnchorKits = raftersCount * upliftMultiplier;
  const mauerlatAnchorsCount = Math.ceil(mauerlatLengthM / (windRegion.w0Kpa >= 0.48 ? 0.9 : 1.2));

  // Fire-bio antiseptic (~0.25 L/m2 of timber surface)
  const timberSurfaceApproxM2 =
    rafterTotalLinearM * 2 * (bM + hM) +
    mauerlatLengthM * 0.6 +
    battenLinearM * 0.25;
  const antisepticLiters = Math.max(5, Math.ceil(timberSurfaceApproxM2 * 0.25));

  const kindLabel =
    profile.kind === 'metal_tile'
      ? 'Металлочерепица'
      : profile.kind === 'standing_seam'
        ? 'Кликфальц'
        : 'Профнастил';

  const screwProductName =
    profile.kind === 'standing_seam'
      ? 'Саморезы с пресс-шайбой 4.2×25 мм в замок кликфальца'
      : 'Саморезы кровельные 4.8×35 мм с EPDM-шайбой (в цвет)';

  const summaryLines: EstimateLineItem[] = [
    {
      name: profile.label,
      quantity: purchaseTotalAreaM2,
      unit: 'м²',
      note: `${sheetsCount} лист. по ${sheetLengthM} м; скаты ${slopesAreaM2} м² (уклон ${pitchDeg}°), нахлёст +${overlapPercentApplied}%`,
    },
    {
      name: `Стропильная доска ${rafterSection.widthMm}×${rafterSection.heightMm} мм (6 м)`,
      quantity: rafterVolumeM3,
      unit: 'м³',
      note: `${raftersCount} строп. ног длиной ${rafterLengthM} м (шаг ${rafterSpacingMm} мм) ≈ ${rafterBoards6mCount} досок 6 м; нагрузка ${maxUtilizationPct}%`,
    },
    {
      name: 'Брус мауэрлата 150×150 мм',
      quantity: mauerlatVolumeM3,
      unit: 'м³',
      note: `длина по стенам ${round2(mauerlatLengthM)} пог. м (+5% запас)`,
    },
    ...(collarAndRidgeVolumeM3 > 0
      ? [
          {
            name: 'Прогоны 100×200 мм и затяжки/подкосы 50×150 мм',
            quantity: collarAndRidgeVolumeM3,
            unit: 'м³',
            note: hasCollarTieOrPurlin
              ? 'коньковый прогон + промежуточные прогоны/затяжки'
              : 'коньковый брус 100×200 мм',
          },
        ]
      : []),
    {
      name: `Доска обрешётки ${battenThicknessMm}×100 мм + контробрешётка 50×50 мм`,
      quantity: battenTimberM3,
      unit: 'м³',
      note: `${battenThicknessMm === 32 ? 'усиленная 32×100 мм (ветровой район/шаг)' : 'стандарт 25×100 мм'} + вентзазор 50 мм`,
    },
    {
      name: 'Гидро-ветрозащитная СДМ-мембрана (рулон 75 м²)',
      quantity: membraneRolls75m2,
      unit: 'рул.',
      note: `покрытие ${membraneM2} м² (перехлёст ${isHighWindZone ? '20% для ветровых зон' : '15%'})`,
    },
    {
      name: screwProductName,
      quantity: screwsCount,
      unit: 'шт.',
      note: `усиление под ветер (${windRegion.id} р-н): ${screwsPerM2} шт./м² + 10% запас`,
    },
    {
      name: 'Усиленные перфорированные уголки 90×90 + анкер-шпильки М12',
      quantity: windAnchorKits,
      unit: 'компл.',
      note: `противоветровая фиксация стропил (${windUpliftDesignKpa} кПа отрыв) + ${mauerlatAnchorsCount} анкеров мауэрлата`,
    },
    ...(ridgeElements2m > 0
      ? [
          {
            name: 'Коньковая планка плоская/полукруглая (2.0 м)',
            quantity: ridgeElements2m,
            unit: 'шт.',
            note: `длина конька ${ridgeLengthM} м с нахлёстом 100 мм`,
          },
        ]
      : []),
    {
      name: 'Планки карнизные и ветровые/торцевые (2.0 м)',
      quantity: flashingElements2m,
      unit: 'шт.',
      note: `${kindLabel}: защита торцов и карнизов от ветрового подрыва`,
    },
    {
      name: 'Огнебиозащитный состав для стропил (1 группа)',
      quantity: antisepticLiters,
      unit: 'л',
      note: `обработка всего каркаса кровли (~${totalFramingTimberM3} м³ леса)`,
    },
  ];

  return {
    profile,
    pitchDeg,
    slopeFactor,
    horizontalAreaM2,
    slopesAreaM2,
    rafterLengthM,
    ridgeHeightM,
    ridgeLengthM,
    overlapPercentApplied,
    usefulAreaWithOverlapM2,
    sheetsCount,
    purchaseTotalAreaM2,
    membraneM2,
    membraneRolls75m2,
    screwsPerM2,
    screwsCount,
    ridgeElements2m,
    flashingElements2m,
    battenThicknessMm,
    battenTimberM3,
    windRegion,
    terrain,
    snowRegion,
    rafterSection,
    rafterSpacingMm,
    hasCollarTieOrPurlin,
    kTerrain,
    cWindPressure,
    cWindUplift,
    windPressureDesignKpa,
    windUpliftDesignKpa,
    windPeakKgM2,
    snowSlopeFactorMu,
    snowDesignSlopeKpa,
    totalNormalDesignKpa,
    effectiveSpanM,
    bendingStressMpa,
    allowableStressMpa,
    stressUtilizationPct,
    deflectionMm,
    deflectionAllowMm,
    deflectionUtilizationPct,
    maxUtilizationPct,
    isRafterSafe,
    raftersCount,
    rafterBoards6mCount,
    rafterVolumeM3,
    mauerlatVolumeM3,
    collarAndRidgeVolumeM3,
    totalFramingTimberM3,
    windAnchorKits,
    mauerlatAnchorsCount,
    antisepticLiters,
    summaryLines,
  };
}

export interface RafterRecommendation {
  rafterSectionId: RafterSectionId;
  rafterSpacingMm: number;
  hasCollarTieOrPurlin: boolean;
  maxUtilizationPct: number;
}

export function recommendRafterConfig(input: RoofingInput): RafterRecommendation {
  const candidates: Array<{
    rafterSectionId: RafterSectionId;
    rafterSpacingMm: number;
    hasCollarTieOrPurlin: boolean;
  }> = [
    { rafterSectionId: '50x150', rafterSpacingMm: 600, hasCollarTieOrPurlin: false },
    { rafterSectionId: '50x200', rafterSpacingMm: 600, hasCollarTieOrPurlin: false },
    { rafterSectionId: '50x200', rafterSpacingMm: 500, hasCollarTieOrPurlin: false },
    { rafterSectionId: '50x250', rafterSpacingMm: 600, hasCollarTieOrPurlin: false },
    { rafterSectionId: '50x250', rafterSpacingMm: 450, hasCollarTieOrPurlin: false },
    { rafterSectionId: '50x200', rafterSpacingMm: 600, hasCollarTieOrPurlin: true },
    { rafterSectionId: '50x250', rafterSpacingMm: 600, hasCollarTieOrPurlin: true },
    { rafterSectionId: '100x200', rafterSpacingMm: 500, hasCollarTieOrPurlin: true },
    { rafterSectionId: '100x200', rafterSpacingMm: 400, hasCollarTieOrPurlin: true },
  ];

  let bestFallback: RafterRecommendation | null = null;
  for (const cand of candidates) {
    const res = calculateRoofing({
      ...input,
      ...cand,
    });
    const current: RafterRecommendation = {
      ...cand,
      maxUtilizationPct: res.maxUtilizationPct,
    };
    if (!bestFallback || current.maxUtilizationPct < bestFallback.maxUtilizationPct) {
      bestFallback = current;
    }
    if (res.maxUtilizationPct <= 95) {
      return current;
    }
  }

  return bestFallback ?? {
    rafterSectionId: '100x200',
    rafterSpacingMm: 400,
    hasCollarTieOrPurlin: true,
    maxUtilizationPct: 100,
  };
}

export type ScreedMixType = 'sand_concrete_m300' | 'cps_m200' | 'cps_m150';
export type ScreedMeshType = 'mesh_100_3' | 'mesh_50_3' | 'mesh_100_4' | 'none';
export type ScreedBaseType = 'floating_film' | 'bonded_primer';
export type ScreedAreaInputMode = 'by_area' | 'by_dimensions';

export const SCREED_MIX_SPECS: Record<
  ScreedMixType,
  { label: string; kgPerM3: number; waterLPerKg: number }
> = {
  sand_concrete_m300: {
    label: 'Пескобетон М300 (универсальный / высокопрочный)',
    kgPerM3: 1950,
    waterLPerKg: 0.15,
  },
  cps_m200: {
    label: 'Сухая смесь ЦПС М200 (жилые помещения)',
    kgPerM3: 1850,
    waterLPerKg: 0.16,
  },
  cps_m150: {
    label: 'Сухая смесь ЦПС М150 (выравнивающая стяжка)',
    kgPerM3: 1800,
    waterLPerKg: 0.16,
  },
};

export const SCREED_MESH_SPECS: Record<
  ScreedMeshType,
  { label: string; shortLabel: string }
> = {
  mesh_100_3: { label: 'Сетка сварная Вр-1 100×100 мм Ø3 мм (карта 1×2 м)', shortLabel: '100×100 Ø3 мм' },
  mesh_50_3: { label: 'Сетка сварная Вр-1 50×50 мм Ø3 мм (под тёплый пол / нагрузку)', shortLabel: '50×50 Ø3 мм' },
  mesh_100_4: { label: 'Сетка дорожная 100×100 мм Ø4 мм (гараж / тяжёлый пол)', shortLabel: '100×100 Ø4 мм' },
  none: { label: 'Без металлической сетки (с фиброволокном)', shortLabel: 'Без сетки' },
};

export interface FloorScreedInput {
  areaInputMode: ScreedAreaInputMode;
  areaM2: number;
  customPerimeterM: number;
  lengthM: number;
  widthM: number;
  thicknessMm: number;
  mixType: ScreedMixType;
  bagWeightKg: 25 | 40 | 50;
  meshType: ScreedMeshType;
  baseType: ScreedBaseType;
  reservePercent: number;
}

export interface FloorScreedResult {
  areaM2: number;
  perimeterM: number;
  thicknessMm: number;
  volumeM3: number;
  volumeWithReserveM3: number;
  dryMixKg: number;
  bagsCount: number;
  waterLiters: number;
  meshAreaM2: number;
  meshSheets2m2: number;
  meshChairsCount: number;
  damperTapeMeters: number;
  damperTapeRolls25m: number;
  underlayFilmM2: number;
  primerLiters: number;
  summaryLines: EstimateLineItem[];
}

export function calculateFloorScreed(input: FloorScreedInput): FloorScreedResult {
  const thicknessMm = Math.min(200, Math.max(10, input.thicknessMm));
  const thicknessM = thicknessMm / 1000;
  const reserve = Math.min(25, Math.max(0, input.reservePercent));

  let areaM2 = 0;
  let perimeterM = 0;

  if (input.areaInputMode === 'by_dimensions') {
    const lengthM = Math.max(0.5, input.lengthM);
    const widthM = Math.max(0.5, input.widthM);
    areaM2 = round2(lengthM * widthM);
    perimeterM = round2(2 * (lengthM + widthM));
  } else {
    areaM2 = round2(Math.max(0.5, input.areaM2));
    perimeterM =
      input.customPerimeterM > 0
        ? round2(input.customPerimeterM)
        : round2(4 * Math.sqrt(areaM2));
  }

  const volumeM3 = round2(areaM2 * thicknessM);
  const volumeWithReserveM3 = round2(volumeM3 * (1 + reserve / 100));

  const mixSpec = SCREED_MIX_SPECS[input.mixType];
  const dryMixKg = Math.ceil(volumeWithReserveM3 * mixSpec.kgPerM3);
  const bagsCount = Math.ceil(dryMixKg / input.bagWeightKg);
  const waterLiters = Math.ceil(dryMixKg * mixSpec.waterLPerKg);

  // Reinforcing mesh: +12% overlap across sheets, standard card 1x2m (2 m2)
  const hasMesh = input.meshType !== 'none';
  const meshAreaM2 = hasMesh ? Math.ceil(areaM2 * 1.12) : 0;
  const meshSheets2m2 = hasMesh ? Math.ceil(meshAreaM2 / 2) : 0;
  const meshChairsCount = hasMesh ? Math.ceil(areaM2 * 4) : 0;

  // Perimeter damper tape +5% allowance
  const damperTapeMeters = Math.ceil(perimeterM * 1.05);
  const damperTapeRolls25m = Math.max(1, Math.ceil(damperTapeMeters / 25));

  const underlayFilmM2 = input.baseType === 'floating_film' ? Math.ceil(areaM2 * 1.15) : 0;
  const primerLiters = input.baseType === 'bonded_primer' ? Math.ceil(areaM2 * 0.25) : 0;

  const summaryLines: EstimateLineItem[] = [
    {
      name: `${mixSpec.label.split('(')[0].trim()}`,
      quantity: bagsCount,
      unit: `меш. (${input.bagWeightKg} кг)`,
      note: `слой ${thicknessMm} мм на ${areaM2} м² · всего ${dryMixKg} кг (${volumeWithReserveM3} м³), запас ${reserve}%`,
    },
    ...(hasMesh
      ? [
          {
            name: SCREED_MESH_SPECS[input.meshType].label,
            quantity: meshSheets2m2,
            unit: 'карт (2 м²)',
            note: `покрытие ${meshAreaM2} м² с перехлёстом 12% (+ ${meshChairsCount} фиксаторов)`,
          },
        ]
      : []),
    {
      name: `Демпферная лента 100×8 мм по периметру`,
      quantity: damperTapeMeters,
      unit: 'пог. м',
      note: `периметр ${perimeterM} м + 5% запас (~${damperTapeRolls25m} рул. по 25 м)`,
    },
    ...(underlayFilmM2 > 0
      ? [
          {
            name: 'Плёнка полиэтиленовая 150–200 мкм (подложка)',
            quantity: underlayFilmM2,
            unit: 'м²',
            note: 'укладка с перехлёстом полотен 15% и заводом на стены',
          },
        ]
      : [
          {
            name: 'Грунтовка глубокого проникновения (контактный слой)',
            quantity: primerLiters,
            unit: 'л',
            note: 'расход ~0.25 л/м² по обеспыленной плите',
          },
        ]),
  ];

  return {
    areaM2,
    perimeterM,
    thicknessMm,
    volumeM3,
    volumeWithReserveM3,
    dryMixKg,
    bagsCount,
    waterLiters,
    meshAreaM2,
    meshSheets2m2,
    meshChairsCount,
    damperTapeMeters,
    damperTapeRolls25m,
    underlayFilmM2,
    primerLiters,
    summaryLines,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
