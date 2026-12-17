import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  SlidingWindowRateLimiter,
  TtlCache,
  classifyGeminiError,
  executeWithRetryAndFallback,
  normalizeCacheQuery,
  validateTextPrompt,
} from './src/utils/serverGuards';
import { reconcileAnalyzedAreaM2 } from './src/utils/houseGeometry';
import { reconcileAnalyzedBudget } from './src/utils/houseProjectPricing';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface GroundingSource {
  title: string;
  url: string;
}

function extractGroundingSources(response: unknown): GroundingSource[] {
  const resp = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };
  const chunks = resp?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        title: title?.trim() || new URL(uri).hostname,
        url: uri,
      });
    }
  }
  return sources.slice(0, 6);
}

function extractJsonObject<T>(rawText: string): T | null {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function formatApiError(err: unknown): { status: number; message: string } {
  const classified = classifyGeminiError(err);
  return { status: classified.status, message: classified.message };
}

type ProjectAnalysisInputBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: string; data: string };

const PROJECT_ANALYSIS_SCHEMA = {
  type: 'object',
  required: [
    'projectTitle',
    'summary',
    'rooms',
    'footprintAnalysis',
    'detectedParams',
    'steps',
    'approxMaterialsPriceRub',
    'approxLaborPriceRub',
    'approxTotalPriceRub',
  ],
  properties: {
    projectTitle: { type: 'string' },
    summary: { type: 'string' },
    rooms: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'areaM2'],
        properties: {
          name: { type: 'string' },
          areaM2: { type: 'number' },
        },
      },
    },
    footprintAnalysis: {
      type: 'object',
      required: ['shapeType', 'zones', 'calculationNote'],
      properties: {
        shapeType: {
          type: 'string',
          enum: ['rectangle', 'l_shape', 'u_shape', 't_shape', 'complex'],
        },
        grossBoundingM2: { type: 'number' },
        zones: {
          type: 'array',
          items: {
            type: 'object',
            required: ['label', 'lengthM', 'widthM', 'operation'],
            properties: {
              label: { type: 'string' },
              lengthM: { type: 'number' },
              widthM: { type: 'number' },
              operation: { type: 'string', enum: ['add', 'subtract'] },
              floorsCount: { type: 'number' },
            },
          },
        },
        calculationNote: { type: 'string' },
      },
    },
    detectedParams: {
      type: 'object',
      properties: {
        areaM2: { type: 'number' },
        shapeType: {
          type: 'string',
          enum: ['rectangle', 'l_shape', 'u_shape', 't_shape', 'complex'],
        },
        floors: { type: 'string', enum: ['1', '1.5', '2'] },
        wallMaterial: { type: 'string', enum: ['gasblock', 'brick', 'frame', 'timber'] },
        foundationType: { type: 'string', enum: ['slab', 'strip', 'pile_grill'] },
        roofType: { type: 'string', enum: ['metal_tile', 'shingles', 'seam'] },
        finishLevel: { type: 'string', enum: ['box', 'whitebox', 'turnkey'] },
      },
    },
    structuralNotes: {
      type: 'array',
      items: { type: 'string' },
    },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'stepNumber',
          'phase',
          'title',
          'description',
          'duration',
          'materialsCostRub',
          'laborCostRub',
          'approxCostRub',
        ],
        properties: {
          stepNumber: { type: 'integer' },
          phase: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          duration: { type: 'string' },
          criticalNorm: { type: 'string' },
          materialsCostRub: { type: 'number' },
          laborCostRub: { type: 'number' },
          approxCostRub: { type: 'number' },
          checklist: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
    },
    materialBreakdown: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'quantity', 'unit', 'approxCostRub'],
        properties: {
          name: { type: 'string' },
          quantity: { type: 'number' },
          unit: { type: 'string' },
          approxCostRub: { type: 'number' },
        },
      },
    },
    approxMaterialsPriceRub: { type: 'number' },
    approxLaborPriceRub: { type: 'number' },
    approxTotalPriceRub: { type: 'number' },
    risksAndTips: {
      type: 'array',
      items: { type: 'string' },
    },
  },
} as const;

function getClientIp(req: express.Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').trim();
}

