export interface Point2D {
  x: number;
  y: number;
}

export interface MarkerPreset {
  id: string;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  hint: string;
}

export const REFERENCE_MARKERS: MarkerPreset[] = [
  {
    id: 'a4_portrait',
    label: 'Лист А4 вертикально (210 × 297 мм)',
    shortLabel: 'А4 (210×297)',
    widthMm: 210,
    heightMm: 297,
    hint: 'Самый точный вариант для стены: приклейте белый лист А4 малярным скотчем на плоскость стены.',
  },
  {
    id: 'a4_landscape',
    label: 'Лист А4 горизонтально (297 × 210 мм)',
    shortLabel: 'А4 гориз. (297×210)',
    widthMm: 297,
    heightMm: 210,
    hint: 'Обычный лист А4, закреплённый длинной стороной горизонтально.',
  },
  {
    id: 'a3_landscape',
    label: 'Лист А3 горизонтально (420 × 297 мм)',
    shortLabel: 'А3 (420×297)',
    widthMm: 420,
    heightMm: 297,
    hint: 'Крупный чертёжный лист — снижает погрешность на широких фасадах (от 6 м).',
  },
  {
    id: 'bank_card',
    label: 'Банковская карта / ID-1 (85.6 × 54 мм)',
    shortLabel: 'Карта (85.6×54)',
    widthMm: 85.6,
    heightMm: 54,
    hint: 'Удобно вблизи для санузла или фартука (съёмка с расстояния 1–2.5 м).',
  },
  {
    id: 'gasblock_600_250',
    label: 'Газоблок 600 × 250 мм (лицевая грань)',
    shortLabel: 'Блок (600×250)',
    widthMm: 600,
    heightMm: 250,
    hint: 'Можно использовать торец стандартного стенового блока прямо в кладке.',
  },
  {
    id: 'custom',
    label: 'Свой эталонный маркер (мм)',
    shortLabel: 'Свой размер',
    widthMm: 300,
    heightMm: 200,
    hint: 'Например, крышка коробки, уровень, лист фанеры или рулетка в кадре.',
  },
];

export type HomographyMatrix = [
  number, number, number,
  number, number, number,
  number, number, number
];

export interface QuadMeasurementResult {
  topM: number;
  bottomM: number;
  leftM: number;
  rightM: number;
  widthM: number;
  heightM: number;
  areaM2: number;
}

export interface HomographyQualityReport {
  valid: boolean;
  level: 'good' | 'caution' | 'poor';
  skewPercent: number;
  minMarkerEdgePx: number;
  message: string;
}

export interface DetectedMarkerResult {
  cornersNorm: [Point2D, Point2D, Point2D, Point2D];
  confidence: number;
  method: 'seed' | 'auto_bright' | 'auto_contrast';
}

export function normToPx(pt: Point2D, imageWidth: number, imageHeight: number): Point2D {
  return {
    x: pt.x * imageWidth,
    y: pt.y * imageHeight,
  };
}

export function pxToNorm(pt: Point2D, imageWidth: number, imageHeight: number): Point2D {
  return {
    x: Math.max(0, Math.min(1, pt.x / Math.max(1, imageWidth))),
    y: Math.max(0, Math.min(1, pt.y / Math.max(1, imageHeight))),
  };
}

