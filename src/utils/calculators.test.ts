import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMasonry,
  calculateConcreteOrScreed,
  calculateDrywall,
  calculatePlasterAndPaint,
  calculateTile,
  calculateTimber,
  calculateLighting,
} from './calculators';

test('calculateMasonry computes gasblock wall with openings and reserve accurately', () => {
  const res = calculateMasonry({
    wallLengthM: 6,
    wallHeightM: 2.8,
    openingsAreaM2: 2.4,
    unitId: 'gasblock_600_250_200',
    brickThickness: '1',
    jointMm: 2,
    reservePercent: 5,
  });

  assert.equal(res.grossAreaM2, 16.8);
  assert.equal(res.netAreaM2, 14.4);
  assert.equal(res.wallThicknessMm, 200);
  assert.equal(res.wallVolumeM3, 2.88);
  assert.ok(res.unitsExact >= 94 && res.unitsExact <= 98);
  assert.ok(res.unitsWithReserve > res.unitsExact);
  assert.ok(res.binderBags >= 3);
  assert.ok(res.reinforcementMeters > 0);
});

test('calculateMasonry accounts for 1-brick thickness (250mm / 2 layers)', () => {
  const halfBrick = calculateMasonry({
    wallLengthM: 4,
    wallHeightM: 2.5,
    openingsAreaM2: 0,
    unitId: 'brick_1nf',
    brickThickness: '0.5',
    jointMm: 10,
    reservePercent: 0,
  });
  const fullBrick = calculateMasonry({
    wallLengthM: 4,
    wallHeightM: 2.5,
    openingsAreaM2: 0,
    unitId: 'brick_1nf',
    brickThickness: '1',
    jointMm: 10,
    reservePercent: 0,
  });

  assert.equal(halfBrick.wallThicknessMm, 120);
  assert.equal(fullBrick.wallThicknessMm, 250);
  assert.equal(fullBrick.unitsExact, halfBrick.unitsExact * 2);
});

test('calculateConcreteOrScreed computes screed bags and damper tape', () => {
  const res = calculateConcreteOrScreed({
    mode: 'screed',
    lengthM: 5,
    widthM: 4,
    thicknessCm: 5,
    grade: 'M300',
    bagWeightKg: 25,
    reservePercent: 10,
  });

  assert.equal(res.areaM2, 20);
  assert.equal(res.volumeM3, 1);
  assert.equal(res.volumeWithReserveM3, 1.1);
  assert.equal(res.dryMixKg, 2090);
  assert.equal(res.dryMixBags, Math.ceil(2090 / 25));
  assert.equal(res.damperTapeMeters, 19);
});

test('calculateDrywall handles double partition layers and insulation', () => {
  const res = calculateDrywall({
    wallLengthM: 4.5,
    wallHeightM: 2.7,
    openingsAreaM2: 1.8,
    mode: 'partition_double',
    sheetHeightM: 2.5,
    studSpacingMm: 600,
    reservePercent: 10,
  });

  assert.equal(res.layersTotal, 4);
  assert.equal(res.netAreaM2, 10.35);
  assert.ok(res.gklSheets >= 14);
  assert.ok(res.insulationPacks >= 2);
  assert.ok(res.screwsGkl > 500);
});

test('calculatePlasterAndPaint computes gypsum vs cement plaster consumption', () => {
  const gypsum = calculatePlasterAndPaint({
    roomLengthM: 4,
    roomWidthM: 3,
    roomHeightM: 2.7,
    openingsAreaM2: 3,
    includeCeiling: false,
    plasterThicknessMm: 20,
    plasterType: 'gypsum',
    paintLayers: 2,
    paintCoverageM2PerL: 10,
    reservePercent: 0,
  });
  const cement = calculatePlasterAndPaint({
    roomLengthM: 4,
    roomWidthM: 3,
    roomHeightM: 2.7,
    openingsAreaM2: 3,
    includeCeiling: false,
    plasterThicknessMm: 20,
    plasterType: 'cement',
    paintLayers: 2,
    paintCoverageM2PerL: 10,
    reservePercent: 0,
  });

  assert.equal(gypsum.wallAreaM2, 34.8);
  assert.ok(cement.plasterKg > gypsum.plasterKg * 1.5);
  assert.equal(gypsum.paintLiters, 7);
});

