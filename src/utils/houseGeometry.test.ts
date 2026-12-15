import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCompositeFootprint,
  createShapePresetZones,
  parseCompositeDimensionsFromText,
  reconcileAnalyzedAreaM2,
} from './houseGeometry';

test('computeCompositeFootprint calculates L-shape, U-shape with overlaps, and subtractive cutouts accurately', () => {
  // L-shape without overlaps: 10x6 + 4x5 = 80 m2, perimeter = 10 + 6 + 6 + 5 + 4 + 11? Wait:
  // Top=10, Right upper=6, Inner horiz=0 (10-4=6 to 10 => x=6..10), Right lower=5, Bottom=4, Left=11 -> P = 10 + 6 + 0 + 5 + 4 + 6 + 6 + 5 = 42 m!
  const lPreset = createShapePresetZones('l_shape');
  const lRes = computeCompositeFootprint(lPreset, '1');
  assert.equal(lRes.netFootprintM2, 80);
  assert.equal(lRes.totalFloorsAreaM2, 80);
  assert.equal(lRes.approxPerimeterM, 42);

  // Overlapping blocks must NOT double count the shared intersection
  const overlapping = computeCompositeFootprint(
    [
      { id: 'a', label: 'A', lengthM: 10, widthM: 8, operation: 'add', xM: 0, yM: 0 },
      { id: 'b', label: 'B', lengthM: 6, widthM: 6, operation: 'add', xM: 6, yM: 4 },
    ],
    '1'
  );
  // Union = 80 + 36 - (4x4 overlap = 16) = 100 m2; bounding box = 12x10 = 120 m2
  assert.equal(overlapping.netFootprintM2, 100);
  assert.equal(overlapping.grossBoundingM2, 120);
  assert.equal(overlapping.approxPerimeterM, 44);

  // Bounding rectangle 12x10 with 4x3 terrace cutout => 108 m2, perimeter remains 44 m (corner notch)
  const cutout = computeCompositeFootprint(createShapePresetZones('complex'), '1');
  assert.equal(cutout.netFootprintM2, 108);
  assert.equal(cutout.approxPerimeterM, 44);

  // Multi-level wing: 2-story core 8x10 + 1-story garage 4x6 => 80*2 + 24*1 = 184 m2
  const mixedFloors = computeCompositeFootprint(
    [
      { id: 'core', label: 'Дом 2 эт.', lengthM: 8, widthM: 10, operation: 'add', floorsCount: 2 },
      { id: 'garage', label: 'Гараж 1 эт.', lengthM: 4, widthM: 6, operation: 'add', floorsCount: 1 },
    ],
    '2'
  );
  assert.equal(mixedFloors.netFootprintM2, 104);
  assert.equal(mixedFloors.totalFloorsAreaM2, 184);
});

test('parseCompositeDimensionsFromText parses additive wings and terrace cutouts while ignoring block/lumber sizes', () => {
  const lParsed = parseCompositeDimensionsFromText(
    'Г-образный дом 10×8 м из газобетона 400×250 мм и крыло 4×5 м'
  );
  assert.ok(lParsed);
  assert.equal(lParsed.shapeType, 'l_shape');
  assert.equal(lParsed.netFootprintM2, 100);
  assert.equal(lParsed.zones.length, 2);

  const cutoutParsed = parseCompositeDimensionsFromText(
    'Одноэтажный дом 12×10 м с вырезом террасы 4×3 м, брус 150×150'
  );
  assert.ok(cutoutParsed);
  assert.equal(cutoutParsed.netFootprintM2, 108);
  assert.equal(cutoutParsed.zones[1]?.operation, 'subtract');
});

test('reconcileAnalyzedAreaM2 catches bounding-box overestimation on non-rectangular plans', () => {
  // AI mistakenly outputs gross bounding area 120 m2 for a 12x10 envelope with 4x5 cutout (true net = 100 m2)
  const reconciled = reconcileAnalyzedAreaM2({
    rawAreaM2: 120,
    floors: '1',
    rooms: [
      { name: 'Кухня-гостиная', areaM2: 34 },
      { name: 'Спальня 1', areaM2: 16 },
      { name: 'Спальня 2', areaM2: 14 },
      { name: 'Санузел', areaM2: 7 },
      { name: 'Котельная', areaM2: 6 },
      { name: 'Холл', areaM2: 14 },
      { name: 'Терраса', areaM2: 20 }, // outdoor, excluded from indoor room sum (91 m2)
    ],
    footprintAnalysis: {
      shapeType: 'l_shape',
      grossBoundingM2: 120,
      zones: [
        { label: 'Габаритный контур', lengthM: 12, widthM: 10, operation: 'add' },
        { label: 'Вырез угла', lengthM: 4, widthM: 5, operation: 'subtract' },
      ],
    },
  });

  assert.equal(reconciled.areaM2, 100);
  assert.equal(reconciled.footprintAnalysis?.netFootprintM2, 100);
  assert.equal(reconciled.footprintAnalysis?.roomsAreaSumM2, 91);

  // Also catches missing zones when indoor room sum clearly contradicts inflated bounding area
  const roomsOnlyFix = reconcileAnalyzedAreaM2({
    rawAreaM2: 180,
    floors: '1',
    rooms: [
      { name: 'Гостиная', areaM2: 35 },
      { name: 'Спальня 1', areaM2: 18 },
      { name: 'Спальня 2', areaM2: 15 },
      { name: 'Кухня', areaM2: 14 },
      { name: 'Санузел', areaM2: 8 },
    ],
  });
  // Indoor sum = 90 m2 -> 90 * 1.06 = 95 m2 instead of inflated 180 m2
  assert.equal(roomsOnlyFix.areaM2, 95);
});
