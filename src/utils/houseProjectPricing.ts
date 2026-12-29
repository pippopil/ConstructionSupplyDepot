import type { EstimateLineItem } from './calculators';
import {
  computeCompositeFootprint,
  type FootprintAnalysis,
  type FootprintShapeType,
  type FootprintZone,
} from './houseGeometry';

export type HouseFloors = '1' | '1.5' | '2';
export type HouseWallMaterial = 'gasblock' | 'brick' | 'frame' | 'timber';
export type HouseFoundationType = 'slab' | 'strip' | 'pile_grill';
export type HouseRoofType = 'metal_tile' | 'shingles' | 'seam';
export type HouseFinishLevel = 'box' | 'whitebox' | 'turnkey';
export type HouseRegionTier = 'regional' | 'south_siberia' | 'moscow_spb';
export type HouseExecutionMode = 'self_build' | 'contractor';

export interface HouseProjectParams {
  projectName: string;
  areaM2: number;
  floors: HouseFloors;
  wallMaterial: HouseWallMaterial;
  foundationType: HouseFoundationType;
  roofType: HouseRoofType;
  finishLevel: HouseFinishLevel;
  regionTier: HouseRegionTier;
  executionMode: HouseExecutionMode;
  shapeType?: FootprintShapeType;
  footprintZones?: FootprintZone[];
}

export interface HouseCostStage {
  id: string;
  title: string;
  description: string;
  materialsRub: number;
  laborRub: number;
  totalRub: number;
  sharePercent: number;
  durationWeeks: number;
  keyMaterials: string[];
}

export interface HouseCostEstimate {
  totalMinRub: number;
  totalExpectedRub: number;
  totalMaxRub: number;
  costPerM2Rub: number;
  materialsTotalRub: number;
  laborTotalRub: number;
  estimatedDurationMonths: number;
  stages: HouseCostStage[];
  estimatedMaterials: Array<{
    name: string;
    quantity: number;
    unit: string;
    approxCostRub: number;
    note?: string;
  }>;
}

export interface HouseRoadmapStep {
  stepNumber: number;
  phase: string;
  title: string;
  description: string;
  duration: string;
  criticalNorm: string;
  materialsCostRub?: number;
  laborCostRub?: number;
  approxCostRub: number;
  checklist: string[];
}

export interface AnalyzedHouseProject {
  projectTitle: string;
  summary: string;
  detectedParams: Partial<HouseProjectParams>;
  footprintAnalysis?: FootprintAnalysis;
  rooms: Array<{ name: string; areaM2: number }>;
  structuralNotes: string[];
  steps: HouseRoadmapStep[];
  materialBreakdown: Array<{
    name: string;
    quantity: number;
    unit: string;
    approxCostRub: number;
  }>;
  approxMaterialsPriceRub?: number;
  approxLaborPriceRub?: number;
  approxTotalPriceRub: number;
  risksAndTips: string[];
  analyzedAt: string;
  sourceLabel?: string;
}

export const WALL_MATERIAL_LABELS: Record<HouseWallMaterial, string> = {
  gasblock: 'Газобетон D400/D500',
  brick: 'Кирпич / тёплая керамика',
  frame: 'Каркасная технология',
  timber: 'Профилированный / клеёный брус',
};

export const FOUNDATION_LABELS: Record<HouseFoundationType, string> = {
  slab: 'Монолитная плита (УШП / DOW)',
  strip: 'Ленточный ж/б фундамент',
  pile_grill: 'Свайно-ростверковый фундамент',
};

export const ROOF_LABELS: Record<HouseRoofType, string> = {
  metal_tile: 'Металлочерепица (0.5 мм)',
  shingles: 'Гибкая битумная черепица',
  seam: 'Фальцевая кровля',
};

export const FINISH_LEVEL_LABELS: Record<HouseFinishLevel, string> = {
  box: 'Тёплый контур (коробка + окна + кровля)',
  whitebox: 'Предчистовая (White Box + инженерка)',
  turnkey: 'Под ключ (с чистовой отделкой)',
};

export const REGION_TIER_LABELS: Record<HouseRegionTier, string> = {
  regional: 'Регионы РФ (базовый индекс ×1.00)',
  south_siberia: 'Юг / Урал / Сибирь (индекс ×1.08)',
  moscow_spb: 'Москва / МО / СПб (индекс ×1.28)',
};

export const EXECUTION_MODE_LABELS: Record<HouseExecutionMode, string> = {
  self_build: 'Хозспособ / частные бригады (экономия на генподряде)',
  contractor: 'Строительная компания (договор подряда)',
};

const WALL_COST_PER_M2: Record<HouseWallMaterial, { materials: number; labor: number }> = {
  frame: { materials: 11200, labor: 6800 },
  timber: { materials: 14500, labor: 7800 },
  gasblock: { materials: 13500, labor: 8200 },
  brick: { materials: 17500, labor: 11500 },
};

const FOUNDATION_COST_ON_FOOTPRINT: Record<
  HouseFoundationType,
  { materialsPerM2: number; laborPerM2: number; prepMaterials: number; prepLabor: number }
> = {
  pile_grill: { materialsPerM2: 6500, laborPerM2: 4200, prepMaterials: 50000, prepLabor: 60000 },
  strip: { materialsPerM2: 8200, laborPerM2: 5400, prepMaterials: 60000, prepLabor: 70000 },
  slab: { materialsPerM2: 11200, laborPerM2: 6400, prepMaterials: 70000, prepLabor: 80000 },
};