test('calculateTile adds diagonal cutting reserve and computes grout', () => {
  const straight = calculateTile({
    areaLengthM: 3,
    areaWidthM: 2,
    tileLengthCm: 60,
    tileWidthCm: 60,
    jointMm: 2,
    layout: 'straight',
    reservePercent: 10,
  });
  const diagonal = calculateTile({
    areaLengthM: 3,
    areaWidthM: 2,
    tileLengthCm: 60,
    tileWidthCm: 60,
    jointMm: 2,
    layout: 'diagonal',
    reservePercent: 10,
  });

  assert.equal(straight.areaM2, 6);
  assert.ok(diagonal.tilesWithReserve >= straight.tilesWithReserve);
  assert.ok(straight.groutKg > 0);
});

test('calculateTimber converts 50x150x6000 correctly between m3 and pieces', () => {
  const res = calculateTimber({
    mode: 'volume_convert',
    thicknessMm: 50,
    widthMm: 150,
    lengthM: 6,
    quantityMode: 'by_m3',
    inputValue: 1,
    areaLengthM: 6,
    spacingMm: 600,
    includeBatten: false,
  });

  assert.equal(res.pieceVolumeM3, 0.045);
  assert.equal(res.piecesPerM3, 22.22);
  assert.equal(res.totalPieces, 23);
});

test('calculateLighting computes fixture count, room index response to height/walls, and grid layout', () => {
  const living = calculateLighting({
    roomType: 'living',
    roomLengthM: 5,
    roomWidthM: 4,
    ceilingHeightM: 2.7,
    targetLux: 150,
    lampLumens: 800,
    lampPowerW: 10,
    wallTone: 'light',
  });
  const tallDarkOffice = calculateLighting({
    roomType: 'office',
    roomLengthM: 5,
    roomWidthM: 4,
    ceilingHeightM: 3.8,
    targetLux: 300,
    lampLumens: 800,
    lampPowerW: 10,
    wallTone: 'dark',
  });

  assert.equal(living.areaM2, 20);
  assert.ok(living.fixturesCount >= 6);
  assert.ok(living.gridCols >= 2 && living.gridRows >= 2);
  assert.ok(living.gridCols * living.gridRows >= living.fixturesCount);
  assert.ok(tallDarkOffice.roomIndex < living.roomIndex);
  assert.ok(tallDarkOffice.utilizationFactor < living.utilizationFactor);
  assert.ok(tallDarkOffice.fixturesCount > living.fixturesCount * 2);
  assert.ok(tallDarkOffice.gridCols >= 2 && tallDarkOffice.gridRows >= 2);
  assert.equal(tallDarkOffice.totalPowerW, tallDarkOffice.fixturesCount * 10);
});

import { calculateFoundationConcrete } from './calculators';

test('calculateFoundationConcrete computes strip foundation volume by perimeter + inner walls with 5% and 10% reserve', () => {
  const res5 = calculateFoundationConcrete({
    foundationType: 'strip',
    houseLengthM: 10,
    houseWidthM: 8,
    internalWallsLengthM: 8,
    stripWidthCm: 40,
    stripHeightCm: 120,
    slabLengthM: 10,
    slabWidthM: 8,
    slabThicknessCm: 25,
    ribsLengthM: 0,
    ribsWidthCm: 30,
    ribsExtraDepthCm: 20,
    concreteGrade: 'M300',
    reservePercent: 5,
  });

  // Perimeter = 2*(10+8) = 36m; + 8m internal = 44m; 44 * 0.4 * 1.2 = 21.12 m3
  assert.equal(res5.outerPerimeterM, 36);
  assert.equal(res5.totalLinearLengthM, 44);
  assert.equal(res5.baseVolumeM3, 21.12);
  assert.equal(res5.reservePercentApplied, 5);
  assert.equal(res5.reserveVolumeM3, 1.06);
  assert.equal(res5.volumeWithReserveM3, 22.18);
  assert.equal(res5.mixerTrucks7m3, 4);
  assert.ok(res5.rebar12Meters > 170);
  assert.ok(res5.formworkTimberM3 > 2.5);

  const res10 = calculateFoundationConcrete({
    foundationType: 'strip',
    houseLengthM: 10,
    houseWidthM: 8,
    internalWallsLengthM: 8,
    stripWidthCm: 40,
    stripHeightCm: 120,
    slabLengthM: 10,
    slabWidthM: 8,
    slabThicknessCm: 25,
    ribsLengthM: 0,
    ribsWidthCm: 30,
    ribsExtraDepthCm: 20,
    concreteGrade: 'M300',
    reservePercent: 10,
  });
  assert.equal(res10.reservePercentApplied, 10);
  assert.equal(res10.reserveVolumeM3, 2.11);
  assert.equal(res10.volumeWithReserveM3, 23.23);
});