function cross2D(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

export function isConvexQuad(quad: readonly Point2D[]): boolean {
  if (quad.length !== 4) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const o = quad[i];
    const a = quad[(i + 1) % 4];
    const b = quad[(i + 2) % 4];
    const c = cross2D(o, a, b);
    if (Math.abs(c) < 1e-6) return false;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return true;
}

export function orderQuadClockwise(points: readonly Point2D[]): [Point2D, Point2D, Point2D, Point2D] {
  if (points.length !== 4) {
    throw new Error('Quad must contain exactly 4 points.');
  }
  const cx = (points[0].x + points[1].x + points[2].x + points[3].x) / 4;
  const cy = (points[0].y + points[1].y + points[2].y + points[3].y) / 4;

  // Sort clockwise in image coordinates (y-down): atan2(y - cy, x - cx) ascending
  const sorted = [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
  );

  // Rotate so top-left (smallest x + y) is index 0
  let tlIdx = 0;
  let bestSum = Infinity;
  for (let i = 0; i < 4; i++) {
    const sum = sorted[i].x + sorted[i].y;
    if (sum < bestSum) {
      bestSum = sum;
      tlIdx = i;
    }
  }

  return [
    sorted[tlIdx],
    sorted[(tlIdx + 1) % 4],
    sorted[(tlIdx + 2) % 4],
    sorted[(tlIdx + 3) % 4],
  ];
}

function solveLinearSystem8x8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }

    if (maxVal < 1e-10) {
      return null;
    }

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let c = col; c <= n; c++) {
      M[col][c] /= pivot;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes planar 3x3 homography H mapping 4 source image points (pixels)
 * to metric world points on the wall plane (meters).
 */
export function solveHomography(
  srcQuadPx: readonly Point2D[],
  dstQuadMeters: readonly Point2D[]
): HomographyMatrix | null {
  if (srcQuadPx.length !== 4 || dstQuadMeters.length !== 4) return null;
  if (!isConvexQuad(srcQuadPx)) return null;

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x, y } = srcQuadPx[i];
    const { x: X, y: Y } = dstQuadMeters[i];

    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
    b.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
    b.push(Y);
  }

  const sol = solveLinearSystem8x8(A, b);
  if (!sol) return null;

  const H: HomographyMatrix = [
    sol[0], sol[1], sol[2],
    sol[3], sol[4], sol[5],
    sol[6], sol[7], 1,
  ];

  // Validate denominator & reprojection error on all 4 corners
  for (let i = 0; i < 4; i++) {
    const p = srcQuadPx[i];
    const denom = H[6] * p.x + H[7] * p.y + H[8];
    if (!Number.isFinite(denom) || Math.abs(denom) < 1e-4) return null;
    const mapped = applyHomography(H, p);
    if (!mapped) return null;
    const err = Math.hypot(mapped.x - dstQuadMeters[i].x, mapped.y - dstQuadMeters[i].y);
    if (!Number.isFinite(err) || err > 0.02) return null;
  }

  return H;
}

export function buildMarkerHomography(
  markerQuadNorm: readonly Point2D[],
  markerWidthMm: number,
  markerHeightMm: number,
  imageWidth: number,
  imageHeight: number
): HomographyMatrix | null {
  if (markerWidthMm <= 0 || markerHeightMm <= 0 || imageWidth <= 0 || imageHeight <= 0) {
    return null;
  }
  const wM = markerWidthMm / 1000;
  const hM = markerHeightMm / 1000;
  const srcPx = markerQuadNorm.map((pt) => normToPx(pt, imageWidth, imageHeight));
  const dstM: Point2D[] = [
    { x: 0, y: 0 },
    { x: wM, y: 0 },
    { x: wM, y: hM },
    { x: 0, y: hM },
  ];
  return solveHomography(srcPx, dstM);
}