const ROOF_COST_ON_SLOPE: Record<HouseRoofType, { materials: number; labor: number }> = {
  metal_tile: { materials: 3900, labor: 2900 },
  shingles: { materials: 5200, labor: 3600 },
  seam: { materials: 5800, labor: 4400 },
};

const REGION_MULTIPLIER: Record<HouseRegionTier, number> = {
  regional: 1.0,
  south_siberia: 1.08,
  moscow_spb: 1.28,
};

const FINISH_COST_PER_M2: Record<
  HouseFinishLevel,
  { engMaterials: number; engLabor: number; intMaterials: number; intLabor: number }
> = {
  box: { engMaterials: 0, engLabor: 0, intMaterials: 0, intLabor: 0 },
  whitebox: { engMaterials: 5500, engLabor: 4500, intMaterials: 4200, intLabor: 4600 },
  turnkey: { engMaterials: 6800, engLabor: 5400, intMaterials: 11500, intLabor: 11000 },
};

export function calculateHouseCostEstimate(params: HouseProjectParams): HouseCostEstimate {
  const compositeGeom =
    Array.isArray(params.footprintZones) && params.footprintZones.length > 0
      ? computeCompositeFootprint(params.footprintZones, params.floors)
      : null;

  const area = Math.max(
    25,
    Math.min(
      800,
      compositeGeom && compositeGeom.totalFloorsAreaM2 >= 25
        ? compositeGeom.totalFloorsAreaM2
        : params.areaM2
    )
  );
  const regionMult = REGION_MULTIPLIER[params.regionTier];
  // Contractor mode increases management/labor overhead (+28%) and supply logistics (+6%) independently
  const materialsModeMult = params.executionMode === 'contractor' ? 1.06 : 1.0;
  const laborModeMult = params.executionMode === 'contractor' ? 1.28 : 1.0;

  // Footprint depends on floors: 1-story covers full area, 1.5-story ~0.62, 2-story ~0.52
  const footprintFactor =
    params.floors === '1' ? 1.0 : params.floors === '1.5' ? 0.62 : 0.52;
  const footprintM2 =
    compositeGeom && compositeGeom.netFootprintM2 > 0
      ? Math.round(compositeGeom.netFootprintM2)
      : Math.round(area * footprintFactor);

  // Non-rectangular footprints (L/U/T-shape) have longer exterior walls & complex roof valleys
  const squareRefPerimeter = 4 * Math.sqrt(Math.max(1, footprintM2));
  const perimeterComplexity =
    compositeGeom && compositeGeom.approxPerimeterM > 0
      ? Math.max(0.98, Math.min(1.28, compositeGeom.approxPerimeterM / squareRefPerimeter))
      : 1.0;

  // Stage 1: Site prep & Foundation (materials and labor priced separately)
  const foundSpec = FOUNDATION_COST_ON_FOOTPRINT[params.foundationType];
  const foundGeomFactor =
    params.foundationType === 'strip' ? perimeterComplexity : 1 + (perimeterComplexity - 1) * 0.45;
  const foundationMaterialsRaw =
    (footprintM2 * foundSpec.materialsPerM2 * foundGeomFactor + foundSpec.prepMaterials) *
    regionMult *
    materialsModeMult;
  const foundationLaborRaw =
    (footprintM2 * foundSpec.laborPerM2 * foundGeomFactor + foundSpec.prepLabor) *
    regionMult *
    laborModeMult;

  // Stage 2: Walls, partitions & floor slabs
  const wallSpec = WALL_COST_PER_M2[params.wallMaterial];
  const floorWallFactor = params.floors === '2' ? 1.04 : params.floors === '1.5' ? 0.98 : 0.94;
  const wallGeomFactor = 1 + (perimeterComplexity - 1) * 0.45;
  const wallsMaterialsRaw =
    area * wallSpec.materials * floorWallFactor * wallGeomFactor * regionMult * materialsModeMult;
  const wallsLaborRaw =
    area * wallSpec.labor * floorWallFactor * wallGeomFactor * regionMult * laborModeMult;

  // Stage 3: Roof structure & covering
  const roofSpec = ROOF_COST_ON_SLOPE[params.roofType];
  const roofValleyFactor = 1.32 * (1 + (perimeterComplexity - 1) * 0.35);
  const roofAreaM2 = Math.round(footprintM2 * roofValleyFactor);
  const roofMaterialsRaw = roofAreaM2 * roofSpec.materials * regionMult * materialsModeMult;
  const roofLaborRaw = roofAreaM2 * roofSpec.labor * regionMult * laborModeMult;

  // Stage 4: Windows, entrance door & facade insulation/finish
  const windowsMaterialsRaw =
    area * (params.wallMaterial === 'brick' ? 6600 : 5800) * regionMult * materialsModeMult;
  const windowsLaborRaw =
    area * (params.wallMaterial === 'brick' ? 3200 : 2800) * regionMult * laborModeMult;

  // Stage 5 & 6: Engineering & Interior finishing
  const finishSpec = FINISH_COST_PER_M2[params.finishLevel];
  const engineeringMaterialsRaw = area * finishSpec.engMaterials * regionMult * materialsModeMult;
  const engineeringLaborRaw = area * finishSpec.engLabor * regionMult * laborModeMult;
  const interiorMaterialsRaw = area * finishSpec.intMaterials * regionMult * materialsModeMult;
  const interiorLaborRaw = area * finishSpec.intLabor * regionMult * laborModeMult;

  const round10k = (val: number) => Math.round(val / 10000) * 10000;

  const rawStages: Array<{
    id: string;
    title: string;
    description: string;
    materialsRub: number;
    laborRub: number;
    durationWeeks: number;
    keyMaterials: string[];
  }> = [
    {
      id: 'foundation',
      title: 'Подготовка участка и фундамент',
      description: `Геология, разметка осей, земляные работы и устройство фундамента (${FOUNDATION_LABELS[params.foundationType]}), ввод гильз коммуникаций.`,
      materialsRub: round10k(foundationMaterialsRaw),
      laborRub: round10k(foundationLaborRaw),
      durationWeeks: params.foundationType === 'slab' ? 3 : 4,
      keyMaterials: ['Бетон М300', 'Арматура Ø12 мм', 'ЭППС / гидроизоляция', 'Песок и щебень'],
    },
    {
      id: 'walls',
      title: 'Коробка стен и перекрытия',
      description: `Возведение несущих стен (${WALL_MATERIAL_LABELS[params.wallMaterial]}), перемычки, армопояс и межэтажные/чердачные перекрытия.`,
      materialsRub: round10k(wallsMaterialsRaw),
      laborRub: round10k(wallsLaborRaw),
      durationWeeks: params.floors === '1' ? 4 : 7,
      keyMaterials: [
        WALL_MATERIAL_LABELS[params.wallMaterial],
        'Клей / кладочный раствор',
        'Пиломатериал / ж/б плиты',
      ],
    },
    {
      id: 'roof',
      title: 'Кровельная система',
      description: `Монтаж стропильной системы (~${roofAreaM2} м²), гидро-ветрозащита, контробрешётка и покрытие (${ROOF_LABELS[params.roofType]}).`,
      materialsRub: round10k(roofMaterialsRaw),
      laborRub: round10k(roofLaborRaw),
      durationWeeks: 3,
      keyMaterials: [
        ROOF_LABELS[params.roofType],
        'Стропильная доска 50×200 мм',
        'Супердиффузионная мембрана',
        'Водосточная система',
      ],
    },
    {
      id: 'facade_windows',
      title: 'Окна, двери и фасад',
      description: 'Установка энергоэффективных ПВХ-окон, входной двери с терморазрывом, утепление и отделка фасада, отмостка.',
      materialsRub: round10k(windowsMaterialsRaw),
      laborRub: round10k(windowsLaborRaw),
      durationWeeks: 3,
      keyMaterials: ['Окна ПВХ 70 мм', 'Входная дверь', 'Фасадная штукатурка / сайдинг', 'Утеплитель'],
    },
  ];

  if (engineeringMaterialsRaw > 0 || engineeringLaborRaw > 0) {
    rawStages.push({
      id: 'engineering',
      title: 'Инженерные сети и коммуникации',
      description: 'Внутренняя разводка электрики, отопление (тёплый пол/радиаторы), котельная, водоснабжение, вентиляция и септик.',
      materialsRub: round10k(engineeringMaterialsRaw),
      laborRub: round10k(engineeringLaborRaw),
      durationWeeks: 4,
      keyMaterials: ['Кабель ВВГнг-LS', 'Трубы PEX-a', 'Котёл и радиаторы', 'Автоматика щита'],
    });
  }

  if (interiorMaterialsRaw > 0 || interiorLaborRaw > 0) {
    rawStages.push({
      id: 'interior',
      title:
        params.finishLevel === 'turnkey'
          ? 'Предчистовая и чистовая отделка'
          : 'Черновая и предчистовая отделка',
      description:
        params.finishLevel === 'turnkey'
          ? 'Стяжка пола, штукатурка, шпаклёвка, плитка, ламинат/кварцвинил, покраска, двери и сантехника.'
          : 'Стяжка пола, механизированная штукатурка стен, шпаклёвка под обои/покраску, откосы.',
      materialsRub: round10k(interiorMaterialsRaw),
      laborRub: round10k(interiorLaborRaw),
      durationWeeks: params.finishLevel === 'turnkey' ? 8 : 4,
      keyMaterials: ['Сухие смеси ЦПС и гипсовые', 'Шпаклёвка и грунтовка', 'Керамогранит и клей'],
    });
  }

  const materialsTotalRub = rawStages.reduce((acc, s) => acc + s.materialsRub, 0);
  const laborTotalRub = rawStages.reduce((acc, s) => acc + s.laborRub, 0);
  const totalExpectedRub = materialsTotalRub + laborTotalRub;
  const totalMinRub = round10k(totalExpectedRub * 0.9);
  const totalMaxRub = round10k(totalExpectedRub * 1.15);
  const costPerM2Rub = Math.round(totalExpectedRub / area);

  const stages: HouseCostStage[] = rawStages.map((s) => {
    const stageTotal = s.materialsRub + s.laborRub;
    return {
      id: s.id,
      title: s.title,
      description: s.description,
      materialsRub: s.materialsRub,
      laborRub: s.laborRub,
      totalRub: stageTotal,
      sharePercent: totalExpectedRub > 0 ? Math.round((stageTotal / totalExpectedRub) * 1000) / 10 : 0,
      durationWeeks: s.durationWeeks,
      keyMaterials: s.keyMaterials,
    };
  });

  const totalWeeks = stages.reduce((acc, s) => acc + s.durationWeeks, 0);
  const estimatedDurationMonths = Math.max(1, Math.round((totalWeeks / 4.2) * 10) / 10);

  // Rough physical material quantities scaled from house geometry
  const concreteM3 = Math.round(footprintM2 * (params.foundationType === 'slab' ? 0.28 : 0.22));
  const wallVolumeM3 = Math.round(area * 0.42);
  const insulationM2 = Math.round(roofAreaM2 * 1.1);

  const estimatedMaterials: HouseCostEstimate['estimatedMaterials'] = [
    {
      name: `Бетон М300 (${FOUNDATION_LABELS[params.foundationType]})`,
      quantity: concreteM3,
      unit: 'м³',
      approxCostRub: concreteM3 * 6800,
      note: `пятно застройки ~${footprintM2} м²`,
    },
    {
      name: `${WALL_MATERIAL_LABELS[params.wallMaterial]} (стеновой комплект)`,
      quantity: wallVolumeM3,
      unit: 'м³',
      approxCostRub: round10k(stages[1].materialsRub * 0.52),
      note: 'включая запас на подрезку 5%',
    },
    {
      name: `Кровельный материал (${ROOF_LABELS[params.roofType]})`,
      quantity: roofAreaM2,
      unit: 'м²',
      approxCostRub: round10k(stages[2].materialsRub * 0.55),
      note: 'площадь скатов с учётом свесов',
    },
    {
      name: 'Базальтовый утеплитель 150–200 мм (кровля/перекрытие)',
      quantity: insulationM2,
      unit: 'м²',
      approxCostRub: Math.round(insulationM2 * 650),
    },
    {
      name: 'Арматура А500С Ø12 мм (фундамент + армопояс)',
      quantity: Math.round(footprintM2 * 14),
      unit: 'пог. м',
      approxCostRub: Math.round(footprintM2 * 14 * 85),
    },
  ];

  return {
    totalMinRub,
    totalExpectedRub,
    totalMaxRub,
    costPerM2Rub,
    materialsTotalRub,
    laborTotalRub,
    estimatedDurationMonths,
    stages,
    estimatedMaterials,
  };
}

