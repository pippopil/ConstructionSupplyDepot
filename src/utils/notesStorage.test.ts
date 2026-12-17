import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FIELD_NOTES,
  createFieldNote,
  filterAndSortNotes,
  formatNotesAsText,
  sanitizeNotesList,
} from './notesStorage';

test('createFieldNote trims inputs and initializes defaults safely', () => {
  const note = createFieldNote({
    title: '  Проверить уклон канализации  ',
    content: '  Выдержать 2 см на 1 метр для трубы 110 мм.  ',
    category: 'inspection',
    siteId: 'site-1',
    pinned: true,
    nowIso: '2026-12-17T10:00:00.000Z',
    id: 'note-1',
  });

  assert.equal(note.id, 'note-1');
  assert.equal(note.title, 'Проверить уклон канализации');
  assert.equal(note.content, 'Выдержать 2 см на 1 метр для трубы 110 мм.');
  assert.equal(note.category, 'inspection');
  assert.equal(note.siteId, 'site-1');
  assert.equal(note.pinned, true);
});

test('filterAndSortNotes places pinned notes first, sorts newest first, and filters by category/site/query', () => {
  const n1 = createFieldNote({
    id: 'n1',
    title: 'Закупка газобетона',
    content: 'Заказать D400 300 мм',
    category: 'purchase',
    siteId: 's1',
    pinned: false,
    nowIso: '2026-12-17T12:00:00.000Z',
  });
  const n2 = createFieldNote({
    id: 'n2',
    title: 'Высота потолков',
    content: 'Чистовая высота 2.9 м',
    category: 'measure',
    pinned: true,
    nowIso: '2026-12-15T08:00:00.000Z',
  });
  const n3 = createFieldNote({
    id: 'n3',
    title: 'Армирование рядов',
    content: 'Каждый 3-й ряд газобетона',
    category: 'inspection',
    siteId: 's1',
    pinned: false,
    nowIso: '2026-12-16T08:00:00.000Z',
  });

  const sorted = filterAndSortNotes([n1, n2, n3], {});
  assert.deepEqual(
    sorted.map((n) => n.id),
    ['n2', 'n1', 'n3']
  );

  const byQuery = filterAndSortNotes([n1, n2, n3], { query: 'газобетон' });
  assert.deepEqual(
    byQuery.map((n) => n.id),
    ['n1', 'n3']
  );

  const unassigned = filterAndSortNotes([n1, n2, n3], { siteId: 'unassigned' });
  assert.deepEqual(
    unassigned.map((n) => n.id),
    ['n2']
  );

  const byCat = filterAndSortNotes([n1, n2, n3], { category: 'measure' });
  assert.deepEqual(
    byCat.map((n) => n.id),
    ['n2']
  );
});

test('sanitizeNotesList drops invalid entries and preserves valid fields', () => {
  const cleaned = sanitizeNotesList([
    null,
    { id: 123, title: 'bad' },
    {
      id: 'ok-1',
      title: '  Контроль  ',
      content: ' Текст ',
      category: 'unknown_cat',
      siteId: 'site-demo-1',
      pinned: true,
    },
  ]);

  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].title, 'Контроль');
  assert.equal(cleaned[0].category, 'general');
  assert.equal(cleaned[0].siteId, 'site-demo-1');
  assert.equal(cleaned[0].pinned, true);
});

test('formatNotesAsText exports readable text report with site names', () => {
  const text = formatNotesAsText(DEFAULT_FIELD_NOTES, { 'site-demo-1': 'Участок №12' });
  assert.ok(text.includes('СТРОЙБАЗА — ПОЛЕВЫЕ ЗАМЕТКИ'));
  assert.ok(text.includes('Объект: Участок №12'));
  assert.ok(text.includes('[ЗАКРЕПЛЕНО]'));
});