test('calculateFoundationConcrete computes monolithic slab + stiffening ribs and clamps reserve to 5-10%', () => {
  const slab = calculateFoundationConcrete({
    foundationType: 'slab',
    houseLengthM: 10,
    houseWidthM: 8,
    internalWallsLengthM: 0,
    stripWidthCm: 40,
    stripHeightCm: 120,
    slabLengthM: 10,
    slabWidthM: 8,
    slabThicknessCm: 25,
    ribsLengthM: 36,
    ribsWidthCm: 30,
    ribsExtraDepthCm: 20,
    concreteGrade: 'M250',
    reservePercent: 7.5,
  });

  // Slab: 10*8*0.25 = 20 m3; Ribs: 36*0.3*0.2 = 2.16 m3 -> Base = 22.16 m3
  assert.equal(slab.footprintAreaM2, 80);
  assert.equal(slab.baseVolumeM3, 22.16);
  assert.equal(slab.reservePercentApplied, 7.5);
  assert.equal(slab.reserveVolumeM3, 1.66);
  assert.equal(slab.volumeWithReserveM3, 23.82);

  // Clamping boundaries (<5% -> 5%, >10% -> 10%)
  const clampedLow = calculateFoundationConcrete({
    foundationType: 'slab',
    houseLengthM: 10,
    houseWidthM: 8,
    internalWallsLengthM: 0,
    stripWidthCm: 40,
    stripHeightCm: 120,
    slabLengthM: 10,
    slabWidthM: 10,
    slabThicknessCm: 20,
    ribsLengthM: 0,
    ribsWidthCm: 30,
    ribsExtraDepthCm: 0,
    concreteGrade: 'M300',
    reservePercent: 2,
  });
  assert.equal(clampedLow.reservePercentApplied, 5);
  assert.equal(clampedLow.volumeWithReserveM3, 21);

  const clampedHigh = calculateFoundationConcrete({
    foundationType: 'slab',
    houseLengthM: 10,
    houseWidthM: 8,
    internalWallsLengthM: 0,
    stripWidthCm: 40,
    stripHeightCm: 120,
    slabLengthM: 10,
    slabWidthM: 10,
    slabThicknessCm: 20,
    ribsLengthM: 0,
    ribsWidthCm: 30,
    ribsExtraDepthCm: 0,
    concreteGrade: 'M300',
    reservePercent: 18,
  });
  assert.equal(clampedHigh.reservePercentApplied, 10);
  assert.equal(clampedHigh.volumeWithReserveM3, 22);
});

import { calculateRoofing, recommendRafterConfig } from './calculators';