export function buildBaselineHouseRoadmap(
  params: HouseProjectParams,
  estimate: HouseCostEstimate
): HouseRoadmapStep[] {
  const stageById = (id: string) => estimate.stages.find((s) => s.id === id);

  const foundationStage = stageById('foundation');
  const foundationMat = foundationStage?.materialsRub ?? 0;
  const foundationLab = foundationStage?.laborRub ?? 0;
  const step1Mat = Math.round(foundationMat * 0.08);
  const step1Lab = Math.round(foundationLab * 0.18);
  const step2Mat = Math.max(0, foundationMat - step1Mat);
  const step2Lab = Math.max(0, foundationLab - step1Lab);

  const wallsStage = stageById('walls');
  const roofStage = stageById('roof');
  const facadeStage = stageById('facade_windows');
  const engStage = stageById('engineering');
  const intStage = stageById('interior');

  const steps: HouseRoadmapStep[] = [
    {
      stepNumber: 1,
      phase: 'Подготовка',
      title: 'Геология, планировка участка и посадка дома',
      description:
        'Выполните инженерно-геологические изыскания (2–3 скважины), организуйте подъезд для миксеров, снимите плодородный слой и вынесите оси будущего дома с проверкой диагоналей.',
      duration: '1–2 недели',
      criticalNorm: 'СП 22.13330: отступ от границ участка не менее 3 м для жилого дома.',
      materialsCostRub: step1Mat,
      laborCostRub: step1Lab,
      approxCostRub: step1Mat + step1Lab,
      checklist: [
        'Сделать геологию грунта и определить уровень грунтовых вод (УГВ)',
        'Оформить уведомление о начале строительства и подключить временное электричество',
        'Устроить дренаж / подъездную отсыпку для техники',
      ],
    },
    {
      stepNumber: 2,
      phase: 'Нулевой цикл',
      title: `Устройство фундамента (${FOUNDATION_LABELS[params.foundationType]})`,
      description:
        'Подготовка песчано-щебёночной подушки с послойным виброуплотнением, прокладка закладных труб под воду, канализацию и ввод кабеля, сборка опалубки и армокаркаса, заливка бетона с вибрированием.',
      duration: '2–3 недели',
      criticalNorm: 'СП 63.13330: бетон класса В22.5 (М300), защитный слой арматуры ≥ 40 мм.',
      materialsCostRub: step2Mat,
      laborCostRub: step2Lab,
      approxCostRub: step2Mat + step2Lab,
      checklist: [
        'Заложить гильзы канализации (уклон 2 см/м) и водопровода до заливки',
        'Уложить гидроизоляцию и утепление цоколя/отмостки',
        'Ухаживать за бетоном 7 дней (плёнка + полив при температуре выше +5 °C)',
      ],
    },
    {
      stepNumber: 3,
      phase: 'Коробка',
      title: `Возведение несущих стен (${WALL_MATERIAL_LABELS[params.wallMaterial]}) и перекрытий`,
      description:
        'Укладка горизонтальной отсечной гидроизоляции по фундаменту, кладка или сборка несущего контура с перевязкой швов и армированием подоконных/каждых 3–4 рядов, заливка монолитного армопояса и монтаж перекрытий.',
      duration: params.floors === '1' ? '4–5 недель' : '6–8 недель',
      criticalNorm: 'Отклонение стен по вертикали не более 5–10 мм на этаж; обязательный армопояс под мауэрлат.',
      materialsCostRub: wallsStage?.materialsRub ?? 0,
      laborCostRub: wallsStage?.laborRub ?? 0,
      approxCostRub: wallsStage?.totalRub ?? 0,
      checklist: [
        'Уложить 2 слоя рулонной гидроизоляции между фундаментом и стенами',
        'Выполнить армирование первого ряда, подоконных зон и устройство перемычек',
        'Залить замкнутый железобетонный армопояс перед монтажом перекрытия / кровли',
      ],
    },
    {
      stepNumber: 4,
      phase: 'Кровля',
      title: `Стропильная система и покрытие (${ROOF_LABELS[params.roofType]})`,
      description:
        'Антисептирование пиломатериалов, монтаж мауэрлата на шпильки, установка стропил с шагом 600 мм, укладка диффузионной мембраны, контробрешётки (вентзазор 50 мм) и финишного кровельного материала со снегозадержателями.',
      duration: '2–3 недели',
      criticalNorm: 'СП 17.13330: сквозной вентиляционный зазор под кровлей 40–50 мм.',
      materialsCostRub: roofStage?.materialsRub ?? 0,
      laborCostRub: roofStage?.laborRub ?? 0,
      approxCostRub: roofStage?.totalRub ?? 0,
      checklist: [
        'Обработать стропила и мауэрлат огнебиозащитой в 2 слоя',
        'Соблюсти вентзазор от карнизного свеса до конька и вывести проходки вентиляции',
        'Установить водосточную систему и снегозадержатели над входами',
      ],
    },
    {
      stepNumber: 5,
      phase: 'Закрытие контура',
      title: 'Остекление, входная дверь и фасадные работы',
      description:
        'Монтаж оконных блоков по ГОСТ с паро- и гидроизоляционными лентами, установка утеплённой входной двери, утепление/отделка фасада и устройство бетонной отмостки вокруг дома.',
      duration: '2–3 недели',
      criticalNorm: 'ГОСТ 30971: трёхслойный монтажный шов окон (ПСУЛ / пена / пароизоляция).',
      materialsCostRub: facadeStage?.materialsRub ?? 0,
      laborCostRub: facadeStage?.laborRub ?? 0,
      approxCostRub: facadeStage?.totalRub ?? 0,
      checklist: [
        'Проверить диагонали проёмов и установить подставочный профиль/тёплый отлив',
        'Смонтировать утеплённую отмостку шириной ≥ 80–100 см по периметру',
      ],
    },
  ];

  if (params.finishLevel !== 'box') {
    steps.push({
      stepNumber: 6,
      phase: 'Инженерия',
      title: 'Электрика, отопление, водоснабжение и вентиляция',
      description:
        'Штробление и прокладка негорючего кабеля ВВГнг-LS (розетки 3×2.5, свет 3×1.5), сборка электрощита с УЗО/дифавтоматами, разводка тёплого водяного пола и радиаторов, обвязка котельной, монтаж септика и скважины.',
      duration: '3–4 недели',
      criticalNorm: 'Опрессовка систем отопления давлением 1.5× рабочего перед заливкой стяжки.',
      materialsCostRub: engStage?.materialsRub ?? 0,
      laborCostRub: engStage?.laborRub ?? 0,
      approxCostRub: engStage?.totalRub ?? 0,
      checklist: [
        'Разделить линии розеток, света и мощных потребителей (плита, котёл, бойлер)',
        'Опрессовать контуры тёплого пола и воды до заливки полусухой стяжки',
        'Выполнить контур заземления и сфотографировать все скрытые трассы до заделки',
      ],
    });

    steps.push({
      stepNumber: 7,
      phase: 'Отделка',
      title:
        params.finishLevel === 'turnkey'
          ? 'Стяжка пола, штукатурка и чистовая отделка под ключ'
          : 'Стяжка пола, штукатурка и подготовка White Box',
      description:
        params.finishLevel === 'turnkey'
          ? 'Полусухая стяжка пола по маякам, выравнивание стен штукатуркой, шпаклёвка и покраска/обои, укладка плитки в санузлах, напольных покрытий, монтаж межкомнатных дверей, розеток и сантехники.'
          : 'Устройство полусухой стяжки пола, штукатурка стен по маякам с выведением углов 90° на кухне и в санузлах, шпаклёвка под финишное покрытие.',
      duration: params.finishLevel === 'turnkey' ? '6–8 недель' : '3–4 недели',
      criticalNorm: 'Остаточная влажность цементной стяжки перед укладкой ламината ≤ 2–3%.',
      materialsCostRub: intStage?.materialsRub ?? 0,
      laborCostRub: intStage?.laborRub ?? 0,
      approxCostRub: intStage?.totalRub ?? 0,
      checklist: [
        'Высушить стяжку (21–28 дней) и прогрунтовать основания перед финишным покрытием',
        'Выполнить обмазочную гидроизоляцию полов и мокрых зон стен в санузлах',
        'Установить чистовую сантехнику, освещение и протестировать все инженерные системы',
      ],
    });
  }

  return steps;
}

