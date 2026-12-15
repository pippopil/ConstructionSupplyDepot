import type { SavedEstimateBlock } from '../types/estimate';
import {
  aggregateEstimateLines,
  buildEstimateFilename,
  type EstimateExportOptions,
} from './estimateExport';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates self-contained HTML with pure hex/rgb inline styles only (zero Tailwind v4 oklch CSS vars)
 * so html2canvas renders Cyrillic text and tables cleanly across desktop and mobile browsers.
 */
export function buildEstimatePdfHtml(
  items: SavedEstimateBlock[],
  options: EstimateExportOptions = {}
): string {
  const dateStr = escapeHtml(options.dateLabel ?? new Date().toLocaleDateString('ru-RU'));
  const aggregatedLines = aggregateEstimateLines(items);
  const totalPositions = items.reduce((acc, block) => acc + block.lines.length, 0);

  const metaRows = [
    `<div style="margin-bottom:4px;"><span style="color:#64748b;">Дата формирования:</span> <strong style="color:#0f172a;">${dateStr}</strong></div>`,
    options.siteName
      ? `<div style="margin-bottom:4px;"><span style="color:#64748b;">Объект:</span> <strong style="color:#0f172a;">${escapeHtml(options.siteName)}</strong></div>`
      : '',
    options.address
      ? `<div style="margin-bottom:4px;"><span style="color:#64748b;">Адрес / координаты:</span> <strong style="color:#0f172a;">${escapeHtml(options.address)}</strong></div>`
      : '',
    options.notes && options.notes.trim()
      ? `<div style="margin-top:6px;padding:8px 10px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;font-size:11px;color:#334155;"><strong>Примечание:</strong> ${escapeHtml(options.notes.trim())}</div>`
      : '',
  ]
    .filter(Boolean)
    .join('');

  const aggregatedRowsHtml = aggregatedLines
    .map(
      (row, idx) => `
      <tr style="background-color:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:11px;width:32px;text-align:center;">${idx + 1}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:12px;font-weight:600;">${escapeHtml(row.name)}</td>
        <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#c2410c;font-size:12px;font-weight:700;text-align:right;white-space:nowrap;">${row.totalQuantity} ${escapeHtml(row.unit)}</td>
      </tr>`
    )
    .join('');

  const blocksHtml = items
    .map(
      (block, idx) => `
      <div style="margin-bottom:14px;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;background-color:#ffffff;">
        <div style="padding:9px 12px;background-color:#f1f5f9;border-bottom:1px solid #cbd5e1;display:flex;justify-content:space-between;align-items:baseline;gap:12px;">
          <div>
            <div style="font-size:13px;font-weight:700;color:#0f172a;">${idx + 1}. ${escapeHtml(block.title)}</div>
            <div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(block.objectTypeLabel)} · ${escapeHtml(block.dimensionsSummary)}</div>
          </div>
          <div style="font-size:11px;color:#64748b;white-space:nowrap;">Позиций: ${block.lines.length}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;">
          <tbody>
            ${block.lines
              .map(
                (line) => `
              <tr>
                <td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;vertical-align:top;">
                  <div style="font-size:12px;font-weight:600;color:#0f172a;">${escapeHtml(line.name)}</div>
                  ${
                    line.note
                      ? `<div style="font-size:10.5px;color:#64748b;margin-top:2px;">${escapeHtml(line.note)}</div>`
                      : ''
                  }
                </td>
                <td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;text-align:right;vertical-align:top;font-size:12px;font-weight:700;color:#0f172a;white-space:nowrap;">
                  ${line.quantity} ${escapeHtml(line.unit)}
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
    )
    .join('');

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: #ffffff;
      color: #0f172a;
      font-family: 'IBM Plex Sans', 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      width: 754px;
      padding: 24px 28px;
      line-height: 1.45;
    }
  </style>
</head>
<body>
  <div style="border-bottom:2px solid #0f172a;padding-bottom:14px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
    <div>
      <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#c2410c;margin-bottom:4px;">
        СТРОЙБАЗА · ЗАЯВКА ПОСТАВЩИКУ
      </div>
      <h1 style="font-size:21px;font-weight:800;color:#0f172a;">Смета строительных материалов</h1>
      <div style="font-size:11.5px;color:#475569;margin-top:4px;">
        Конструкций в смете: ${items.length} · Всего позиций: ${totalPositions}
      </div>
    </div>
    <div style="text-align:right;font-size:11.5px;max-width:300px;">
      ${metaRows}
    </div>
  </div>

  ${
    items.length === 0
      ? `<div style="padding:24px;border:1px dashed #cbd5e1;border-radius:6px;text-align:center;color:#64748b;font-size:13px;">
          Смета не содержит позиций.
        </div>`
      : `
        <div style="margin-bottom:18px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#0f172a;margin-bottom:8px;">
            1. Сводная ведомость к закупке
          </div>
          <table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;">
            <thead>
              <tr style="background-color:#0f172a;color:#ffffff;">
                <th style="padding:7px 10px;text-align:center;font-size:11px;font-weight:600;width:32px;">№</th>
                <th style="padding:7px 10px;text-align:left;font-size:11px;font-weight:600;">Наименование материала</th>
                <th style="padding:7px 10px;text-align:right;font-size:11px;font-weight:600;">Количество</th>
              </tr>
            </thead>
            <tbody>
              ${aggregatedRowsHtml}
            </tbody>
          </table>
        </div>

        <div>
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#0f172a;margin-bottom:8px;">
            2. Разбивка по участкам и конструкциям
          </div>
          ${blocksHtml}
        </div>
      `
  }

  <div style="margin-top:18px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:10px;color:#64748b;">
    <span>Сформировано в приложении «СтройБаза»</span>
    <span>Расчёты носят справочный характер · Проверяйте кратность заводских упаковок у поставщика</span>
  </div>
