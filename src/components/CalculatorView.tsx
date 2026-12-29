import React, { useMemo, useState, useEffect, Suspense, lazy } from 'react';
import { Plus, Check, RotateCcw, ArrowLeftRight, Scan, Wind, ShieldCheck, AlertTriangle } from 'lucide-react';
import {
  MASONRY_UNITS,
  calculateMasonry,
  calculateFoundationConcrete,
  calculateFloorScreed,
  SCREED_MIX_SPECS,
  SCREED_MESH_SPECS,
  calculateConcreteOrScreed,
  ROOFING_PROFILES,
  WIND_REGIONS,
  WIND_TERRAINS,
  SNOW_REGIONS,
  RAFTER_SECTIONS,
  calculateRoofing,
  recommendRafterConfig,
  calculateDrywall,
  calculatePlasterAndPaint,
  calculateTile,
  calculateTimber,
  calculateLighting,
  ROOM_LIGHTING_PRESETS,
  type BrickThicknessMode,
  type FoundationType,
  type FoundationConcreteGrade,
  type ScreedMixType,
  type ScreedMeshType,
  type ScreedBaseType,
  type ScreedAreaInputMode,
  type ConcreteMode,
  type ConcreteGrade,
  type RoofingAreaInputMode,
  type RoofGeometryType,
  type WindRegionId,
  type WindTerrainType,
  type SnowRegionId,
  type RafterSectionId,
  type DrywallMode,
  type EstimateLineItem,
  type RoomLightingType,
  type WallToneReflectance,
} from '../utils/calculators';
import { BlueprintDiagram, type CalculatorTabId } from './BlueprintDiagram';
import { UnitConverterPanel } from './UnitConverterPanel';
import type { AppliedWallDimensions } from './PhotoWallMeasurePanel';
import type { SavedEstimateBlock } from '../types/estimate';

const PhotoWallMeasurePanel = lazy(() =>
  import('./PhotoWallMeasurePanel').then((m) => ({ default: m.PhotoWallMeasurePanel }))
);

interface CalculatorViewProps {
  initialTab?: CalculatorTabId;
  onAddToEstimate: (block: Omit<SavedEstimateBlock, 'id' | 'createdAt'>) => void;
}