export function formatRub(amount: number): string {
  return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
}

export function toProjectEstimateLines(
  materials: Array<{ name: string; quantity: number; unit: string; approxCostRub: number; note?: string }>
): EstimateLineItem[] {
  return materials.map((m) => ({
    name: m.name,
    quantity: m.quantity,
    unit: m.unit,
    note: [m.note, m.approxCostRub > 0 ? `~${formatRub(m.approxCostRub)}` : '']
      .filter(Boolean)
      .join(' · '),
  }));
}

export interface HouseBudgetStepPoint {
  stepNumber: number;
  stepLabel: string;
  phase: string;
  plannedRub: number;
  actualRub: number;
  cumulativePlannedRub: number;
  cumulativeActualRub: number;
}

export interface HouseBudgetProgress {
  plannedTotalRub: number;
  actualTotalRub: number;
  remainingRub: number;
  varianceRub: number;
  filledStepsCount: number;
  points: HouseBudgetStepPoint[];
}

export function buildHouseBudgetProgress(
  steps: HouseRoadmapStep[],
  actualStepCosts: Record<string, number>,
  stepScopeKey: string
): HouseBudgetProgress {
  let cumulativePlanned = 0;
  let cumulativeActual = 0;
  let filledStepsCount = 0;

  const points: HouseBudgetStepPoint[] = steps.map((step) => {
    const key = `${stepScopeKey}:${step.stepNumber}`;
    const rawActual = actualStepCosts[key];
    const actualRub =
      typeof rawActual === 'number' && Number.isFinite(rawActual) && rawActual > 0
        ? Math.round(rawActual)
        : 0;
    if (actualRub > 0) {
      filledStepsCount += 1;
    }
    const plannedRub = Math.max(0, Math.round(step.approxCostRub));
    cumulativePlanned += plannedRub;
    cumulativeActual += actualRub;

    return {
      stepNumber: step.stepNumber,
      stepLabel: `Шаг ${step.stepNumber}`,
      phase: step.phase,
      plannedRub,
      actualRub,
      cumulativePlannedRub: cumulativePlanned,
      cumulativeActualRub: cumulativeActual,
    };
  });

  const plannedTotalRub = cumulativePlanned;
  const actualTotalRub = cumulativeActual;

  return {
    plannedTotalRub,
    actualTotalRub,
    remainingRub: plannedTotalRub - actualTotalRub,
    varianceRub: actualTotalRub - plannedTotalRub,
    filledStepsCount,
    points,
  };
}

