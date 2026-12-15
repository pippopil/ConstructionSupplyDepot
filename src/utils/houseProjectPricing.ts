import type { EstimateLineItem } from './calculators';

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
  approxCostRub: number;
  checklist: string[];
}

export interface AnalyzedHouseProject {
  projectTitle: string;
  summary: string;
  detectedParams: Partial<HouseProjectParams>;
  rooms: Array<{ name: string; areaM2: number }>;
  structuralNotes: string[];
  steps: HouseRoadmapStep[];
  materialBreakdown: Array<{
    name: string;
    quantity: number;
    unit: string;
    approxCostRub: number;
  }>;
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

const WALL_BASE_PER_M2: Record<HouseWallMaterial, number> = {
  frame: 32000,
  timber: 39000,
  gasblock: 42000,
  brick: 51000,
};

const FOUNDATION_RATE_ON_FOOTPRINT: Record<HouseFoundationType, number> = {
  pile_grill: 10500,
  strip: 13500,
  slab: 17500,
};

const ROOF_RATE_ON_FOOTPRINT: Record<HouseRoofType, number> = {
  metal_tile: 8200,
  shingles: 10400,
  seam: 11800,
};

const REGION_MULTIPLIER: Record<HouseRegionTier, number> = {
  regional: 1.0,
  south_siberia: 1.08,
  moscow_spb: 1.28,
};

const FINISH_EXTRA_PER_M2: Record<HouseFinishLevel, { engineering: number; interior: number }> = {
  box: { engineering: 0, interior: 0 },
  whitebox: { engineering: 12500, interior: 11000 },
  turnkey: { engineering: 14500, interior: 27000 },
};

export function calculateHouseCostEstimate(params: HouseProjectParams): HouseCostEstimate {
  const area = Math.max(25, Math.min(800, params.areaM2));
  const regionMult = REGION_MULTIPLIER[params.regionTier];
  const contractorMult = params.executionMode === 'contractor' ? 1.16 : 1.0;
  const laborRatio = params.executionMode === 'contractor' ? 0.44 : 0.36;

  // Footprint depends on floors: 1-story covers full area, 1.5-story ~0.62, 2-story ~0.52
  const footprintFactor =
    params.floors === '1' ? 1.0 : params.floors === '1.5' ? 0.62 : 0.52;
  const footprintM2 = Math.round(area * footprintFactor);

  // Stage 1: Site prep & Foundation
  const foundationRaw =
    (footprintM2 * FOUNDATION_RATE_ON_FOOTPRINT[params.foundationType] + 180000) *
    regionMult *
    contractorMult;

  // Stage 2: Walls, partitions & floor slabs (2-story slightly more efficient per m2 than complex roof)
  const floorWallFactor = params.floors === '2' ? 1.04 : params.floors === '1.5' ? 0.98 : 0.94;
  const wallsRaw =
    area * WALL_BASE_PER_M2[params.wallMaterial] * floorWallFactor * 0.58 * regionMult * contractorMult;

  // Stage 3: Roof structure & covering (1-story has largest roof per m2 of living space)
  const roofAreaM2 = Math.round(footprintM2 * 1.32);
  const roofRaw =
    roofAreaM2 * ROOF_RATE_ON_FOOTPRINT[params.roofType] * regionMult * contractorMult;

  // Stage 4: Windows, entrance door & facade insulation/finish
  const windowsAndFacadeRaw =
    area * (params.wallMaterial === 'brick' ? 11500 : 10200) * regionMult * contractorMult;

  // Stage 5 & 6: Engineering & Interior finishing
  const finishExtras = FINISH_EXTRA_PER_M2[params.finishLevel];
  const engineeringRaw = area * finishExtras.engineering * regionMult * contractorMult;
  const interiorRaw = area * finishExtras.interior * regionMult * contractorMult;

  const round10k = (val: number) => Math.round(val / 10000) * 10000;

  const rawStages: Array<{
    id: string;
    title: string;
    description: string;
    total: number;
    durationWeeks: number;
    keyMaterials: string[];
  }> = [
    {
      id: 'foundation',
      title: 'Подготовка участка и фундамент',
      description: `Геология, разметка осей, земляные работы и устройство фундамента (${FOUNDATION_LABELS[params.foundationType]}), ввод гильз коммуникаций.`,
      total: round10k(foundationRaw),
      durationWeeks: params.foundationType === 'slab' ? 3 : 4,
      keyMaterials: ['Бетон М300', 'Арматура Ø12 мм', 'ЭППС / гидроизоляция', 'Песок и щебень'],
    },
    {
      id: 'walls',
      title: 'Коробка стен и перекрытия',
      description: `Возведение несущих стен (${WALL_MATERIAL_LABELS[params.wallMaterial]}), перемычки, армопояс и межэтажные/чердачные перекрытия.`,
      total: round10k(wallsRaw),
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
      total: round10k(roofRaw),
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
      total: round10k(windowsAndFacadeRaw),
      durationWeeks: 3,
      keyMaterials: ['Окна ПВХ 70 мм', 'Входная дверь', 'Фасадная штукатурка / сайдинг', 'Утеплитель'],
    },
  ];

  if (engineeringRaw > 0) {
    rawStages.push({
      id: 'engineering',
      title: 'Инженерные сети и коммуникации',
      description: 'Внутренняя разводка электрики, отопление (тёплый пол/радиаторы), котельная, водоснабжение, вентиляция и септик.',
      total: round10k(engineeringRaw),
      durationWeeks: 4,
      keyMaterials: ['Кабель ВВГнг-LS', 'Трубы PEX-a', 'Котёл и радиаторы', 'Автоматика щита'],
    });
  }

  if (interiorRaw > 0) {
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
      total: round10k(interiorRaw),
      durationWeeks: params.finishLevel === 'turnkey' ? 8 : 4,
      keyMaterials: ['Сухие смеси ЦПС и гипсовые', 'Шпаклёвка и грунтовка', 'Керамогранит и клей'],
    });
  }

  const totalExpectedRub = rawStages.reduce((acc, s) => acc + s.total, 0);
  const totalMinRub = round10k(totalExpectedRub * 0.9);
  const totalMaxRub = round10k(totalExpectedRub * 1.15);
  const costPerM2Rub = Math.round(totalExpectedRub / area);

  const stages: HouseCostStage[] = rawStages.map((s) => {
    const laborRub = round10k(s.total * laborRatio);
    const materialsRub = Math.max(0, s.total - laborRub);
    return {
      id: s.id,
      title: s.title,
      description: s.description,
      materialsRub,
      laborRub,
      totalRub: s.total,
      sharePercent: totalExpectedRub > 0 ? Math.round((s.total / totalExpectedRub) * 1000) / 10 : 0,
      durationWeeks: s.durationWeeks,
      keyMaterials: s.keyMaterials,
    };
  });

  const materialsTotalRub = stages.reduce((acc, s) => acc + s.materialsRub, 0);
  const laborTotalRub = stages.reduce((acc, s) => acc + s.laborRub, 0);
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
      approxCostRub: round10k(stages[1].materialsRub * 0.65),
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
  const stageCost = (id: string) =>
    estimate.stages.find((s) => s.id === id)?.totalRub ?? 0;

  const steps: HouseRoadmapStep[] = [
    {
      stepNumber: 1,
      phase: 'Подготовка',
      title: 'Геология, планировка участка и посадка дома',
      description:
        'Выполните инженерно-геологические изыскания (2–3 скважины), организуйте подъезд для миксеров, снимите плодородный слой и вынесите оси будущего дома с проверкой диагоналей.',
      duration: '1–2 недели',
      criticalNorm: 'СП 22.13330: отступ от границ участка не менее 3 м для жилого дома.',
      approxCostRub: Math.round(stageCost('foundation') * 0.15),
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
      approxCostRub: Math.round(stageCost('foundation') * 0.85),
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
      approxCostRub: stageCost('walls'),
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
      approxCostRub: stageCost('roof'),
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
      approxCostRub: stageCost('facade_windows'),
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
      approxCostRub: stageCost('engineering'),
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
      approxCostRub: stageCost('interior'),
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

