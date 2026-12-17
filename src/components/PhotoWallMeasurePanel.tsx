import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  Plus,
  RotateCcw,
  Scan,
  Sparkles,
  Trash2,
  Upload,
  Check,
  X,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  REFERENCE_MARKERS,
  assessHomographyQuality,
  buildMarkerHomography,
  calibrateLinearScale,
  detectReferenceMarkerQuad,
  measureQuadLinear,
  measureQuadMetrics,
  measureRectifiedWallWithMarker,
  type Point2D,
} from '../utils/photoMeasureCv';
import type { CalculatorTabId } from './BlueprintDiagram';

export type PhotoTargetCalculator = 'masonry' | 'drywall' | 'finishing' | 'tile';

export interface AppliedWallDimensions {
  targetTab: PhotoTargetCalculator;
  widthM: number;
  heightM: number;
  openingsAreaM2: number;
}

interface PhotoWallMeasurePanelProps {
  activeTab: CalculatorTabId;
  onClose: () => void;
  onApplyDimensions: (payload: AppliedWallDimensions) => void;
}

type Quad4 = [Point2D, Point2D, Point2D, Point2D];

interface OpeningBox {
  id: string;
  label: string;
  quad: Quad4;
}

type DragTarget =
  | { kind: 'marker'; index: number }
  | { kind: 'linear'; index: 0 | 1 }
  | { kind: 'wall'; index: number }
  | { kind: 'opening'; openingId: string; index: number };

interface LoadedPhotoInfo {
  dataUrl: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  fileName: string;
  isDemo?: boolean;
}

const DEFAULT_MARKER_QUAD: Quad4 = [
  { x: 0.22, y: 0.36 },
  { x: 0.31, y: 0.36 },
  { x: 0.31, y: 0.54 },
  { x: 0.22, y: 0.54 },
];

const DEFAULT_WALL_QUAD: Quad4 = [
  { x: 0.1, y: 0.11 },
  { x: 0.9, y: 0.11 },
  { x: 0.9, y: 0.87 },
  { x: 0.1, y: 0.87 },
];

const DEFAULT_LINEAR_PAIR: [Point2D, Point2D] = [
  { x: 0.22, y: 0.5 },
  { x: 0.34, y: 0.5 },
];

const TARGET_TAB_OPTIONS: Array<{ id: PhotoTargetCalculator; label: string }> = [
  { id: 'masonry', label: 'Кирпич и блоки' },
  { id: 'drywall', label: 'Перегородки ГКЛ' },
  { id: 'finishing', label: 'Отделка и краска' },
  { id: 'tile', label: 'Плитка и клей' },
];

function clamp01(v: number): number {
  return Math.max(0.005, Math.min(0.995, v));
}

function isSupportedTargetTab(tab: CalculatorTabId): tab is PhotoTargetCalculator {
  return tab === 'masonry' || tab === 'drywall' || tab === 'finishing' || tab === 'tile';
}

/**
 * Generates a realistic perspective-tilted masonry/plaster wall photo (960x640)
 * containing a 4.20 m x 2.70 m wall, a 1.40 m x 1.50 m window opening, and
 * a bright white taped A4 sheet (210 x 297 mm) so users & tests can exercise
 * offline CV marker detection and homography right away.
 */