function inferStageMaterialShare(phaseOrTitle: string): number {
  const lower = phaseOrTitle.toLowerCase();
  if (/окн|двер|остекл|фасад/.test(lower)) return 0.68;
  if (/фундамент|плит|лент|сва|нулев/.test(lower)) return 0.62;
  if (/короб|стен|кладк|каркас|брус/.test(lower)) return 0.62;
  if (/кровл|крыш|стропил/.test(lower)) return 0.56;
  if (/инженер|электр|отопл|водоснаб|котел/.test(lower)) return 0.54;
  if (/отделк|стяжк|штукатур|чистов/.test(lower)) return 0.48;
  if (/подготов|геолог|размет|участ/.test(lower)) return 0.35;
  return 0.58;
}

/**
 * Reconciles AI-analyzed step materials & labor costs so that for every step:
 * materialsCostRub + laborCostRub === approxCostRub
 * and project-level approxMaterialsPriceRub + approxLaborPriceRub === approxTotalPriceRub.
 */
export function reconcileAnalyzedBudget(input: {
  steps: HouseRoadmapStep[];
  rawMaterialsTotalRub?: number;
  rawLaborTotalRub?: number;
  rawTotalRub?: number;
}): {
  steps: HouseRoadmapStep[];
  approxMaterialsPriceRub: number;
  approxLaborPriceRub: number;
  approxTotalPriceRub: number;
} {
  let normalizedSteps = input.steps.map((s) => {
    const rawMat =
      typeof s.materialsCostRub === 'number' && Number.isFinite(s.materialsCostRub) && s.materialsCostRub >= 0
        ? Math.round(s.materialsCostRub)
        : undefined;
    const rawLab =
      typeof s.laborCostRub === 'number' && Number.isFinite(s.laborCostRub) && s.laborCostRub >= 0
        ? Math.round(s.laborCostRub)
        : undefined;
    const rawTotal =
      typeof s.approxCostRub === 'number' && Number.isFinite(s.approxCostRub) && s.approxCostRub > 0
        ? Math.round(s.approxCostRub)
        : 0;

    let materialsCostRub = 0;
    let laborCostRub = 0;

    if (rawMat !== undefined && rawLab !== undefined && rawMat + rawLab > 0) {
      materialsCostRub = rawMat;
      laborCostRub = rawLab;
    } else if (rawTotal > 0) {
      const share = inferStageMaterialShare(`${s.phase} ${s.title}`);
      materialsCostRub = Math.round(rawTotal * share);
      laborCostRub = Math.max(0, rawTotal - materialsCostRub);
    }

    return {
      ...s,
      materialsCostRub,
      laborCostRub,
      approxCostRub: materialsCostRub + laborCostRub,
    };
  });

  const sumStepMat = normalizedSteps.reduce((acc, s) => acc + (s.materialsCostRub ?? 0), 0);
  const sumStepLab = normalizedSteps.reduce((acc, s) => acc + (s.laborCostRub ?? 0), 0);

  if (sumStepMat + sumStepLab > 0) {
    return {
      steps: normalizedSteps,
      approxMaterialsPriceRub: sumStepMat,
      approxLaborPriceRub: sumStepLab,
      approxTotalPriceRub: sumStepMat + sumStepLab,
    };
  }

  // Fallback if steps lacked per-step prices, but root totals exist
  const rootMat =
    typeof input.rawMaterialsTotalRub === 'number' && Number.isFinite(input.rawMaterialsTotalRub) && input.rawMaterialsTotalRub > 0
      ? Math.round(input.rawMaterialsTotalRub)
      : 0;
  const rootLab =
    typeof input.rawLaborTotalRub === 'number' && Number.isFinite(input.rawLaborTotalRub) && input.rawLaborTotalRub > 0
      ? Math.round(input.rawLaborTotalRub)
      : 0;
  const rootTotal =
    typeof input.rawTotalRub === 'number' && Number.isFinite(input.rawTotalRub) && input.rawTotalRub > 0
      ? Math.round(input.rawTotalRub)
      : 0;

  let approxMaterialsPriceRub = rootMat;
  let approxLaborPriceRub = rootLab;
  if (approxMaterialsPriceRub + approxLaborPriceRub === 0 && rootTotal > 0) {
    approxMaterialsPriceRub = Math.round(rootTotal * 0.58);
    approxLaborPriceRub = Math.max(0, rootTotal - approxMaterialsPriceRub);
  }

  const approxTotalPriceRub = approxMaterialsPriceRub + approxLaborPriceRub;
  if (normalizedSteps.length > 0 && approxTotalPriceRub > 0) {
    const count = normalizedSteps.length;
    const perMat = Math.floor(approxMaterialsPriceRub / count);
    const perLab = Math.floor(approxLaborPriceRub / count);
    let remMat = approxMaterialsPriceRub - perMat * count;
    let remLab = approxLaborPriceRub - perLab * count;

    normalizedSteps = normalizedSteps.map((s) => {
      const m = perMat + (remMat > 0 ? 1 : 0);
      const l = perLab + (remLab > 0 ? 1 : 0);
      if (remMat > 0) remMat -= 1;
      if (remLab > 0) remLab -= 1;
      return {
        ...s,
        materialsCostRub: m,
        laborCostRub: l,
        approxCostRub: m + l,
      };
    });
  }

  return {
    steps: normalizedSteps,
    approxMaterialsPriceRub,
    approxLaborPriceRub,
    approxTotalPriceRub,
  };
}