</body>
</html>`;
}

export async function exportHtmlToA4Pdf(html: string, filename: string): Promise<string> {
  const [{ jsPDF }, html2canvasModule] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const html2canvas = html2canvasModule.default;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '794px';
  iframe.style.height = '1123px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) {
      throw new Error('Не удалось инициализировать область генерации PDF.');
    }

    doc.open();
    doc.write(html);
    doc.close();

    // Allow fonts & layout inside iframe to settle
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

    const targetBody = doc.body;
    const captureHeight = Math.max(targetBody.scrollHeight, 400);
    iframe.style.height = `${captureHeight + 40}px`;

    const isCompactViewport = typeof window !== 'undefined' && window.innerWidth <= 768;
    const renderScale = isCompactViewport ? 1.5 : 2;

    const canvas = await html2canvas(targetBody, {
      scale: renderScale,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: 794,
      windowHeight: captureHeight,
    });

    const sourceCtx = canvas.getContext('2d', { willReadFrequently: true });

    const findCleanBreakY = (startY: number, maxSliceHeightPx: number): number => {
      const naturalEnd = startY + maxSliceHeightPx;
      if (naturalEnd >= canvas.height || !sourceCtx) {
        return Math.min(maxSliceHeightPx, canvas.height - startY);
      }

      const searchBandPx = Math.min(180, Math.floor(maxSliceHeightPx * 0.18));
      const minY = startY + maxSliceHeightPx - searchBandPx;
      const sampleStepX = Math.max(4, Math.floor(canvas.width / 80));

      try {
        const bandHeight = naturalEnd - minY;
        if (bandHeight <= 0) return maxSliceHeightPx;
        const imgData = sourceCtx.getImageData(0, minY, canvas.width, bandHeight).data;

        for (let rowOffset = bandHeight - 1; rowOffset >= 0; rowOffset -= 2) {
          let nonWhite = 0;
          let sampled = 0;
          const rowStart = rowOffset * canvas.width * 4;
          for (let x = 20; x < canvas.width - 20; x += sampleStepX) {
            const idx = rowStart + x * 4;
            const r = imgData[idx];
            const g = imgData[idx + 1];
            const b = imgData[idx + 2];
            sampled += 1;
            if (r < 245 || g < 245 || b < 245) {
              nonWhite += 1;
            }
          }
          if (sampled > 0 && nonWhite / sampled <= 0.015) {
            const candidateHeight = minY + rowOffset - startY;
            if (candidateHeight >= Math.floor(maxSliceHeightPx * 0.6)) {
              return candidateHeight;
            }
          }
        }
      } catch {
        // Fallback to exact page height if canvas pixel read is unavailable
      }
      return maxSliceHeightPx;
    };

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const marginMm = 10;
    const contentWidthMm = pageWidthMm - marginMm * 2;
    const contentHeightMm = pageHeightMm - marginMm * 2;

    const pxPerMm = canvas.width / contentWidthMm;
    const pageSliceHeightPx = Math.max(1, Math.floor(contentHeightMm * pxPerMm));

    let offsetY = 0;
    let pageIndex = 0;

    while (offsetY < canvas.height) {
      const sliceHeightPx = findCleanBreakY(offsetY, pageSliceHeightPx);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = sliceHeightPx;

      const ctx = pageCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('Ошибка подготовки страницы PDF.');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(
        canvas,
        0,
        offsetY,
        canvas.width,
        sliceHeightPx,
        0,
        0,
        canvas.width,
        sliceHeightPx
      );

      if (pageIndex > 0) {
        pdf.addPage();
      }

      const sliceHeightMm = sliceHeightPx / pxPerMm;
      const imgData = pageCanvas.toDataURL('image/jpeg', 0.94);
      pdf.addImage(imgData, 'JPEG', marginMm, marginMm, contentWidthMm, sliceHeightMm);

      offsetY += sliceHeightPx;
      pageIndex += 1;

      if (offsetY < canvas.height) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    pdf.save(filename);
    return filename;
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

export async function exportEstimateToPdf(
  items: SavedEstimateBlock[],
  options: EstimateExportOptions = {}
): Promise<string> {
  const html = buildEstimatePdfHtml(items, options);
  const filename = buildEstimateFilename(
    options.siteName ? `smeta-${options.siteName}` : 'smeta-stroybaza',
    'pdf'
  );
  return exportHtmlToA4Pdf(html, filename);
}