export function applyHomography(H: HomographyMatrix, pt: Point2D): Point2D | null {
  const w = H[6] * pt.x + H[7] * pt.y + H[8];
  if (!Number.isFinite(w) || Math.abs(w) < 1e-5) return null;
  const x = (H[0] * pt.x + H[1] * pt.y + H[2]) / w;
  const y = (H[3] * pt.x + H[4] * pt.y + H[5]) / w;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

export function measureSegmentMeters(
  H: HomographyMatrix,
  p1Norm: Point2D,
  p2Norm: Point2D,
  imageWidth: number,
  imageHeight: number
): number | null {
  const m1 = applyHomography(H, normToPx(p1Norm, imageWidth, imageHeight));
  const m2 = applyHomography(H, normToPx(p2Norm, imageWidth, imageHeight));
  if (!m1 || !m2) return null;
  const d = Math.hypot(m2.x - m1.x, m2.y - m1.y);
  return Number.isFinite(d) ? d : null;
}

export function measurePolygonAreaM2(metricPts: readonly Point2D[]): number {
  if (metricPts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < metricPts.length; i++) {
    const a = metricPts[i];
    const b = metricPts[(i + 1) % metricPts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function measureQuadMetrics(
  H: HomographyMatrix,
  quadNorm: readonly Point2D[],
  imageWidth: number,
  imageHeight: number
): QuadMeasurementResult | null {
  if (quadNorm.length !== 4) return null;
  const metricPts: Point2D[] = [];
  for (const pt of quadNorm) {
    const mapped = applyHomography(H, normToPx(pt, imageWidth, imageHeight));
    if (!mapped) return null;
    metricPts.push(mapped);
  }

  const dist = (a: Point2D, b: Point2D) => Math.hypot(b.x - a.x, b.y - a.y);
  const topM = dist(metricPts[0], metricPts[1]);
  const rightM = dist(metricPts[1], metricPts[2]);
  const bottomM = dist(metricPts[2], metricPts[3]);
  const leftM = dist(metricPts[3], metricPts[0]);

  const widthM = (topM + bottomM) / 2;
  const heightM = (leftM + rightM) / 2;
  const areaM2 = measurePolygonAreaM2(metricPts);

  if (![topM, bottomM, leftM, rightM, widthM, heightM, areaM2].every(Number.isFinite)) {
    return null;
  }

  return {
    topM: round2(topM),
    bottomM: round2(bottomM),
    leftM: round2(leftM),
    rightM: round2(rightM),
    widthM: round2(widthM),
    heightM: round2(heightM),
    areaM2: round2(areaM2),
  };
}

export function calibrateLinearScale(
  p1Norm: Point2D,
  p2Norm: Point2D,
  knownLengthMm: number,
  imageWidth: number,
  imageHeight: number
): number | null {
  if (knownLengthMm <= 0 || imageWidth <= 0 || imageHeight <= 0) return null;
  const p1 = normToPx(p1Norm, imageWidth, imageHeight);
  const p2 = normToPx(p2Norm, imageWidth, imageHeight);
  const pxLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (pxLen < 4) return null;
  return knownLengthMm / 1000 / pxLen;
}

export function measureQuadLinear(
  metersPerPx: number,
  quadNorm: readonly Point2D[],
  imageWidth: number,
  imageHeight: number
): QuadMeasurementResult | null {
  if (!Number.isFinite(metersPerPx) || metersPerPx <= 0 || quadNorm.length !== 4) {
    return null;
  }
  const metricPts = quadNorm.map((pt) => {
    const px = normToPx(pt, imageWidth, imageHeight);
    return { x: px.x * metersPerPx, y: px.y * metersPerPx };
  });
  const dist = (a: Point2D, b: Point2D) => Math.hypot(b.x - a.x, b.y - a.y);
  const topM = dist(metricPts[0], metricPts[1]);
  const rightM = dist(metricPts[1], metricPts[2]);
  const bottomM = dist(metricPts[2], metricPts[3]);
  const leftM = dist(metricPts[3], metricPts[0]);
  return {
    topM: round2(topM),
    bottomM: round2(bottomM),
    leftM: round2(leftM),
    rightM: round2(rightM),
    widthM: round2((topM + bottomM) / 2),
    heightM: round2((leftM + rightM) / 2),
    areaM2: round2(measurePolygonAreaM2(metricPts)),
  };
}

export function assessHomographyQuality(
  markerQuadNorm: readonly Point2D[],
  markerWidthMm: number,
  markerHeightMm: number,
  imageWidth: number,
  imageHeight: number
): HomographyQualityReport {
  if (markerQuadNorm.length !== 4) {
    return {
      valid: false,
      level: 'poor',
      skewPercent: 100,
      minMarkerEdgePx: 0,
      message: 'Необходимо задать ровно 4 угла маркера.',
    };
  }
  const px = markerQuadNorm.map((p) => normToPx(p, imageWidth, imageHeight));
  if (!isConvexQuad(px)) {
    return {
      valid: false,
      level: 'poor',
      skewPercent: 100,
      minMarkerEdgePx: 0,
      message: 'Углы маркера перекручены — расставьте их по контуру по часовой стрелке.',
    };
  }

  const H = buildMarkerHomography(markerQuadNorm, markerWidthMm, markerHeightMm, imageWidth, imageHeight);
  if (!H) {
    return {
      valid: false,
      level: 'poor',
      skewPercent: 100,
      minMarkerEdgePx: 0,
      message: 'Не удалось построить проекцию — проверьте разметку углов эталона.',
    };
  }

  const eTop = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y);
  const eRight = Math.hypot(px[2].x - px[1].x, px[2].y - px[1].y);
  const eBottom = Math.hypot(px[3].x - px[2].x, px[3].y - px[2].y);
  const eLeft = Math.hypot(px[0].x - px[3].x, px[0].y - px[3].y);
  const minEdge = Math.min(eTop, eRight, eBottom, eLeft);

  // Opposite-edge length divergence measures perspective tilt/skew
  const horizSkew = Math.abs(eTop - eBottom) / Math.max(1, Math.max(eTop, eBottom));
  const vertSkew = Math.abs(eLeft - eRight) / Math.max(1, Math.max(eLeft, eRight));
  const skewPercent = Math.round(Math.max(horizSkew, vertSkew) * 100);

  if (minEdge < 18) {
    return {
      valid: true,
      level: 'poor',
      skewPercent,
      minMarkerEdgePx: Math.round(minEdge),
      message: `Маркер слишком мелкий в кадре (${Math.round(minEdge)} px) — точность снижена, подойдите ближе или выберите А3.`,
    };
  }

  if (skewPercent >= 26) {
    return {
      valid: true,
      level: 'caution',
      skewPercent,
      minMarkerEdgePx: Math.round(minEdge),
      message: `Сильный перспективный наклон (~${skewPercent}%): перепроверьте 4 угла маркера с лупой для высокой точности.`,
    };
  }

  return {
    valid: true,
    level: 'good',
    skewPercent,
    minMarkerEdgePx: Math.round(minEdge),
    message: `Калибровка точная (размер маркера от ${Math.round(minEdge)} px, перспективный сдвиг ${skewPercent}%).`,
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

// ============================================================================
// Pure-TypeScript Computer Vision Marker Quad Detector
// ============================================================================

function computeConvexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points;
  const sorted = [...points].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const lower: Point2D[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross2D(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross2D(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Reduces a convex polygon down to 4 dominant corners by iteratively removing
 * the vertex with the smallest triangle area contribution.
 */
function simplifyHullToQuad(hull: Point2D[]): [Point2D, Point2D, Point2D, Point2D] | null {
  if (hull.length < 4) return null;
  const pts = [...hull];

  while (pts.length > 4) {
    let minArea = Infinity;
    let removeIdx = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const triArea = Math.abs(cross2D(prev, curr, next)) * 0.5;
      if (triArea < minArea) {
        minArea = triArea;
        removeIdx = i;
      }
    }
    pts.splice(removeIdx, 1);
  }

  return orderQuadClockwise(pts);
}

function polygonArea(pts: readonly Point2D[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

function computeOtsuThreshold(luma: Uint8Array): number {
  const hist = new Int32Array(256);
  for (let i = 0; i < luma.length; i++) {
    hist[luma[i]]++;
  }
  const total = luma.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 150;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  return threshold;
}

function extractQuadFromMask(
  mask: Uint8Array,
  sw: number,
  sh: number,
  seedPt?: Point2D,
  targetAspect?: number
): { quad: [Point2D, Point2D, Point2D, Point2D]; confidence: number } | null {
  const totalPixels = sw * sh;
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  const minArea = Math.max(36, Math.floor(totalPixels * 0.0025));
  const maxArea = Math.floor(totalPixels * 0.32);

  let bestScore = -1;
  let bestQuad: [Point2D, Point2D, Point2D, Point2D] | null = null;

  const tryComponent = (
    startIdx: number
  ): { quad: [Point2D, Point2D, Point2D, Point2D]; score: number } | null => {
    let qHead = 0;
    let qTail = 0;
    queue[qTail++] = startIdx;
    visited[startIdx] = 1;

    const componentIndices: number[] = [];
    let minX = sw;
    let maxX = 0;
    let minY = sh;
    let maxY = 0;

    while (qHead < qTail) {
      const idx = queue[qHead++];
      componentIndices.push(idx);
      const x = idx % sw;
      const y = (idx - x) / sw;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x > 0 && mask[idx - 1] && !visited[idx - 1]) {
        visited[idx - 1] = 1;
        queue[qTail++] = idx - 1;
      }
      if (x + 1 < sw && mask[idx + 1] && !visited[idx + 1]) {
        visited[idx + 1] = 1;
        queue[qTail++] = idx + 1;
      }
      if (y > 0 && mask[idx - sw] && !visited[idx - sw]) {
        visited[idx - sw] = 1;
        queue[qTail++] = idx - sw;
      }
      if (y + 1 < sh && mask[idx + sw] && !visited[idx + sw]) {
        visited[idx + sw] = 1;
        queue[qTail++] = idx + sw;
      }
    }

    const area = componentIndices.length;
    if (area < minArea || area > maxArea) return null;

    const bboxW = maxX - minX + 1;
    const bboxH = maxY - minY + 1;
    if (bboxW < 6 || bboxH < 6) return null;

    // Boundary points only -> speed up convex hull dramatically
    const boundaryPts: Point2D[] = [];
    for (let i = 0; i < area; i++) {
      const idx = componentIndices[i];
      const x = idx % sw;
      const y = (idx - x) / sw;
      const isBoundary =
        x === 0 ||
        x === sw - 1 ||
        y === 0 ||
        y === sh - 1 ||
        !mask[idx - 1] ||
        !mask[idx + 1] ||
        !mask[idx - sw] ||
        !mask[idx + sw];
      if (isBoundary) {
        boundaryPts.push({ x, y });
      }
    }

    if (boundaryPts.length < 8) return null;
    const hull = computeConvexHull(boundaryPts);
    const quad = simplifyHullToQuad(hull);
    if (!quad || !isConvexQuad(quad)) return null;

    const qArea = polygonArea(quad);
    if (qArea < minArea) return null;

    // Rectangularity: how tightly the blob fills its fitted 4-corner quad
    const fillRatio = area / qArea;
    if (fillRatio < 0.72 || fillRatio > 1.15) return null;

    // Penalize blobs touching the outer edges of the photo (likely sky/ceiling/background)
    const touchesBorder = minX <= 1 || minY <= 1 || maxX >= sw - 2 || maxY >= sh - 2;
    const borderPenalty = touchesBorder ? 0.55 : 1.0;

    let aspectBonus = 1.0;
    if (targetAspect && targetAspect > 0) {
      const top = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y);
      const side = Math.hypot(quad[3].x - quad[0].x, quad[3].y - quad[0].y);
      const ratio = top / Math.max(1, side);
      const ratioErr = Math.abs(Math.log(Math.max(0.1, ratio) / targetAspect));
      aspectBonus = Math.max(0.45, 1.15 - ratioErr * 0.5);
    }

    let seedBonus = 1.0;
    if (seedPt) {
      const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4;
      const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4;
      const d = Math.hypot(cx - seedPt.x, cy - seedPt.y) / Math.hypot(sw, sh);
      seedBonus = Math.max(0.1, 1.5 - d * 4);
    }

    const areaScore = Math.min(1.0, area / (totalPixels * 0.008));
    const rectScore = Math.max(0, 1 - Math.abs(1 - fillRatio) * 2.0);
    const score = rectScore * (0.72 + 0.28 * areaScore) * borderPenalty * aspectBonus * seedBonus;

    return { quad, score };
  };

  if (seedPt) {
    const sx = Math.max(0, Math.min(sw - 1, Math.round(seedPt.x)));
    const sy = Math.max(0, Math.min(sh - 1, Math.round(seedPt.y)));
    // Search immediate neighborhood around seed tap
    for (let rad = 0; rad <= 6; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const nx = sx + dx;
          const ny = sy + dy;
          if (nx < 0 || nx >= sw || ny < 0 || ny >= sh) continue;
          const idx = ny * sw + nx;
          if (mask[idx] && !visited[idx]) {
            const candidate = tryComponent(idx);
            if (candidate && candidate.score > bestScore) {
              bestScore = candidate.score;
              bestQuad = candidate.quad;
            }
          }
        }
      }
      if (bestQuad) break;
    }
  } else {
    for (let i = 0; i < totalPixels; i++) {
      if (mask[i] && !visited[i]) {
        const candidate = tryComponent(i);
        if (candidate && candidate.score > bestScore) {
          bestScore = candidate.score;
          bestQuad = candidate.quad;
        }
      }
    }
  }

  if (!bestQuad) return null;

  const normQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: (bestQuad[0].x + 0.5) / sw, y: (bestQuad[0].y + 0.5) / sh },
    { x: (bestQuad[1].x + 0.5) / sw, y: (bestQuad[1].y + 0.5) / sh },
    { x: (bestQuad[2].x + 0.5) / sw, y: (bestQuad[2].y + 0.5) / sh },
    { x: (bestQuad[3].x + 0.5) / sw, y: (bestQuad[3].y + 0.5) / sh },
  ];

  return {
    quad: normQuad,
    confidence: Math.max(0.25, Math.min(0.99, round2(bestScore))),
  };
}

function sampleLumaBilinear(
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number
): number {
  // Pixel (px, py) has center at (px + 0.5, py + 0.5) in image coordinates
  const cx = Math.max(0, Math.min(w - 1.001, x - 0.5));
  const cy = Math.max(0, Math.min(h - 1.001, y - 0.5));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;

  const lumAt = (px: number, py: number) => {
    const idx = (py * w + px) * 4;
    return 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
  };

  const l00 = lumAt(x0, y0);
  const l10 = lumAt(x0 + 1, y0);
  const l01 = lumAt(x0, y0 + 1);
  const l11 = lumAt(x0 + 1, y0 + 1);

  return (l00 * (1 - fx) + l10 * fx) * (1 - fy) + (l01 * (1 - fx) + l11 * fx) * fy;
}

interface Line2D {
  // Normalized line ax + by + c = 0
  a: number;
  b: number;
  c: number;
}

function fitLineTLS(points: Point2D[]): Line2D | null {
  if (points.length < 2) return null;
  let mx = 0;
  let my = 0;
  for (const p of points) {
    mx += p.x;
    my += p.y;
  }
  mx /= points.length;
  my /= points.length;

  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    const dx = p.x - mx;
    const dy = p.y - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  // Normal direction corresponds to smallest eigenvalue of covariance matrix
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const nx = -Math.sin(theta);
  const ny = Math.cos(theta);
  return {
    a: nx,
    b: ny,
    c: -(nx * mx + ny * my),
  };
}

function intersectLines(l1: Line2D, l2: Line2D): Point2D | null {
  const det = l1.a * l2.b - l2.a * l1.b;
  if (Math.abs(det) < 1e-6) return null;
  return {
    x: (l1.b * l2.c - l2.b * l1.c) / det,
    y: (l2.a * l1.c - l1.a * l2.c) / det,
  };
}

/**
 * Snaps each edge of a coarsely detected marker quad onto the true full-resolution
 * contrast boundary (sub-pixel gradient-weighted centroid + line intersection), eliminating
 * downsampling quantization and thresholding erosion.
 */
function refineQuadSubpixel(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  coarseQuadNorm: [Point2D, Point2D, Point2D, Point2D]
): [Point2D, Point2D, Point2D, Point2D] {
  const coarsePx = coarseQuadNorm.map((p) => ({ x: p.x * width, y: p.y * height }));
  const centerX = (coarsePx[0].x + coarsePx[1].x + coarsePx[2].x + coarsePx[3].x) / 4;
  const centerY = (coarsePx[0].y + coarsePx[1].y + coarsePx[2].y + coarsePx[3].y) / 4;
  const centerLuma = sampleLumaBilinear(rgba, width, height, centerX, centerY);

  const lines: Array<Line2D | null> = [];
  for (let edgeIdx = 0; edgeIdx < 4; edgeIdx++) {
    const pA = coarsePx[edgeIdx];
    const pB = coarsePx[(edgeIdx + 1) % 4];
    const dx = pB.x - pA.x;
    const dy = pB.y - pA.y;
    const len = Math.hypot(dx, dy);
    if (len < 10) {
      lines.push(null);
      continue;
    }

    // Outward normal for clockwise quad in image y-down coords
    const nx = dy / len;
    const ny = -dx / len;

    // Sample outside vs inside reference polarity once around edge midpoint
    const midX = (pA.x + pB.x) / 2;
    const midY = (pA.y + pB.y) / 2;
    const outsideLuma = sampleLumaBilinear(rgba, width, height, midX + nx * 6, midY + ny * 6);
    const polarity = centerLuma >= outsideLuma ? 1 : -1;

    const edgeSamples: Point2D[] = [];
    const sampleCount = 19;
    for (let k = 0; k < sampleCount; k++) {
      const t = 0.14 + (0.72 * k) / (sampleCount - 1);
      const bx = pA.x + dx * t;
      const by = pA.y + dy * t;

      const sVals: number[] = [];
      const grads: number[] = [];
      let maxGrad = 0;
      let peakS = 0;

      for (let s = -4; s <= 7; s += 0.25) {
        const lIn = sampleLumaBilinear(rgba, width, height, bx + nx * (s - 0.75), by + ny * (s - 0.75));
        const lOut = sampleLumaBilinear(rgba, width, height, bx + nx * (s + 0.75), by + ny * (s + 0.75));
        const grad = (lIn - lOut) * polarity;
        sVals.push(s);
        grads.push(grad);
        if (grad > maxGrad) {
          maxGrad = grad;
          peakS = s;
        }
      }

      if (maxGrad > 10) {
        // Compute gradient-weighted centroid in [-1.5, +1.5] window around peakS
        let wSum = 0;
        let swSum = 0;
        const floorGrad = maxGrad * 0.45;
        for (let i = 0; i < sVals.length; i++) {
          if (Math.abs(sVals[i] - peakS) <= 1.75 && grads[i] > floorGrad) {
            const w = grads[i] - floorGrad;
            wSum += w;
            swSum += sVals[i] * w;
          }
        }
        const subS = wSum > 0 ? swSum / wSum : peakS;
        edgeSamples.push({ x: bx + nx * subS, y: by + ny * subS });
      }
    }

    lines.push(edgeSamples.length >= 4 ? fitLineTLS(edgeSamples) : null);
  }

  const refinedPx: Point2D[] = [];
  for (let i = 0; i < 4; i++) {
    const prevLine = lines[(i + 3) % 4];
    const nextLine = lines[i];
    const corner = prevLine && nextLine ? intersectLines(prevLine, nextLine) : null;
    if (corner && Math.hypot(corner.x - coarsePx[i].x, corner.y - coarsePx[i].y) <= 14) {
      refinedPx.push(corner);
    } else {
      refinedPx.push(coarsePx[i]);
    }
  }

  if (!isConvexQuad(refinedPx)) {
    return coarseQuadNorm;
  }

  return [
    pxToNorm(refinedPx[0], width, height),
    pxToNorm(refinedPx[1], width, height),
    pxToNorm(refinedPx[2], width, height),
    pxToNorm(refinedPx[3], width, height),
  ];
}

/**
 * Pure-TypeScript Computer Vision reference marker detector.
 * Operates directly on an RGBA pixel buffer (from HTMLCanvasElement or headless tests):
 * 1) Downsamples luminance to <= 480px for sub-15ms mobile/desktop execution.
 * 2) When seedNorm is supplied (user clicked on marker), runs local color/luma region growing.
 * 3) Otherwise uses Otsu + wide integral-image adaptive contrast segmentation,
 *    extracts convex hulls of candidate blobs, simplifies hulls via minimal-area-loss
 *    to 4 trapezoid corners, and refines edges at full resolution via sub-pixel gradient snapping.
 */
export function detectReferenceMarkerQuad(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  options?: {
    seedNorm?: Point2D;
    markerAspect?: number;
  }
): DetectedMarkerResult | null {
  if (width < 24 || height < 24 || rgba.length < width * height * 4) return null;

  const scale = Math.min(1, 480 / Math.max(width, height));
  const sw = Math.max(24, Math.round(width * scale));
  const sh = Math.max(24, Math.round(height * scale));

  const luma = new Uint8Array(sw * sh);
  const rBuf = new Uint8Array(sw * sh);
  const gBuf = new Uint8Array(sw * sh);
  const bBuf = new Uint8Array(sw * sh);

  for (let y = 0; y < sh; y++) {
    const srcY = Math.min(height - 1, Math.floor((y + 0.5) * (height / sh)));
    for (let x = 0; x < sw; x++) {
      const srcX = Math.min(width - 1, Math.floor((x + 0.5) * (width / sw)));
      const p = (srcY * width + srcX) * 4;
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      const idx = y * sw + x;
      rBuf[idx] = r;
      gBuf[idx] = g;
      bBuf[idx] = b;
      luma[idx] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    }
  }

  // Pass 1: Seed-guided region growing when user taps on the marker
  if (options?.seedNorm) {
    const sx = Math.max(1, Math.min(sw - 2, Math.round(options.seedNorm.x * sw)));
    const sy = Math.max(1, Math.min(sh - 2, Math.round(options.seedNorm.y * sh)));

    // Average 3x3 patch around seed
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const idx = (sy + dy) * sw + (sx + dx);
        sr += rBuf[idx];
        sg += gBuf[idx];
        sb += bBuf[idx];
      }
    }
    sr /= 9;
    sg /= 9;
    sb /= 9;

    const seedMask = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) {
      const colorDist = Math.abs(rBuf[i] - sr) + Math.abs(gBuf[i] - sg) + Math.abs(bBuf[i] - sb);
      if (colorDist <= 68) {
        seedMask[i] = 1;
      }
    }

    const res = extractQuadFromMask(seedMask, sw, sh, { x: sx, y: sy }, options.markerAspect);
    if (res) {
      return {
        cornersNorm: refineQuadSubpixel(rgba, width, height, res.quad),
        confidence: res.confidence,
        method: 'seed',
      };
    }
  }

  // Pass 2: Integral image wide-window adaptive brightness + Otsu threshold for white/bright paper sheets
  const integral = new Float64Array((sw + 1) * (sh + 1));
  const stride = sw + 1;
  for (let y = 0; y < sh; y++) {
    let rowSum = 0;
    for (let x = 0; x < sw; x++) {
      rowSum += luma[y * sw + x];
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }

  const rad = Math.max(18, Math.round(Math.min(sw, sh) * 0.2));
  const otsuT = computeOtsuThreshold(luma);
  const brightMask = new Uint8Array(sw * sh);
  const contrastMask = new Uint8Array(sw * sh);

  for (let y = 0; y < sh; y++) {
    const y0 = Math.max(0, y - rad);
    const y1 = Math.min(sh - 1, y + rad);
    for (let x = 0; x < sw; x++) {
      const x0 = Math.max(0, x - rad);
      const x1 = Math.min(sw - 1, x + rad);
      const boxArea = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)] -
        integral[y0 * stride + (x1 + 1)] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];
      const localMean = sum / boxArea;
      const idx = y * sw + x;
      const val = luma[idx];

      // Neutral-bright surface (low chroma saturation bias helps reject colored walls)
      const maxC = Math.max(rBuf[idx], gBuf[idx], bBuf[idx]);
      const minC = Math.min(rBuf[idx], gBuf[idx], bBuf[idx]);
      const chroma = maxC - minC;

      if (val >= Math.max(135, otsuT) && val - localMean >= 18 && chroma <= 58) {
        brightMask[idx] = 1;
      }
      if (Math.abs(val - localMean) >= 24) {
        contrastMask[idx] = 1;
      }
    }
  }

  const brightCandidate = extractQuadFromMask(brightMask, sw, sh, undefined, options?.markerAspect);
  if (brightCandidate && brightCandidate.confidence >= 0.45) {
    return {
      cornersNorm: refineQuadSubpixel(rgba, width, height, brightCandidate.quad),
      confidence: brightCandidate.confidence,
      method: 'auto_bright',
    };
  }

  const contrastCandidate = extractQuadFromMask(contrastMask, sw, sh, undefined, options?.markerAspect);
  if (brightCandidate && (!contrastCandidate || brightCandidate.confidence >= contrastCandidate.confidence)) {
    return {
      cornersNorm: refineQuadSubpixel(rgba, width, height, brightCandidate.quad),
      confidence: brightCandidate.confidence,
      method: 'auto_bright',
    };
  }
  if (contrastCandidate) {
    return {
      cornersNorm: refineQuadSubpixel(rgba, width, height, contrastCandidate.quad),
      confidence: contrastCandidate.confidence,
      method: 'auto_contrast',
    };
  }

  return null;
}
