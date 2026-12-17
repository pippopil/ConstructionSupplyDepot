import React, { useMemo, useState } from 'react';
import {
  StickyNote,
  Pin,
  PinOff,
  Search,
  Plus,
  Pencil,
  Trash2,
  Copy,
  Check,
  Download,
  Building2,
  AlertCircle,
  X,
} from 'lucide-react';
import type { FieldNote, NoteCategory } from '../types/notes';
import type { ConstructionSite } from '../types/estimate';
import {
  NOTE_CATEGORY_LABELS,
  createFieldNote,
  filterAndSortNotes,
  formatNotesAsText,
} from '../utils/notesStorage';
import { downloadTextFile } from '../utils/estimateExport';

interface NotesViewProps {
  notes: FieldNote[];
  sites: ConstructionSite[];
  onAddNote: (note: FieldNote) => void;
  onUpdateNote: (id: string, patch: Partial<Omit<FieldNote, 'id' | 'createdAt'>>) => void;
  onDeleteNote: (id: string) => void;
}

const CATEGORY_ORDER: NoteCategory[] = ['general', 'measure', 'purchase', 'inspection', 'idea'];

const CATEGORY_BADGE_STYLE: Record<NoteCategory, string> = {
  general: 'border-slate-200 bg-slate-50 text-slate-700',
  measure: 'border-blue-200 bg-blue-50 text-[#1D4ED8]',
  purchase: 'border-orange-200 bg-orange-50 text-[#C2410C]',
  inspection: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  idea: 'border-amber-200 bg-amber-50 text-amber-800',
};

