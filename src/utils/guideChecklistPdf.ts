import type { ConstructionGuide } from '../data/guidesData';
import { buildEstimateFilename } from './estimateExport';
import { escapeHtml, exportHtmlToA4Pdf } from './estimatePdf';

export interface GuideChecklistPdfOptions {
  dateLabel?: string;
}

/**
 * Builds self-contained HTML (pure hex/rgb inline styles only, zero Tailwind v4 oklch vars)
 * for generating a printable on-site quality-control checklist PDF from a ConstructionGuide.
 */
export function buildGuideChecklistPdfHtml(
  guide: ConstructionGuide,
  completedSteps: Record<string, boolean> = {},
  options: GuideChecklistPdfOptions = {}
): string {
  const dateStr = escapeHtml(options.dateLabel ?? new Date().toLocaleDateString('ru-RU'));
  const totalSteps = guide.steps.length;
  const doneCount = guide.steps.filter((_, idx) => Boolean(completedSteps[`${guide.id}:${idx}`])).length;

  const toolsListHtml = guide.tools
    .map((tool) => `<li style="margin-bottom:4px;">${escapeHtml(tool)}</li>`)
    .join('');

  const materialsListHtml = guide.materials
    .map((mat) => `<li style="margin-bottom:4px;">${escapeHtml(mat)}</li>`)
    .join('');

  const stepsRowsHtml = guide.steps
    .map((step, idx) => {
      const checked = Boolean(completedSteps[`${guide.id}:${idx}`]);
      const checkboxHtml = checked
        ? `<div style="width:18px;height:18px;border:1.5px solid #047857;background-color:#ecfdf5;border-radius:3px;color:#047857;font-size:12px;font-weight:700;line-height:15px;text-align:center;">✓</div>`
        : `<div style="width:18px;height:18px;border:1.5px solid #334155;background-color:#ffffff;border-radius:3px;"></div>`;

      const normHtml = step.criticalNorm
        ? `<div style="margin-top:6px;padding:6px 8px;background-color:#fffbeb;border:1px solid #fde68a;border-radius:4px;font-size:10.5px;color:#78350f;"><strong>Норма и допуск:</strong> ${escapeHtml(step.criticalNorm)}</div>`
        : '';

      return `
      <tr style="background-color:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top;width:36px;text-align:center;">
          <div style="display:inline-block;margin-top:2px;">${checkboxHtml}</div>
        </td>
        <td style="padding:10px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top;">
          <div style="font-size:12.5px;font-weight:700;color:${checked ? '#475569' : '#0f172a'};margin-bottom:3px;">
            ${idx + 1}. ${escapeHtml(step.title)}
          </div>
          <div style="font-size:11.5px;color:#334155;line-height:1.45;">
            ${escapeHtml(step.description)}
          </div>
          ${normHtml}
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top;width:110px;text-align:center;font-size:10px;color:#64748b;">
          <div style="border-bottom:1px solid #cbd5e1;height:20px;margin-bottom:4px;"></div>
          <div>${checked ? 'Выполнено' : 'Дата / подпись'}</div>
        </td>
      </tr>`;
    })
    .join('');

  const mistakesHtml =
    guide.commonMistakes.length > 0
      ? `
      <div style="margin-top:16px;padding:10px 12px;background-color:#fff1f2;border:1px solid #fecdd3;border-radius:6px;">
        <div style="font-size:11.5px;font-weight:700;color:#881337;margin-bottom:6px;">
          Контроль типичных ошибок перед приёмкой
        </div>
        <ul style="padding-left:18px;font-size:11px;color:#881337;line-height:1.45;">
          ${guide.commonMistakes.map((m) => `<li style="margin-bottom:3px;">${escapeHtml(m)}</li>`).join('')}
        </ul>
      </div>`
      : '';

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
  <div style="border-bottom:2px solid #0f172a;padding-bottom:14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
    <div style="flex:1;">
      <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#c2410c;margin-bottom:4px;">
        СТРОЙБАЗА · КОНТРОЛЬНЫЙ ЧЕК-ЛИСТ РАБОТ
      </div>
      <h1 style="font-size:19px;font-weight:800;color:#0f172a;line-height:1.25;">${escapeHtml(guide.title)}</h1>
      <div style="font-size:11px;color:#475569;margin-top:5px;">
        Раздел: ${escapeHtml(guide.category)} · Сложность: ${escapeHtml(guide.difficulty)} · Срок: ${escapeHtml(guide.estimatedTime)}
      </div>
    </div>
    <div style="text-align:right;font-size:11px;min-width:190px;color:#334155;">
      <div style="margin-bottom:3px;"><span style="color:#64748b;">Дата печати:</span> <strong style="color:#0f172a;">${dateStr}</strong></div>
      <div style="margin-bottom:3px;"><span style="color:#64748b;">Прогресс:</span> <strong style="color:#c2410c;">${doneCount} из ${totalSteps} шагов</strong></div>
    </div>
  </div>

  <!-- Field inspection metadata strip -->
  <div style="display:flex;gap:12px;margin-bottom:14px;padding:9px 12px;background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;color:#475569;">
    <div style="flex:1;">Объект / помещение: <span style="display:inline-block;width:165px;border-bottom:1px solid #94a3b8;">&nbsp;</span></div>
    <div style="flex:1;">Ответственный / прораб: <span style="display:inline-block;width:145px;border-bottom:1px solid #94a3b8;">&nbsp;</span></div>
  </div>

  <!-- Tools & Materials -->
  <div style="display:flex;gap:12px;margin-bottom:16px;">
    <div style="flex:1;padding:10px 12px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;">
      <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-bottom:6px;">Необходимый инструмент</div>
      <ul style="padding-left:16px;font-size:11px;color:#334155;line-height:1.4;">
        ${toolsListHtml}
      </ul>
    </div>
    <div style="flex:1;padding:10px 12px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;">
      <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-bottom:6px;">Материалы и расходники</div>
      <ul style="padding-left:16px;font-size:11px;color:#334155;line-height:1.4;">
        ${materialsListHtml}
      </ul>
    </div>
  </div>

  <!-- Checklist table -->
  <div style="margin-bottom:10px;">
    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#0f172a;margin-bottom:8px;">
      Пошаговый лист контроля работ на объекте
    </div>
    <table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;">
      <thead>
        <tr style="background-color:#0f172a;color:#ffffff;">
          <th style="padding:7px 8px;text-align:center;font-size:10.5px;font-weight:600;width:36px;">Готово</th>
          <th style="padding:7px 10px;text-align:left;font-size:10.5px;font-weight:600;">Этап работ и требования к качеству</th>
          <th style="padding:7px 8px;text-align:center;font-size:10.5px;font-weight:600;width:110px;">Приёмка</th>
        </tr>
      </thead>
      <tbody>
        ${stepsRowsHtml}
      </tbody>
    </table>
  </div>

  ${mistakesHtml}

  <div style="margin-top:18px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:10px;color:#64748b;">
    <span>Сформировано в приложении «СтройБаза»</span>
    <span>Контрольный лист приёмки строительных работ</span>
  </div>
</body>
</html>`;
}

export async function exportGuideChecklistToPdf(
  guide: ConstructionGuide,
  completedSteps: Record<string, boolean> = {},
  options: GuideChecklistPdfOptions = {}
): Promise<string> {
  const html = buildGuideChecklistPdfHtml(guide, completedSteps, options);
  const filename = buildEstimateFilename(`checklist-${guide.title}`, 'pdf');
  return exportHtmlToA4Pdf(html, filename);
}
