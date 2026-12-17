import type { FieldNote, NoteCategory } from '../types/notes';

export const NOTE_CATEGORY_LABELS: Record<NoteCategory, string> = {
  general: 'Общее',
  measure: 'Замер',
  purchase: 'Закупка',
  inspection: 'Контроль',
  idea: 'Идея',
};

export const VALID_NOTE_CATEGORIES = new Set<NoteCategory>([
  'general',
  'measure',
  'purchase',
  'inspection',
  'idea',
]);

export const DEFAULT_FIELD_NOTES: FieldNote[] = [
  {
    id: 'note-seed-1',
    title: 'Приёмка бетона и проверка паспорта качества',
    content:
      'Перед разгрузкой миксера сверить класс бетона в накладной (В22.5 / М300), время выхода с РБУ и подвижность П3–П4. Не добавлять воду в лоток на объекте.',
    category: 'inspection',
    siteId: 'site-demo-1',
    pinned: true,
    createdAt: '2026-12-02T09:00:00.000Z',
    updatedAt: '2026-12-02T09:00:00.000Z',
  },
  {
    id: 'note-seed-2',
    title: 'Замеры проёмов под окна 1-го этажа',
    content:
      'Гостиная: 1800×1500 мм (2 шт.), спальня: 1500×1500 мм, котельная: 800×1200 мм (площадь остекления ≥ 0.8 м²). Доборный профиль 30 мм снизу.',
    category: 'measure',
    siteId: 'site-demo-1',
    pinned: false,
    createdAt: '2026-12-03T11:30:00.000Z',
    updatedAt: '2026-12-03T11:30:00.000Z',
  },
];

export function createFieldNote(input: {
  title: string;
  content: string;
  category: NoteCategory;
  siteId?: string;
  pinned?: boolean;
  nowIso?: string;
  id?: string;
}): FieldNote {
  const now = input.nowIso ?? new Date().toISOString();
  const cleanTitle = input.title.trim().slice(0, 160);
  const cleanContent = input.content.trim().slice(0, 4000);
  const cleanSiteId = input.siteId?.trim() ? input.siteId.trim().slice(0, 80) : undefined;
  return {
    id: input.id ?? `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    content: cleanContent,
    category: VALID_NOTE_CATEGORIES.has(input.category) ? input.category : 'general',
    ...(cleanSiteId ? { siteId: cleanSiteId } : {}),
    pinned: Boolean(input.pinned),
    createdAt: now,
    updatedAt: now,
  };
}

export function filterAndSortNotes(
  notes: readonly FieldNote[],
  filters: {
    query?: string;
    category?: NoteCategory | 'all';
    siteId?: string | 'all';
  }
): FieldNote[] {
  const q = (filters.query ?? '').trim().toLowerCase();
  const category = filters.category ?? 'all';
  const siteId = filters.siteId ?? 'all';

  return notes
    .filter((note) => {
      if (category !== 'all' && note.category !== category) return false;
      if (siteId !== 'all') {
        if (siteId === 'unassigned') {
          if (note.siteId) return false;
        } else if (note.siteId !== siteId) {
          return false;
        }
      }
      if (q) {
        const haystack = `${note.title} ${note.content} ${NOTE_CATEGORY_LABELS[note.category]}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function sanitizeNotesList(raw: unknown): FieldNote[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' &&
        item !== null &&
        !Array.isArray(item) &&
        typeof (item as Record<string, unknown>).id === 'string' &&
        typeof (item as Record<string, unknown>).title === 'string'
    )
    .slice(0, 300)
    .map((item) => {
      const cat = String(item.category) as NoteCategory;
      const now = new Date().toISOString();
      const siteId =
        typeof item.siteId === 'string' && item.siteId.trim().length > 0
          ? item.siteId.trim().slice(0, 80)
          : undefined;
      return {
        id: String(item.id).slice(0, 80),
        title: String(item.title).trim().slice(0, 160),
        content: typeof item.content === 'string' ? item.content.trim().slice(0, 4000) : '',
        category: VALID_NOTE_CATEGORIES.has(cat) ? cat : 'general',
        ...(siteId ? { siteId } : {}),
        pinned: Boolean(item.pinned),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
      };
    });
}

export function formatNotesAsText(
  notes: readonly FieldNote[],
  siteNameById: Record<string, string> = {}
): string {
  if (notes.length === 0) {
    return 'Заметок нет.';
  }
  const lines: string[] = [
    'СТРОЙБАЗА — ПОЛЕВЫЕ ЗАМЕТКИ',
    `Всего записей: ${notes.length}`,
    '========================================',
  ];
  for (const note of notes) {
    const categoryLabel = NOTE_CATEGORY_LABELS[note.category];
    const siteName = note.siteId ? siteNameById[note.siteId] : undefined;
    const dateLabel = note.updatedAt.slice(0, 10);
    lines.push('');
    lines.push(`${note.pinned ? '[ЗАКРЕПЛЕНО] ' : ''}[${categoryLabel}] ${note.title}`);
    if (siteName) {
      lines.push(`Объект: ${siteName}`);
    }
    lines.push(`Дата: ${dateLabel}`);
    if (note.content) {
      lines.push(note.content);
    }
    lines.push('----------------------------------------');
  }
  return lines.join('\n');
}