function buildDemoWallPhoto(): {
  dataUrl: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  wallTrueNorm: Quad4;
  windowTrueNorm: Quad4;
} {
  const W = 960;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Projection mapping wall plane metric (X in [0..4.2], Y in [0..2.7]) to tilted photo
  const project = (X: number, Y: number): Point2D => {
    const yaw = 0.29;
    const pitch = 0.08;
    const cx = X - 2.1;
    const cy = Y - 1.35;
    const dist = 4.35;
    const rx = cx * Math.cos(yaw);
    const ry = cy * Math.cos(pitch);
    const rz = dist + cx * Math.sin(yaw) + cy * Math.sin(pitch);
    const f = 760;
    return {
      x: W * 0.5 + (rx / rz) * f,
      y: H * 0.5 + (ry / rz) * f,
    };
  };

  // Floor & ceiling backdrop
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, W, H);

  // Subtle floor & ceiling depth planes
  const wallTL = project(0, 0);
  const wallTR = project(4.2, 0);
  const wallBR = project(4.2, 2.7);
  const wallBL = project(0, 2.7);

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(wallTR.x, wallTR.y);
  ctx.lineTo(wallTL.x, wallTL.y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.moveTo(wallBL.x, wallBL.y);
  ctx.lineTo(wallBR.x, wallBR.y);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // Main target masonry/plaster wall polygon
  const grad = ctx.createLinearGradient(wallTL.x, wallTL.y, wallBR.x, wallBR.y);
  grad.addColorStop(0, '#8D6E63');
  grad.addColorStop(0.55, '#795548');
  grad.addColorStop(1, '#5D4037');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(wallTL.x, wallTL.y);
  ctx.lineTo(wallTR.x, wallTR.y);
  ctx.lineTo(wallBR.x, wallBR.y);
  ctx.lineTo(wallBL.x, wallBL.y);
  ctx.closePath();
  ctx.fill();

  // Subtle gasblock / brick course lines across projected wall
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.2;
  for (let y = 0.25; y < 2.7; y += 0.25) {
    const a = project(0, y);
    const b = project(4.2, y);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let row = 0; row < 10; row++) {
    const y0 = row * 0.25;
    const y1 = Math.min(2.7, (row + 1) * 0.25);
    const offset = (row % 2) * 0.3;
    for (let x = offset + 0.6; x < 4.2; x += 0.6) {
      const a = project(x, y0);
      const b = project(x, y1);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Dark window opening (1.40 x 1.50 m) at X in [2.1..3.5], Y in [0.55..2.05]
  const winTL = project(2.1, 0.55);
  const winTR = project(3.5, 0.55);
  const winBR = project(3.5, 2.05);
  const winBL = project(2.1, 2.05);

  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(winTL.x, winTL.y);
  ctx.lineTo(winTR.x, winTR.y);
  ctx.lineTo(winBR.x, winBR.y);
  ctx.lineTo(winBL.x, winBL.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Window mullion bars (subtle mid-dark glass reflection so CV detector doesn't confuse with white A4)
  const midTop = project(2.8, 0.55);
  const midBot = project(2.8, 2.05);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(midTop.x, midTop.y);
  ctx.lineTo(midBot.x, midBot.y);
  ctx.stroke();

  // Crisp bright white A4 portrait sheet (210 x 297 mm) taped on the left side of the wall
  // Position: X = 0.85..1.06 m? Make it slightly bigger visually or realistic 210x297?
  // Note: At 4.35 m distance, 210x297 mm is ~36x52 px on 960x640, well above min 18px!
  // Let's place A4 at X=0.95..1.16, Y=1.10..1.397 -> wait: at f=760, 0.21/4.2*760 = 38px x 54px!
  // Let's draw a subtle dark tape border shadow + pure white A4 paper so CV snaps cleanly!
  const a4TL = project(0.85, 1.08);
  const a4TR = project(0.85 + 0.21, 1.08);
  const a4BR = project(0.85 + 0.21, 1.08 + 0.297);
  const a4BL = project(0.85, 1.08 + 0.297);

  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(a4TL.x, a4TL.y);
  ctx.lineTo(a4TR.x, a4TR.y);
  ctx.lineTo(a4BR.x, a4BR.y);
  ctx.lineTo(a4BL.x, a4BL.y);
  ctx.closePath();
  ctx.fill();

  const rgba = ctx.getImageData(0, 0, W, H).data;
  const toNorm = (p: Point2D): Point2D => ({ x: p.x / W, y: p.y / H });

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: W,
    height: H,
    rgba,
    wallTrueNorm: [toNorm(wallTL), toNorm(wallTR), toNorm(wallBR), toNorm(wallBL)],
    windowTrueNorm: [toNorm(winTL), toNorm(winTR), toNorm(winBR), toNorm(winBL)],
  };
}

export const PhotoWallMeasurePanel: React.FC<PhotoWallMeasurePanelProps> = ({
  activeTab,
  onClose,
  onApplyDimensions,
}) => {
  const [photo, setPhoto] = useState<LoadedPhotoInfo | null>(null);
  const [calibrationMode, setCalibrationMode] = useState<'rectified_wall' | 'perspective' | 'linear'>('rectified_wall');
  const [markerPresetId, setMarkerPresetId] = useState<string>('a4_portrait');
  const [customWidthMm, setCustomWidthMm] = useState<number>(300);
  const [customHeightMm, setCustomHeightMm] = useState<number>(200);
  const [linearKnownMm, setLinearKnownMm] = useState<number>(297);

  const [markerQuad, setMarkerQuad] = useState<Quad4>(DEFAULT_MARKER_QUAD);
  const [linearPair, setLinearPair] = useState<[Point2D, Point2D]>(DEFAULT_LINEAR_PAIR);
  const [wallQuad, setWallQuad] = useState<Quad4>(DEFAULT_WALL_QUAD);
  const [openings, setOpenings] = useState<OpeningBox[]>([]);

  const [interactionTool, setInteractionTool] = useState<'edit' | 'pick_marker'>('edit');
  const [cvStatus, setCvStatus] = useState<{
    found: boolean;
    confidence: number;
    message: string;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const [activeLoupePt, setActiveLoupePt] = useState<Point2D | null>(null);

  const [targetTab, setTargetTab] = useState<PhotoTargetCalculator>(
    isSupportedTargetTab(activeTab) ? activeTab : 'masonry'
  );
  const [justApplied, setJustApplied] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (isSupportedTargetTab(activeTab)) {
      setTargetTab(activeTab);
    }
  }, [activeTab]);

  const activePreset = useMemo(
    () => REFERENCE_MARKERS.find((m) => m.id === markerPresetId) ?? REFERENCE_MARKERS[0],
    [markerPresetId]
  );

  const markerWidthMm = markerPresetId === 'custom' ? Math.max(10, customWidthMm) : activePreset.widthMm;
  const markerHeightMm = markerPresetId === 'custom' ? Math.max(10, customHeightMm) : activePreset.heightMm;

  const runCvDetection = useCallback(
    (targetPhoto: LoadedPhotoInfo, seedNorm?: Point2D) => {
      const aspect = markerWidthMm / Math.max(1, markerHeightMm);
      const detected = detectReferenceMarkerQuad(targetPhoto.rgba, targetPhoto.width, targetPhoto.height, {
        seedNorm,
        markerAspect: aspect,
      });

      if (detected) {
        const c = detected.cornersNorm;
        const wPx = (Math.hypot((c[1].x - c[0].x) * targetPhoto.width, (c[1].y - c[0].y) * targetPhoto.height) +
          Math.hypot((c[2].x - c[3].x) * targetPhoto.width, (c[2].y - c[3].y) * targetPhoto.height)) / 2;
        const hPx = (Math.hypot((c[3].x - c[0].x) * targetPhoto.width, (c[3].y - c[0].y) * targetPhoto.height) +
          Math.hypot((c[2].x - c[1].x) * targetPhoto.width, (c[2].y - c[1].y) * targetPhoto.height)) / 2;
        const pxRatio = wPx / Math.max(1, hPx);

        let orientationNote = '';
        if (markerPresetId === 'a4_portrait' && pxRatio > 1.2) {
          setMarkerPresetId('a4_landscape');
          orientationNote = ' (формат А4 автоматически переключён на горизонтальный 297×210 мм)';
        } else if (markerPresetId === 'a4_landscape' && pxRatio < 0.83) {
          setMarkerPresetId('a4_portrait');
          orientationNote = ' (формат А4 автоматически переключён на вертикальный 210×297 мм)';
        }

        setMarkerQuad(detected.cornersNorm);
        setCvStatus({
          found: true,
          confidence: detected.confidence,
          message:
            (detected.method === 'seed'
              ? `Маркер захвачен по точке (${Math.round(detected.confidence * 100)}%) — проверьте 4 оранжевых угла.`
              : `Эталон распознан автоматически (уверенность ${Math.round(detected.confidence * 100)}%).`) + orientationNote,
        });
      } else {
        setCvStatus({
          found: false,
          confidence: 0,
          message:
            'Автопоиск не нашёл контрастный маркер: нажмите «Указать маркер кликом» и кликните прямо по листу или перетяните 4 оранжевых угла вручную.',
        });
      }
      setInteractionTool('edit');
    },
    [markerWidthMm, markerHeightMm, markerPresetId]
  );

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setLoadError(null);

    const finalizeBitmap = (
      source: CanvasImageSource,
      srcWidth: number,
      srcHeight: number
    ) => {
      const maxDim = 1920;
      const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
      const cw = Math.max(32, Math.round(srcWidth * scale));
      const ch = Math.max(32, Math.round(srcHeight * scale));
      const off = document.createElement('canvas');
      off.width = cw;
      off.height = ch;
      const ctx = off.getContext('2d');
      if (!ctx) {
        setLoadError('Недостаточно памяти для обработки изображения.');
        return;
      }
      ctx.drawImage(source, 0, 0, cw, ch);
      const rgba = ctx.getImageData(0, 0, cw, ch).data;
      const nextPhoto: LoadedPhotoInfo = {
        dataUrl: off.toDataURL('image/jpeg', 0.92),
        width: cw,
        height: ch,
        rgba,
        fileName: file.name,
      };
      setPhoto(nextPhoto);
      setWallQuad(DEFAULT_WALL_QUAD);
      setOpenings([]);
      setLinearPair(DEFAULT_LINEAR_PAIR);
      runCvDetection(nextPhoto);
    };

    try {
      if (typeof createImageBitmap === 'function') {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        finalizeBitmap(bitmap, bitmap.width, bitmap.height);
        bitmap.close?.();
        return;
      }
    } catch {
      // Fallback to FileReader + HTMLImageElement below
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        setLoadError('Не удалось прочитать файл изображения.');
        return;
      }
      const img = new Image();
      img.onload = () => finalizeBitmap(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
      img.onerror = () => {
        setLoadError('Файл не является поддерживаемым изображением (JPG, PNG, WEBP).');
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleLoadDemoPhoto = () => {
    setLoadError(null);
    const demo = buildDemoWallPhoto();
    const nextPhoto: LoadedPhotoInfo = {
      dataUrl: demo.dataUrl,
      width: demo.width,
      height: demo.height,
      rgba: demo.rgba,
      fileName: 'demo_wall_a4.png',
      isDemo: true,
    };
    setMarkerPresetId('a4_portrait');
    setPhoto(nextPhoto);
    setWallQuad(demo.wallTrueNorm);
    setOpenings([
      {
        id: 'opening-demo-window',
        label: 'Окно 1',
        quad: demo.windowTrueNorm,
      },
    ]);
    const detected = detectReferenceMarkerQuad(demo.rgba, demo.width, demo.height, {
      markerAspect: 210 / 297,
    });
    if (detected) {
      setMarkerQuad(detected.cornersNorm);
      setCalibrationMode('rectified_wall');
      setCvStatus({
        found: true,
        confidence: detected.confidence,
        message: `Эталон А4 распознан автоматически на тестовой стене (${Math.round(detected.confidence * 100)}%).`,
      });
    } else {
      setMarkerQuad(DEFAULT_MARKER_QUAD);
      setCvStatus({
        found: false,
        confidence: 0,
        message: 'Демо-фото загружено — проверьте разметку углов маркера.',
      });
    }
    setInteractionTool('edit');
  };

  const handleSwapMarkerOrientation = () => {
    if (markerPresetId === 'a4_portrait') {
      setMarkerPresetId('a4_landscape');
    } else if (markerPresetId === 'a4_landscape') {
      setMarkerPresetId('a4_portrait');
    } else if (markerPresetId === 'custom') {
      const w = customWidthMm;
      setCustomWidthMm(customHeightMm);
      setCustomHeightMm(w);
    } else {
      setCustomWidthMm(markerHeightMm);
      setCustomHeightMm(markerWidthMm);
      setMarkerPresetId('custom');
    }
  };

  const rectifiedResult = useMemo(() => {
    if (!photo || calibrationMode !== 'rectified_wall') return null;
    return measureRectifiedWallWithMarker(
      wallQuad,
      markerQuad,
      markerWidthMm,
      markerHeightMm,
      photo.width,
      photo.height
    );
  }, [photo, calibrationMode, wallQuad, markerQuad, markerWidthMm, markerHeightMm]);

  // Quality assessment & live metric computation
  const qualityReport = useMemo(() => {
    if (!photo) return null;
    if (calibrationMode === 'linear') {
      const scale = calibrateLinearScale(
        linearPair[0],
        linearPair[1],
        linearKnownMm,
        photo.width,
        photo.height
      );
      if (!scale) {
        return {
          valid: false,
          level: 'poor' as const,
          skewPercent: 0,
          minMarkerEdgePx: 0,
          orientationSwapSuggested: false,
          message: 'Разведите 2 точки эталонного отрезка на достаточное расстояние.',
        };
      }
      return {
        valid: true,
        level: 'good' as const,
        skewPercent: 0,
        minMarkerEdgePx: 100,
        orientationSwapSuggested: false,
        message: 'Прямая 2-точечная калибровка активна (подходит при съёмке строго фронтально стене).',
      };
    }

    if (calibrationMode === 'rectified_wall') {
      if (!rectifiedResult) {
        return {
          valid: false,
          level: 'poor' as const,
          skewPercent: 100,
          minMarkerEdgePx: 0,
          orientationSwapSuggested: false,
          message: 'Проверьте, что 4 синих угла стены и 4 оранжевых угла маркера не перекручены.',
        };
      }
      if (rectifiedResult.orientationSwapSuggested) {
        return {
          valid: true,
          level: 'caution' as const,
          skewPercent: rectifiedResult.wallSkewPercent,
          minMarkerEdgePx: Math.round(rectifiedResult.minMarkerEdgePx),
          orientationSwapSuggested: true,
          message: 'Ориентация эталона (ширина/высота) отличается от формата на фото — нажмите «Поменять Ш ↔ В».',
        };
      }
      if (rectifiedResult.minMarkerEdgePx < 16) {
        return {
          valid: true,
          level: 'poor' as const,
          skewPercent: rectifiedResult.wallSkewPercent,
          minMarkerEdgePx: Math.round(rectifiedResult.minMarkerEdgePx),
          orientationSwapSuggested: false,
          message: `Маркер слишком мелкий в кадре (${Math.round(rectifiedResult.minMarkerEdgePx)} px) — подойдите ближе или возьмите А3.`,
        };
      }
      if (rectifiedResult.markerShearPercent >= 26) {
        return {
          valid: true,
          level: 'caution' as const,
          skewPercent: rectifiedResult.wallSkewPercent,
          minMarkerEdgePx: Math.round(rectifiedResult.minMarkerEdgePx),
          orientationSwapSuggested: false,
          message: 'Сильный перекос маркера относительно контура стены: проверьте, что все 4 синих угла стоят по углам стены, или перейдите в «По маркеру».',
        };
      }
      return {
        valid: true,
        level: 'good' as const,
        skewPercent: rectifiedResult.wallSkewPercent,
        minMarkerEdgePx: Math.round(rectifiedResult.minMarkerEdgePx),
        orientationSwapSuggested: false,
        message: `Точная калибровка по плоскости стены (маркер ${Math.round(rectifiedResult.minMarkerEdgePx)} px, перспектива стены ${rectifiedResult.wallSkewPercent}%).`,
      };
    }

    return assessHomographyQuality(
      markerQuad,
      markerWidthMm,
      markerHeightMm,
      photo.width,
      photo.height
    );
  }, [photo, calibrationMode, linearPair, linearKnownMm, rectifiedResult, markerQuad, markerWidthMm, markerHeightMm]);

  const measurement = useMemo(() => {
    if (!photo) return null;

    if (calibrationMode === 'linear') {
      const mPerPx = calibrateLinearScale(
        linearPair[0],
        linearPair[1],
        linearKnownMm,
        photo.width,
        photo.height
      );
      if (!mPerPx) return null;
      const wallRes = measureQuadLinear(mPerPx, wallQuad, photo.width, photo.height);
      if (!wallRes) return null;
      const openingAreas = openings.map((op) => ({
        id: op.id,
        label: op.label,
        areaM2: measureQuadLinear(mPerPx, op.quad, photo.width, photo.height)?.areaM2 ?? 0,
      }));
      const totalOpeningsM2 = Math.round(openingAreas.reduce((s, o) => s + o.areaM2, 0) * 100) / 100;
      const netAreaM2 = Math.max(0, Math.round((wallRes.areaM2 - totalOpeningsM2) * 100) / 100);
      return {
        wall: wallRes,
        openingAreas,
        totalOpeningsM2,
        netAreaM2,
      };
    }

    if (calibrationMode === 'rectified_wall') {
      if (!rectifiedResult) return null;
      const openingAreas = openings.map((op) => {
        const m = measureQuadMetrics(rectifiedResult.homography, op.quad, photo.width, photo.height);
        return {
          id: op.id,
          label: op.label,
          areaM2: m ? m.areaM2 : 0,
        };
      });
      const totalOpeningsM2 = Math.round(openingAreas.reduce((s, o) => s + o.areaM2, 0) * 100) / 100;
      const netAreaM2 = Math.max(0, Math.round((rectifiedResult.wall.areaM2 - totalOpeningsM2) * 100) / 100);
      return {
        wall: rectifiedResult.wall,
        openingAreas,
        totalOpeningsM2,
        netAreaM2,
      };
    }

    const H = buildMarkerHomography(
      markerQuad,
      markerWidthMm,
      markerHeightMm,
      photo.width,
      photo.height
    );
    if (!H) return null;

    const wallRes = measureQuadMetrics(H, wallQuad, photo.width, photo.height);
    if (!wallRes) return null;

    const openingAreas = openings.map((op) => {
      const m = measureQuadMetrics(H, op.quad, photo.width, photo.height);
      return {
        id: op.id,
        label: op.label,
        areaM2: m ? m.areaM2 : 0,
      };
    });
    const totalOpeningsM2 = Math.round(openingAreas.reduce((s, o) => s + o.areaM2, 0) * 100) / 100;
    const netAreaM2 = Math.max(0, Math.round((wallRes.areaM2 - totalOpeningsM2) * 100) / 100);

    return {
      wall: wallRes,
      openingAreas,
      totalOpeningsM2,
      netAreaM2,
    };
  }, [photo, calibrationMode, rectifiedResult, linearPair, linearKnownMm, markerQuad, markerWidthMm, markerHeightMm, wallQuad, openings]);

  // Update precision zoom loupe canvas whenever activeLoupePt moves
  useEffect(() => {
    const loupe = loupeCanvasRef.current;
    const img = photoImageRef.current;
    if (!loupe || !img || !activeLoupePt || !photo) return;
    const ctx = loupe.getContext('2d');
    if (!ctx) return;

    const size = 112;
    const srcHalf = 18; // ~3.1x crisp zoom on up to 1920 px image
    const cx = activeLoupePt.x * img.naturalWidth;
    const cy = activeLoupePt.y * img.naturalHeight;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(
      img,
      cx - srcHalf,
      cy - srcHalf,
      srcHalf * 2,
      srcHalf * 2,
      0,
      0,
      size,
      size
    );

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();

    ctx.strokeStyle = '#C2410C';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 7, 0, Math.PI * 2);
    ctx.stroke();
  }, [activeLoupePt, photo]);

  const clientToNorm = (clientX: number, clientY: number): Point2D | null => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp01((clientX - rect.left) / rect.width),
      y: clamp01((clientY - rect.top) / rect.height),
    };
  };

  const applyDragMove = (pt: Point2D) => {
    if (!dragTarget) return;
    setActiveLoupePt(pt);

    if (dragTarget.kind === 'marker') {
      setMarkerQuad((prev) => {
        const next = [...prev] as Quad4;
        next[dragTarget.index] = pt;
        return next;
      });
    } else if (dragTarget.kind === 'linear') {
      setLinearPair((prev) => {
        const next: [Point2D, Point2D] = [prev[0], prev[1]];
        next[dragTarget.index] = pt;
        return next;
      });
    } else if (dragTarget.kind === 'wall') {
      setWallQuad((prev) => {
        const next = [...prev] as Quad4;
        next[dragTarget.index] = pt;
        return next;
      });
    } else if (dragTarget.kind === 'opening') {
      setOpenings((prev) =>
        prev.map((op) => {
          if (op.id !== dragTarget.openingId) return op;
          const nextQ = [...op.quad] as Quad4;
          nextQ[dragTarget.index] = pt;
          return { ...op, quad: nextQ };
        })
      );
    }
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!photo) return;
    if (interactionTool === 'pick_marker') {
      const pt = clientToNorm(e.clientX, e.clientY);
      if (pt) {
        runCvDetection(photo, pt);
      }
    }
  };

  const handleHandlePointerDown = (
    e: React.PointerEvent<SVGCircleElement>,
    target: DragTarget,
    pt: Point2D
  ) => {
    if (interactionTool === 'pick_marker') return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setDragTarget(target);
    setActiveLoupePt(pt);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    const pt = clientToNorm(e.clientX, e.clientY);
    if (pt) applyDragMove(pt);
  };

  const handleSvgPointerUp = () => {
    setDragTarget(null);
    setActiveLoupePt(null);
  };

  const handleAddOpening = () => {
    const idx = openings.length + 1;
    const offset = ((idx - 1) % 3) * 0.04;
    const newOpening: OpeningBox = {
      id: `op_${Date.now()}_${idx}`,
      label: `Проём ${idx}`,
      quad: [
        { x: clamp01(0.45 + offset), y: clamp01(0.28 + offset) },
        { x: clamp01(0.68 + offset), y: clamp01(0.28 + offset) },
        { x: clamp01(0.68 + offset), y: clamp01(0.64 + offset) },
        { x: clamp01(0.45 + offset), y: clamp01(0.64 + offset) },
      ],
    };
    setOpenings((prev) => [...prev, newOpening]);
  };

  const handleApplyToCalculator = () => {
    if (!measurement) return;
    onApplyDimensions({
      targetTab,
      widthM: measurement.wall.widthM,
      heightM: measurement.wall.heightM,
      openingsAreaM2: measurement.totalOpeningsM2,
    });
    setJustApplied(true);
    setTimeout(() => setJustApplied(false), 2000);
  };

  const toPolyStr = (pts: readonly Point2D[]) =>
    pts.map((p) => `${(p.x * 1000).toFixed(1)},${((p.y * 1000 * (photo ? photo.height / photo.width : 0.667))).toFixed(1)}`).join(' ');

  const svgViewH = photo ? Math.round((1000 * photo.height) / photo.width) : 667;

  return (
    <section
      aria-label="Фото-рулетка (компьютерное зрение по эталонному маркеру)"
      className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4"
      data-testid="photo-cv-panel"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#C2410C]/10 text-[#C2410C] flex items-center justify-center shrink-0">
            <Scan className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Фото-рулетка стены (компьютерное зрение)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Сфотографируйте стену с одним эталонным маркером (лист А4, банковская карта, газоблок) — алгоритм исправит перспективу, найдёт маркер и подставит размеры стены и проёмов прямо в расчёт.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть фото-рулетку"
          className="self-start sm:self-center p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Controls row: upload, camera, demo, calibration mode & marker preset */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Photo source & CV actions */}
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors">
              <Upload className="w-3.5 h-3.5" />
              Загрузить фото
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  handleFileUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>

            <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors">
              <Camera className="w-3.5 h-3.5 text-[#C2410C]" />
              Камера
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  handleFileUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>

            <button
              type="button"
              onClick={handleLoadDemoPhoto}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#C2410C]/35 bg-[#C2410C]/5 hover:bg-[#C2410C]/10 text-[#C2410C] text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Демо-фото со стеной и А4
            </button>
          </div>

          {loadError && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {loadError}
            </div>
          )}

          {/* Calibration mode switch */}
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Режим калибровки масштаба
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setCalibrationMode('rectified_wall')}
                className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors leading-tight ${
                  calibrationMode === 'rectified_wall'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Стена + эталон (точнее)
              </button>
              <button
                type="button"
                onClick={() => setCalibrationMode('perspective')}
                className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors leading-tight ${
                  calibrationMode === 'perspective'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                По маркеру (4 угла)
              </button>
              <button
                type="button"
                onClick={() => setCalibrationMode('linear')}
                className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors leading-tight ${
                  calibrationMode === 'linear'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Прямой кадр (2 т.)
              </button>
            </div>
          </div>

          {calibrationMode !== 'linear' ? (
            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="cv-marker-preset" className="block text-xs font-medium text-slate-700">
                    Эталонный маркер в кадре
                  </label>
                  <button
                    type="button"
                    onClick={handleSwapMarkerOrientation}
                    className="text-[11px] font-semibold text-[#C2410C] hover:underline"
                  >
                    Поменять Ш ↔ В
                  </button>
                </div>
                <select
                  id="cv-marker-preset"
                  value={markerPresetId}
                  onChange={(e) => setMarkerPresetId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]/30 focus:border-[#C2410C]"
                >
                  {REFERENCE_MARKERS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {calibrationMode === 'rectified_wall'
                    ? 'Перетяните 4 синих угла строго на 4 угла прямоугольной стены, а 4 оранжевых — на углы эталона.'
                    : activePreset.hint}
                </p>
              </div>

              {markerPresetId === 'custom' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="cv-custom-w" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Ширина маркера (мм)
                    </label>
                    <input
                      id="cv-custom-w"
                      type="number"
                      min={10}
                      max={5000}
                      value={customWidthMm}
                      onChange={(e) => setCustomWidthMm(Number(e.target.value) || 10)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="cv-custom-h" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Высота маркера (мм)
                    </label>
                    <input
                      id="cv-custom-h"
                      type="number"
                      min={10}
                      max={5000}
                      value={customHeightMm}
                      onChange={(e) => setCustomHeightMm(Number(e.target.value) || 10)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <label htmlFor="cv-linear-mm" className="block text-xs font-medium text-slate-700 mb-1">
                Известная длина между точками A и B (мм)
              </label>
              <input
                id="cv-linear-mm"
                type="number"
                min={20}
                max={10000}
                step={10}
                value={linearKnownMm}
                onChange={(e) => setLinearKnownMm(Number(e.target.value) || 100)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono tabular-nums"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Поставьте точки A и B на рулетку, блок (600 мм) или высоту листа А4 (297 мм) при съёмке без наклона.
              </p>
            </div>
          )}

          {/* CV Marker Detection & Wall Tools */}
          {photo && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
              <div className="flex flex-wrap gap-2">
                {calibrationMode !== 'linear' && (
                  <>
                    <button
                      type="button"
                      onClick={() => runCvDetection(photo)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors"
                    >
                      <Scan className="w-3.5 h-3.5 text-[#C2410C]" />
                      Автопоиск маркера (CV)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setInteractionTool((prev) => (prev === 'pick_marker' ? 'edit' : 'pick_marker'))
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors ${
                        interactionTool === 'pick_marker'
                          ? 'bg-[#C2410C] text-white border-[#C2410C]'
                          : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      {interactionTool === 'pick_marker'
                        ? 'Кликните на маркер на фото...'
                        : 'Указать маркер кликом'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleAddOpening}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-emerald-300 hover:bg-emerald-50 text-xs font-semibold text-emerald-800 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Добавить проём
                </button>

                {openings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOpenings([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-slate-200 hover:bg-rose-50 text-xs text-slate-600 hover:text-rose-700 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Сбросить проёмы
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setWallQuad(DEFAULT_WALL_QUAD)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-xs text-slate-600 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Сбросить контур стены
                </button>
              </div>

              {cvStatus && (
                <div
                  className={`text-[11px] rounded-md px-2.5 py-1.5 flex items-start gap-2 ${
                    cvStatus.found
                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                      : 'bg-amber-50 text-amber-900 border border-amber-200'
                  }`}
                >
                  {cvStatus.found ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <span>{cvStatus.message}</span>
                </div>
              )}

              {qualityReport && (
                <div
                  className={`text-[11px] rounded-md px-2.5 py-1.5 flex items-start justify-between gap-2 ${
                    qualityReport.level === 'good'
                      ? 'bg-slate-100 text-slate-700'
                      : qualityReport.level === 'caution'
                        ? 'bg-amber-50 text-amber-900 border border-amber-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span className="font-mono font-semibold shrink-0">
                      {qualityReport.level === 'good'
                        ? 'OK'
                        : qualityReport.level === 'caution'
                          ? 'ПРОВЕРЬТЕ'
                          : 'ОШИБКА'}
                    </span>
                    <span>{qualityReport.message}</span>
                  </div>
                  {qualityReport.orientationSwapSuggested && (
                    <button
                      type="button"
                      onClick={handleSwapMarkerOrientation}
                      className="shrink-0 px-2 py-0.5 rounded bg-amber-900 text-white text-[10px] font-semibold hover:bg-amber-800"
                    >
                      Ш ↔ В
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Metric readouts & 1-click Apply */}
          <div className="border border-slate-200 rounded-lg p-3.5 space-y-3 bg-white">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Измеренные габариты
              </span>
              {photo && (
                <span className="text-[11px] font-mono text-slate-500">
                  {photo.width}×{photo.height} px
                </span>
              )}
            </div>

            {measurement ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">Длина стены</div>
                    <div
                      className="text-lg font-bold font-mono tabular-nums text-slate-900"
                      data-testid="cv-measured-width"
                    >
                      {measurement.wall.widthM.toFixed(2)} м
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">Высота стены</div>
                    <div
                      className="text-lg font-bold font-mono tabular-nums text-slate-900"
                      data-testid="cv-measured-height"
                    >
                      {measurement.wall.heightM.toFixed(2)} м
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">Проёмы ({openings.length})</div>
                    <div
                      className="text-base font-bold font-mono tabular-nums text-emerald-700"
                      data-testid="cv-measured-openings"
                    >
                      {measurement.totalOpeningsM2.toFixed(2)} м²
                    </div>
                  </div>
                  <div className="bg-[#1D4ED8]/5 border border-[#1D4ED8]/25 rounded-lg p-2.5">
                    <div className="text-[11px] text-[#1D4ED8] font-medium">Чистая площадь</div>
                    <div
                      className="text-base font-bold font-mono tabular-nums text-[#1D4ED8]"
                      data-testid="cv-measured-net-area"
                    >
                      {measurement.netAreaM2.toFixed(2)} м²
                    </div>
                  </div>
                </div>

                <div className="pt-1 flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Целевой калькулятор"
                    value={targetTab}
                    onChange={(e) => setTargetTab(e.target.value as PhotoTargetCalculator)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                  >
                    {TARGET_TAB_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>
                        В раздел: {t.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleApplyToCalculator}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    {justApplied ? <Check className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                    {justApplied ? 'Размеры применены!' : 'Применить в расчёт'}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Загрузите фото стены или нажмите «Демо-фото со стеной и А4», чтобы рассчитать точные размеры в метрах.
              </p>
            )}
          </div>
        </div>

        {/* Interactive photo viewport with draggable SVG overlays and 2.5x magnifier */}
        <div className="lg:col-span-7 space-y-2.5">
          {photo ? (
            <div className="space-y-2">
              <div
                ref={containerRef}
                className="relative w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-950 select-none"
              >
                <img
                  ref={photoImageRef}
                  src={photo.dataUrl}
                  alt="Фотография стены для калибровки размеров"
                  className="block w-full h-auto pointer-events-none select-none"
                  draggable={false}
                />

                <svg
                  viewBox={`0 0 1000 ${svgViewH}`}
                  onPointerDown={handleSvgPointerDown}
                  onPointerMove={handleSvgPointerMove}
                  onPointerUp={handleSvgPointerUp}
                  onPointerCancel={handleSvgPointerUp}
                  className={`absolute inset-0 w-full h-full touch-none ${
                    interactionTool === 'pick_marker' ? 'cursor-crosshair' : ''
                  }`}
                >
                  {/* 1. Wall Polygon (#1D4ED8) */}
                  <polygon
                    points={toPolyStr(wallQuad)}
                    fill="rgba(29, 78, 216, 0.10)"
                    stroke="#1D4ED8"
                    strokeWidth={3}
                  />

                  {/* Live wall width & height badges */}
                  {measurement && (
                    <>
                      {(() => {
                        const topMidX = ((wallQuad[0].x + wallQuad[1].x) / 2) * 1000;
                        const topMidY = ((wallQuad[0].y + wallQuad[1].y) / 2) * svgViewH - 12;
                        const leftMidX = ((wallQuad[0].x + wallQuad[3].x) / 2) * 1000 + 8;
                        const leftMidY = ((wallQuad[0].y + wallQuad[3].y) / 2) * svgViewH;
                        return (
                          <g className="pointer-events-none">
                            <rect
                              x={Math.max(4, Math.min(890, topMidX - 48))}
                              y={Math.max(4, topMidY - 14)}
                              width={96}
                              height={22}
                              rx={5}
                              fill="#0F172A"
                              fillOpacity={0.86}
                            />
                            <text
                              x={Math.max(52, Math.min(938, topMidX))}
                              y={Math.max(19, topMidY + 1)}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize="13"
                              fontFamily="JetBrains Mono, monospace"
                              fontWeight="700"
                            >
                              {measurement.wall.widthM.toFixed(2)} м
                            </text>

                            <rect
                              x={Math.max(4, Math.min(890, leftMidX))}
                              y={Math.max(4, leftMidY - 11)}
                              width={88}
                              height={22}
                              rx={5}
                              fill="#0F172A"
                              fillOpacity={0.86}
                            />
                            <text
                              x={Math.max(48, Math.min(934, leftMidX + 44))}
                              y={Math.max(19, leftMidY + 4)}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize="13"
                              fontFamily="JetBrains Mono, monospace"
                              fontWeight="700"
                            >
                              {measurement.wall.heightM.toFixed(2)} м
                            </text>
                          </g>
                        );
                      })()}
                    </>
                  )}

                  {/* 2. Openings Polygons (#047857) */}
                  {openings.map((op) => {
                    const cx = ((op.quad[0].x + op.quad[1].x + op.quad[2].x + op.quad[3].x) / 4) * 1000;
                    const cy = ((op.quad[0].y + op.quad[1].y + op.quad[2].y + op.quad[3].y) / 4) * svgViewH;
                    const opArea = measurement?.openingAreas.find((a) => a.id === op.id)?.areaM2;

                    return (
                      <g key={op.id}>
                        <polygon
                          points={toPolyStr(op.quad)}
                          fill="rgba(4, 120, 87, 0.16)"
                          stroke="#10B981"
                          strokeWidth={2.5}
                          strokeDasharray="8 5"
                        />
                        {opArea !== undefined && (
                          <g className="pointer-events-none">
                            <rect
                              x={cx - 46}
                              y={cy - 12}
                              width={92}
                              height={24}
                              rx={5}
                              fill="#064E3B"
                              fillOpacity={0.88}
                            />
                            <text
                              x={cx}
                              y={cy + 4}
                              textAnchor="middle"
                              fill="#ECFDF5"
                              fontSize="12"
                              fontFamily="JetBrains Mono, monospace"
                              fontWeight="700"
                            >
                              -{opArea.toFixed(2)} м²
                            </text>
                          </g>
                        )}
                        {op.quad.map((pt, idx) => (
                          <g key={`${op.id}_h_${idx}`}>
                            <circle
                              cx={pt.x * 1000}
                              cy={pt.y * svgViewH}
                              r={17}
                              fill="transparent"
                              className="cursor-grab active:cursor-grabbing"
                              onPointerDown={(e) =>
                                handleHandlePointerDown(e, { kind: 'opening', openingId: op.id, index: idx }, pt)
                              }
                            />
                            <circle
                              cx={pt.x * 1000}
                              cy={pt.y * svgViewH}
                              r={6.5}
                              fill="#10B981"
                              stroke="#FFFFFF"
                              strokeWidth={2}
                              className="pointer-events-none"
                            />
                          </g>
                        ))}
                      </g>
                    );
                  })}

                  {/* 3. Marker Quad OR Linear 2-point Segment (#C2410C) */}
                  {calibrationMode !== 'linear' ? (
                    <g>
                      <polygon
                        points={toPolyStr(markerQuad)}
                        fill="rgba(194, 65, 12, 0.18)"
                        stroke="#F97316"
                        strokeWidth={2.5}
                      />
                      {markerQuad.map((pt, idx) => (
                        <g key={`mk_${idx}`}>
                          <circle
                            cx={pt.x * 1000}
                            cy={pt.y * svgViewH}
                            r={18}
                            fill="transparent"
                            className="cursor-grab active:cursor-grabbing"
                            onPointerDown={(e) =>
                              handleHandlePointerDown(e, { kind: 'marker', index: idx }, pt)
                            }
                          />
                          <circle
                            cx={pt.x * 1000}
                            cy={pt.y * svgViewH}
                            r={7.5}
                            fill="#C2410C"
                            stroke="#FFFFFF"
                            strokeWidth={2}
                            className="pointer-events-none"
                          />
                        </g>
                      ))}
                    </g>
                  ) : (
                    <g>
                      <line
                        x1={linearPair[0].x * 1000}
                        y1={linearPair[0].y * svgViewH}
                        x2={linearPair[1].x * 1000}
                        y2={linearPair[1].y * svgViewH}
                        stroke="#F97316"
                        strokeWidth={3.5}
                      />
                      {linearPair.map((pt, idx) => (
                        <g key={`lin_${idx}`}>
                          <circle
                            cx={pt.x * 1000}
                            cy={pt.y * svgViewH}
                            r={18}
                            fill="transparent"
                            className="cursor-grab active:cursor-grabbing"
                            onPointerDown={(e) =>
                              handleHandlePointerDown(e, { kind: 'linear', index: idx as 0 | 1 }, pt)
                            }
                          />
                          <circle
                            cx={pt.x * 1000}
                            cy={pt.y * svgViewH}
                            r={8}
                            fill="#C2410C"
                            stroke="#FFFFFF"
                            strokeWidth={2}
                            className="pointer-events-none"
                          />
                        </g>
                      ))}
                    </g>
                  )}

                  {/* 4. Wall corner drag handles (#1D4ED8) rendered last so always grab-able */}
                  {wallQuad.map((pt, idx) => (
                    <g key={`wall_${idx}`}>
                      <circle
                        cx={pt.x * 1000}
                        cy={pt.y * svgViewH}
                        r={19}
                        fill="transparent"
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) =>
                          handleHandlePointerDown(e, { kind: 'wall', index: idx }, pt)
                        }
                      />
                      <circle
                        cx={pt.x * 1000}
                        cy={pt.y * svgViewH}
                        r={8}
                        fill="#1D4ED8"
                        stroke="#FFFFFF"
                        strokeWidth={2.5}
                        className="pointer-events-none"
                      />
                      <text
                        x={pt.x * 1000}
                        y={pt.y * svgViewH + 3.5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="700"
                        className="pointer-events-none select-none"
                      >
                        {idx + 1}
                      </text>
                    </g>
                  ))}
                </svg>

                {/* 3x Precision Zoom Loupe while dragging any vertex */}
                {activeLoupePt && (
                  <div
                    className={`pointer-events-none absolute top-3 ${
                      activeLoupePt.x < 0.4 ? 'right-3' : 'left-3'
                    } w-28 h-28 rounded-full border-2 border-white shadow-lg overflow-hidden bg-slate-900`}
                  >
                    <canvas ref={loupeCanvasRef} width={112} height={112} className="w-full h-full block" />
                  </div>
                )}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 px-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#C2410C] inline-block" />
                    Эталонный маркер
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8] inline-block" />
                    Контур стены
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                    Проёмы (окна/двери)
                  </span>
                </div>
                <span className="text-slate-500">
                  Потяните за любой угол — откроется 2.5× лупа точной наводки
                </span>
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[280px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#C2410C] shadow-xs">
                <Scan className="w-6 h-6" />
              </div>
              <div className="max-w-md space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Загрузите снимок стены с одним эталоном в плоскости кладки
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Приложите или приклейте скотчем лист А4 (210×297 мм) либо сфотографируйте стену с рулеткой/блоком. Алгоритм 2D-гомографии скорректирует искажение перспективы, даже если кадр сделан под углом сбоку.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  Выбрать фото
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      handleFileUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={handleLoadDemoPhoto}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C2410C]/40 bg-white hover:bg-[#C2410C]/5 text-[#C2410C] text-xs font-semibold transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Проверить на демо-стене
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