export interface DisplayedHouseBudgetSummary {
  source: 'analysis' | 'parametric';
  materialsTotalRub: number;
  laborTotalRub: number;
  totalExpectedRub: number;
  totalMinRub: number;
  totalMaxRub: number;
  costPerM2Rub: number;
  materialsSharePercent: number;
  laborSharePercent: number;
  stages: HouseCostStage[];
  steps: HouseRoadmapStep[];
}

/**
 * Unifies the displayed budget across KPI cards, Stage Breakdown table, and Roadmap steps
 * so Materials + Labor ALWAYS equals Total everywhere in the UI.
 */
export function buildDisplayedHouseBudgetSummary(
  areaM2: number,
  parametricEstimate: HouseCostEstimate,
  baselineSteps: HouseRoadmapStep[],
  analysis: AnalyzedHouseProject | null
): DisplayedHouseBudgetSummary {
  const safeArea = Math.max(25, areaM2);

  if (analysis && (analysis.approxTotalPriceRub > 0 || analysis.steps.length > 0)) {
    const reconciled = reconcileAnalyzedBudget({
      steps: analysis.steps,
      rawMaterialsTotalRub: analysis.approxMaterialsPriceRub,
      rawLaborTotalRub: analysis.approxLaborPriceRub,
      rawTotalRub: analysis.approxTotalPriceRub,
    });

    const totalExpected = reconciled.approxTotalPriceRub;
    if (totalExpected > 0) {
      const stages: HouseCostStage[] = reconciled.steps.map((s) => {
        const mat = s.materialsCostRub ?? 0;
        const lab = s.laborCostRub ?? 0;
        const tot = mat + lab;
        return {
          id: `ai-step-${s.stepNumber}`,
          title: s.title,
          description: s.description,
          materialsRub: mat,
          laborRub: lab,
          totalRub: tot,
          sharePercent: Math.round((tot / totalExpected) * 1000) / 10,
          durationWeeks: 0,
          keyMaterials: [],
        };
      });

      const materialsSharePercent = Math.round((reconciled.approxMaterialsPriceRub / totalExpected) * 100);
      return {
        source: 'analysis',
        materialsTotalRub: reconciled.approxMaterialsPriceRub,
        laborTotalRub: reconciled.approxLaborPriceRub,
        totalExpectedRub: totalExpected,
        totalMinRub: Math.round((totalExpected * 0.9) / 10000) * 10000,
        totalMaxRub: Math.round((totalExpected * 1.15) / 10000) * 10000,
        costPerM2Rub: Math.round(totalExpected / safeArea),
        materialsSharePercent,
        laborSharePercent: Math.max(0, 100 - materialsSharePercent),
        stages,
        steps: reconciled.steps,
      };
    }
  }

  const total = parametricEstimate.totalExpectedRub;
  const materialsSharePercent =
    total > 0 ? Math.round((parametricEstimate.materialsTotalRub / total) * 100) : 58;

  return {
    source: 'parametric',
    materialsTotalRub: parametricEstimate.materialsTotalRub,
    laborTotalRub: parametricEstimate.laborTotalRub,
    totalExpectedRub: total,
    totalMinRub: parametricEstimate.totalMinRub,
    totalMaxRub: parametricEstimate.totalMaxRub,
    costPerM2Rub: parametricEstimate.costPerM2Rub,
    materialsSharePercent,
    laborSharePercent: Math.max(0, 100 - materialsSharePercent),
    stages: parametricEstimate.stages,
    steps: baselineSteps,
  };
}

