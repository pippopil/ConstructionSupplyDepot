import test from 'node:test';
import assert from 'node:assert/strict';
import type { ConstructionSite } from '../types/estimate';
import { haversineDistanceKm, projectSitesToMap } from './siteMap';

const makeSite = (
  id: string,
  name: string,
  coordinates?: string,
  stage: ConstructionSite['stage'] = 'Фундамент'
): ConstructionSite => ({
  id,
  name,
  address: 'Тестовый адрес',
  coordinates,
  stage,
  notes: '',
  estimates: [],
  updatedAt: '2026-12-07T00:00:00.000Z',
});

test('haversineDistanceKm computes realistic Moscow-to-Kazan distance', () => {
  const dist = haversineDistanceKm(55.7558, 37.6173, 55.7961, 49.1064);
  assert.ok(dist > 700 && dist < 740);
});

test('projectSitesToMap centers single site and separates unmapped sites', () => {
  const sites = [
    makeSite('s1', 'Участок 1', '55.83420, 36.91250', 'Коробка и кровля'),
    makeSite('s2', 'Без координат', '', 'Планирование'),
    makeSite('s3', 'Завершённый', '55.80000, 37.10000', 'Завершён'),
  ];

  const activeOnly = projectSitesToMap(sites, {
    selectedSiteId: 's1',
    includeCompleted: false,
    width: 680,
    height: 290,
  });

  assert.equal(activeOnly.points.length, 1);
  assert.equal(activeOnly.points[0].x, 340);
  assert.equal(activeOnly.points[0].y, 145);
  assert.equal(activeOnly.unmappedSites.length, 1);
  assert.equal(activeOnly.unmappedSites[0].id, 's2');
  assert.equal(activeOnly.activeSitesCount, 2);

  const withCompleted = projectSitesToMap(sites, {
    selectedSiteId: 's1',
    includeCompleted: true,
    width: 680,
    height: 290,
  });
  assert.equal(withCompleted.points.length, 2);
  assert.ok(withCompleted.points[1].distanceFromSelectedKm! > 10);
});

test('projectSitesToMap projects multi-site coordinates into distinct SVG positions preserving West-East & North-South order', () => {
  const westSouth = makeSite('ws', 'Юго-Запад', '55.60, 37.20', 'Фундамент');
  const eastNorth = makeSite('en', 'Северо-Восток', '55.90, 37.90', 'Отделка');

  const proj = projectSitesToMap([westSouth, eastNorth], {
    selectedSiteId: 'ws',
    width: 680,
    height: 290,
  });

  assert.equal(proj.points.length, 2);
  const pWs = proj.points.find((p) => p.site.id === 'ws')!;
  const pEn = proj.points.find((p) => p.site.id === 'en')!;

  // West has smaller X than East; North has smaller Y (top of SVG) than South
  assert.ok(pWs.x < pEn.x);
  assert.ok(pEn.y < pWs.y);
  assert.ok(pEn.distanceFromSelectedKm! > 40);
  assert.ok(proj.bounds!.scaleBarPx >= 36);
});
