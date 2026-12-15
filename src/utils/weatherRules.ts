export interface ParsedCoords {
  lat: number;
  lon: number;
}

export type WeatherSuitability = 'optimal' | 'caution' | 'unsuitable';

export interface WeatherEvaluation {
  status: WeatherSuitability;
  statusLabel: string;
  concreteAdvice: string;
  exteriorAdvice: string;
}

export interface WeatherCurrent {
  temperatureC: number;
  windMs: number;
  precipMm: number;
  weatherCode: number;
}

export interface WeatherDailyItem {
  date: string;
  tempMinC: number;
  tempMaxC: number;
  precipMm: number;
  windMaxMs: number;
  weatherCode: number;
}

export interface WeatherForecastResponse {
  locationName: string;
  latitude: number;
  longitude: number;
  current: WeatherCurrent;
  daily: WeatherDailyItem[];
}

export function parseCoordinates(input?: string): ParsedCoords | null {
  if (!input) return null;
  const normalized = input.trim().replace(/[;]/g, ',');
  const match = normalized.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

export function extractRegionCandidates(address?: string): string[] {
  if (!address) return [];
  const raw = address.trim();
  if (!raw) return [];

  const candidates: string[] = [];
  const pushUnique = (val: string) => {
    const clean = val.replace(/\s+/g, ' ').trim();
    if (clean.length >= 2 && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  // Skip street/plot-only segments first and prioritize settlement/city/region parts
  const streetOrPlotPattern = /^(ул\.?|улица|пер\.?|переулок|пр\.?|проезд|д\.?\s*\d|дом\s+\d|уч\.?|участок|кв\.?)/i;
  const settlementPrefix = /^(г\.?|город|д\.?|деревня|с\.?|село|п\.?|пос\.?|посёлок|поселок|пгт|ст\.?|станица|р-н|район)\s+/i;

  for (const part of parts) {
    if (streetOrPlotPattern.test(part)) continue;
    const stripped = part.replace(settlementPrefix, '').trim();
    if (stripped.length >= 2 && !/^\d+$/.test(stripped)) {
      pushUnique(stripped);
    }
  }

  for (const part of parts) {
    const cleanPart = part
      .replace(/\b(обл\.?|область|край|респ\.?|республика|р-н|район)\b/gi, '')
      .replace(settlementPrefix, '')
      .trim();
    if (cleanPart.length >= 3 && !/^\d+$/.test(cleanPart) && !streetOrPlotPattern.test(part)) {
      pushUnique(cleanPart);
    }
  }

  pushUnique(raw);
  return candidates.slice(0, 5);
}

export function mapWeatherCodeRu(code: number): string {
  if (code === 0) return 'Ясно';
  if (code === 1 || code === 2) return 'Малооблачно';
  if (code === 3) return 'Пасмурно';
  if (code === 45 || code === 48) return 'Туман';
  if (code >= 51 && code <= 57) return 'Морось';
  if (code >= 61 && code <= 67) return 'Дождь';
  if (code >= 71 && code <= 77) return 'Снег';
  if (code >= 80 && code <= 82) return 'Ливень';
  if (code === 85 || code === 86) return 'Снегопад';
  if (code >= 95 && code <= 99) return 'Гроза';
  return 'Переменная облачность';
}

export function evaluateConstructionWeather(params: {
  tempMinC: number;
  tempMaxC: number;
  precipMm: number;
  windMs: number;
}): WeatherEvaluation {
  const { tempMinC, tempMaxC, precipMm, windMs } = params;

  if (tempMinC < 0) {
    return {
      status: 'unsuitable',
      statusLabel: 'Неблагоприятно (мороз)',
      concreteAdvice:
        'Заливка бетона только с электропрогревом, тепляком или противоморозными добавками (ПМД).',
      exteriorAdvice:
        'Мокрые фасадные работы и кладка на обычный раствор при температуре ниже 0 °C не допускаются.',
    };
  }

  if (precipMm >= 10 || windMs >= 15) {
    return {
      status: 'unsuitable',
      statusLabel: 'Неблагоприятно (осадки/ветер)',
      concreteAdvice:
        'Сильные осадки вымывают цементное молочко — перенесите открытую заливку или укройте опалубку тентом.',
      exteriorAdvice:
        'Кровельные работы на высоте, монтаж лесов и наружная покраска небезопасны и нарушат технологию.',
    };
  }

  if (tempMinC < 5) {
    return {
      status: 'caution',
      statusLabel: 'С ограничениями (+0…+5 °C)',
      concreteAdvice:
        'Набор прочности замедлен: укройте свежий бетон плёнкой/матами и примените ускоритель твердения.',
      exteriorAdvice:
        'Фасадные краски и тонкослойные штукатурки требуют минимум +5 °C круглосуточно.',
    };
  }

  if (precipMm >= 3 || windMs >= 11) {
    return {
      status: 'caution',
      statusLabel: 'С ограничениями (дождь/ветер)',
      concreteAdvice:
        'Возможна заливка при наличии плёнки для укрытия свежеуложенной поверхности от дождя.',
      exteriorAdvice:
        'При порывах ветра и мороси отложите фасадное грунтование, покраску и работу с длинномерами на кровле.',
    };
  }

  if (tempMaxC > 30) {
    return {
      status: 'caution',
      statusLabel: 'С ограничениями (жара > +30 °C)',
      concreteAdvice:
        'Риск усадочных трещин: заливайте утром или вечером, сразу накрывайте плёнкой и поливайте водой.',
      exteriorAdvice:
        'Клей и штукатурка быстро теряют воду — не наносите составы на разогретые солнцем стены.',
    };
  }

  return {
    status: 'optimal',
    statusLabel: 'Оптимально для работ',
    concreteAdvice:
      'Благоприятная температура для заливки фундамента, плиты и стяжки со стандартным уходом.',
    exteriorAdvice:
      'Подходит для кладки стен, кровельного монтажа, герметизации и наружной отделки.',
  };
}

export interface WeatherProcurementTip {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
}

export function buildWeatherProcurementTips(
  forecast: WeatherForecastResponse | null,
  materialNames: string[]
): WeatherProcurementTip[] {
  if (!forecast || forecast.daily.length === 0) return [];
  const days = forecast.daily.slice(0, 4);
  const minTemp = Math.min(forecast.current.temperatureC, ...days.map((d) => d.tempMinC));
  const maxTemp = Math.max(forecast.current.temperatureC, ...days.map((d) => d.tempMaxC));
  const maxPrecip = Math.max(forecast.current.precipMm, ...days.map((d) => d.precipMm));
  const maxWind = Math.max(forecast.current.windMs, ...days.map((d) => d.windMaxMs));

  const joined = materialNames.join(' ').toLowerCase();
  const hasConcreteOrMortar =
    /(бетон|цемент|смесь|цпс|пескобетон|клей|раствор|штукатурк|стяжк|блок|кирпич)/.test(joined);
  const hasRoofOrLongSheet =
    /(металлочерепиц|профнастил|кровл|лист|гкл|доск|брус|стропил|утеплител)/.test(joined);
  const hasWaterSensitiveDry =
    /(цемент|гипс|гкл|смесь|пескобетон|цпс|шпаклёвк|минват|утеплител|краск|клей|газоблок|газобетон|штукатурк|фанер|осб)/.test(
      joined
    );

  const tips: WeatherProcurementTip[] = [];

  if (minTemp < 0 && hasConcreteOrMortar) {
    tips.push({
      id: 'frost-additives',
      severity: 'critical',
      title: 'Добавьте в закупку ПМД или тепляк',
      description: `Ожидается до ${minTemp}°C: для бетона и раствора из сметы потребуются противоморозные добавки, кабель прогрева или утепляющие маты.`,
    });
  } else if (maxTemp > 28 && hasConcreteOrMortar) {
    tips.push({
      id: 'heat-curing',
      severity: 'warning',
      title: 'Уход за бетоном и смесями в жару',
      description: `Днём до +${maxTemp}°C: заложите техническую плёнку и мешковину для укрытия свежего бетона/стяжки от быстрой потери влаги.`,
    });
  }

  if (maxPrecip >= 3 && hasWaterSensitiveDry) {
    tips.push({
      id: 'rain-protection',
      severity: 'warning',
      title: 'Нужна укрывная плёнка и поддоны на склад',
      description: `Прогноз осадков до ${maxPrecip} мм: сухие смеси, ГКЛ и утеплитель из сметы принимайте с водонепроницаемым тентом и храните на поддонах под навесом.`,
    });
  }

  if (maxWind >= 11 && hasRoofOrLongSheet) {
    tips.push({
      id: 'wind-crane-roof',
      severity: 'warning',
      title: 'Окно разгрузки и монтажа с учётом ветра',
      description: `Порывы до ${maxWind} м/с: планируйте подъём кровельных листов, доски и длинномеров в утренние часы и фиксируйте пачки стропами.`,
    });
  }

  if (tips.length === 0 && minTemp >= 5 && maxPrecip < 3 && maxWind < 11) {
    tips.push({
      id: 'good-window',
      severity: 'info',
      title: 'Благоприятное окно на 4 дня',
      description:
        'Температура и осадки позволяют планировать доставку и наружные работы без дополнительных зимних/тентовых надбавок.',
    });
  }

  return tips;
}