export type StageCostChartMetric = 'total' | 'materials' | 'labor';

export interface HouseStageChartDatum {
  id: string;
  title: string;
  shortLabel: string;
  materialsRub: number;
  laborRub: number;
  totalRub: number;
  /** Value plotted according to the active metric ('total' | 'materials' | 'labor'). */
  value: number;
  /** Share (%) of the currently selected metric total. */
  sharePercent: number;
  /** Share (%) of materials inside this specific stage. */
  materialsShareInStage: number;
  /** Share (%) of labor inside this specific stage. */
  laborShareInStage: number;
  durationWeeks: number;
  color: string;
}

export interface HouseStageChartSummary {
  metric: StageCostChartMetric;
  totalRub: number;
  data: HouseStageChartDatum[];
}

const BASELINE_STAGE_SHORT_LABELS: Record<string, string> = {
  foundation: 'Фундамент',
  walls: 'Коробка',
  roof: 'Кровля',
  facade_windows: 'Окна/фасад',
  engineering: 'Инженерия',
  interior: 'Отделка',
};

const STAGE_CHART_COLORS = [
  '#0F172A', // deep slate
  '#1D4ED8', // engineering blue
  '#C2410C', // safety terracotta
  '#0F766E', // steel teal
  '#B45309', // warm amber
  '#475569', // muted slate
  '#0369A1', // cobalt
  '#9A3412', // burnt orange
];

