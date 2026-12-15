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

export function buildEstimateFilename(prefix: string, extension: 'txt' | 'pdf'): string {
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