function formatDateRu(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return parsed.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const NotesView: React.FC<NotesViewProps> = ({
  notes,
  sites,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<NoteCategory>('general');
  const [siteId, setSiteId] = useState('');
  const [pinned, setPinned] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<NoteCategory | 'all'>('all');
  const [filterSiteId, setFilterSiteId] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const siteNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of sites) {
      map[s.id] = s.name;
    }
    return map;
  }, [sites]);

  const filteredNotes = useMemo(
    () =>
      filterAndSortNotes(notes, {
        query: searchQuery,
        category: filterCategory,
        siteId: filterSiteId,
      }),
    [notes, searchQuery, filterCategory, filterSiteId]
  );

  const pinnedCount = useMemo(() => notes.filter((n) => n.pinned).length, [notes]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setCategory('general');
    setSiteId('');
    setPinned(false);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle && !trimmedContent) {
      setFormError('Введите заголовок или текст заметки перед сохранением.');
      return;
    }
    if (!trimmedTitle) {
      setFormError('Укажите короткий заголовок заметки, чтобы её было легко найти.');
      return;
    }

    setFormError(null);
    const now = new Date().toISOString();

    if (editingId) {
      onUpdateNote(editingId, {
        title: trimmedTitle.slice(0, 160),
        content: trimmedContent.slice(0, 4000),
        category,
        siteId: siteId || undefined,
        pinned,
        updatedAt: now,
      });
      resetForm();
      return;
    }

    const created = createFieldNote({
      title: trimmedTitle,
      content: trimmedContent,
      category,
      siteId: siteId || undefined,
      pinned,
      nowIso: now,
    });
    onAddNote(created);
    resetForm();
  };

  const startEdit = (note: FieldNote) => {
    setEditingId(note.id);
    setTitle(note.title);
    setContent(note.content);
    setCategory(note.category);
    setSiteId(note.siteId ?? '');
    setPinned(note.pinned);
    setFormError(null);
  };

  const handleCopyNote = async (note: FieldNote) => {
    const parts = [note.title];
    if (note.siteId && siteNameById[note.siteId]) {
      parts.push(`Объект: ${siteNameById[note.siteId]}`);
    }
    if (note.content) {
      parts.push(note.content);
    }
    try {
      await navigator.clipboard.writeText(parts.join('\n'));
      setCopiedId(note.id);
      setTimeout(() => setCopiedId((prev) => (prev === note.id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleExportTxt = () => {
    const text = formatNotesAsText(filteredNotes, siteNameById);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`stroybaza-notes-${dateStamp}.txt`, text);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Заметки со стройки
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Фиксируйте замеры проёмов, списки дозакупок, замечания по приёмке работ и привязывайте записи к объектам — всё хранится офлайн на устройстве.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono tabular-nums text-slate-700">
            Всего: <span className="font-bold text-slate-900">{notes.length}</span>
            {pinnedCount > 0 && <span className="text-slate-400 ml-2">· закрепл.: {pinnedCount}</span>}
          </div>
          <button
            type="button"
            onClick={handleExportTxt}
            disabled={filteredNotes.length === 0}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Экспорт .txt</span>
          </button>
        </div>
      </div>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Composer / Editor */}
        <form
          onSubmit={handleSubmit}
          data-testid="notes-form"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StickyNote className="w-4 h-4 text-[#C2410C] shrink-0" />
              <h2 className="text-base font-bold text-slate-900">
                {editingId ? 'Редактирование заметки' : 'Новая заметка'}
              </h2>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Отмена
              </button>
            )}
          </div>

          <div>
            <label htmlFor="note-title" className="block text-xs font-medium text-slate-700 mb-1">
              Заголовок заметки
            </label>
            <input
              id="note-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Например: Размеры окон котельной или дозакупка дюбелей"
              maxLength={160}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="note-category" className="block text-xs font-medium text-slate-700 mb-1">
                Категория
              </label>
              <select
                id="note-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as NoteCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {NOTE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="note-site" className="block text-xs font-medium text-slate-700 mb-1">
                Объект (необязательно)
              </label>
              <select
                id="note-site"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">Без привязки к объекту</option>
                {sites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="note-content" className="block text-xs font-medium text-slate-700 mb-1">
              Текст заметки
            </label>
            <textarea
              id="note-content"
              rows={5}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Запишите точные размеры, артикулы, контакты поставщиков, замечания по узлам или план работ..."
              maxLength={4000}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
            />
            <span>Закрепить заметку вверху списка</span>
          </label>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{editingId ? 'Сохранить изменения' : 'Добавить заметку'}</span>
          </button>
        </form>

        {/* Right: Filters + Notes Feed */}
        <div className="lg:col-span-7 space-y-4">
          {/* Search & filters */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-7 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="notes-search" className="sr-only">
                  Поиск по заметкам
                </label>
                <input
                  id="notes-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по тексту или заголовку..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                />
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="notes-site-filter" className="sr-only">
                  Фильтр по объекту
                </label>
                <select
                  id="notes-site-filter"
                  value={filterSiteId}
                  onChange={(e) => setFilterSiteId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="all">Все объекты</option>
                  <option value="unassigned">Без привязки к объекту</option>
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Фильтр по категориям">
              <button
                type="button"
                onClick={() => setFilterCategory('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                  filterCategory === 'all'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Все ({notes.length})
              </button>
              {CATEGORY_ORDER.map((cat) => {
                const count = notes.filter((n) => n.category === cat).length;
                const active = filterCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCategory(cat)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {NOTE_CATEGORY_LABELS[cat]} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes list */}
          {filteredNotes.length === 0 ? (
            <div
              data-testid="notes-empty-state"
              className="bg-white border border-dashed border-slate-300 rounded-lg p-8 text-center space-y-2"
            >
              <StickyNote className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">
                {notes.length === 0 ? 'Заметок пока нет' : 'По вашему фильтру ничего не найдено'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {notes.length === 0
                  ? 'Добавьте первую заметку в форме слева — например, размеры проёмов, контакты доставки или список материалов.'
                  : 'Сбросьте поисковый запрос или выберите «Все» в категориях.'}
              </p>
            </div>
          ) : (
            <div data-testid="notes-list" className="space-y-3">
              {filteredNotes.map((note) => {
                const linkedSiteName = note.siteId ? siteNameById[note.siteId] : undefined;
                const isEditing = editingId === note.id;
                return (
                  <article
                    key={note.id}
                    className={`bg-white border rounded-lg p-4 space-y-2.5 transition-colors ${
                      isEditing
                        ? 'border-[#C2410C] ring-2 ring-[#C2410C]/15'
                        : note.pinned
                          ? 'border-slate-300'
                          : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              CATEGORY_BADGE_STYLE[note.category]
                            }`}
                          >
                            {NOTE_CATEGORY_LABELS[note.category]}
                          </span>
                          {note.pinned && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                              <Pin className="w-3 h-3 text-[#C2410C]" />
                              Закреплено
                            </span>
                          )}
                          {linkedSiteName && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              <Building2 className="w-3 h-3 text-slate-500 shrink-0" />
                              <span className="truncate max-w-[200px]">{linkedSiteName}</span>
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 break-words">
                          {note.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateNote(note.id, { pinned: !note.pinned })}
                          aria-label={
                            note.pinned
                              ? `Открепить заметку «${note.title}»`
                              : `Закрепить заметку «${note.title}»`
                          }
                          title={note.pinned ? 'Открепить' : 'Закрепить'}
                          className={`p-1.5 rounded-md border transition-colors ${
                            note.pinned
                              ? 'border-orange-200 bg-orange-50 text-[#C2410C]'
                              : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                          }`}
                        >
                          {note.pinned ? (
                            <PinOff className="w-3.5 h-3.5" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyNote(note)}
                          aria-label={`Копировать заметку «${note.title}»`}
                          title="Копировать текст"
                          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors"
                        >
                          {copiedId === note.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(note)}
                          aria-label={`Редактировать заметку «${note.title}»`}
                          title="Редактировать"
                          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === note.id) resetForm();
                            onDeleteNote(note.id);
                          }}
                          aria-label={`Удалить заметку «${note.title}»`}
                          title="Удалить"
                          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-red-700 hover:border-red-200 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {note.content && (
                      <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                        {note.content}
                      </p>
                    )}

                    <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                      <span>Обновлено: {formatDateRu(note.updatedAt)}</span>
                      {note.content.length > 0 && <span>{note.content.length} симв.</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
