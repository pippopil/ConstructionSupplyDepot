import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCoordinates,
  extractRegionCandidates,
  evaluateConstructionWeather,
  mapWeatherCodeRu,
  buildWeatherProcurementTips,
  type WeatherForecastResponse,
} from './weatherRules';

test('parseCoordinates parses valid comma or space separated coordinates and rejects invalid values', () => {
  assert.deepEqual(parseCoordinates('55.83420, 36.91250'), { lat: 55.8342, lon: 36.9125 });
  assert.deepEqual(parseCoordinates('59.9343 30.3351'), { lat: 59.9343, lon: 30.3351 });
  assert.equal(parseCoordinates('120.0, 30.0'), null);
  assert.equal(parseCoordinates('не координаты'), null);
});

test('extractRegionCandidates prioritizes settlement/city over street/plot number', () => {
  const candidates = extractRegionCandidates('Московская обл., д. Покровское, ул. Лесная, уч. 12');
  assert.ok(candidates.includes('Покровское'));
  assert.ok(!candidates[0].includes('уч. 12'));
});

test('evaluateConstructionWeather flags frost, heavy rain/wind, and ideal weather accurately', () => {
  const frost = evaluateConstructionWeather({
    tempMinC: -4,
    tempMaxC: 2,
    precipMm: 0,
    windMs: 3,
  });
  assert.equal(frost.status, 'unsuitable');
  assert.match(frost.concreteAdvice, /противоморозн|электропрогрев/i);

  const cool = evaluateConstructionWeather({
    tempMinC: 2,
    tempMaxC: 11,
    precipMm: 0.5,
    windMs: 4,
  });
  assert.equal(cool.status, 'caution');

  const storm = evaluateConstructionWeather({
    tempMinC: 12,
    tempMaxC: 18,
    precipMm: 14,
    windMs: 16,
  });
  assert.equal(storm.status, 'unsuitable');

  const optimal = evaluateConstructionWeather({
    tempMinC: 11,
    tempMaxC: 21,
    precipMm: 0,
    windMs: 4,
  });
  assert.equal(optimal.status, 'optimal');
});

test('mapWeatherCodeRu translates standard WMO weather codes to Russian', () => {
  assert.equal(mapWeatherCodeRu(0), 'Ясно');
  assert.equal(mapWeatherCodeRu(63), 'Дождь');
  assert.equal(mapWeatherCodeRu(71), 'Снег');
});

test('buildWeatherProcurementTips derives actionable alerts from forecast and site materials', () => {
  const stormyForecast: WeatherForecastResponse = {
    locationName: 'Москва',
    latitude: 55.75,
    longitude: 37.61,
    current: { temperatureC: -2, windMs: 12, precipMm: 5, weatherCode: 71 },
    daily: [
      { date: '2026-12-15', tempMinC: -5, tempMaxC: 0, precipMm: 6, windMaxMs: 13, weatherCode: 71 },
    ],
  };

  const tips = buildWeatherProcurementTips(stormyForecast, [
    'Бетон товарный М300',
    'Клей для газобетона',
    'Металлочерепица Монтеррей',
  ]);

  assert.ok(tips.some((t) => t.id === 'frost-additives'));
  assert.ok(tips.some((t) => t.id === 'rain-protection'));
  assert.ok(tips.some((t) => t.id === 'wind-crane-roof'));

  const calmForecast: WeatherForecastResponse = {
    locationName: 'Казань',
    latitude: 55.79,
    longitude: 49.12,
    current: { temperatureC: 16, windMs: 3, precipMm: 0, weatherCode: 0 },
    daily: [
      { date: '2026-06-15', tempMinC: 11, tempMaxC: 21, precipMm: 0, windMaxMs: 4, weatherCode: 0 },
    ],
  };

  const calmTips = buildWeatherProcurementTips(calmForecast, ['Бетон товарный М300']);
  assert.equal(calmTips.length, 1);
  assert.equal(calmTips[0].id, 'good-window');
});