test('calculateRoofing scales slope area by 1/cos(pitchDeg) and applies overlap percentage', () => {
  // 10x8m + 0.5m overhangs each side => 11x9m = 99 m2 horizontal; at 30 deg slopeFactor = 1/cos(30) ≈ 1.15
  const gentle = calculateRoofing({
    profileId: 'metal_tile_monterrey',
    areaInputMode: 'by_footprint',
    roofGeometry: 'gable',
    houseLengthM: 10,
    houseWidthM: 8,
    overhangCm: 50,
    directSlopesAreaM2: 110,
    pitchDeg: 15,
    overlapPercent: 10,
    sheetLengthM: 3.0,
  });

  const steep = calculateRoofing({
    profileId: 'metal_tile_monterrey',
    areaInputMode: 'by_footprint',
    roofGeometry: 'gable',
    houseLengthM: 10,
    houseWidthM: 8,
    overhangCm: 50,
    directSlopesAreaM2: 110,
    pitchDeg: 45,
    overlapPercent: 10,
    sheetLengthM: 3.0,
  });

  assert.equal(gentle.horizontalAreaM2, 99);
  assert.equal(steep.horizontalAreaM2, 99);
  assert.ok(steep.slopesAreaM2 > gentle.slopesAreaM2 * 1.3);
  assert.ok(steep.purchaseTotalAreaM2 > steep.usefulAreaWithOverlapM2);
  assert.ok(steep.ridgeElements2m >= 6);
  assert.ok(steep.screwsCount > 800);
});

test('calculateRoofing handles direct slope area mode and corrugated profile overlap increase', () => {
  const lowOverlap = calculateRoofing({
    profileId: 'corrugated_c20',
    areaInputMode: 'by_slope_area',
    roofGeometry: 'single_slope',
    houseLengthM: 10,
    houseWidthM: 8,
    overhangCm: 50,
    directSlopesAreaM2: 100,
    pitchDeg: 20,
    overlapPercent: 8,
    sheetLengthM: 2.5,
  });

  const highOverlap = calculateRoofing({
    profileId: 'corrugated_c20',
    areaInputMode: 'by_slope_area',
    roofGeometry: 'single_slope',
    houseLengthM: 10,
    houseWidthM: 8,
    overhangCm: 50,
    directSlopesAreaM2: 100,
    pitchDeg: 20,
    overlapPercent: 20,
    sheetLengthM: 2.5,
  });

  assert.equal(lowOverlap.slopesAreaM2, 100);
  assert.equal(lowOverlap.usefulAreaWithOverlapM2, 108);
  assert.equal(highOverlap.usefulAreaWithOverlapM2, 120);
  assert.equal(lowOverlap.ridgeElements2m, 0);
  assert.ok(highOverlap.sheetsCount > lowOverlap.sheetsCount);
  assert.ok(highOverlap.purchaseTotalAreaM2 > lowOverlap.purchaseTotalAreaM2);
});

test('calculateRoofing models СП 20.13330 wind zones, terrain roughness, and pitch aerodynamic effects', () => {
  const calmLow = calculateRoofing({
    profileId: 'metal_tile_monterrey',
    areaInputMode: 'by_footprint',
    roofGeometry: 'gable',
    houseLengthM: 10,
    houseWidthM: 8,
    overhangCm: 50,
    directSlopesAreaM2: 110,
    pitchDeg: 15,
    overlapPercent: 12,
    sheetLengthM: 3.5,
    windZone: 'I',
    terrainType: 'C',
    snowZone: 'I',
  });

  const coastalSteep = calculateRoofing({
    profileId: 'metal_tile_monterrey',
    areaInputMode: 'by_footprint',
    roofGeometry: 'gable',
    houseLengthM: 10,
    houseWidthM: 8,
    overhangCm: 50,
    directSlopesAreaM2: 110,
    pitchDeg: 45,
    overlapPercent: 12,
    sheetLengthM: 3.5,
    windZone: 'VI',
    terrainType: 'A',
    snowZone: 'I',
  });

  // Terrain A & Wind Zone VI drastically raise uplift/pressure & screwsPerM2 + batten thickness
  assert.ok(coastalSteep.kTerrain > calmLow.kTerrain);
  assert.ok(coastalSteep.windPressureDesignKpa > calmLow.windPressureDesignKpa);
  assert.ok(coastalSteep.windUpliftDesignKpa > calmLow.windUpliftDesignKpa * 3);
  assert.ok(coastalSteep.cWindPressure > calmLow.cWindPressure);
  assert.ok(coastalSteep.cWindUplift < calmLow.cWindUplift);
  assert.equal(calmLow.screwsPerM2, 8);
  assert.equal(coastalSteep.screwsPerM2, 11);
  assert.equal(calmLow.battenThicknessMm, 25);
  assert.equal(coastalSteep.battenThicknessMm, 32);
  assert.ok(coastalSteep.snowSlopeFactorMu < calmLow.snowSlopeFactorMu);
});

