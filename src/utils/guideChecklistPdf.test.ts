import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGuideChecklistPdfHtml } from './guideChecklistPdf';
import type { ConstructionGuide } from '../data/guidesData';

test('buildGuideChecklistPdfHtml renders guide checklist with completion marks, norms, and escaped HTML', () => {
  const guide: ConstructionGuide = {
    id: 'guide-screed',
    title: 'Стяжка пола по маякам <М300>',
    category: 'Полы',
    difficulty: 'Средний',
    estimatedTime: '1–2 дня',
    summary: 'Устройство ровной цементной стяжки.',
    tools: ['Лазерный уровень', 'Правило 2 м'],
    materials: ['Пескобетон М300', 'Демпферная лента'],
    steps: [
      {
        title: 'Подготовка и грунтовка',
        description: 'Обеспылить плиту и нанести грунт.',
        criticalNorm: 'Влажность основания <= 4%',
      },
      {
        title: 'Установка маяков',
        description: 'Выставить маяки с шагом 1.5 м.',
      },
    ],
    commonMistakes: ['Отсутствие демпферной ленты у стен'],
  };

  const html = buildGuideChecklistPdfHtml(
    guide,
    { 'guide-screed:0': true },
    { dateLabel: '07.12.2026' }
  );

  assert.match(html, /СТРОЙБАЗА · КОНТРОЛЬНЫЙ ЧЕК-ЛИСТ РАБОТ/);
  assert.match(html, /Стяжка пола по маякам &lt;М300&gt;/);
  assert.match(html, /1 из 2 шагов/);
  assert.match(html, /Норма и допуск:/);
  assert.match(html, /Влажность основания &lt;= 4%/);
  assert.match(html, /Отсутствие демпферной ленты у стен/);
  assert.match(html, /✓/);
  assert.doesNotMatch(html, /oklch/i);
});
