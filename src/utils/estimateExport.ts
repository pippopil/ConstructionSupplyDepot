import type { SavedEstimateBlock } from '../types/estimate';

export interface AggregatedMaterialLine {
  name: string;
  unit: string;
  totalQuantity: number;
}

export interface EstimateExportOptions {
  siteName?: string;
  address?: string;
  notes?: string;
  dateLabel?: string;
}

export function aggregateEstimateLines(items: SavedEstimateBlock[]): AggregatedMaterialLine[] {
  const map = new Map<string, AggregatedMaterialLine>();
  for (const block of items) {
    for (const line of block.lines) {
      const key = `${line.name.trim().toLowerCase()}__${line.unit.trim().toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.totalQuantity = Math.round((existing.totalQuantity + line.quantity) * 100) / 100;
      } else {
        map.set(key, {
          name: line.name,
          unit: line.unit,
          totalQuantity: line.quantity,
        });
      }
    }
  }
  return Array.from(map.values());
}

export interface EstimateCategoryCount {
  label: string;
  count: number;
}

/** Returns unique construction categories present in estimate blocks with block counts. */
export function getEstimateCategories(items: SavedEstimateBlock[]): EstimateCategoryCount[] {
  const counts = new Map<string, number>();
  for (const block of items) {
    const label = block.objectTypeLabel.trim() || 'Прочее';
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ru'));
}

/**
 * Filters estimate blocks by category and case-insensitive search query.
 * - Matches block title, objectTypeLabel, dimensionsSummary, or individual material lines (name/unit/note).
 * - When a query matches lines inside a block without matching the block header, only the matching lines are kept.
 */
export function filterEstimateBlocks(
  items: SavedEstimateBlock[],
  query: string,
  selectedCategory = 'Все'
): SavedEstimateBlock[] {
  const normalizedCategory = selectedCategory.trim();
  const normalizedQuery = query.trim().toLowerCase();

  const categoryFiltered =
    !normalizedCategory || normalizedCategory === 'Все'
      ? items
      : items.filter((block) => (block.objectTypeLabel.trim() || 'Прочее') === normalizedCategory);

  if (!normalizedQuery) {
    return categoryFiltered;
  }

  const result: SavedEstimateBlock[] = [];
  for (const block of categoryFiltered) {
    const headerMatches =
      block.title.toLowerCase().includes(normalizedQuery) ||
      block.objectTypeLabel.toLowerCase().includes(normalizedQuery) ||
      block.dimensionsSummary.toLowerCase().includes(normalizedQuery);

    if (headerMatches) {
      result.push(block);
      continue;
    }

    const matchingLines = block.lines.filter(
      (line) =>
        line.name.toLowerCase().includes(normalizedQuery) ||
        line.unit.toLowerCase().includes(normalizedQuery) ||
        (line.note ? line.note.toLowerCase().includes(normalizedQuery) : false)
    );

    if (matchingLines.length > 0) {
      result.push({
        ...block,
        lines: matchingLines,
      });
    }
  }

  return result;
}

export function formatEstimateAsText(
  items: SavedEstimateBlock[],
  options: EstimateExportOptions = {}
): string {
  const dateStr = options.dateLabel ?? new Date().toLocaleDateString('ru-RU');
  const lines: string[] = ['СМЕТА МАТЕРИАЛОВ — СтройБаза', `Дата формирования: ${dateStr}`];

  if (options.siteName) {
    lines.push(`Объект: ${options.siteName}`);
  }
  if (options.address) {
    lines.push(`Локация / адрес: ${options.address}`);
  }
  if (options.notes && options.notes.trim()) {
    lines.push(`Заметки: ${options.notes.trim()}`);
  }

  lines.push('');

  if (items.length === 0) {
    lines.push('Позиции сметы отсутствуют.');
    return lines.join('\n');
  }

  lines.push('1. РАЗБИВКА ПО УЧАСТКАМ И КОНСТРУКЦИЯМ');
  lines.push('----------------------------------------');
  items.forEach((block, idx) => {
    lines.push(`${idx + 1}. ${block.title} (${block.objectTypeLabel} · ${block.dimensionsSummary})`);
    block.lines.forEach((line) => {
      lines.push(
        `   — ${line.name}: ${line.quantity} ${line.unit}${line.note ? ` (${line.note})` : ''}`
      );
    });
    lines.push('');
  });

  const aggregated = aggregateEstimateLines(items);
  lines.push('2. СВОДНАЯ ВЕДОМОСТЬ К ЗАКУПКЕ');
  lines.push('----------------------------------------');
  aggregated.forEach((row, idx) => {
    lines.push(`${idx + 1}. ${row.name} — ${row.totalQuantity} ${row.unit}`);
  });

  return lines.join('\n');
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[;"\r\n]/.test(safe) || safe.trim() !== safe) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatCsvNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace('.', ',');
}

function joinCsvRow(cells: string[]): string {
  return cells.map((cell) => escapeCsvCell(cell)).join(';');
}

export interface EstimateCsvExportOptions extends EstimateExportOptions {
  /** Include "Израсходовано" and "Остаток" columns for site stock tracking */
  includeUsage?: boolean;
}

/**
 * Generates an Excel & Google Sheets friendly CSV string:
 * - UTF-8 BOM (\uFEFF) so Microsoft Excel opens Cyrillic without mojibake
 * - Semicolon (;) delimiter & decimal comma for Russian locale spreadsheets
 * - RFC 4180 quoting & CRLF line endings
 * - Formula-injection protection for text cells
 */
export function formatEstimateAsCsv(
  items: SavedEstimateBlock[],
  options: EstimateCsvExportOptions = {}
): string {
  const dateStr = options.dateLabel ?? new Date().toLocaleDateString('ru-RU');
  const rows: string[] = [
    joinCsvRow(['СМЕТА МАТЕРИАЛОВ — СтройБаза', 'Дата формирования', dateStr]),
  ];

  if (options.siteName) {
    rows.push(joinCsvRow(['Объект', options.siteName]));
  }
  if (options.address) {
    rows.push(joinCsvRow(['Локация / адрес', options.address]));
  }
  if (options.notes && options.notes.trim()) {
    rows.push(joinCsvRow(['Заметки', options.notes.trim()]));
  }

  rows.push('');

  if (items.length === 0) {
    rows.push(joinCsvRow(['Позиции сметы отсутствуют.']));
    return `\uFEFF${rows.join('\r\n')}`;
  }

  const hasAnyUsage =
    options.includeUsage ||
    items.some((block) => block.lines.some((line) => (line.usedQuantity ?? 0) > 0));

  rows.push(joinCsvRow(['1. РАЗБИВКА ПО УЧАСТКАМ И КОНСТРУКЦИЯМ']));
  rows.push(
    joinCsvRow(
      hasAnyUsage
        ? [
            '№',
            'Участок / конструкция',
            'Тип работ',
            'Габариты',
            'Материал',
            'Количество',
            'Ед. изм.',
            'Израсходовано',
            'Остаток',
            'Примечание',
          ]
        : [
            '№',
            'Участок / конструкция',
            'Тип работ',
            'Габариты',
            'Материал',
            'Количество',
            'Ед. изм.',
            'Примечание',
          ]
    )
  );

  let rowIndex = 1;
  for (const block of items) {
    for (const line of block.lines) {
      if (hasAnyUsage) {
        const usedQty = Math.max(0, Math.min(line.quantity, line.usedQuantity ?? 0));
        const remainingQty = Math.max(0, Math.round((line.quantity - usedQty) * 100) / 100);
        rows.push(
          joinCsvRow([
            String(rowIndex++),
            block.title,
            block.objectTypeLabel,
            block.dimensionsSummary,
            line.name,
            formatCsvNumber(line.quantity),
            line.unit,
            formatCsvNumber(usedQty),
            formatCsvNumber(remainingQty),
            line.note ?? '',
          ])
        );
      } else {
        rows.push(
          joinCsvRow([
            String(rowIndex++),
            block.title,
            block.objectTypeLabel,
            block.dimensionsSummary,
            line.name,
            formatCsvNumber(line.quantity),
            line.unit,
            line.note ?? '',
          ])
        );
      }
    }
  }

  rows.push('');

  const aggregated = aggregateEstimateLines(items);
  rows.push(joinCsvRow(['2. СВОДНАЯ ВЕДОМОСТЬ К ЗАКУПКЕ']));
  rows.push(joinCsvRow(['№', 'Материал', 'Итого количество', 'Ед. изм.']));
  aggregated.forEach((item, idx) => {
    rows.push(
      joinCsvRow([
        String(idx + 1),
        item.name,
        formatCsvNumber(item.totalQuantity),
        item.unit,
      ])
    );
  });

  return `\uFEFF${rows.join('\r\n')}`;
}

export function buildEstimateFilename(prefix: string, extension: 'txt' | 'pdf' | 'csv'): string {
  const safeSlug = prefix
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');
  const datePart = new Date().toISOString().slice(0, 10);
  return `${safeSlug || 'smeta-stroybaza'}-${datePart}.${extension}`;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