function buildShortStageLabel(stage: HouseCostStage, index: number): string {
  const mapped = BASELINE_STAGE_SHORT_LABELS[stage.id];
  if (mapped) return mapped;

  const cleaned = stage.title.replace(/\([^)]*\)/g, '').trim();
  if (!cleaned) return `Этап ${index + 1}`;
  if (cleaned.length <= 13) return cleaned;

  const words = cleaned.split(/\s+/);
  let label = words[0];
  if (label.length > 12) {
    return `${label.slice(0, 11)}…`;
  }
  if (words.length > 1 && `${label} ${words[1]}`.length <= 13) {
    label = `${label} ${words[1]}`;
  }
  return `${label.replace(/[.,;:]+$/, '')}…`;
}

export function formatCompactRubAxis(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    const num = value / 1_000_000;
    return `${Number.isInteger(num) ? num : num.toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(Math.round(value));
}

/**
 * Prepares normalized chart points for Recharts BarChart & PieChart in HouseProjectView.
 * Recomputes shares relative to the active metric ('total' | 'materials' | 'labor').
 */
export function buildStageCostChartData(
  stages: HouseCostStage[],
  metric: StageCostChartMetric = 'total'
): HouseStageChartSummary {
  const safeStages = stages.map((s) => ({
    ...s,
    materialsRub: Number.isFinite(s.materialsRub) && s.materialsRub > 0 ? s.materialsRub : 0,
    laborRub: Number.isFinite(s.laborRub) && s.laborRub > 0 ? s.laborRub : 0,
    totalRub: Number.isFinite(s.totalRub) && s.totalRub > 0 ? s.totalRub : 0,
  }));

  const pickValue = (s: HouseCostStage) => {
    if (metric === 'materials') return s.materialsRub;
    if (metric === 'labor') return s.laborRub;
    return s.materialsRub + s.laborRub > 0 ? s.materialsRub + s.laborRub : s.totalRub;
  };

  const totalRub = safeStages.reduce((acc, s) => acc + pickValue(s), 0);

  const data: HouseStageChartDatum[] = safeStages.map((s, idx) => {
    const stageTotal = s.materialsRub + s.laborRub > 0 ? s.materialsRub + s.laborRub : s.totalRub;
    const value = pickValue(s);
    const materialsShareInStage =
      stageTotal > 0 ? Math.round((s.materialsRub / stageTotal) * 100) : 0;

    return {
      id: s.id,
      title: s.title,
      shortLabel: buildShortStageLabel(s, idx),
      materialsRub: s.materialsRub,
      laborRub: s.laborRub,
      totalRub: stageTotal,
      value,
      sharePercent: totalRub > 0 ? Math.round((value / totalRub) * 1000) / 10 : 0,
      materialsShareInStage,
      laborShareInStage: stageTotal > 0 ? Math.max(0, 100 - materialsShareInStage) : 0,
      durationWeeks: s.durationWeeks,
      color: STAGE_CHART_COLORS[idx % STAGE_CHART_COLORS.length],
    };
  });

  return {
    metric,
    totalRub,
    data,
  };
}
