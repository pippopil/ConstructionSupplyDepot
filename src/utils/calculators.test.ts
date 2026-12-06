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