test('calculateRoofing detects rafter overload and recommendRafterConfig selects a safe framing option', () => {
  const baseOverloadedInput = {
    profileId: 'metal_tile_monterrey',
    areaInputMode: 'by_footprint' as const,
    roofGeometry: 'gable' as const,
    houseLengthM: 12,
    houseWidthM: 11,
    overhangCm: 50,
    directSlopesAreaM2: 160,
    pitchDeg: 25,
    overlapPercent: 12,
    sheetLengthM: 3.5,
    windZone: 'V' as const,
    terrainType: 'A' as const,
    snowZone: 'IV' as const,
    buildingHeightM: 7,
    rafterSectionId: '40x150' as const,
    rafterSpacingMm: 800,
    hasCollarTieOrPurlin: false,
  };

  const overloaded = calculateRoofing(baseOverloadedInput);
  assert.equal(overloaded.isRafterSafe, false);
  assert.ok(overloaded.maxUtilizationPct > 100);
  assert.ok(overloaded.rafterVolumeM3 > 0);
  assert.ok(overloaded.mauerlatVolumeM3 > 0);
  assert.ok(overloaded.windAnchorKits > 0);

  const recommended = recommendRafterConfig(baseOverloadedInput);
  const fixed = calculateRoofing({
    ...baseOverloadedInput,
    rafterSectionId: recommended.rafterSectionId,
    rafterSpacingMm: recommended.rafterSpacingMm,
    hasCollarTieOrPurlin: recommended.hasCollarTieOrPurlin,
  });

  assert.equal(fixed.isRafterSafe, true);
  assert.ok(fixed.maxUtilizationPct <= 100);
  assert.ok(fixed.totalFramingTimberM3 >= fixed.rafterVolumeM3 + fixed.mauerlatVolumeM3);
});

import { calculateFloorScreed } from './calculators';

test('calculateFloorScreed computes sand-concrete bags, welded mesh sheets, and damper tape by room area and layer thickness', () => {
  const res = calculateFloorScreed({
    areaInputMode: 'by_area',
    areaM2: 25,
    customPerimeterM: 0,
    lengthM: 5,
    widthM: 5,
    thicknessMm: 50,
    mixType: 'sand_concrete_m300',
    bagWeightKg: 40,
    meshType: 'mesh_100_3',
    baseType: 'floating_film',
    reservePercent: 10,
  });

  // 25 m2 * 0.05m = 1.25 m3; +10% = 1.38 m3; 1.38 * 1950 = 2691 kg => 68 bags (40kg)
  assert.equal(res.areaM2, 25);
  assert.equal(res.perimeterM, 20);
  assert.equal(res.volumeM3, 1.25);
  assert.equal(res.volumeWithReserveM3, 1.38);
  assert.equal(res.dryMixKg, 2691);
  assert.equal(res.bagsCount, 68);
  assert.equal(res.meshAreaM2, Math.ceil(25 * 1.12));
  assert.equal(res.meshSheets2m2, Math.ceil(res.meshAreaM2 / 2));
  assert.equal(res.damperTapeMeters, 21);
  assert.ok(res.underlayFilmM2 >= 28);
});

test('calculateFloorScreed handles dimensions mode, custom mesh=none, and bonded primer option', () => {
  const res = calculateFloorScreed({
    areaInputMode: 'by_dimensions',
    areaM2: 10,
    customPerimeterM: 0,
    lengthM: 6,
    widthM: 4,
    thicknessMm: 40,
    mixType: 'cps_m200',
    bagWeightKg: 25,
    meshType: 'none',
    baseType: 'bonded_primer',
    reservePercent: 5,
  });

  assert.equal(res.areaM2, 24);
  assert.equal(res.perimeterM, 20);
  assert.equal(res.damperTapeMeters, 21);
  assert.equal(res.meshAreaM2, 0);
  assert.equal(res.meshSheets2m2, 0);
  assert.equal(res.underlayFilmM2, 0);
  assert.equal(res.primerLiters, 6);
});