function checkRateLimit(
  limiter: SlidingWindowRateLimiter,
  req: express.Request,
  res: express.Response
): boolean {
  const result = limiter.check(getClientIp(req));
  res.setHeader('X-RateLimit-Remaining', String(result.remaining));
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSec));
    res.status(429).json({
      error: `Слишком много запросов. Повторите попытку через ${result.retryAfterSec} сек.`,
    });
    return false;
  }
  return true;
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  const aiRateLimiter = new SlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 15,
  });
  const weatherRateLimiter = new SlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 45,
  });

  const weatherCache = new TtlCache<unknown>({ ttlMs: 15 * 60_000, maxEntries: 200 });
  const guideCache = new TtlCache<unknown>({ ttlMs: 30 * 60_000, maxEntries: 150 });
  const adviceCache = new TtlCache<unknown>({ ttlMs: 30 * 60_000, maxEntries: 150 });
  const materialCache = new TtlCache<unknown>({ ttlMs: 30 * 60_000, maxEntries: 150 });
  const projectAnalyzeCache = new TtlCache<unknown>({ ttlMs: 30 * 60_000, maxEntries: 60 });

  const allowedAppOrigins = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'http://localhost:3000',
  ]);
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    allowedAppOrigins.add(process.env.APP_URL.replace(/\/+$/, ''));
  }

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedAppOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  const standardJson = express.json({ limit: '1mb' });
  const uploadJson = express.json({ limit: '12mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/project/analyze') {
      uploadJson(req, res, next);
    } else {
      standardJson(req, res, next);
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/weather', async (req, res) => {
    if (!checkRateLimit(weatherRateLimiter, req, res)) return;

    const rawLat = typeof req.query.lat === 'string' ? Number(req.query.lat) : NaN;
    const rawLon = typeof req.query.lon === 'string' ? Number(req.query.lon) : NaN;
    const region = typeof req.query.region === 'string' ? req.query.region.trim().slice(0, 160) : '';

    let lat = Number.isFinite(rawLat) ? rawLat : NaN;
    let lon = Number.isFinite(rawLon) ? rawLon : NaN;
    let resolvedName = region;

    try {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        if (region.length < 2) {
          res.status(400).json({ error: 'Укажите координаты или название города/региона для прогноза погоды.' });
          return;
        }

        const streetOrPlotPattern = /^(ул\.?|улица|пер\.?|д\.?\s*\d|дом\s+\d|уч\.?|участок|кв\.?)/i;
        const settlementPrefix = /^(г\.?|город|д\.?|деревня|с\.?|село|п\.?|пос\.?|посёлок|поселок|р-н|район)\s+/i;
        const candidates: string[] = [];
        for (const part of region.split(',').map((s) => s.trim()).filter(Boolean)) {
          if (streetOrPlotPattern.test(part)) continue;
          const clean = part
            .replace(/\b(обл\.?|область|край|респ\.?|республика|р-н|район)\b/gi, '')
            .replace(settlementPrefix, '')
            .trim();
          if (clean.length >= 2 && !/^\d+$/.test(clean) && !candidates.includes(clean)) {
            candidates.push(clean);
          }
        }
        if (!candidates.includes(region)) {
          candidates.push(region);
        }

        let matchedPlace: { name: string; admin1?: string; latitude: number; longitude: number } | null = null;
        for (const candidate of candidates.slice(0, 5)) {
          const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(candidate)}&count=1&language=ru&format=json`;
          const geoResp = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
          if (!geoResp.ok) continue;
          const geoData = (await geoResp.json()) as {
            results?: Array<{ name: string; admin1?: string; latitude: number; longitude: number }>;
          };
          if (geoData.results && geoData.results.length > 0) {
            matchedPlace = geoData.results[0];
            break;
          }
        }

        if (!matchedPlace) {
          res.status(404).json({
            error: `Населённый пункт «${region}» не найден. Уточните город или введите координаты GPS.`,
          });
          return;
        }

        lat = matchedPlace.latitude;
        lon = matchedPlace.longitude;
        resolvedName = matchedPlace.admin1
          ? `${matchedPlace.name}, ${matchedPlace.admin1}`
          : matchedPlace.name;
      }

      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        res.status(400).json({ error: 'Некорректные географические координаты.' });
        return;
      }

      const weatherCacheKey = `geo:${lat.toFixed(2)},${lon.toFixed(2)}:${normalizeCacheQuery(resolvedName)}`;
      const cachedWeather = weatherCache.get(weatherCacheKey);
      if (cachedWeather) {
        res.setHeader('X-Cache', 'HIT');
        res.json(cachedWeather);
        return;
      }

      const forecastUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
        `&current=temperature_2m,precipitation,wind_speed_10m,weather_code` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max` +
        `&wind_speed_unit=ms&timezone=auto&forecast_days=4`;

      const weatherResp = await fetch(forecastUrl, { signal: AbortSignal.timeout(7000) });
      if (!weatherResp.ok) {
        res.status(502).json({ error: 'Сервис метеопрогноза временно недоступен.' });
        return;
      }

      const data = (await weatherResp.json()) as {
        current?: {
          temperature_2m?: number;
          precipitation?: number;
          wind_speed_10m?: number;
          weather_code?: number;
        };
        daily?: {
          time?: string[];
          weather_code?: number[];
          temperature_2m_min?: number[];
          temperature_2m_max?: number[];
          precipitation_sum?: number[];
          wind_speed_10m_max?: number[];
        };
      };

      if (!data.current || !data.daily?.time) {
        res.status(502).json({ error: 'Получен неполный ответ от метеосервиса.' });
        return;
      }

      const daily = data.daily.time.map((date, idx) => ({
        date,
        tempMinC: Math.round(data.daily?.temperature_2m_min?.[idx] ?? 0),
        tempMaxC: Math.round(data.daily?.temperature_2m_max?.[idx] ?? 0),
        precipMm: Number((data.daily?.precipitation_sum?.[idx] ?? 0).toFixed(1)),
        windMaxMs: Number((data.daily?.wind_speed_10m_max?.[idx] ?? 0).toFixed(1)),
        weatherCode: data.daily?.weather_code?.[idx] ?? 0,
      }));

      const weatherPayload = {
        locationName: resolvedName || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        latitude: lat,
        longitude: lon,
        current: {
          temperatureC: Number((data.current.temperature_2m ?? 0).toFixed(1)),
          windMs: Number((data.current.wind_speed_10m ?? 0).toFixed(1)),
          precipMm: Number((data.current.precipitation ?? 0).toFixed(1)),
          weatherCode: data.current.weather_code ?? 0,
        },
        daily,
      };
      weatherCache.set(weatherCacheKey, weatherPayload);
      res.setHeader('X-Cache', 'MISS');
      res.json(weatherPayload);
    } catch (err) {
      console.error('[weather] Error:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Не удалось загрузить прогноз погоды из сети. Проверьте подключение и повторите попытку.' });
    }
  });

  app.post('/api/guides/generate', async (req, res) => {
    if (!checkRateLimit(aiRateLimiter, req, res)) return;
    const check = validateTextPrompt(req.body?.query, {
      minLen: 3,
      maxLen: 240,
      emptyMessage: 'Введите название объекта или работы (от 3 до 240 символов).',
    });
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const query = check.value;
    const cacheKey = normalizeCacheQuery(query);
    const cached = guideCache.get(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    try {
      const ai = getAiClient();
      const prompt = `Ты — опытный инженер-строитель и прораб. Найди актуальные строительные нормы (СНиП, СП, ГОСТ) и составь подробную практическую пошаговую инструкцию на русском языке по запросу: "${query}".

Верни ответ СТРОГО в виде валидного JSON-объекта без лишнего текста вокруг, следующей структуры:
{
  "title": "Чёткое название инструкции",
  "category": "Категория работ (например: Полы, Кровля, Электрика, Отделка, Фундамент)",
  "difficulty": "Базовый" | "Средний" | "Профессиональный",
  "estimatedTime": "Ориентировочное время выполнения",
  "summary": "Краткое техническое описание результата и технологии (2–3 предложения)",
  "tools": ["Инструмент 1", "Инструмент 2", "..."],
  "materials": ["Материал 1 с маркой/размером", "Материал 2", "..."],
  "steps": [
    {
      "title": "1. Название этапа",
      "description": "Подробное описание технологии, последовательность действий, толщины и расход",
      "criticalNorm": "Важный технический допуск, температура, время высыхания или норма СП/ГОСТ (если применимо)"
    }
  ],
  "commonMistakes": ["Типичная ошибка 1 и почему её нельзя допускать", "Ошибка 2", "Ошибка 3"]
}`;

      const { result: response } = await executeWithRetryAndFallback({
        primaryModel: 'gemini-3.5-flash-lite',
        fallbackModel: 'gemini-4-hydrogen',
        maxPrimaryAttempts: 2,
        maxFallbackAttempts: 1,
        baseDelayMs: 600,
        primaryTimeoutMs: 22_000,
        fallbackTimeoutMs: 25_000,
        run: (model, _attempt, signal) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              abortSignal: signal,
              tools: [{ googleSearch: {} }],
              thinkingConfig: {
                thinkingLevel: model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
              },
            },
          }),
      });

      const text = response.text ?? '';
      const parsed = extractJsonObject<{
        title?: string;
        category?: string;
        difficulty?: 'Базовый' | 'Средний' | 'Профессиональный';
        estimatedTime?: string;
        summary?: string;
        tools?: string[];
        materials?: string[];
        steps?: Array<{ title: string; description: string; criticalNorm?: string }>;
        commonMistakes?: string[];
      }>(text);

      if (!parsed || !parsed.title || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
        res.status(502).json({ error: 'Сервис вернул некорректный формат инструкции. Попробуйте уточнить запрос.' });
        return;
      }

      const sources = extractGroundingSources(response);

      const guidePayload = {
        guide: {
          id: `web-${Date.now()}`,
          title: parsed.title,
          category: parsed.category || 'Из сети',
          difficulty: parsed.difficulty || 'Средний',
          estimatedTime: parsed.estimatedTime || 'По объёму работ',
          summary: parsed.summary || '',
          tools: Array.isArray(parsed.tools) ? parsed.tools : [],
          materials: Array.isArray(parsed.materials) ? parsed.materials : [],
          steps: parsed.steps,
          commonMistakes: Array.isArray(parsed.commonMistakes) ? parsed.commonMistakes : [],
          sources,
          isWebGenerated: true,
        },
      };
      guideCache.set(cacheKey, guidePayload);
      res.setHeader('X-Cache', 'MISS');
      res.json(guidePayload);
    } catch (err) {
      console.error('[guides/generate] Error:', err instanceof Error ? err.message : err);
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/advice', async (req, res) => {
    if (!checkRateLimit(aiRateLimiter, req, res)) return;
    const check = validateTextPrompt(req.body?.question, {
      minLen: 4,
      maxLen: 400,
      emptyMessage: 'Сформулируйте вопрос (от 4 до 400 символов).',
    });
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const question = check.value;
    const adviceCacheKey = normalizeCacheQuery(question);
    const cachedAdvice = adviceCache.get(adviceCacheKey);
    if (cachedAdvice) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cachedAdvice);
      return;
    }

    try {
      const ai = getAiClient();
      const prompt = `Ты — опытный строитель-практик и инженер-технолог. Ответь конкретно и по делу на вопрос пользователя о выборе материалов, технологии или лайфхаке: "${question}".

Структурируй ответ строго в JSON:
{
  "recommendation": "Что лучше выбрать и почему (краткий вердикт)",
  "comparison": "Сравнение альтернатив: плюсы, минусы, где что применять",
  "howToDoBetter": "Практический лайфхак, как сделать надёжнее и избежать брака (с цифрами: шаги, толщины, марки, крепёж)"
}`;

      const { result: response } = await executeWithRetryAndFallback({
        primaryModel: 'gemini-3.5-flash-lite',
        fallbackModel: 'gemini-4-hydrogen',
        maxPrimaryAttempts: 2,
        maxFallbackAttempts: 1,
        baseDelayMs: 600,
        primaryTimeoutMs: 22_000,
        fallbackTimeoutMs: 25_000,
        run: (model, _attempt, signal) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              abortSignal: signal,
              tools: [{ googleSearch: {} }],
              thinkingConfig: {
                thinkingLevel: model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
              },
            },
          }),
      });

      const parsed = extractJsonObject<{
        recommendation?: string;
        comparison?: string;
        howToDoBetter?: string;
      }>(response.text ?? '');

      if (!parsed || !parsed.recommendation) {
        const fallbackPayload = {
          advice: {
            recommendation: (response.text ?? '').trim(),
            comparison: '',
            howToDoBetter: '',
          },
          sources: extractGroundingSources(response),
        };
        adviceCache.set(adviceCacheKey, fallbackPayload);
        res.setHeader('X-Cache', 'MISS');
        res.json(fallbackPayload);
        return;
      }

      const advicePayload = {
        advice: {
          recommendation: parsed.recommendation,
          comparison: parsed.comparison ?? '',
          howToDoBetter: parsed.howToDoBetter ?? '',
        },
        sources: extractGroundingSources(response),
      };
      adviceCache.set(adviceCacheKey, advicePayload);
      res.setHeader('X-Cache', 'MISS');
      res.json(advicePayload);
    } catch (err) {
      console.error('[advice] Error:', err instanceof Error ? err.message : err);
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/materials/lookup', async (req, res) => {
    if (!checkRateLimit(aiRateLimiter, req, res)) return;
    const check = validateTextPrompt(req.body?.query, {
      minLen: 2,
      maxLen: 160,
      emptyMessage: 'Введите название материала (от 2 до 160 символов).',
    });
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const query = check.value;
    const materialCacheKey = normalizeCacheQuery(query);
    const cachedMaterial = materialCache.get(materialCacheKey);
    if (cachedMaterial) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cachedMaterial);
      return;
    }

    try {
      const ai = getAiClient();
      const prompt = `Найди точные технические характеристики, стандартные размеры (ГОСТ/ТУ), расход и область применения строительного материала: "${query}".

Верни ответ СТРОГО в формате JSON:
{
  "name": "Точное название материала",
  "standardOrType": "ГОСТ / марка / классификация",
  "sizes": ["Размер 1", "Размер 2", "..."],
  "specs": [
    { "label": "Характеристика (плотность, прочность, расход и т.д.)", "value": "Значение с единицами" }
  ],
  "applications": ["Область применения 1", "Область применения 2"],
  "avoidWhen": "Где и почему применять нельзя / ограничения",
  "proTip": "Практический совет по выбору и монтажу"
}`;

      const { result: response } = await executeWithRetryAndFallback({
        primaryModel: 'gemini-3.5-flash-lite',
        fallbackModel: 'gemini-4-hydrogen',
        maxPrimaryAttempts: 2,
        maxFallbackAttempts: 1,
        baseDelayMs: 600,
        primaryTimeoutMs: 22_000,
        fallbackTimeoutMs: 25_000,
        run: (model, _attempt, signal) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              abortSignal: signal,
              tools: [{ googleSearch: {} }],
              thinkingConfig: {
                thinkingLevel: model === 'gemini-3.5-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
              },
            },
          }),
      });

      const parsed = extractJsonObject<{
        name?: string;
        standardOrType?: string;
        sizes?: string[];
        specs?: Array<{ label: string; value: string }>;
        applications?: string[];
        avoidWhen?: string;
        proTip?: string;
      }>(response.text ?? '');

      if (!parsed || !parsed.name) {
        res.status(502).json({ error: 'Не удалось структурировать данные по материалу. Уточните запрос.' });
        return;
      }

      const materialPayload = {
        material: {
          id: `web-mat-${Date.now()}`,
          category: 'mixes',
          name: parsed.name,
          standardOrType: parsed.standardOrType || 'Справка из сети',
          sizes: Array.isArray(parsed.sizes) ? parsed.sizes : [],
          specs: Array.isArray(parsed.specs) ? parsed.specs : [],
          applications: Array.isArray(parsed.applications) ? parsed.applications : [],
          avoidWhen: parsed.avoidWhen || 'Соблюдайте требования производителя по влажности и нагрузкам.',
          proTip: parsed.proTip || '',
        },
        sources: extractGroundingSources(response),
      };
      materialCache.set(materialCacheKey, materialPayload);
      res.setHeader('X-Cache', 'MISS');
      res.json(materialPayload);
    } catch (err) {
      console.error('[materials/lookup] Error:', err instanceof Error ? err.message : err);
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/project/analyze', async (req, res) => {
    if (!checkRateLimit(aiRateLimiter, req, res)) return;
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 6000) : '';
    const regionLabel =
      typeof req.body?.regionLabel === 'string' ? req.body.regionLabel.trim().slice(0, 120) : 'Регионы РФ';
    const rawFile = req.body?.file as
      | { name?: unknown; mimeType?: unknown; dataBase64?: unknown }
      | undefined;

    const BINARY_MIMES = new Set([
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/pdf',
    ]);
    const TEXT_MIMES = new Set([
      'text/plain',
      'text/markdown',
      'text/csv',
      'application/json',
    ]);

    let fileName = '';
    let mimeType = '';
    let base64Data = '';
    let decodedTextSpec = '';

    if (rawFile && typeof rawFile === 'object') {
      fileName =
        typeof rawFile.name === 'string'
          ? path.basename(rawFile.name).replace(/[\r\n\t<>]/g, '').slice(0, 120)
          : 'project';
      mimeType = typeof rawFile.mimeType === 'string' ? rawFile.mimeType.toLowerCase().split(';')[0].trim() : '';
      base64Data = typeof rawFile.dataBase64 === 'string' ? rawFile.dataBase64.trim() : '';

      if (mimeType === 'image/jpg' || mimeType === 'image/pjpeg') {
        mimeType = 'image/jpeg';
      }

      // Support missing or generic MIME when mobile browsers / WebViews omit it
      const ext = path.extname(fileName).toLowerCase();
      if (!mimeType || mimeType === 'application/octet-stream') {
        if (['.jpg', '.jpeg', '.jpe'].includes(ext)) {
          mimeType = 'image/jpeg';
        } else if (ext === '.png') {
          mimeType = 'image/png';
        } else if (ext === '.webp') {
          mimeType = 'image/webp';
        } else if (ext === '.pdf') {
          mimeType = 'application/pdf';
        } else if (['.txt', '.md'].includes(ext)) {
          mimeType = 'text/plain';
        } else if (ext === '.json') {
          mimeType = 'application/json';
        } else if (ext === '.csv') {
          mimeType = 'text/csv';
        }
      }

      if (!BINARY_MIMES.has(mimeType) && !TEXT_MIMES.has(mimeType)) {
        res.status(400).json({
          error:
            'Неподдерживаемый формат файла. Загрузите планировку (PNG, JPG, WEBP), PDF или текстовую спецификацию (TXT, MD, JSON).',
        });
        return;
      }

      if (base64Data.length === 0 || base64Data.length > 11_500_000) {
        res.status(400).json({
          error: 'Размер загружаемого файла должен быть от 1 байта до 8 МБ.',
        });
        return;
      }

      if (TEXT_MIMES.has(mimeType)) {
        try {
          decodedTextSpec = Buffer.from(base64Data, 'base64').toString('utf-8').slice(0, 20_000);
        } catch {
          res.status(400).json({ error: 'Не удалось прочитать текстовый файл проекта.' });
          return;
        }
      }
    }

    if (!rawFile && description.length < 10) {
      res.status(400).json({
        error: 'Загрузите файл проекта (план/PDF/описание) или опишите будущий дом (минимум 10 символов).',
      });
      return;
    }

    const projectCacheKey = createHash('sha256')
      .update(
        JSON.stringify({
          schemaVersion: 2,
          regionLabel,
          description,
          fileName,
          mimeType,
          data: base64Data,
        })
      )
      .digest('hex');

    const cachedProject = projectAnalyzeCache.get(projectCacheKey);
    if (cachedProject) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cachedProject);
      return;
    }

    try {
      const ai = getAiClient();
      const inputBlocks: ProjectAnalysisInputBlock[] = [];

      if (rawFile && BINARY_MIMES.has(mimeType)) {
        if (mimeType === 'application/pdf') {
          inputBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: base64Data,
          });
        } else {
          inputBlocks.push({
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          });
        }
      }

      const promptLines = [
        'Ты — главный инженер-строитель и сметчик ИЖС в России.',
        'Разбери приложенный проект дома (планировку, смету, спецификацию и/или текстовое описание), определи конструктив, состав помещений, пошаговый план строительства с нуля и приблизительную сметную стоимость в рублях РФ (цены 2025–2026 гг.).',
        `Регион расчёта: ${regionLabel}.`,
      ];

      if (fileName) {
        promptLines.push(`Имя загруженного файла: ${fileName}.`);
      }
      if (description) {
        promptLines.push(`Пожелания и описание заказчика: "${description}".`);
      }
      if (decodedTextSpec) {
        promptLines.push(`Текст из загруженного файла проекта:\n"""\n${decodedTextSpec}\n"""`);
      }

      promptLines.push(
        'Важно по расчёту площади на сложной схеме (Г-образная, П-образная, Т-образная, ступенчатая, с нишами): ' +
          '1) НИКОГДА не вычисляй площадь простым перемножением максимальных габаритных размеров контура (L_max × W_max), если в плане есть вырезы, углы, выступы или открытые террасы. ' +
          '2) Сначала перечисли до 16 внутренних помещений в rooms с их площадями; открытые террасы, крыльца и навесы не включай в отапливаемую площадь дома areaM2. ' +
          '3) В footprintAnalysis обязательно разбей план дома на отдельные неперекрывающиеся прямоугольные блоки (operation: "add") либо вычти выемки/террасы из габаритного прямоугольника (operation: "subtract"). Для разноэтажных частей (например, 2-этажный дом + 1-этажный гараж) укажи floorsCount. ' +
          '4) detectedParams.areaM2 должен точно отражать суммарную отапливаемую площадь этажей по контуру и экспликации. ' +
          'Для detectedParams используй строго допустимые коды: ' +
          'shapeType ("rectangle" | "l_shape" | "u_shape" | "t_shape" | "complex"), ' +
          'floors ("1" | "1.5" | "2"), ' +
          'wallMaterial ("gasblock" | "brick" | "frame" | "timber"), ' +
          'foundationType ("slab" | "strip" | "pile_grill"), ' +
          'roofType ("metal_tile" | "shingles" | "seam"), ' +
          'finishLevel ("box" | "whitebox" | "turnkey"). ' +
          'Сформируй компактно: 5–7 шагов строительства от подготовки участка до отделки. ' +
          'Критически важно по смете: для КАЖДОГО шага ОБЯЗАТЕЛЬНО рассчитывай ОТДЕЛЬНО стоимость материалов (materialsCostRub, целое число ₽) и стоимость строительно-монтажных работ (laborCostRub, целое число ₽), так чтобы approxCostRub = materialsCostRub + laborCostRub; ' +
          'и аналогично в корне: approxMaterialsPriceRub = сумма materialsCostRub всех шагов, approxLaborPriceRub = сумма laborCostRub всех шагов, approxTotalPriceRub = approxMaterialsPriceRub + approxLaborPriceRub. ' +
          'Укажи длительность, норму СП/СНиП, 2–3 пункта checklist, до 8 основных материалов и 2–3 ключевых риска.'
      );

      inputBlocks.push({ type: 'text', text: promptLines.join('\n\n') });

      const { result: interaction, modelUsed } = await executeWithRetryAndFallback({
        primaryModel: 'gemini-3.5-flash-lite',
        fallbackModel: 'gemini-4-hydrogen',
        maxPrimaryAttempts: 2,
        maxFallbackAttempts: 1,
        baseDelayMs: 600,
        primaryTimeoutMs: 38_000,
        fallbackTimeoutMs: 25_000,
        run: (model, _attempt, signal) =>
          ai.interactions.create(
            {
              model,
              store: false,
              system_instruction:
                'Ты главный инженер-строитель и сметчик ИЖС. Для Г-образных, П-образных и сложных планов всегда разбивай контур на прямоугольные зоны без захвата пустого пространства. Отвечай максимально сжато, технически точно и на русском языке.',
              generation_config: {
                thinking_level: model === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
              },
              input: inputBlocks,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: PROJECT_ANALYSIS_SCHEMA,
              },
            },
            { signal }
          ),
      });

      const rawOutputText = interaction.output_text ?? '';
      const parsed = extractJsonObject<{
        projectTitle?: string;
        summary?: string;
        footprintAnalysis?: {
          shapeType?: string;
          grossBoundingM2?: number;
          zones?: Array<{
            label?: string;
            lengthM?: number;
            widthM?: number;
            operation?: string;
            floorsCount?: number;
          }>;
          calculationNote?: string;
        };
        detectedParams?: {
          areaM2?: number;
          shapeType?: string;
          floors?: string;
          wallMaterial?: string;
          foundationType?: string;
          roofType?: string;
          finishLevel?: string;
        };
        rooms?: Array<{ name?: string; areaM2?: number }>;
        structuralNotes?: string[];
        steps?: Array<{
          stepNumber?: number;
          phase?: string;
          title?: string;
          description?: string;
          duration?: string;
          criticalNorm?: string;
          materialsCostRub?: number;
          laborCostRub?: number;
          approxCostRub?: number;
          checklist?: string[];
        }>;
        materialBreakdown?: Array<{
          name?: string;
          quantity?: number;
          unit?: string;
          approxCostRub?: number;
        }>;
        approxMaterialsPriceRub?: number;
        approxLaborPriceRub?: number;
        approxTotalPriceRub?: number;
        risksAndTips?: string[];
      }>(rawOutputText);

      if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
        console.warn('[project/analyze] Empty or malformed response:', {
          modelUsed,
          status: interaction.status,
          preview: rawOutputText.slice(0, 200),
        });
        res.status(502).json({
          error: 'Не удалось распознать структуру проекта. Попробуйте добавить текстовое описание или более чёткий план.',
        });
        return;
      }

      const resolvedProjectTitle =
        typeof parsed.projectTitle === 'string' && parsed.projectTitle.trim()
          ? parsed.projectTitle.trim()
          : fileName
            ? `Проект (${fileName})`
            : 'Индивидуальный проект дома';

      const validFloors = new Set(['1', '1.5', '2']);
      const validWalls = new Set(['gasblock', 'brick', 'frame', 'timber']);
      const validFoundations = new Set(['slab', 'strip', 'pile_grill']);
      const validRoofs = new Set(['metal_tile', 'shingles', 'seam']);
      const validFinishes = new Set(['box', 'whitebox', 'turnkey']);

      const dp = parsed.detectedParams ?? {};
      const resolvedFloors =
        dp.floors && validFloors.has(dp.floors) ? (dp.floors as '1' | '1.5' | '2') : undefined;

      const cleanedRooms = Array.isArray(parsed.rooms)
        ? parsed.rooms
            .filter((r) => typeof r?.name === 'string' && r.name.trim().length > 0)
            .slice(0, 16)
            .map((r) => ({
              name: String(r.name).trim(),
              areaM2: typeof r.areaM2 === 'number' && Number.isFinite(r.areaM2) ? Math.round(r.areaM2 * 10) / 10 : 0,
            }))
        : [];

      const reconciled = reconcileAnalyzedAreaM2({
        rawAreaM2: typeof dp.areaM2 === 'number' && Number.isFinite(dp.areaM2) ? dp.areaM2 : undefined,
        floors: resolvedFloors ?? '1',
        rooms: cleanedRooms,
        footprintAnalysis: parsed.footprintAnalysis,
      });

      const areaM2 = reconciled.areaM2;

      const rawSteps = parsed.steps.map((s, idx) => ({
        stepNumber: typeof s.stepNumber === 'number' && s.stepNumber > 0 ? Math.round(s.stepNumber) : idx + 1,
        phase: typeof s.phase === 'string' && s.phase.trim() ? s.phase.trim() : `Этап ${idx + 1}`,
        title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : `Шаг ${idx + 1}`,
        description: typeof s.description === 'string' ? s.description.trim() : '',
        duration: typeof s.duration === 'string' && s.duration.trim() ? s.duration.trim() : '1–2 недели',
        criticalNorm: typeof s.criticalNorm === 'string' ? s.criticalNorm.trim() : '',
        materialsCostRub:
          typeof s.materialsCostRub === 'number' && Number.isFinite(s.materialsCostRub) && s.materialsCostRub >= 0
            ? Math.round(s.materialsCostRub)
            : undefined,
        laborCostRub:
          typeof s.laborCostRub === 'number' && Number.isFinite(s.laborCostRub) && s.laborCostRub >= 0
            ? Math.round(s.laborCostRub)
            : undefined,
        approxCostRub:
          typeof s.approxCostRub === 'number' && Number.isFinite(s.approxCostRub) && s.approxCostRub >= 0
            ? Math.round(s.approxCostRub)
            : 0,
        checklist: Array.isArray(s.checklist)
          ? s.checklist.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
          : [],
      }));

      const reconciledBudget = reconcileAnalyzedBudget({
        steps: rawSteps,
        rawMaterialsTotalRub: parsed.approxMaterialsPriceRub,
        rawLaborTotalRub: parsed.approxLaborPriceRub,
        rawTotalRub: parsed.approxTotalPriceRub,
      });

      const materialBreakdown = Array.isArray(parsed.materialBreakdown)
        ? parsed.materialBreakdown
            .filter((m) => typeof m?.name === 'string' && m.name.trim().length > 0)
            .map((m) => ({
              name: String(m.name).trim(),
              quantity: typeof m.quantity === 'number' && Number.isFinite(m.quantity) ? Math.max(1, m.quantity) : 1,
              unit: typeof m.unit === 'string' && m.unit.trim() ? m.unit.trim() : 'шт.',
              approxCostRub:
                typeof m.approxCostRub === 'number' && Number.isFinite(m.approxCostRub)
                  ? Math.max(0, Math.round(m.approxCostRub))
                  : 0,
            }))
        : [];

      const projectPayload = {
        analysis: {
          projectTitle: resolvedProjectTitle,
          summary: (parsed.summary ?? '').trim(),
          footprintAnalysis: reconciled.footprintAnalysis,
          detectedParams: {
            projectName: resolvedProjectTitle,
            areaM2,
            shapeType: reconciled.footprintAnalysis?.shapeType,
            footprintZones:
              reconciled.footprintAnalysis && reconciled.footprintAnalysis.zones.length > 0
                ? reconciled.footprintAnalysis.zones
                : undefined,
            floors: resolvedFloors,
            wallMaterial: dp.wallMaterial && validWalls.has(dp.wallMaterial) ? dp.wallMaterial : undefined,
            foundationType:
              dp.foundationType && validFoundations.has(dp.foundationType) ? dp.foundationType : undefined,
            roofType: dp.roofType && validRoofs.has(dp.roofType) ? dp.roofType : undefined,
            finishLevel: dp.finishLevel && validFinishes.has(dp.finishLevel) ? dp.finishLevel : undefined,
          },
          rooms: cleanedRooms,
          structuralNotes: Array.isArray(parsed.structuralNotes)
            ? parsed.structuralNotes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
            : [],
          steps: reconciledBudget.steps,
          materialBreakdown,
          approxMaterialsPriceRub: reconciledBudget.approxMaterialsPriceRub,
          approxLaborPriceRub: reconciledBudget.approxLaborPriceRub,
          approxTotalPriceRub: reconciledBudget.approxTotalPriceRub,
          risksAndTips: Array.isArray(parsed.risksAndTips)
            ? parsed.risksAndTips.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            : [],
          analyzedAt: new Date().toISOString(),
          sourceLabel: fileName || 'Текстовое описание проекта',
        },
      };

      projectAnalyzeCache.set(projectCacheKey, projectPayload);
      res.setHeader('X-Cache', 'MISS');
      res.setHeader('X-Model-Used', modelUsed);
      res.json(projectPayload);
    } catch (err) {
      console.error('[project/analyze] Error:', err instanceof Error ? err.message : err);
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const noopTransport = '({ connect: async () => {}, disconnect: async () => {}, send: () => {} })';
        const patchedCode = result.code.replace(
          /createWebSocketModuleRunnerTransport\(\{[\s\S]*?pingInterval:\s*hmrTimeout\s*\}\)/g,
          noopTransport
        );
        res.status(200).set({ 'Content-Type': 'application/javascript; charset=utf-8' }).end(patchedCode);
      } catch (e) {
        next(e);
      }
    });

    app.use(vite.middlewares);

    app.use('/{*splat}', async (req, res, next) => {
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`СтройБаза server running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