const TABS: Array<{ id: CalculatorTabId; label: string; subtitle: string }> = [
  { id: 'masonry', label: 'Кирпич и блоки', subtitle: 'Стены, перегородки, клей/раствор' },
  { id: 'foundation', label: 'Бетон фундамента', subtitle: 'Лента и плита, запас 5–10%' },
  { id: 'screed', label: 'Стяжка пола', subtitle: 'Пескобетон, сетка, лента' },
  { id: 'concrete', label: 'Бетон и раствор', subtitle: 'Плита, отмостка, самомес' },
  { id: 'roofing', label: 'Кровля и стропила', subtitle: 'Покрытие, ветер, стропила' },
  { id: 'drywall', label: 'Перегородки ГКЛ', subtitle: 'Профили ПН/ПС, листы, минвата' },
  { id: 'finishing', label: 'Отделка и краска', subtitle: 'Смеси, маяки, грунт' },
  { id: 'tile', label: 'Плитка и клей', subtitle: 'Раскладка, клей C1/C2, затирка' },
  { id: 'timber', label: 'Доска и брус', subtitle: 'Кубатура, лаги, стропила, антисептик' },
  { id: 'lighting', label: 'Освещение', subtitle: 'Светильники, люксы, мощность' },
];

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  initialTab = 'masonry',
  onAddToEstimate,
}) => {
  const [activeTab, setActiveTab] = useState<CalculatorTabId>(initialTab);
  const [objectTitle, setObjectTitle] = useState('');
  const [justAdded, setJustAdded] = useState(false);
  const [showPhotoMeasure, setShowPhotoMeasure] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // 1. Masonry state
  const [wallLengthM, setWallLengthM] = useState(6);
  const [wallHeightM, setWallHeightM] = useState(2.8);
  const [openingsAreaM2, setOpeningsAreaM2] = useState(2.4);
  const [masonryUnitId, setMasonryUnitId] = useState('gasblock_600_250_200');
  const [brickThickness, setBrickThickness] = useState<BrickThicknessMode>('1');
  const [masonryJointMm, setMasonryJointMm] = useState(2);
  const [masonryReserve, setMasonryReserve] = useState(5);

  const selectedMasonryUnit = useMemo(
    () => MASONRY_UNITS.find((u) => u.id === masonryUnitId) ?? MASONRY_UNITS[0],
    [masonryUnitId]
  );

  // 2. Foundation Concrete state (strip & slab with 5-10% reserve)
  const [fndType, setFndType] = useState<FoundationType>('strip');
  const [fndHouseLenM, setFndHouseLenM] = useState(10);
  const [fndHouseWidM, setFndHouseWidM] = useState(8);
  const [fndInternalM, setFndInternalM] = useState(8);
  const [fndStripWidCm, setFndStripWidCm] = useState(40);
  const [fndStripHeightCm, setFndStripHeightCm] = useState(120);
  const [fndSlabLenM, setFndSlabLenM] = useState(10);
  const [fndSlabWidM, setFndSlabWidM] = useState(8);
  const [fndSlabThickCm, setFndSlabThickCm] = useState(25);
  const [fndRibsLenM, setFndRibsLenM] = useState(0);
  const [fndRibsWidCm, setFndRibsWidCm] = useState(30);
  const [fndRibsDepthCm, setFndRibsDepthCm] = useState(20);
  const [fndGrade, setFndGrade] = useState<FoundationConcreteGrade>('M300');
  const [fndReserve, setFndReserve] = useState(7);

  // 2b. Floor Screed state (sand-concrete, mesh, damper tape)
  const [screedAreaMode, setScreedAreaMode] = useState<ScreedAreaInputMode>('by_area');
  const [screedAreaM2, setScreedAreaM2] = useState(20);
  const [screedCustomPerimM, setScreedCustomPerimM] = useState(0);
  const [screedLenM, setScreedLenM] = useState(5);
  const [screedWidM, setScreedWidM] = useState(4);
  const [screedThicknessMm, setScreedThicknessMm] = useState(50);
  const [screedMixType, setScreedMixType] = useState<ScreedMixType>('sand_concrete_m300');
  const [screedBagKg, setScreedBagKg] = useState<25 | 40 | 50>(40);
  const [screedMeshType, setScreedMeshType] = useState<ScreedMeshType>('mesh_100_3');
  const [screedBaseType, setScreedBaseType] = useState<ScreedBaseType>('floating_film');
  const [screedReserve, setScreedReserve] = useState(5);

  // 3. Concrete & Screed state
  const [concreteMode, setConcreteMode] = useState<ConcreteMode>('slab');
  const [concLengthM, setConcLengthM] = useState(5);
  const [concWidthM, setConcWidthM] = useState(4);
  const [concThicknessCm, setConcThicknessCm] = useState(15);
  const [concGrade, setConcGrade] = useState<ConcreteGrade>('M300');
  const [concBagKg, setConcBagKg] = useState<25 | 40 | 50>(25);
  const [concReserve, setConcReserve] = useState(5);

  // 4. Roofing & Rafter Wind Engineering state
  const [roofProfileId, setRoofProfileId] = useState('metal_tile_monterrey');
  const [roofAreaMode, setRoofAreaMode] = useState<RoofingAreaInputMode>('by_footprint');
  const [roofGeometry, setRoofGeometry] = useState<RoofGeometryType>('gable');
  const [roofHouseLenM, setRoofHouseLenM] = useState(10);
  const [roofHouseWidM, setRoofHouseWidM] = useState(8);
  const [roofOverhangCm, setRoofOverhangCm] = useState(50);
  const [roofDirectAreaM2, setRoofDirectAreaM2] = useState(120);
  const [roofPitchDeg, setRoofPitchDeg] = useState(30);
  const [roofOverlapPct, setRoofOverlapPct] = useState(12);
  const [roofSheetLenM, setRoofSheetLenM] = useState(3.5);
  const [roofWindZone, setRoofWindZone] = useState<WindRegionId>('II');
  const [roofTerrainType, setRoofTerrainType] = useState<WindTerrainType>('B');
  const [roofSnowZone, setRoofSnowZone] = useState<SnowRegionId>('III');
  const [roofBuildingHeightM, setRoofBuildingHeightM] = useState(6);
  const [roofRafterSectionId, setRoofRafterSectionId] = useState<RafterSectionId>('50x200');
  const [roofRafterSpacingMm, setRoofRafterSpacingMm] = useState(600);
  const [roofHasCollarTie, setRoofHasCollarTie] = useState(false);

  // 3. Drywall state
  const [dwLengthM, setDwLengthM] = useState(4.5);
  const [dwHeightM, setDwHeightM] = useState(2.7);
  const [dwOpeningsM2, setDwOpeningsM2] = useState(1.8);
  const [dwMode, setDwMode] = useState<DrywallMode>('partition_double');
  const [dwSheetH, setDwSheetH] = useState<2.5 | 3.0>(2.5);
  const [dwSpacing, setDwSpacing] = useState<400 | 600>(600);
  const [dwReserve, setDwReserve] = useState(10);

  // 4. Plaster & Paint state
  const [finLengthM, setFinLengthM] = useState(4.5);
  const [finWidthM, setFinWidthM] = useState(3.5);
  const [finHeightM, setFinHeightM] = useState(2.7);
  const [finOpeningsM2, setFinOpeningsM2] = useState(3.5);
  const [finIncludeCeiling, setFinIncludeCeiling] = useState(false);
  const [finPlasterMm, setFinPlasterMm] = useState(15);
  const [finPlasterType, setFinPlasterType] = useState<'gypsum' | 'cement'>('gypsum');
  const [finPaintLayers, setFinPaintLayers] = useState<1 | 2 | 3>(2);
  const [finPaintCoverage, setFinPaintCoverage] = useState(10);
  const [finReserve, setFinReserve] = useState(5);

  // 5. Tile state
  const [tileAreaL, setTileAreaL] = useState(3.2);
  const [tileAreaW, setTileAreaW] = useState(2.4);
  const [tileLenCm, setTileLenCm] = useState(60);
  const [tileWidCm, setTileWidCm] = useState(60);
  const [tileJointMm, setTileJointMm] = useState(2);
  const [tileLayout, setTileLayout] = useState<'straight' | 'diagonal'>('straight');
  const [tileReserve, setTileReserve] = useState(10);

  // 6. Timber state
  const [timberMode, setTimberMode] = useState<'volume_convert' | 'joists_or_rafters'>('joists_or_rafters');
  const [timberThickMm, setTimberThickMm] = useState(50);
  const [timberWidthMm, setTimberWidthMm] = useState(150);
  const [timberLenM, setTimberLenM] = useState(6);
  const [timberQtyMode, setTimberQtyMode] = useState<'by_m3' | 'by_pieces'>('by_m3');
  const [timberInputVal, setTimberInputVal] = useState(2);
  const [timberAreaLenM, setTimberAreaLenM] = useState(8);
  const [timberSpacingMm, setTimberSpacingMm] = useState(600);
  const [timberIncludeBatten, setTimberIncludeBatten] = useState(true);

  // 7. Lighting state
  const [lightRoomType, setLightRoomType] = useState<RoomLightingType>('living');
  const [lightLenM, setLightLenM] = useState(5.2);
  const [lightWidM, setLightWidM] = useState(3.8);
  const [lightHeightM, setLightHeightM] = useState(2.7);
  const [lightTargetLux, setLightTargetLux] = useState(150);
  const [lightLampLumens, setLightLampLumens] = useState(800);
  const [lightLampPowerW, setLightLampPowerW] = useState(10);
  const [lightWallTone, setLightWallTone] = useState<WallToneReflectance>('light');

  const masonryRes = useMemo(
    () =>
      calculateMasonry({
        wallLengthM,
        wallHeightM,
        openingsAreaM2,
        unitId: masonryUnitId,
        brickThickness,
        jointMm: masonryJointMm,
        reservePercent: masonryReserve,
      }),
    [wallLengthM, wallHeightM, openingsAreaM2, masonryUnitId, brickThickness, masonryJointMm, masonryReserve]
  );

  const foundationRes = useMemo(
    () =>
      calculateFoundationConcrete({
        foundationType: fndType,
        houseLengthM: fndHouseLenM,
        houseWidthM: fndHouseWidM,
        internalWallsLengthM: fndInternalM,
        stripWidthCm: fndStripWidCm,
        stripHeightCm: fndStripHeightCm,
        slabLengthM: fndSlabLenM,
        slabWidthM: fndSlabWidM,
        slabThicknessCm: fndSlabThickCm,
        ribsLengthM: fndRibsLenM,
        ribsWidthCm: fndRibsWidCm,
        ribsExtraDepthCm: fndRibsDepthCm,
        concreteGrade: fndGrade,
        reservePercent: fndReserve,
      }),
    [
      fndType,
      fndHouseLenM,
      fndHouseWidM,
      fndInternalM,
      fndStripWidCm,
      fndStripHeightCm,
      fndSlabLenM,
      fndSlabWidM,
      fndSlabThickCm,
      fndRibsLenM,
      fndRibsWidCm,
      fndRibsDepthCm,
      fndGrade,
      fndReserve,
    ]
  );

  const screedRes = useMemo(
    () =>
      calculateFloorScreed({
        areaInputMode: screedAreaMode,
        areaM2: screedAreaM2,
        customPerimeterM: screedCustomPerimM,
        lengthM: screedLenM,
        widthM: screedWidM,
        thicknessMm: screedThicknessMm,
        mixType: screedMixType,
        bagWeightKg: screedBagKg,
        meshType: screedMeshType,
        baseType: screedBaseType,
        reservePercent: screedReserve,
      }),
    [
      screedAreaMode,
      screedAreaM2,
      screedCustomPerimM,
      screedLenM,
      screedWidM,
      screedThicknessMm,
      screedMixType,
      screedBagKg,
      screedMeshType,
      screedBaseType,
      screedReserve,
    ]
  );

  const concreteRes = useMemo(
    () =>
      calculateConcreteOrScreed({
        mode: concreteMode,
        lengthM: concLengthM,
        widthM: concWidthM,
        thicknessCm: concThicknessCm,
        grade: concGrade,
        bagWeightKg: concBagKg,
        reservePercent: concReserve,
      }),
    [concreteMode, concLengthM, concWidthM, concThicknessCm, concGrade, concBagKg, concReserve]
  );

  const roofingRes = useMemo(
    () =>
      calculateRoofing({
        profileId: roofProfileId,
        areaInputMode: roofAreaMode,
        roofGeometry,
        houseLengthM: roofHouseLenM,
        houseWidthM: roofHouseWidM,
        overhangCm: roofOverhangCm,
        directSlopesAreaM2: roofDirectAreaM2,
        pitchDeg: roofPitchDeg,
        overlapPercent: roofOverlapPct,
        sheetLengthM: roofSheetLenM,
        windZone: roofWindZone,
        terrainType: roofTerrainType,
        snowZone: roofSnowZone,
        buildingHeightM: roofBuildingHeightM,
        rafterSectionId: roofRafterSectionId,
        rafterSpacingMm: roofRafterSpacingMm,
        hasCollarTieOrPurlin: roofHasCollarTie,
      }),
    [
      roofProfileId,
      roofAreaMode,
      roofGeometry,
      roofHouseLenM,
      roofHouseWidM,
      roofOverhangCm,
      roofDirectAreaM2,
      roofPitchDeg,
      roofOverlapPct,
      roofSheetLenM,
      roofWindZone,
      roofTerrainType,
      roofSnowZone,
      roofBuildingHeightM,
      roofRafterSectionId,
      roofRafterSpacingMm,
      roofHasCollarTie,
    ]
  );

  const drywallRes = useMemo(
    () =>
      calculateDrywall({
        wallLengthM: dwLengthM,
        wallHeightM: dwHeightM,
        openingsAreaM2: dwOpeningsM2,
        mode: dwMode,
        sheetHeightM: dwSheetH,
        studSpacingMm: dwSpacing,
        reservePercent: dwReserve,
      }),
    [dwLengthM, dwHeightM, dwOpeningsM2, dwMode, dwSheetH, dwSpacing, dwReserve]
  );

  const finishingRes = useMemo(
    () =>
      calculatePlasterAndPaint({
        roomLengthM: finLengthM,
        roomWidthM: finWidthM,
        roomHeightM: finHeightM,
        openingsAreaM2: finOpeningsM2,
        includeCeiling: finIncludeCeiling,
        plasterThicknessMm: finPlasterMm,
        plasterType: finPlasterType,
        paintLayers: finPaintLayers,
        paintCoverageM2PerL: finPaintCoverage,
        reservePercent: finReserve,
      }),
    [
      finLengthM,
      finWidthM,
      finHeightM,
      finOpeningsM2,
      finIncludeCeiling,
      finPlasterMm,
      finPlasterType,
      finPaintLayers,
      finPaintCoverage,
      finReserve,
    ]
  );

  const tileRes = useMemo(
    () =>
      calculateTile({
        areaLengthM: tileAreaL,
        areaWidthM: tileAreaW,
        tileLengthCm: tileLenCm,
        tileWidthCm: tileWidCm,
        jointMm: tileJointMm,
        layout: tileLayout,
        reservePercent: tileReserve,
      }),
    [tileAreaL, tileAreaW, tileLenCm, tileWidCm, tileJointMm, tileLayout, tileReserve]
  );

  const timberRes = useMemo(
    () =>
      calculateTimber({
        mode: timberMode,
        thicknessMm: timberThickMm,
        widthMm: timberWidthMm,
        lengthM: timberLenM,
        quantityMode: timberQtyMode,
        inputValue: timberInputVal,
        areaLengthM: timberAreaLenM,
        spacingMm: timberSpacingMm,
        includeBatten: timberIncludeBatten,
      }),
    [
      timberMode,
      timberThickMm,
      timberWidthMm,
      timberLenM,
      timberQtyMode,
      timberInputVal,
      timberAreaLenM,
      timberSpacingMm,
      timberIncludeBatten,
    ]
  );

  const lightingRes = useMemo(
    () =>
      calculateLighting({
        roomType: lightRoomType,
        roomLengthM: lightLenM,
        roomWidthM: lightWidM,
        ceilingHeightM: lightHeightM,
        targetLux: lightTargetLux,
        lampLumens: lightLampLumens,
        lampPowerW: lightLampPowerW,
        wallTone: lightWallTone,
      }),
    [
      lightRoomType,
      lightLenM,
      lightWidM,
      lightHeightM,
      lightTargetLux,
      lightLampLumens,
      lightLampPowerW,
      lightWallTone,
    ]
  );

  const selectedRoomPreset = useMemo(
    () => ROOM_LIGHTING_PRESETS.find((r) => r.id === lightRoomType) ?? ROOM_LIGHTING_PRESETS[0],
    [lightRoomType]
  );

  const currentSummary = useMemo((): {
    defaultTitle: string;
    objectTypeLabel: string;
    dimensionsSummary: string;
    lines: EstimateLineItem[];
    kpis: Array<{ label: string; value: string; unit?: string }>;
    diagram: { primary: string; secondary: string; tertiary?: string; meta: string };
  } => {
    switch (activeTab) {
      case 'masonry':
        return {
          defaultTitle: `Кладка: ${selectedMasonryUnit.label.split('(')[0].trim()}`,
          objectTypeLabel: 'Кирпич и блоки',
          dimensionsSummary: `${wallLengthM}×${wallHeightM} м, толщина ${masonryRes.wallThicknessMm} мм`,
          lines: masonryRes.summaryLines,
          kpis: [
            { label: 'К покупке (с запасом)', value: String(masonryRes.unitsWithReserve), unit: 'шт.' },
            { label: 'Чистая площадь', value: String(masonryRes.netAreaM2), unit: 'м²' },
            { label: 'Объём кладки', value: String(masonryRes.wallVolumeM3), unit: 'м³' },
            { label: 'Смесь / клей', value: String(masonryRes.binderBags), unit: 'меш.' },
          ],
          diagram: {
            primary: `L = ${wallLengthM} м`,
            secondary: `H = ${wallHeightM} м`,
            meta: `${masonryRes.wallThicknessMm} мм · ${masonryRes.rowsCount} рядов`,
          },
        };
      case 'foundation':
        return {
          defaultTitle:
            fndType === 'strip'
              ? `Ленточный фундамент ${fndHouseLenM}×${fndHouseWidM} м (${fndGrade})`
              : `Плитный фундамент ${fndSlabLenM}×${fndSlabWidM} м (${fndGrade})`,
          objectTypeLabel: 'Фундамент (бетон)',
          dimensionsSummary:
            fndType === 'strip'
              ? `контур ${fndHouseLenM}×${fndHouseWidM} м + перемычки ${fndInternalM} м, лента ${fndStripWidCm}×${fndStripHeightCm} см, запас ${foundationRes.reservePercentApplied}%`
              : `плита ${fndSlabLenM}×${fndSlabWidM} м × ${fndSlabThickCm} см${fndRibsLenM > 0 ? ` + рёбра ${fndRibsLenM} м` : ''}, запас ${foundationRes.reservePercentApplied}%`,
          lines: foundationRes.summaryLines,
          kpis: [
            { label: 'Чистый объём', value: String(foundationRes.baseVolumeM3), unit: 'м³' },
            {
              label: `С запасом +${foundationRes.reservePercentApplied}%`,
              value: String(foundationRes.volumeWithReserveM3),
              unit: 'м³',
            },
            { label: 'Арматура Ø12', value: String(foundationRes.rebar12Meters), unit: 'пог. м' },
            { label: 'Миксеров (по 7 м³)', value: String(foundationRes.mixerTrucks7m3), unit: 'рейс.' },
          ],
          diagram: {
            primary:
              fndType === 'strip'
                ? `${fndHouseLenM}×${fndHouseWidM} м (L=${foundationRes.totalLinearLengthM} м)`
                : `${fndSlabLenM} × ${fndSlabWidM} м`,
            secondary:
              fndType === 'strip'
                ? `${fndStripWidCm}×${fndStripHeightCm} см`
                : `h = ${fndSlabThickCm} см`,
            tertiary: `+${foundationRes.reservePercentApplied}% запас`,
            meta: `V = ${foundationRes.volumeWithReserveM3} м³ · ${fndGrade}`,
          },
        };
      case 'screed':
        return {
          defaultTitle: `Стяжка пола ${screedRes.areaM2} м² (слой ${screedRes.thicknessMm} мм)`,
          objectTypeLabel: 'Стяжка пола',
          dimensionsSummary: `S = ${screedRes.areaM2} м², слой ${screedRes.thicknessMm} мм, периметр ${screedRes.perimeterM} м`,
          lines: screedRes.summaryLines,
          kpis: [
            { label: `Пескобетон (${screedBagKg} кг)`, value: String(screedRes.bagsCount), unit: 'меш.' },
            { label: 'Армир. сетка', value: String(screedRes.meshSheets2m2), unit: 'карт (2 м²)' },
            { label: 'Демпферная лента', value: String(screedRes.damperTapeMeters), unit: 'пог. м' },
            { label: 'Объём раствора', value: String(screedRes.volumeWithReserveM3), unit: 'м³' },
          ],
          diagram: {
            primary: `S = ${screedRes.areaM2} м²`,
            secondary: `h = ${screedRes.thicknessMm} мм`,
            tertiary: `лента ${screedRes.damperTapeMeters} м`,
            meta: `${screedRes.bagsCount} меш. · ${screedRes.meshSheets2m2} карт · ${screedRes.damperTapeMeters} м`,
          },
        };
      case 'concrete':
        return {
          defaultTitle:
            concreteMode === 'screed'
              ? 'Стяжка пола'
              : concreteMode === 'strip_foundation'
                ? 'Ленточный фундамент'
                : 'Монолитная плита',
          objectTypeLabel: 'Бетон и стяжка',
          dimensionsSummary: `${concLengthM}×${concWidthM} м, толщина ${concThicknessCm} см (${concGrade})`,
          lines: concreteRes.summaryLines,
          kpis:
            concreteMode === 'screed'
              ? [
                  { label: `Мешков (${concBagKg} кг)`, value: String(concreteRes.dryMixBags), unit: 'шт.' },
                  { label: 'Объём с запасом', value: String(concreteRes.volumeWithReserveM3), unit: 'м³' },
                  { label: 'Сухой смеси', value: String(concreteRes.dryMixKg), unit: 'кг' },
                  { label: 'Демпферная лента', value: String(concreteRes.damperTapeMeters), unit: 'пог. м' },
                ]
              : [
                  { label: `Бетон ${concGrade}`, value: String(concreteRes.volumeWithReserveM3), unit: 'м³' },
                  { label: 'Цемент ПЦ500 (50 кг)', value: String(concreteRes.cementBags50kg), unit: 'меш.' },
                  { label: 'Песок / Щебень', value: `${concreteRes.sandM3} / ${concreteRes.gravelM3}`, unit: 'м³' },
                  { label: 'Арматура Ø12', value: String(concreteRes.rebarMeters), unit: 'пог. м' },
                ],
          diagram: {
            primary: `${concLengthM} × ${concWidthM} м`,
            secondary: `S = ${concreteRes.areaM2} м²`,
            tertiary: `h = ${concThicknessCm} см`,
            meta: `V = ${concreteRes.volumeWithReserveM3} м³ · ${concGrade}`,
          },
        };
      case 'drywall':
        return {
          defaultTitle: 'Перегородка ГКЛ',
          objectTypeLabel: 'Гипсокартон',
          dimensionsSummary: `${dwLengthM}×${dwHeightM} м, шаг ${dwSpacing} мм`,
          lines: drywallRes.summaryLines,
          kpis: [
            { label: 'Листов ГКЛ', value: String(drywallRes.gklSheets), unit: 'шт.' },
            { label: 'Профиль ПС / ПН (3 м)', value: `${drywallRes.psProfiles3m} / ${drywallRes.pnProfiles3m}`, unit: 'шт.' },
            { label: 'Саморезы ГКЛ', value: String(drywallRes.screwsGkl), unit: 'шт.' },
            { label: 'Минвата', value: String(drywallRes.insulationPacks), unit: 'упак.' },
          ],
          diagram: {
            primary: `L = ${dwLengthM} м`,
            secondary: `H = ${dwHeightM} м`,
            meta: `${drywallRes.layersTotal} сл. · шаг ${dwSpacing} мм`,
          },
        };
      case 'finishing':
        return {
          defaultTitle: 'Штукатурка и покраска комнаты',
          objectTypeLabel: 'Отделка стен',
          dimensionsSummary: `${finLengthM}×${finWidthM}×${finHeightM} м, слой ${finPlasterMm} мм`,
          lines: finishingRes.summaryLines,
          kpis: [
            { label: 'Площадь отделки', value: String(finishingRes.totalAreaM2), unit: 'м²' },
            { label: 'Штукатурка (30 кг)', value: String(finishingRes.plasterBags30kg), unit: 'меш.' },
            { label: 'Шпаклёвка', value: String(finishingRes.puttyKg), unit: 'кг' },
            { label: `Краска (${finPaintLayers} сл.)`, value: String(finishingRes.paintLiters), unit: 'л' },
          ],
          diagram: {
            primary: `${finLengthM} × ${finWidthM} м`,
            secondary: `H = ${finHeightM} м`,
            meta: `Стены ${finishingRes.wallAreaM2} м²${finIncludeCeiling ? ` + потолок ${finishingRes.ceilingAreaM2} м²` : ''}`,
          },
        };
      case 'tile':
        return {
          defaultTitle: `Облицовка плиткой ${tileLenCm}×${tileWidCm} см`,
          objectTypeLabel: 'Плитка',
          dimensionsSummary: `${tileAreaL}×${tileAreaW} м, шов ${tileJointMm} мм`,
          lines: tileRes.summaryLines,
          kpis: [
            { label: 'Плитки с запасом', value: String(tileRes.tilesWithReserve), unit: 'шт.' },
            { label: 'Площадь', value: String(tileRes.areaM2), unit: 'м²' },
            { label: 'Клей (25 кг)', value: String(tileRes.glueBags25kg), unit: 'меш.' },
            { label: 'Затирка', value: String(tileRes.groutKg), unit: 'кг' },
          ],
          diagram: {
            primary: `${tileAreaL} × ${tileAreaW} м`,
            secondary: `${tileLenCm}×${tileWidCm} см`,
            meta: `Шов ${tileJointMm} мм · ${tileLayout === 'diagonal' ? 'диагональ' : 'прямая'}`,
          },
        };
      case 'timber':
        return {
          defaultTitle: `Пиломатериал ${timberThickMm}×${timberWidthMm} мм`,
          objectTypeLabel: 'Доска и брус',
          dimensionsSummary:
            timberMode === 'volume_convert'
              ? `${timberThickMm}×${timberWidthMm}×${timberLenM} м`
              : `пролёт ${timberLenM} м, длина ${timberAreaLenM} м, шаг ${timberSpacingMm} мм`,
          lines: timberRes.summaryLines,
          kpis: [
            { label: 'Количество досок/бруса', value: String(timberRes.totalPieces), unit: 'шт.' },
            { label: 'Общий объём', value: String(timberRes.totalVolumeM3), unit: 'м³' },
            { label: 'В 1 м³', value: String(timberRes.piecesPerM3), unit: 'шт.' },
            { label: 'Антисептик', value: String(timberRes.antisepticLiters), unit: 'л' },
          ],
          diagram: {
            primary: `${timberThickMm}×${timberWidthMm} мм`,
            secondary: `L = ${timberLenM} м`,
            meta: `${timberRes.totalPieces} шт. · ${timberRes.totalVolumeM3} м³`,
          },
        };
      case 'lighting':
        return {
          defaultTitle: `Освещение: ${selectedRoomPreset.label}`,
          objectTypeLabel: 'Освещение',
          dimensionsSummary: `${lightLenM}×${lightWidM} м, H=${lightHeightM} м, норма ${lightTargetLux} лк`,
          lines: lightingRes.summaryLines,
          kpis: [
            { label: 'Светильников', value: String(lightingRes.fixturesCount), unit: 'шт.' },
            { label: 'Расстановка', value: `${lightingRes.gridCols}×${lightingRes.gridRows}`, unit: 'сетка' },
            { label: 'Мощность линии', value: String(lightingRes.totalPowerW), unit: 'Вт' },
            { label: 'Факт. освещённость', value: String(lightingRes.actualLux), unit: 'лк' },
          ],
          diagram: {
            primary: `${lightLenM} × ${lightWidM} м (S = ${lightingRes.areaM2} м²)`,
            secondary: `H = ${lightHeightM} м`,
            meta: `${lightingRes.fixturesCount} шт. · ${lightingRes.actualLux} лк · ${lightingRes.totalPowerW} Вт`,
          },
        };
      case 'roofing':
        return {
          defaultTitle: `Кровля и стропила: ${roofingRes.profile.label.split('(')[0].trim()}`,
          objectTypeLabel: 'Кровля и стропила',
          dimensionsSummary: `скаты ${roofingRes.slopesAreaM2} м², ${roofingRes.pitchDeg}°, ветер ${roofingRes.windRegion.id} (${roofingRes.windUpliftDesignKpa} кПа)`,
          lines: roofingRes.summaryLines,
          kpis: [
            { label: 'Покрытие (габарит)', value: String(roofingRes.purchaseTotalAreaM2), unit: `м² (${roofingRes.sheetsCount} л.)` },
            { label: 'Весь лес каркаса', value: String(roofingRes.totalFramingTimberM3), unit: 'м³' },
            { label: 'Стропила (6 м)', value: String(roofingRes.rafterBoards6mCount), unit: `досок (${roofingRes.rafterSection.widthMm}×${roofingRes.rafterSection.heightMm})` },
            { label: 'Загрузка стропил', value: `${roofingRes.maxUtilizationPct}%`, unit: roofingRes.isRafterSafe ? 'норма СП' : 'ПЕРЕГРУЗ' },
          ],
          diagram: {
            primary: `S скатов = ${roofingRes.slopesAreaM2} м²`,
            secondary: `Уклон ${roofingRes.pitchDeg}° · шаг ${roofingRes.rafterSpacingMm} мм`,
            tertiary: `Стропило ${roofingRes.rafterLengthM} м · лес ${roofingRes.totalFramingTimberM3} м³`,
            meta: `${roofingRes.rafterSection.widthMm}×${roofingRes.rafterSection.heightMm} · загрузка ${roofingRes.maxUtilizationPct}%`,
          },
        };
    }
  }, [
    activeTab,
    selectedMasonryUnit,
    wallLengthM,
    wallHeightM,
    masonryRes,
    fndType,
    fndHouseLenM,
    fndHouseWidM,
    fndInternalM,
    fndStripWidCm,
    fndStripHeightCm,
    fndSlabLenM,
    fndSlabWidM,
    fndSlabThickCm,
    fndRibsLenM,
    fndGrade,
    foundationRes,
    screedRes,
    screedBagKg,
    concreteMode,
    concLengthM,
    concWidthM,
    concThicknessCm,
    concGrade,
    concBagKg,
    concreteRes,
    roofingRes,
    roofSheetLenM,
    dwLengthM,
    dwHeightM,
    dwSpacing,
    drywallRes,
    finLengthM,
    finWidthM,
    finHeightM,
    finPlasterMm,
    finIncludeCeiling,
    finPaintLayers,
    finishingRes,
    tileAreaL,
    tileAreaW,
    tileLenCm,
    tileWidCm,
    tileJointMm,
    tileLayout,
    tileRes,
    timberThickMm,
    timberWidthMm,
    timberMode,
    timberLenM,
    timberAreaLenM,
    timberSpacingMm,
    timberRes,
    selectedRoomPreset,
    lightLenM,
    lightWidM,
    lightHeightM,
    lightTargetLux,
    lightingRes,
  ]);

  const handleMasonryUnitChange = (newId: string) => {
    setMasonryUnitId(newId);
    const unit = MASONRY_UNITS.find((u) => u.id === newId);
    if (unit) {
      setMasonryJointMm(unit.defaultJointMm);
    }
  };

  const handleAdd = () => {
    onAddToEstimate({
      title: objectTitle.trim() || currentSummary.defaultTitle,
      objectTypeLabel: currentSummary.objectTypeLabel,
      dimensionsSummary: currentSummary.dimensionsSummary,
      lines: currentSummary.lines,
    });
    setObjectTitle('');
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1800);
  };

  const handleApplyPhotoDimensions = (payload: AppliedWallDimensions) => {
    setActiveTab(payload.targetTab);
    if (payload.targetTab === 'masonry') {
      setWallLengthM(payload.widthM);
      setWallHeightM(payload.heightM);
      setOpeningsAreaM2(payload.openingsAreaM2);
    } else if (payload.targetTab === 'drywall') {
      setDwLengthM(payload.widthM);
      setDwHeightM(payload.heightM);
      setDwOpeningsM2(payload.openingsAreaM2);
    } else if (payload.targetTab === 'finishing') {
      setFinLengthM(payload.widthM);
      setFinHeightM(payload.heightM);
      setFinOpeningsM2(payload.openingsAreaM2);
    } else if (payload.targetTab === 'tile') {
      setTileAreaL(payload.widthM);
      setTileAreaW(payload.heightM);
    }
    document.getElementById('calc-workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Калькулятор стройматериалов
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Введите геометрические размеры конструкции — расчёт учитывает толщину швов, проёмы, запас на подрезку и сопутствующий крепёж.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setShowPhotoMeasure((prev) => !prev)}
            aria-expanded={showPhotoMeasure}
            className={`px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              showPhotoMeasure
                ? 'bg-[#C2410C] text-white border-[#C2410C]'
                : 'border-[#C2410C]/40 bg-[#C2410C]/5 hover:bg-[#C2410C]/10 text-[#C2410C]'
            }`}
          >
            <Scan className="w-3.5 h-3.5" />
            Фото-рулетка (CV)
          </button>

          <button
            type="button"
            onClick={() => {
              document.getElementById('unit-converter')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#C2410C]" />
            Конвертер: м ↔ ft · м³ ↔ л ↔ кг
          </button>
        </div>
      </div>

      {showPhotoMeasure && (
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-sm text-slate-500">
              Загрузка фото-рулетки…
            </div>
          }
        >
          <PhotoWallMeasurePanel
            activeTab={activeTab}
            onClose={() => setShowPhotoMeasure(false)}
            onApplyDimensions={handleApplyPhotoDimensions}
          />
        </Suspense>
      )}

      {/* Category switcher */}
      <div
        id="calc-workbench"
        role="tablist"
        aria-label="Тип строительного объекта"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="text-sm font-semibold whitespace-nowrap truncate">{tab.label}</div>
              <div className={`text-xs mt-0.5 truncate ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                {tab.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main 2-column workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Parameters form */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Размеры и параметры</h2>
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'masonry') {
                  setWallLengthM(6);
                  setWallHeightM(2.8);
                  setOpeningsAreaM2(2.4);
                  setMasonryReserve(5);
                } else if (activeTab === 'foundation') {
                  setFndType('strip');
                  setFndHouseLenM(10);
                  setFndHouseWidM(8);
                  setFndInternalM(8);
                  setFndStripWidCm(40);
                  setFndStripHeightCm(120);
                  setFndSlabLenM(10);
                  setFndSlabWidM(8);
                  setFndSlabThickCm(25);
                  setFndRibsLenM(0);
                  setFndRibsWidCm(30);
                  setFndRibsDepthCm(20);
                  setFndGrade('M300');
                  setFndReserve(7);
                } else if (activeTab === 'screed') {
                  setScreedAreaMode('by_area');
                  setScreedAreaM2(20);
                  setScreedCustomPerimM(0);
                  setScreedLenM(5);
                  setScreedWidM(4);
                  setScreedThicknessMm(50);
                  setScreedMixType('sand_concrete_m300');
                  setScreedBagKg(40);
                  setScreedMeshType('mesh_100_3');
                  setScreedBaseType('floating_film');
                  setScreedReserve(5);
                } else if (activeTab === 'concrete') {
                  setConcLengthM(5);
                  setConcWidthM(4);
                  setConcThicknessCm(15);
                  setConcReserve(5);
                } else if (activeTab === 'roofing') {
                  setRoofProfileId('metal_tile_monterrey');
                  setRoofAreaMode('by_footprint');
                  setRoofGeometry('gable');
                  setRoofHouseLenM(10);
                  setRoofHouseWidM(8);
                  setRoofOverhangCm(50);
                  setRoofDirectAreaM2(120);
                  setRoofPitchDeg(30);
                  setRoofOverlapPct(12);
                  setRoofSheetLenM(3.5);
                  setRoofWindZone('II');
                  setRoofTerrainType('B');
                  setRoofSnowZone('III');
                  setRoofBuildingHeightM(6);
                  setRoofRafterSectionId('50x200');
                  setRoofRafterSpacingMm(600);
                  setRoofHasCollarTie(false);
                } else if (activeTab === 'drywall') {
                  setDwLengthM(4.5);
                  setDwHeightM(2.7);
                  setDwOpeningsM2(1.8);
                } else if (activeTab === 'finishing') {
                  setFinLengthM(4.5);
                  setFinWidthM(3.5);
                  setFinHeightM(2.7);
                  setFinOpeningsM2(3.5);
                } else if (activeTab === 'tile') {
                  setTileAreaL(3.2);
                  setTileAreaW(2.4);
                  setTileLenCm(60);
                  setTileWidCm(60);
                } else if (activeTab === 'timber') {
                  setTimberThickMm(50);
                  setTimberWidthMm(150);
                  setTimberLenM(6);
                  setTimberAreaLenM(8);
                } else {
                  setLightRoomType('living');
                  setLightLenM(5.2);
                  setLightWidM(3.8);
                  setLightHeightM(2.7);
                  setLightTargetLux(150);
                  setLightLampLumens(800);
                  setLightLampPowerW(10);
                  setLightWallTone('light');
                }
              }}
              className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Сбросить
            </button>
          </div>

          {activeTab === 'masonry' && (
            <div className="space-y-4">
              <div>
                <label htmlFor="masonry-unit" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Материал кладки (кирпич или блок)
                </label>
                <select
                  id="masonry-unit"
                  value={masonryUnitId}
                  onChange={(e) => handleMasonryUnitChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                >
                  {MASONRY_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  id="masonry-length"
                  label="Длина стены (м)"
                  value={wallLengthM}
                  min={0.5}
                  step={0.1}
                  onChange={setWallLengthM}
                />
                <NumberField
                  id="masonry-height"
                  label="Высота стены (м)"
                  value={wallHeightM}
                  min={0.5}
                  step={0.1}
                  onChange={setWallHeightM}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  id="masonry-openings"
                  label="Проёмы окна/двери (м²)"
                  value={openingsAreaM2}
                  min={0}
                  step={0.1}
                  onChange={setOpeningsAreaM2}
                />
                <NumberField
                  id="masonry-joint"
                  label="Толщина шва (мм)"
                  value={masonryJointMm}
                  min={0}
                  max={25}
                  step={1}
                  onChange={setMasonryJointMm}
                />
              </div>

              {selectedMasonryUnit.category === 'brick' && (
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">Толщина кладки</span>
                  <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { v: '0.5', t: '0.5 (120мм)' },
                        { v: '1', t: '1 (250мм)' },
                        { v: '1.5', t: '1.5 (380мм)' },
                        { v: '2', t: '2 (510мм)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() => setBrickThickness(opt.v)}
                        className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          brickThickness === opt.v
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <NumberField
                id="masonry-reserve"
                label="Запас на бой и подрезку (%)"
                value={masonryReserve}
                min={0}
                max={25}
                step={1}
                onChange={setMasonryReserve}
              />
            </div>
          )}

          {activeTab === 'foundation' && (
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Тип фундамента</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'strip', label: 'Ленточный фундамент' },
                      { id: 'slab', label: 'Монолитная плита' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFndType(opt.id)}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        fndType === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {fndType === 'strip' ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <NumberField
                      id="fnd-house-len"
                      label="Длина контура (м)"
                      value={fndHouseLenM}
                      min={1}
                      step={0.5}
                      onChange={setFndHouseLenM}
                    />
                    <NumberField
                      id="fnd-house-wid"
                      label="Ширина контура (м)"
                      value={fndHouseWidM}
                      min={1}
                      step={0.5}
                      onChange={setFndHouseWidM}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <NumberField
                      id="fnd-internal-len"
                      label="Внутр. стены (м)"
                      value={fndInternalM}
                      min={0}
                      step={0.5}
                      onChange={setFndInternalM}
                    />
                    <NumberField
                      id="fnd-strip-wid"
                      label="Ширина ленты (см)"
                      value={fndStripWidCm}
                      min={15}
                      max={120}
                      step={5}
                      onChange={setFndStripWidCm}
                    />
                    <NumberField
                      id="fnd-strip-height"
                      label="Высота ленты (см)"
                      value={fndStripHeightCm}
                      min={20}
                      max={300}
                      step={5}
                      onChange={setFndStripHeightCm}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums bg-slate-50 border border-slate-200/80 rounded-md px-3 py-2">
                    Периметр {foundationRes.outerPerimeterM} м + перемычки {fndInternalM} м = общая длина{' '}
                    <span className="font-semibold text-slate-800">{foundationRes.totalLinearLengthM} м</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <NumberField
                      id="fnd-slab-len"
                      label="Длина плиты (м)"
                      value={fndSlabLenM}
                      min={1}
                      step={0.5}
                      onChange={setFndSlabLenM}
                    />
                    <NumberField
                      id="fnd-slab-wid"
                      label="Ширина плиты (м)"
                      value={fndSlabWidM}
                      min={1}
                      step={0.5}
                      onChange={setFndSlabWidM}
                    />
                    <NumberField
                      id="fnd-slab-thick"
                      label="Толщина плиты (см)"
                      value={fndSlabThickCm}
                      min={10}
                      max={80}
                      step={5}
                      onChange={setFndSlabThickCm}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <NumberField
                      id="fnd-ribs-len"
                      label="Длина рёбер (м)"
                      value={fndRibsLenM}
                      min={0}
                      step={1}
                      onChange={setFndRibsLenM}
                    />
                    <NumberField
                      id="fnd-ribs-wid"
                      label="Ширина ребра (см)"
                      value={fndRibsWidCm}
                      min={15}
                      max={80}
                      step={5}
                      onChange={setFndRibsWidCm}
                    />
                    <NumberField
                      id="fnd-ribs-depth"
                      label="Выступ ребра (см)"
                      value={fndRibsDepthCm}
                      min={0}
                      max={80}
                      step={5}
                      onChange={setFndRibsDepthCm}
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="fnd-grade" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Марка бетона
                </label>
                <select
                  id="fnd-grade"
                  value={fndGrade}
                  onChange={(e) => setFndGrade(e.target.value as FoundationConcreteGrade)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                >
                  <option value="M200">М200 (В15) — хозпостройки и лёгкие ленты</option>
                  <option value="M250">М250 (В20) — одноэтажные дома</option>
                  <option value="M300">М300 (В22.5) — стандарт для ИЖС 2 этажа</option>
                  <option value="M350">М350 (В25) — тяжёлые плиты и сложные грунты</option>
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="fnd-reserve-range" className="font-medium text-slate-700">
                    Коэффициент запаса (5–10%)
                  </label>
                  <span className="font-mono tabular-nums font-semibold text-[#C2410C]">
                    {foundationRes.reservePercentApplied}% (+{foundationRes.reserveVolumeM3} м³)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { pct: 5, label: '5% · ровная опалубка' },
                    { pct: 7, label: '7% · стандарт' },
                    { pct: 10, label: '10% · в грунт / потери' },
                  ].map((opt) => (
                    <button
                      key={opt.pct}
                      type="button"
                      onClick={() => setFndReserve(opt.pct)}
                      className={`py-1.5 px-2 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                        Math.abs(fndReserve - opt.pct) < 0.25
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <input
                  id="fnd-reserve-range"
                  type="range"
                  min={5}
                  max={10}
                  step={0.5}
                  value={fndReserve}
                  onChange={(e) => setFndReserve(parseFloat(e.target.value))}
                  className="w-full accent-[#C2410C]"
                />
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Для самомеса: цемент ПЦ500 — {foundationRes.cementBags50kg} меш. (50 кг) · песок {foundationRes.sandM3} м³ · щебень {foundationRes.gravelM3} м³
                </div>
              </div>
            </div>
          )}

          {activeTab === 'screed' && (
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Способ задания помещения</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'by_area', label: 'По площади (м²)' },
                      { id: 'by_dimensions', label: 'Длина × ширина' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScreedAreaMode(opt.id)}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        screedAreaMode === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {screedAreaMode === 'by_area' ? (
                <div className="grid grid-cols-2 gap-3">
                  <NumberField
                    id="screed-area"
                    label="Площадь помещения (м²)"
                    value={screedAreaM2}
                    min={0.5}
                    step={0.5}
                    onChange={setScreedAreaM2}
                  />
                  <NumberField
                    id="screed-perim"
                    label="Периметр стен (м, 0 = авто)"
                    value={screedCustomPerimM}
                    min={0}
                    step={0.5}
                    onChange={setScreedCustomPerimM}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <NumberField
                    id="screed-len"
                    label="Длина помещения (м)"
                    value={screedLenM}
                    min={0.5}
                    step={0.1}
                    onChange={setScreedLenM}
                  />
                  <NumberField
                    id="screed-wid"
                    label="Ширина помещения (м)"
                    value={screedWidM}
                    min={0.5}
                    step={0.1}
                    onChange={setScreedWidM}
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <NumberField
                    id="screed-thickness-mm"
                    label="Толщина слоя стяжки (мм)"
                    value={screedThicknessMm}
                    min={10}
                    max={200}
                    step={5}
                    onChange={setScreedThicknessMm}
                  />
                  <NumberField
                    id="screed-reserve"
                    label="Запас на неровности (%)"
                    value={screedReserve}
                    min={0}
                    max={25}
                    step={1}
                    onChange={setScreedReserve}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { mm: 30, label: '30 мм · мин. слой' },
                    { mm: 50, label: '50 мм · стандарт' },
                    { mm: 70, label: '70 мм · тёплый пол' },
                  ].map((preset) => (
                    <button
                      key={preset.mm}
                      type="button"
                      onClick={() => setScreedThicknessMm(preset.mm)}
                      className={`py-1 px-2.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                        screedThicknessMm === preset.mm
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="screed-mix" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Смесь (пескобетон / ЦПС)
                  </label>
                  <select
                    id="screed-mix"
                    value={screedMixType}
                    onChange={(e) => setScreedMixType(e.target.value as ScreedMixType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                  >
                    {(Object.keys(SCREED_MIX_SPECS) as ScreedMixType[]).map((key) => (
                      <option key={key} value={key}>
                        {SCREED_MIX_SPECS[key].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="screed-bag" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Вес мешка
                  </label>
                  <select
                    id="screed-bag"
                    value={screedBagKg}
                    onChange={(e) => setScreedBagKg(Number(e.target.value) as 25 | 40 | 50)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value={25}>25 кг</option>
                    <option value={40}>40 кг</option>
                    <option value={50}>50 кг</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="screed-mesh" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Армирующая сетка
                </label>
                <select
                  id="screed-mesh"
                  value={screedMeshType}
                  onChange={(e) => setScreedMeshType(e.target.value as ScreedMeshType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                >
                  {(Object.keys(SCREED_MESH_SPECS) as ScreedMeshType[]).map((key) => (
                    <option key={key} value={key}>
                      {SCREED_MESH_SPECS[key].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Подготовка основания</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'floating_film', label: 'Плавающая (на плёнке)' },
                      { id: 'bonded_primer', label: 'Контактная (на грунтовке)' },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setScreedBaseType(b.id)}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors text-center leading-tight ${
                        screedBaseType === b.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-[11px] text-slate-500 font-mono tabular-nums bg-slate-50 border border-slate-200/80 rounded-md px-3 py-2">
                Пескобетон {screedRes.dryMixKg} кг · вода для затворения ~{screedRes.waterLiters} л · периметр {screedRes.perimeterM} м
              </div>
            </div>
          )}

          {activeTab === 'concrete' && (
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Тип конструкции</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'screed', label: 'Стяжка пола' },
                      { id: 'slab', label: 'Плита / отмостка' },
                      { id: 'strip_foundation', label: 'Лента фунд.' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setConcreteMode(m.id);
                        if (m.id === 'screed') setConcThicknessCm(5);
                        if (m.id === 'slab') setConcThicknessCm(15);
                        if (m.id === 'strip_foundation') setConcThicknessCm(70);
                      }}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        concreteMode === m.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  id="conc-length"
                  label={concreteMode === 'strip_foundation' ? 'Общая длина ленты (м)' : 'Длина (м)'}
                  value={concLengthM}
                  min={0.5}
                  step={0.5}
                  onChange={setConcLengthM}
                />
                <NumberField
                  id="conc-width"
                  label={concreteMode === 'strip_foundation' ? 'Ширина ленты (м)' : 'Ширина (м)'}
                  value={concWidthM}
                  min={0.2}
                  step={0.1}
                  onChange={setConcWidthM}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  id="conc-thickness"
                  label={concreteMode === 'strip_foundation' ? 'Высота ленты (см)' : 'Толщина слоя (см)'}
                  value={concThicknessCm}
                  min={1}
                  step={1}
                  onChange={setConcThicknessCm}
                />
                <div>
                  <label htmlFor="conc-grade" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Марка бетона / ЦПС
                  </label>
                  <select
                    id="conc-grade"
                    value={concGrade}
                    onChange={(e) => setConcGrade(e.target.value as ConcreteGrade)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="M150">M150 (подбетонка / стяжка)</option>
                    <option value="M200">M200 (дорожки / лёгкие фундаменты)</option>
                    <option value="M250">M250 (лента / отмостка)</option>
                    <option value="M300">M300 (плита / стяжка / цоколь)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {concreteMode === 'screed' && (
                  <div>
                    <label htmlFor="conc-bag" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Фасовка мешка ЦПС
                    </label>
                    <select
                      id="conc-bag"
                      value={concBagKg}
                      onChange={(e) => setConcBagKg(Number(e.target.value) as 25 | 40 | 50)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value={25}>25 кг</option>
                      <option value={40}>40 кг</option>
                      <option value={50}>50 кг</option>
                    </select>
                  </div>
                )}
                <NumberField
                  id="conc-reserve"
                  label="Технологический запас (%)"
                  value={concReserve}
                  min={0}
                  max={20}
                  step={1}
                  onChange={setConcReserve}
                />
              </div>
            </div>
          )}

          {activeTab === 'drywall' && (
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Конструкция ГКЛ</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'partition_single', label: '1 слой / 2 стор.' },
                      { id: 'partition_double', label: '2 слоя / 2 стор.' },
                      { id: 'lining', label: 'Обшивка 1 стор.' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDwMode(m.id)}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        dwMode === m.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField id="dw-length" label="Длина (м)" value={dwLengthM} min={0.5} step={0.1} onChange={setDwLengthM} />
                <NumberField id="dw-height" label="Высота (м)" value={dwHeightM} min={1} step={0.1} onChange={setDwHeightM} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField id="dw-openings" label="Проёмы (м²)" value={dwOpeningsM2} min={0} step={0.1} onChange={setDwOpeningsM2} />
                <div>
                  <label htmlFor="dw-spacing" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Шаг стоек ПС
                  </label>
                  <select
                    id="dw-spacing"
                    value={dwSpacing}
                    onChange={(e) => setDwSpacing(Number(e.target.value) as 400 | 600)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value={600}>600 мм (стандарт)</option>
                    <option value={400}>400 мм (усиленный под плитку)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dw-sheet" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Высота листа ГКЛ
                  </label>
                  <select
                    id="dw-sheet"
                    value={dwSheetH}
                    onChange={(e) => setDwSheetH(Number(e.target.value) as 2.5 | 3.0)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value={2.5}>2500×1200 мм</option>
                    <option value={3.0}>3000×1200 мм</option>
                  </select>
                </div>
                <NumberField id="dw-reserve" label="Запас (%)" value={dwReserve} min={0} max={25} step={1} onChange={setDwReserve} />
              </div>
            </div>
          )}

          {activeTab === 'finishing' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <NumberField id="fin-l" label="Длина комн. (м)" value={finLengthM} min={1} step={0.1} onChange={setFinLengthM} />
                <NumberField id="fin-w" label="Ширина (м)" value={finWidthM} min={1} step={0.1} onChange={setFinWidthM} />
                <NumberField id="fin-h" label="Высота (м)" value={finHeightM} min={1.5} step={0.1} onChange={setFinHeightM} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField id="fin-openings" label="Окна и двери (м²)" value={finOpeningsM2} min={0} step={0.2} onChange={setFinOpeningsM2} />
                <NumberField id="fin-plaster-mm" label="Средний слой штукатурки (мм)" value={finPlasterMm} min={2} max={60} step={1} onChange={setFinPlasterMm} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fin-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Тип штукатурки
                  </label>
                  <select
                    id="fin-type"
                    value={finPlasterType}
                    onChange={(e) => setFinPlasterType(e.target.value as 'gypsum' | 'cement')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="gypsum">Гипсовая (~8.5 кг/м²/10мм)</option>
                    <option value="cement">Цементная (~16 кг/м²/10мм)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-layers" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Слоёв покраски
                  </label>
                  <select
                    id="fin-layers"
                    value={finPaintLayers}
                    onChange={(e) => setFinPaintLayers(Number(e.target.value) as 1 | 2 | 3)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value={1}>1 слой</option>
                    <option value={2}>2 слоя (рекомендуется)</option>
                    <option value={3}>3 слоя</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <NumberField id="fin-cov" label="Укрывистость краски (м²/л)" value={finPaintCoverage} min={4} max={18} step={1} onChange={setFinPaintCoverage} />
                <NumberField id="fin-res" label="Запас (%)" value={finReserve} min={0} max={20} step={1} onChange={setFinReserve} />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={finIncludeCeiling}
                  onChange={(e) => setFinIncludeCeiling(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                />
                Включить площадь потолка в расчёт
              </label>
            </div>
          )}

          {activeTab === 'tile' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <NumberField id="tile-al" label="Длина поверхности (м)" value={tileAreaL} min={0.5} step={0.1} onChange={setTileAreaL} />
                <NumberField id="tile-aw" label="Ширина / высота (м)" value={tileAreaW} min={0.5} step={0.1} onChange={setTileAreaW} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField id="tile-l" label="Длина плитки (см)" value={tileLenCm} min={5} step={5} onChange={setTileLenCm} />
                <NumberField id="tile-w" label="Ширина плитки (см)" value={tileWidCm} min={5} step={5} onChange={setTileWidCm} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberField id="tile-joint" label="Ширина шва (мм)" value={tileJointMm} min={1} max={10} step={0.5} onChange={setTileJointMm} />
                <NumberField id="tile-res" label="Базовый запас (%)" value={tileReserve} min={0} max={25} step={1} onChange={setTileReserve} />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Способ раскладки</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTileLayout('straight')}
                    className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
                      tileLayout === 'straight' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Прямая (базовый запас)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTileLayout('diagonal')}
                    className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
                      tileLayout === 'diagonal' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Диагональ (+5% подрезка)
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'timber' && (
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Режим расчёта пиломатериалов</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTimberMode('joists_or_rafters')}
                    className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
                      timberMode === 'joists_or_rafters' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Лаги / Стропила по шагу
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimberMode('volume_convert')}
                    className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
                      timberMode === 'volume_convert' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Перевод м³ ↔ Штуки
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <NumberField id="t-thick" label="Толщина (мм)" value={timberThickMm} min={10} step={5} onChange={setTimberThickMm} />
                <NumberField id="t-width" label="Ширина (мм)" value={timberWidthMm} min={20} step={10} onChange={setTimberWidthMm} />
                <NumberField id="t-len" label="Длина доски (м)" value={timberLenM} min={1} step={0.5} onChange={setTimberLenM} />
              </div>

              {timberMode === 'joists_or_rafters' ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <NumberField
                      id="t-area-len"
                      label="Длина перекрытия / ската (м)"
                      value={timberAreaLenM}
                      min={1}
                      step={0.5}
                      onChange={setTimberAreaLenM}
                    />
                    <NumberField
                      id="t-spacing"
                      label="Шаг лаг / стропил (мм)"
                      value={timberSpacingMm}
                      min={300}
                      max={1200}
                      step={50}
                      onChange={setTimberSpacingMm}
                    />
                  </div>
                  <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={timberIncludeBatten}
                      onChange={(e) => setTimberIncludeBatten(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                    />
                    Добавить доску обрешётки 25×100 мм (шаг 300 мм)
                  </label>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="t-qmode" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Указать в
                    </label>
                    <select
                      id="t-qmode"
                      value={timberQtyMode}
                      onChange={(e) => setTimberQtyMode(e.target.value as 'by_m3' | 'by_pieces')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value="by_m3">Кубометрах (м³)</option>
                      <option value="by_pieces">Штуках (шт.)</option>
                    </select>
                  </div>
                  <NumberField
                    id="t-input-val"
                    label={timberQtyMode === 'by_m3' ? 'Объём (м³)' : 'Количество (шт.)'}
                    value={timberInputVal}
                    min={0.1}
                    step={timberQtyMode === 'by_m3' ? 0.5 : 1}
                    onChange={setTimberInputVal}
                  />
                </div>
              )}
            </div>
          )}

          {activeTab === 'lighting' && (
            <div className="space-y-4">
              <div>
                <label htmlFor="light-room-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Тип помещения (норма СП 52.13330)
                </label>
                <select
                  id="light-room-type"
                  value={lightRoomType}
                  onChange={(e) => {
                    const nextType = e.target.value as RoomLightingType;
                    setLightRoomType(nextType);
                    const found = ROOM_LIGHTING_PRESETS.find((r) => r.id === nextType);
                    if (found) {
                      setLightTargetLux(found.defaultLux);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                >
                  {ROOM_LIGHTING_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label} ({preset.defaultLux} лк)
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">{selectedRoomPreset.normNote}</p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <NumberField
                  id="light-length"
                  label="Длина (м)"
                  value={lightLenM}
                  min={1}
                  step={0.1}
                  onChange={setLightLenM}
                />
                <NumberField
                  id="light-width"
                  label="Ширина (м)"
                  value={lightWidM}
                  min={1}
                  step={0.1}
                  onChange={setLightWidM}
                />
                <NumberField
                  id="light-height"
                  label="Потолок (м)"
                  value={lightHeightM}
                  min={2}
                  max={8}
                  step={0.1}
                  onChange={setLightHeightM}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <NumberField
                  id="light-lux"
                  label="Освещённость (лк)"
                  value={lightTargetLux}
                  min={30}
                  max={1000}
                  step={25}
                  onChange={setLightTargetLux}
                />
                <NumberField
                  id="light-lumens"
                  label="Поток лампы (лм)"
                  value={lightLampLumens}
                  min={150}
                  max={6000}
                  step={50}
                  onChange={setLightLampLumens}
                />
                <NumberField
                  id="light-watts"
                  label="Мощность (Вт)"
                  value={lightLampPowerW}
                  min={2}
                  max={150}
                  step={1}
                  onChange={setLightLampPowerW}
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Отделка стен и потолка (отражение света)
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'light', label: 'Светлая' },
                      { id: 'medium', label: 'Средняя' },
                      { id: 'dark', label: 'Тёмная' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLightWallTone(opt.id)}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        lightWallTone === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
                  Индекс помещения i = {lightingRes.roomIndex} · коэф. использования η = {lightingRes.utilizationFactor} · поток ≥ {lightingRes.requiredTotalLumens} лм
                </p>
              </div>
            </div>
          )}

          {activeTab === 'roofing' && (
            <div className="space-y-4">
              <div>
                <label htmlFor="roof-profile" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Кровельное покрытие (металлочерепица / профнастил)
                </label>
                <select
                  id="roof-profile"
                  value={roofProfileId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setRoofProfileId(nextId);
                    const found = ROOFING_PROFILES.find((p) => p.id === nextId);
                    if (found) {
                      setRoofOverlapPct(found.defaultOverlapPercent);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                >
                  {ROOFING_PROFILES.map((prof) => (
                    <option key={prof.id} value={prof.id}>
                      {prof.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">Способ расчёта</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'by_footprint', label: 'По габаритам' },
                        { id: 'by_slope_area', label: 'По S скатов' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRoofAreaMode(opt.id)}
                        className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          roofAreaMode === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">Тип крыши</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'gable', label: 'Двускатная' },
                        { id: 'single_slope', label: 'Односкатная' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRoofGeometry(opt.id)}
                        className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          roofGeometry === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {roofAreaMode === 'by_footprint' ? (
                <div className="grid grid-cols-3 gap-3">
                  <NumberField
                    id="roof-house-len"
                    label="Длина дома (м)"
                    value={roofHouseLenM}
                    min={2}
                    step={0.5}
                    onChange={setRoofHouseLenM}
                  />
                  <NumberField
                    id="roof-house-wid"
                    label="Ширина дома (м)"
                    value={roofHouseWidM}
                    min={2}
                    step={0.5}
                    onChange={setRoofHouseWidM}
                  />
                  <NumberField
                    id="roof-overhang"
                    label="Свесы (см)"
                    value={roofOverhangCm}
                    min={0}
                    max={150}
                    step={5}
                    onChange={setRoofOverhangCm}
                  />
                </div>
              ) : (
                <NumberField
                  id="roof-direct-area"
                  label="Суммарная площадь скатов (м²)"
                  value={roofDirectAreaM2}
                  min={2}
                  step={1}
                  onChange={setRoofDirectAreaM2}
                />
              )}

              <div className="grid grid-cols-3 gap-3">
                <NumberField
                  id="roof-pitch"
                  label="Угол наклона (°)"
                  value={roofPitchDeg}
                  min={5}
                  max={65}
                  step={1}
                  onChange={setRoofPitchDeg}
                />
                <NumberField
                  id="roof-overlap"
                  label="Нахлёст/подрезка (%)"
                  value={roofOverlapPct}
                  min={0}
                  max={35}
                  step={1}
                  onChange={setRoofOverlapPct}
                />
                <NumberField
                  id="roof-sheet-len"
                  label="Длина листа (м)"
                  value={roofSheetLenM}
                  min={1.2}
                  max={8}
                  step={0.25}
                  onChange={setRoofSheetLenM}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { pct: 8, label: '8% · односкатная' },
                    { pct: 12, label: '12% · двускатная' },
                    { pct: 18, label: '18% · сложная / вальма' },
                  ].map((opt) => (
                    <button
                      key={opt.pct}
                      type="button"
                      onClick={() => setRoofOverlapPct(opt.pct)}
                      className={`py-1 px-2.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                        roofOverlapPct === opt.pct
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums bg-slate-50 border border-slate-200/80 rounded-md px-3 py-2">
                  Коэф. уклона 1/cos({roofingRes.pitchDeg}°) = {roofingRes.slopeFactor} · стропило {roofingRes.rafterLengthM} м · высота конька {roofingRes.ridgeHeightM} м
                </p>
              </div>

              {/* Wind Loads & Rafter Framing Section (СП 20.13330 / СП 64.13330) */}
              <div className="pt-3 border-t border-slate-200 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5 text-[#0284C7]" />
                    Ветровая нагрузка и стропила (СП 20.13330)
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    w₀={roofingRes.windRegion.w0Kpa} кПа · k={roofingRes.kTerrain}
                  </span>
                </div>

                <div>
                  <label htmlFor="roof-wind-zone" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Ветровой район (СП 20.13330)
                  </label>
                  <select
                    id="roof-wind-zone"
                    value={roofWindZone}
                    onChange={(e) => setRoofWindZone(e.target.value as WindRegionId)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                  >
                    {WIND_REGIONS.map((wr) => (
                      <option key={wr.id} value={wr.id}>
                        {wr.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">{roofingRes.windRegion.citiesHint}</p>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">Тип местности (открытость)</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {WIND_TERRAINS.map((ter) => (
                      <button
                        key={ter.id}
                        type="button"
                        onClick={() => setRoofTerrainType(ter.id)}
                        className={`py-1.5 px-2 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap truncate ${
                          roofTerrainType === ter.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {ter.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="roof-snow-zone" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Снеговой район (учёт в стропилах)
                    </label>
                    <select
                      id="roof-snow-zone"
                      value={roofSnowZone}
                      onChange={(e) => setRoofSnowZone(e.target.value as SnowRegionId)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                    >
                      {SNOW_REGIONS.map((sr) => (
                        <option key={sr.id} value={sr.id}>
                          {sr.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <NumberField
                    id="roof-building-h"
                    label="Высота стен до карниза (м)"
                    value={roofBuildingHeightM}
                    min={2.5}
                    max={20}
                    step={0.5}
                    onChange={setRoofBuildingHeightM}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="roof-rafter-section" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Сечение стропильной ноги
                    </label>
                    <select
                      id="roof-rafter-section"
                      value={roofRafterSectionId}
                      onChange={(e) => setRoofRafterSectionId(e.target.value as RafterSectionId)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                    >
                      {RAFTER_SECTIONS.map((rs) => (
                        <option key={rs.id} value={rs.id}>
                          {rs.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <NumberField
                    id="roof-rafter-spacing"
                    label="Шаг стропил по осям (мм)"
                    value={roofRafterSpacingMm}
                    min={300}
                    max={1200}
                    step={50}
                    onChange={setRoofRafterSpacingMm}
                  />
                </div>

                <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
                  <input
                    id="roof-collar-tie"
                    type="checkbox"
                    checked={roofHasCollarTie}
                    onChange={(e) => setRoofHasCollarTie(e.target.checked)}
                    className="mt-0.5 accent-[#C2410C]"
                  />
                  <span className="text-xs text-slate-700 leading-snug">
                    <span className="font-semibold text-slate-900 block">Промежуточный прогон / затяжка со стойками</span>
                    Уменьшает расчётный пролёт стропила до {roofingRes.effectiveSpanM} м и снижает прогиб
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Save to Estimate control */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div>
              <label htmlFor="estimate-title" className="block text-xs font-medium text-slate-700 mb-1">
                Название участка для сметы (необязательно)
              </label>
              <input
                id="estimate-title"
                type="text"
                value={objectTitle}
                onChange={(e) => setObjectTitle(e.target.value)}
                placeholder={currentSummary.defaultTitle}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
              />
            </div>
            <button
              type="button"
              onClick={handleAdd}
              className="w-full py-2.5 px-4 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
            >
              {justAdded ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {justAdded ? 'Добавлено в смету' : 'Добавить в смету'}
            </button>
          </div>
        </div>

        {/* Right: Diagram + KPI strip + Detailed specification table */}
        <div className="lg:col-span-7 space-y-5">
          {/* 4-column KPI summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {currentSummary.kpis.map((kpi, idx) => (
              <div key={idx} className="bg-white border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs text-slate-500 truncate">{kpi.label}</div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                    {kpi.value}
                  </span>
                  {kpi.unit && <span className="text-xs text-slate-500">{kpi.unit}</span>}
                </div>
              </div>
            ))}
          </div>

          <BlueprintDiagram
            mode={activeTab}
            primaryLabel={currentSummary.diagram.primary}
            secondaryLabel={currentSummary.diagram.secondary}
            tertiaryLabel={currentSummary.diagram.tertiary}
            metaText={currentSummary.diagram.meta}
            foundationType={activeTab === 'foundation' ? fndType : undefined}
            roofGeometry={activeTab === 'roofing' ? roofGeometry : undefined}
            roofEngineering={
              activeTab === 'roofing'
                ? {
                    pitchDeg: roofingRes.pitchDeg,
                    windZone: roofingRes.windRegion.id,
                    windUpliftKpa: roofingRes.windUpliftDesignKpa,
                    maxUtilizationPct: roofingRes.maxUtilizationPct,
                    isSafe: roofingRes.isRafterSafe,
                    hasCollarTie: roofingRes.hasCollarTieOrPurlin,
                    rafterLabel: `${roofingRes.rafterSection.widthMm}×${roofingRes.rafterSection.heightMm}`,
                  }
                : undefined
            }
            lightingGrid={
              activeTab === 'lighting'
                ? {
                    rows: lightingRes.gridRows,
                    cols: lightingRes.gridCols,
                    count: lightingRes.fixturesCount,
                  }
                : undefined
            }
          />

          {activeTab === 'roofing' && (
            <div
              data-testid="roof-engineering-card"
              className={`rounded-lg border p-4 space-y-3 ${
                roofingRes.isRafterSafe
                  ? 'bg-emerald-50/60 border-emerald-200'
                  : 'bg-red-50/80 border-red-300'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {roofingRes.isRafterSafe ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                  )}
                  <h3 className={`text-sm font-bold ${roofingRes.isRafterSafe ? 'text-emerald-950' : 'text-red-950'}`}>
                    {roofingRes.isRafterSafe
                      ? `Стропильная система проходит по СП 64.13330 (загрузка ${roofingRes.maxUtilizationPct}%)`
                      : `Перегруз стропил (${roofingRes.maxUtilizationPct}% > 100%) — требуется усиление!`}
                  </h3>
                </div>
                {!roofingRes.isRafterSafe && (
                  <button
                    type="button"
                    data-testid="btn-recommend-rafter"
                    onClick={() => {
                      const rec = recommendRafterConfig({
                        profileId: roofProfileId,
                        areaInputMode: roofAreaMode,
                        roofGeometry,
                        houseLengthM: roofHouseLenM,
                        houseWidthM: roofHouseWidM,
                        overhangCm: roofOverhangCm,
                        directSlopesAreaM2: roofDirectAreaM2,
                        pitchDeg: roofPitchDeg,
                        overlapPercent: roofOverlapPct,
                        sheetLengthM: roofSheetLenM,
                        windZone: roofWindZone,
                        terrainType: roofTerrainType,
                        snowZone: roofSnowZone,
                        buildingHeightM: roofBuildingHeightM,
                        rafterSectionId: roofRafterSectionId,
                        rafterSpacingMm: roofRafterSpacingMm,
                        hasCollarTieOrPurlin: roofHasCollarTie,
                      });
                      setRoofRafterSectionId(rec.rafterSectionId);
                      setRoofRafterSpacingMm(rec.rafterSpacingMm);
                      setRoofHasCollarTie(rec.hasCollarTieOrPurlin);
                    }}
                    className="px-3 py-1.5 rounded-md bg-red-700 hover:bg-red-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Подобрать безопасное сечение
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="bg-white/90 rounded-md border border-slate-200/80 p-2.5">
                  <div className="text-slate-500">Ветровой отрыв / давл.</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {roofingRes.windUpliftDesignKpa} / {roofingRes.windPressureDesignKpa} кПа
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">пик {roofingRes.windPeakKgM2} кг/м²</div>
                </div>

                <div className="bg-white/90 rounded-md border border-slate-200/80 p-2.5">
                  <div className="text-slate-500">Снег + пирог (норм. на скат)</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {roofingRes.totalNormalDesignKpa} кПа
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">сброс μ={roofingRes.snowSlopeFactorMu}</div>
                </div>

                <div className="bg-white/90 rounded-md border border-slate-200/80 p-2.5">
                  <div className="text-slate-500">Изгиб стропила σ</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {roofingRes.bendingStressMpa} / {roofingRes.allowableStressMpa} МПа
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">запас {roofingRes.stressUtilizationPct}%</div>
                </div>

                <div className="bg-white/90 rounded-md border border-slate-200/80 p-2.5">
                  <div className="text-slate-500">Прогиб f (допуск L/200)</div>
                  <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                    {roofingRes.deflectionMm} / {roofingRes.deflectionAllowMm} мм
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">использ. {roofingRes.deflectionUtilizationPct}%</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1 font-mono">
                <span>Стропил: {roofingRes.raftersCount} ног (пролёт {roofingRes.effectiveSpanM} м)</span>
                <span>Крепёж: {roofingRes.screwsPerM2} шт./м²</span>
                <span>Обрешётка: {roofingRes.battenThicknessMm}×100 мм</span>
                <span>Антисептик: {roofingRes.antisepticLiters} л</span>
              </div>
            </div>
          )}

          {/* Detailed Materials Breakdown Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Ведомость материалов для закупки</h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {currentSummary.dimensionsSummary}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {currentSummary.lines.map((line, i) => (
                <div
                  key={i}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">{line.name}</div>
                    {line.note && <div className="text-xs text-slate-500 mt-0.5">{line.note}</div>}
                  </div>
                  <div className="text-right font-mono tabular-nums text-sm font-semibold text-[#C2410C] whitespace-nowrap shrink-0">
                    {line.quantity} {line.unit}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Construction Unit Converter */}
      <UnitConverterPanel />
    </div>
  );
};

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (val: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({
  id,
  label,
  value,
  min = 0,
  max,
  step = 1,
  onChange,
}) => {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-700 mb-1.5">
        {label}
      </label>
      <input
        id={id}
        type="number"
        value={Number.isNaN(value) ? '' : value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) {
            onChange(Math.max(min, max !== undefined ? Math.min(max, parsed) : parsed));
          }
        }}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
      />
    </div>
  );
};
