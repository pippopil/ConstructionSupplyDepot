import test from 'node:test';
import assert from 'node:assert/strict';
import { inferProjectFileMimeType, isBinaryProjectMime, isTextProjectMime, parseHouseBriefLocally } from './projectFile';
import type { HouseProjectParams } from './houseProjectPricing';

const BASE_PARAMS: HouseProjectParams = {
  projectName: 'Проект дома',
  areaM2: 100,
  floors: '1',
  wallMaterial: 'gasblock',
  foundationType: 'slab',
  roofType: 'metal_tile',
  finishLevel: 'whitebox',
  regionTier: 'regional',
  executionMode: 'self_build',
};

test('inferProjectFileMimeType normalizes image/jpg and resolves missing Android MIME by extension', () => {
  assert.equal(inferProjectFileMimeType('plan.JPG', ''), 'image/jpeg');
  assert.equal(inferProjectFileMimeType('plan.jpeg', 'application/octet-stream'), 'image/jpeg');
  assert.equal(inferProjectFileMimeType('photo.jpg', 'image/jpg'), 'image/jpeg');
  assert.equal(inferProjectFileMimeType('blueprint.pdf', ''), 'application/pdf');
  assert.equal(inferProjectFileMimeType('spec.md', 'application/octet-stream'), 'text/markdown');
  assert.equal(inferProjectFileMimeType('model.dwg', ''), null);
  assert.equal(isBinaryProjectMime('image/jpeg'), true);
  assert.equal(isTextProjectMime('text/markdown'), true);
});

test('parseHouseBriefLocally extracts area, floors, materials, rooms, and roadmap steps from brief', () => {
  const result = parseHouseBriefLocally(
    'Каркасный дом с мансардой 145 м², свайно-ростверковый фундамент, гибкая черепица, 3 спальни, кухня-гостиная 32 м², под ключ.',
    'karkas-145.txt',
    BASE_PARAMS
  );

  assert.equal(result.detectedParams.areaM2, 145);
  assert.equal(result.detectedParams.floors, '1.5');
  assert.equal(result.detectedParams.wallMaterial, 'frame');
  assert.equal(result.detectedParams.foundationType, 'pile_grill');
  assert.equal(result.detectedParams.roofType, 'shingles');
  assert.equal(result.detectedParams.finishLevel, 'turnkey');
  assert.ok(result.steps.length >= 7);
  assert.ok(result.approxTotalPriceRub > 0);
  assert.ok(result.rooms.some((r) => r.name.includes('Спальня')));
});

test('parseHouseBriefLocally parses composite L-shape wings and terrace cutouts accurately', () => {
  const lShape = parseHouseBriefLocally(
    'Одноэтажный Г-образный дом из газобетона 10×8 + 4×5 на монолитной плите.',
    undefined,
    BASE_PARAMS
  );
  assert.equal(lShape.detectedParams.areaM2, 100);
  assert.equal(lShape.detectedParams.shapeType, 'l_shape');
  assert.equal(lShape.footprintAnalysis?.zones.length, 2);

  const cutout = parseHouseBriefLocally(
    'Одноэтажный дом 12×10 м с вырезом террасы 4×3 м, ленточный фундамент.',
    undefined,
    BASE_PARAMS
  );
  assert.equal(cutout.detectedParams.areaM2, 108);
  assert.equal(cutout.footprintAnalysis?.zones[1]?.operation, 'subtract');
});
