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
    hint: 'Самый точный вариант для стены: приклейте белый лист А4 малярным скотчем вертикально на плоскость стены.',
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
    hint: 'Например, лист фанеры, правило, крышка коробки или уровень в плоскости стены.',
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

export interface RectifiedWallResult {
  wall: QuadMeasurementResult;
  homography: HomographyMatrix;
  orientationSwapSuggested: boolean;
  markerShearPercent: number;
  minMarkerEdgePx: number;
  wallSkewPercent: number;
}

export interface HomographyQualityReport {
  valid: boolean;
  level: 'good' | 'caution' | 'poor';
  skewPercent: number;
  minMarkerEdgePx: number;
  orientationSwapSuggested?: boolean;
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
    if (Math.abs(c) < 1e-8) return false;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return true;
}

/**
 * Orders 4 quad vertices clockwise starting from top-left [TL, TR, BR, BL].
 * Uses normalized centroid radial direction closest to (-1, -1) instead of raw x + y,
 * so skewed or elongated markers do not accidentally rotate by 90 degrees.
 */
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

  // Pick top-left as the corner pointing most closely toward (-1, -1) from centroid
  let tlIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < 4; i++) {
    const dx = sorted[i].x - cx;
    const dy = sorted[i].y - cy;
    const len = Math.max(1e-6, Math.hypot(dx, dy));
    const score = (-dx - dy) / len;
    if (score > bestScore) {
      bestScore = score;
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

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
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

    if (maxVal < 1e-11) {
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

function computeHartleyTransform(pts: readonly Point2D[]): {
  sx: number;
  tx: number;
  sy: number;
  ty: number;
  normPts: Point2D[];
} {
  let mx = 0;
  let my = 0;
  for (const p of pts) {
    mx += p.x;
    my += p.y;
  }
  mx /= pts.length;
  my /= pts.length;

  let meanDist = 0;
  for (const p of pts) {
    meanDist += Math.hypot(p.x - mx, p.y - my);
  }
  meanDist /= pts.length;
  const scale = meanDist > 1e-9 ? Math.SQRT2 / meanDist : 1;

  const tx = -scale * mx;
  const ty = -scale * my;
  return {
    sx: scale,
    tx,
    sy: scale,
    ty,
    normPts: pts.map((p) => ({
      x: scale * p.x + tx,
      y: scale * p.y + ty,
    })),
  };
}

function multiply3x3(A: HomographyMatrix, B: HomographyMatrix): HomographyMatrix {
  return [
    A[0] * B[0] + A[1] * B[3] + A[2] * B[6],
    A[0] * B[1] + A[1] * B[4] + A[2] * B[7],
    A[0] * B[2] + A[1] * B[5] + A[2] * B[8],

    A[3] * B[0] + A[4] * B[3] + A[5] * B[6],
    A[3] * B[1] + A[4] * B[4] + A[5] * B[7],
    A[3] * B[2] + A[4] * B[5] + A[5] * B[8],

    A[6] * B[0] + A[7] * B[3] + A[8] * B[6],
    A[6] * B[1] + A[7] * B[4] + A[8] * B[7],
    A[6] * B[2] + A[7] * B[5] + A[8] * B[8],
  ];
}

/**
 * Computes planar 3x3 homography H mapping 4 source image points (pixels)
 * to metric world points on the wall plane (meters) using Hartley normalization
 * for numerical stability across small markers and high-resolution images.
 */
export function solveHomography(
  srcQuadPx: readonly Point2D[],
  dstQuadMeters: readonly Point2D[]
): HomographyMatrix | null {
  if (srcQuadPx.length !== 4 || dstQuadMeters.length !== 4) return null;
  if (!isConvexQuad(srcQuadPx) || !isConvexQuad(dstQuadMeters)) return null;

  const tSrc = computeHartleyTransform(srcQuadPx);
  const tDst = computeHartleyTransform(dstQuadMeters);

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x, y } = tSrc.normPts[i];
    const { x: X, y: Y } = tDst.normPts[i];

    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
    b.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
    b.push(Y);
  }

  const sol = solveLinearSystem(A, b);
  if (!sol) return null;

  const Hn: HomographyMatrix = [
    sol[0], sol[1], sol[2],
    sol[3], sol[4], sol[5],
    sol[6], sol[7], 1,
  ];

  const Tsrc: HomographyMatrix = [
    tSrc.sx, 0, tSrc.tx,
    0, tSrc.sy, tSrc.ty,
    0, 0, 1,
  ];
  const invSd = 1 / tDst.sx;
  const TdstInv: HomographyMatrix = [
    invSd, 0, -tDst.tx * invSd,
    0, invSd, -tDst.ty * invSd,
    0, 0, 1,
  ];

  let H = multiply3x3(TdstInv, multiply3x3(Hn, Tsrc));
  if (Math.abs(H[8]) > 1e-9) {
    const inv = 1 / H[8];
    H = H.map((v) => v * inv) as HomographyMatrix;
  }

  // Validate denominator & reprojection error on all 4 corners
  for (let i = 0; i < 4; i++) {
    const p = srcQuadPx[i];
    const denom = H[6] * p.x + H[7] * p.y + H[8];
    if (!Number.isFinite(denom) || Math.abs(denom) < 1e-5) return null;
    const mapped = applyHomography(H, p);
    if (!mapped) return null;
    const err = Math.hypot(mapped.x - dstQuadMeters[i].x, mapped.y - dstQuadMeters[i].y);
    if (!Number.isFinite(err) || err > 0.025) return null;
  }

  return H;
}

/**
 * Fits affine + damped projective homography given target denominator (h6, h7)
 * using 3x3 normal-equation least squares over the 4 marker corners.
 */
function solveWithDampedProjective(
  srcPx: readonly Point2D[],
  dstMeters: readonly Point2D[],
  h6: number,
  h7: number
): HomographyMatrix | null {
  // Normal equations for [a0, a1, a2] mapping (x, y, 1) -> X * w_i (and Y * w_i)
  const M = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const bx = [0, 0, 0];
  const by = [0, 0, 0];

  for (let i = 0; i < 4; i++) {
    const x = srcPx[i].x;
    const y = srcPx[i].y;
    const w = h6 * x + h7 * y + 1;
    if (!Number.isFinite(w) || Math.abs(w) < 1e-4) return null;
    const row = [x, y, 1];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        M[r][c] += row[r] * row[c];
      }
      bx[r] += row[r] * (dstMeters[i].x * w);
      by[r] += row[r] * (dstMeters[i].y * w);
    }
  }

  const rx = solveLinearSystem(M, bx);
  const ry = solveLinearSystem(M, by);
  if (!rx || !ry) return null;

  return [
    rx[0], rx[1], rx[2],
    ry[0], ry[1], ry[2],
    h6, h7, 1,
  ];
}

/**
 * Builds a marker homography with automatic noise-damping regularization:
 * When the marker spans few pixels (< 140 px) and its edge difference is within
 * 1.5–2 px corner localization noise, unconstrained 8-DOF homography amplifies tiny
 * corner jitter across a wide wall (lever-arm error). Blending toward affine when SNR
 * is low preserves accurate tilt on real angled shots while eliminating blowups.
 */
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

  const Hraw = solveHomography(srcPx, dstM);
  if (!Hraw) return null;

  const eTop = Math.hypot(srcPx[1].x - srcPx[0].x, srcPx[1].y - srcPx[0].y);
  const eRight = Math.hypot(srcPx[2].x - srcPx[1].x, srcPx[2].y - srcPx[1].y);
  const eBottom = Math.hypot(srcPx[3].x - srcPx[2].x, srcPx[3].y - srcPx[2].y);
  const eLeft = Math.hypot(srcPx[0].x - srcPx[3].x, srcPx[0].y - srcPx[3].y);
  const minEdge = Math.min(eTop, eRight, eBottom, eLeft);
  const maxSkewPx = Math.max(Math.abs(eTop - eBottom), Math.abs(eLeft - eRight));

  // Guard against lever-arm vanishing-point explosion across the image viewport
  const frameCorners: Point2D[] = [
    { x: 0, y: 0 },
    { x: imageWidth, y: 0 },
    { x: imageWidth, y: imageHeight },
    { x: 0, y: imageHeight },
  ];
  const frameDenoms = frameCorners.map((c) => Hraw[6] * c.x + Hraw[7] * c.y + Hraw[8]);
  const minW = Math.min(...frameDenoms);
  const maxW = Math.max(...frameDenoms);
  const unsafeSignFlip = minW <= 0.12;
  const extremeWarp = maxW / Math.max(0.05, minW) > 3.0;

  if (!unsafeSignFlip && !(extremeWarp && minEdge < 110)) {
    return Hraw;
  }

  // Binary search damping factor alpha in [0, 1] so projective ratio stays within safe bounds (<= 2.2x)
  let lo = 0;
  let hi = 1;
  let bestH: HomographyMatrix | null = null;
  for (let iter = 0; iter < 10; iter++) {
    const mid = (lo + hi) / 2;
    const candidate = solveWithDampedProjective(srcPx, dstM, Hraw[6] * mid, Hraw[7] * mid);
    if (!candidate) {
      hi = mid;
      continue;
    }
    const denoms = frameCorners.map((c) => candidate[6] * c.x + candidate[7] * c.y + candidate[8]);
    const cMin = Math.min(...denoms);
    const cMax = Math.max(...denoms);
    if (cMin > 0.25 && cMax / cMin <= 2.2) {
      bestH = candidate;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return bestH ?? solveWithDampedProjective(srcPx, dstM, 0, 0) ?? Hraw;
}

/**
 * High-precision measurement mode for rectangular walls/openings:
 * 1) Uses the 4 corners of the wall itself (spanning 600–1800 px) to recover the
 *    wall plane's projective vanishing line accurately without small-marker lever-arm noise.
 * 2) Maps the reference marker into rectified [0..1]x[0..1] wall coordinates,
 *    supporting both aligned and slightly crooked markers via 2x2 metric system.
 * 3) Builds the full world homography H_world so every opening inside the wall is measured cleanly.
 */
export function measureRectifiedWallWithMarker(
  wallQuadNorm: readonly Point2D[],
  markerQuadNorm: readonly Point2D[],
  markerWidthMm: number,
  markerHeightMm: number,
  imageWidth: number,
  imageHeight: number
): RectifiedWallResult | null {
  if (
    wallQuadNorm.length !== 4 ||
    markerQuadNorm.length !== 4 ||
    markerWidthMm <= 0 ||
    markerHeightMm <= 0 ||
    imageWidth <= 0 ||
    imageHeight <= 0
  ) {
    return null;
  }

  const orderedWall = orderQuadClockwise(wallQuadNorm);
  const orderedMarker = orderQuadClockwise(markerQuadNorm);
  const wallPx = orderedWall.map((p) => normToPx(p, imageWidth, imageHeight));
  const markerPx = orderedMarker.map((p) => normToPx(p, imageWidth, imageHeight));

  if (!isConvexQuad(wallPx) || !isConvexQuad(markerPx)) {
    return null;
  }

  const unitSquare: Point2D[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const Hunit = solveHomography(wallPx, unitSquare);
  if (!Hunit) return null;

  const mRect: Point2D[] = [];
  for (const pt of markerPx) {
    const mapped = applyHomography(Hunit, pt);
    if (!mapped) return null;
    mRect.push(mapped);
  }
  if (!isConvexQuad(mRect)) return null;

  // Marker edge vectors in rectified [0..1]x[0..1] wall space
  const wTop = { x: mRect[1].x - mRect[0].x, y: mRect[1].y - mRect[0].y };
  const wBot = { x: mRect[2].x - mRect[3].x, y: mRect[2].y - mRect[3].y };
  const hLeft = { x: mRect[3].x - mRect[0].x, y: mRect[3].y - mRect[0].y };
  const hRight = { x: mRect[2].x - mRect[1].x, y: mRect[2].y - mRect[1].y };

  const dxW = (Math.abs(wTop.x) + Math.abs(wBot.x)) / 2;
  const dyW = (Math.abs(wTop.y) + Math.abs(wBot.y)) / 2;
  const dxH = (Math.abs(hLeft.x) + Math.abs(hRight.x)) / 2;
  const dyH = (Math.abs(hLeft.y) + Math.abs(hRight.y)) / 2;

  if (dxW < 1e-4 || dyH < 1e-4) return null;

  const wM = markerWidthMm / 1000;
  const hM = markerHeightMm / 1000;

  let widthM: number;
  let heightM: number;

  // Solve 2x2 system for tilted markers in wall coordinates:
  // W^2 * dxW^2 + H^2 * dyW^2 = wM^2
  // W^2 * dxH^2 + H^2 * dyH^2 = hM^2
  const det = dxW * dxW * (dyH * dyH) - dyW * dyW * (dxH * dxH);
  const diagTerm = dxW * dxW * (dyH * dyH);
  if (Math.abs(det) > diagTerm * 0.25) {
    const wSq = (wM * wM * (dyH * dyH) - hM * hM * (dyW * dyW)) / det;
    const hSq = (dxW * dxW * (hM * hM) - dxH * dxH * (wM * wM)) / det;
    if (wSq > 0 && hSq > 0 && Number.isFinite(wSq) && Number.isFinite(hSq)) {
      widthM = Math.sqrt(wSq);
      heightM = Math.sqrt(hSq);
    } else {
      widthM = wM / dxW;
      heightM = hM / dyH;
    }
  } else {
    widthM = wM / dxW;
    heightM = hM / dyH;
  }

  if (!Number.isFinite(widthM) || !Number.isFinite(heightM) || widthM <= 0 || heightM <= 0) {
    return null;
  }
  // Sanity cap against impossible degenerate markers (e.g. > 200 m wall from 1 px marker)
  if (widthM > 200 || heightM > 200) return null;

  const scaleToMeters: HomographyMatrix = [
    widthM, 0, 0,
    0, heightM, 0,
    0, 0, 1,
  ];
  const Hworld = multiply3x3(scaleToMeters, Hunit);

  // Measure shear / non-orthogonality of marker in rectified wall space
  const normTop = Math.max(1e-5, Math.hypot(wTop.x, wTop.y));
  const normBot = Math.max(1e-5, Math.hypot(wBot.x, wBot.y));
  const normLeft = Math.max(1e-5, Math.hypot(hLeft.x, hLeft.y));
  const normRight = Math.max(1e-5, Math.hypot(hRight.x, hRight.y));
  const sizeDivergence = Math.max(
    Math.abs(normTop - normBot) / Math.max(normTop, normBot),
    Math.abs(normLeft - normRight) / Math.max(normLeft, normRight)
  );
  const markerShearPercent = Math.round(sizeDivergence * 100);

  // Check if preset width/height is likely swapped (e.g. A4 taped landscape while preset is portrait)
  const wallPxTop = Math.hypot(wallPx[1].x - wallPx[0].x, wallPx[1].y - wallPx[0].y);
  const wallPxBot = Math.hypot(wallPx[2].x - wallPx[3].x, wallPx[2].y - wallPx[3].y);
  const wallPxLeft = Math.hypot(wallPx[3].x - wallPx[0].x, wallPx[3].y - wallPx[0].y);
  const wallPxRight = Math.hypot(wallPx[2].x - wallPx[1].x, wallPx[2].y - wallPx[1].y);
  const wallPxRatio = ((wallPxTop + wallPxBot) / 2) / Math.max(1, (wallPxLeft + wallPxRight) / 2);

  const curAspectRatio = widthM / Math.max(0.01, heightM);
  const swappedWidthM = hM / dxW;
  const swappedHeightM = wM / dyH;
  const swappedAspectRatio = swappedWidthM / Math.max(0.01, swappedHeightM);

  const errCur = Math.abs(Math.log(curAspectRatio / Math.max(0.1, wallPxRatio)));
  const errSwap = Math.abs(Math.log(swappedAspectRatio / Math.max(0.1, wallPxRatio)));
  const presetRatio = markerWidthMm / Math.max(1, markerHeightMm);
  const presetNonSquare = Math.abs(presetRatio - 1) > 0.15;
  const orientationSwapSuggested =
    presetNonSquare && errCur > 0.36 && errSwap + 0.18 < errCur;

  const mEdgesPx = [
    Math.hypot(markerPx[1].x - markerPx[0].x, markerPx[1].y - markerPx[0].y),
    Math.hypot(markerPx[2].x - markerPx[1].x, markerPx[2].y - markerPx[1].y),
    Math.hypot(markerPx[3].x - markerPx[2].x, markerPx[3].y - markerPx[2].y),
    Math.hypot(markerPx[0].x - markerPx[3].x, markerPx[0].y - markerPx[3].y),
  ];
  const minMarkerEdgePx = Math.min(...mEdgesPx);

  const wallHorizSkew = Math.abs(wallPxTop - wallPxBot) / Math.max(1, Math.max(wallPxTop, wallPxBot));
  const wallVertSkew = Math.abs(wallPxLeft - wallPxRight) / Math.max(1, Math.max(wallPxLeft, wallPxRight));
  const wallSkewPercent = Math.round(Math.max(wallHorizSkew, wallVertSkew) * 100);

  const wR = round2(widthM);
  const hR = round2(heightM);

  return {
    wall: {
      topM: wR,
      bottomM: wR,
      leftM: hR,
      rightM: hR,
      widthM: wR,
      heightM: hR,
      areaM2: round2(widthM * heightM),
    },
    homography: Hworld,
    orientationSwapSuggested,
    markerShearPercent,
    minMarkerEdgePx,
    wallSkewPercent,
  };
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

  const horizSkew = Math.abs(eTop - eBottom) / Math.max(1, Math.max(eTop, eBottom));
  const vertSkew = Math.abs(eLeft - eRight) / Math.max(1, Math.max(eLeft, eRight));
  const skewPercent = Math.round(Math.max(horizSkew, vertSkew) * 100);

  // Detect obvious portrait/landscape orientation mismatch
  const pxAspect = ((eTop + eBottom) / 2) / Math.max(1, (eLeft + eRight) / 2);
  const presetAspect = markerWidthMm / Math.max(1, markerHeightMm);
  const orientationSwapSuggested =
    Math.abs(presetAspect - 1) > 0.15 &&
    ((presetAspect < 0.85 && pxAspect > 1.18) || (presetAspect > 1.15 && pxAspect < 0.85));

  if (orientationSwapSuggested) {
    return {
      valid: true,
      level: 'caution',
      skewPercent,
      minMarkerEdgePx: Math.round(minEdge),
      orientationSwapSuggested: true,
      message: 'Ориентация маркера в кадре не совпадает с выбранным форматом (горизонталь/вертикаль) — переверните эталон.',
    };
  }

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
      message: `Сильный перспективный наклон (~${skewPercent}%): для максимальной точности используйте режим «Стена + эталон».`,
    };
  }

  return {
    valid: true,
    level: 'good',
    skewPercent,
    minMarkerEdgePx: Math.round(minEdge),
    message: `Калибровка точная (сторона маркера ${Math.round(minEdge)} px, сдвиг ${skewPercent}%).`,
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
  luma: Uint8Array,
  sw: number,
  sh: number,
  seedPt?: Point2D,
  targetAspect?: number
): { quad: [Point2D, Point2D, Point2D, Point2D]; confidence: number } | null {
  const totalPixels = sw * sh;
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  // Real A4 / card on a 3–6 m wall occupies ~0.1%–14% of photo area (allow wider range when user clicks directly)
  const minArea = Math.max(36, Math.floor(totalPixels * (seedPt ? 0.0005 : 0.0009)));
  const maxArea = Math.floor(totalPixels * (seedPt ? 0.35 : 0.14));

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
    let lumSum = 0;
    let lumSqSum = 0;

    while (qHead < qTail) {
      const idx = queue[qHead++];
      componentIndices.push(idx);
      const lv = luma[idx];
      lumSum += lv;
      lumSqSum += lv * lv;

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

    // Interior brightness uniformity penalizes textured windows/curtains/sky reflections
    const meanLum = lumSum / area;
    const variance = Math.max(0, lumSqSum / area - meanLum * meanLum);
    const stdDev = Math.sqrt(variance);
    if (!seedPt && stdDev > 42) return null;
    const uniformityBonus = stdDev < 18 ? 1.05 : Math.max(0.65, 1.05 - (stdDev - 18) * 0.014);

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

    const fillRatio = area / qArea;
    if (fillRatio < 0.76 || fillRatio > 1.12) return null;

    // Penalize blobs touching outer image edges (almost always sky/ceiling/floor)
    const touchesBorder = minX <= 1 || minY <= 1 || maxX >= sw - 2 || maxY >= sh - 2;
    if (!seedPt && touchesBorder) return null;
    const borderPenalty = touchesBorder ? 0.55 : 1.0;

    let aspectBonus = 1.0;
    if (targetAspect && targetAspect > 0) {
      const top = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y);
      const bot = Math.hypot(quad[2].x - quad[3].x, quad[2].y - quad[3].y);
      const left = Math.hypot(quad[3].x - quad[0].x, quad[3].y - quad[0].y);
      const right = Math.hypot(quad[2].x - quad[1].x, quad[2].y - quad[1].y);
      const ratio = ((top + bot) / 2) / Math.max(1, (left + right) / 2);
      const ratioErr = Math.abs(Math.log(Math.max(0.1, ratio) / targetAspect));
      // Allow perspective foreshortening up to ~55 deg (~0.75 log err), penalize mismatch beyond
      if (!seedPt && ratioErr > 0.95) return null;
      aspectBonus = Math.max(0.45, 1.15 - ratioErr * 0.55);
    }

    let seedBonus = 1.0;
    if (seedPt) {
      const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4;
      const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4;
      const d = Math.hypot(cx - seedPt.x, cy - seedPt.y) / Math.hypot(sw, sh);
      seedBonus = Math.max(0.1, 1.5 - d * 4);
    }

    const areaScore = Math.min(1.0, area / (totalPixels * 0.008));
    const rectScore = Math.max(0, 1 - Math.abs(1 - fillRatio) * 2.1);
    const score = rectScore * (0.7 + 0.3 * areaScore) * borderPenalty * aspectBonus * uniformityBonus * seedBonus;

    return { quad, score };
  };

  if (seedPt) {
    const sx = Math.max(0, Math.min(sw - 1, Math.round(seedPt.x)));
    const sy = Math.max(0, Math.min(sh - 1, Math.round(seedPt.y)));
    for (let rad = 0; rad <= 8; rad++) {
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
  a: number;
  b: number;
  c: number;
}

/**
 * Fits a 2D line via Weighted Total Least Squares with 2 Huber IRLS passes,
 * rejecting masking tape, finger shadows, or mortar outliers along marker edges.
 */
function fitLineRobust(points: Point2D[]): Line2D | null {
  if (points.length < 3) return null;
  let weights = new Array<number>(points.length).fill(1);
  let line: Line2D | null = null;

  for (let iter = 0; iter < 3; iter++) {
    let wSum = 0;
    let mx = 0;
    let my = 0;
    for (let i = 0; i < points.length; i++) {
      const w = weights[i];
      wSum += w;
      mx += points[i].x * w;
      my += points[i].y * w;
    }
    if (wSum <= 1e-6) break;
    mx /= wSum;
    my /= wSum;

    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let i = 0; i < points.length; i++) {
      const w = weights[i];
      const dx = points[i].x - mx;
      const dy = points[i].y - my;
      sxx += w * dx * dx;
      syy += w * dy * dy;
      sxy += w * dx * dy;
    }

    const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const nx = -Math.sin(theta);
    const ny = Math.cos(theta);
    line = { a: nx, b: ny, c: -(nx * mx + ny * my) };

    if (iter < 2) {
      const huberDelta = 1.1;
      weights = points.map((p) => {
        const dist = Math.abs(line!.a * p.x + line!.b * p.y + line!.c);
        return dist <= huberDelta ? 1 : huberDelta / dist;
      });
    }
  }

  return line;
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
 * contrast boundary (sub-pixel gradient centroid + robust Huber-IRLS line intersection).
 */
function refineQuadSubpixel(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  coarseQuadNorm: [Point2D, Point2D, Point2D, Point2D]
): [Point2D, Point2D, Point2D, Point2D] {
  const coarsePx = orderQuadClockwise(coarseQuadNorm).map((p) => ({
    x: p.x * width,
    y: p.y * height,
  })) as [Point2D, Point2D, Point2D, Point2D];

  const centerX = (coarsePx[0].x + coarsePx[1].x + coarsePx[2].x + coarsePx[3].x) / 4;
  const centerY = (coarsePx[0].y + coarsePx[1].y + coarsePx[2].y + coarsePx[3].y) / 4;
  const centerLuma = sampleLumaBilinear(rgba, width, height, centerX, centerY);

  const searchLimit = Math.min(14, Math.max(6, Math.round(Math.max(width, height) * 0.008)));
  const maxCornerShift = searchLimit * 2.2;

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

    const nx = dy / len;
    const ny = -dx / len;

    const midX = (pA.x + pB.x) / 2;
    const midY = (pA.y + pB.y) / 2;
    const outsideLuma = sampleLumaBilinear(rgba, width, height, midX + nx * 6, midY + ny * 6);
    const polarity = centerLuma >= outsideLuma ? 1 : -1;

    const edgeSamples: Point2D[] = [];
    const sampleCount = 23;
    for (let k = 0; k < sampleCount; k++) {
      const t = 0.12 + (0.76 * k) / (sampleCount - 1);
      const bx = pA.x + dx * t;
      const by = pA.y + dy * t;

      const sVals: number[] = [];
      const grads: number[] = [];
      let maxGrad = 0;
      let peakS = 0;

      for (let s = -4.5; s <= searchLimit; s += 0.25) {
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

      if (maxGrad > 9) {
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

    lines.push(edgeSamples.length >= 5 ? fitLineRobust(edgeSamples) : null);
  }

  const refinedPx: Point2D[] = [];
  for (let i = 0; i < 4; i++) {
    const prevLine = lines[(i + 3) % 4];
    const nextLine = lines[i];
    const corner = prevLine && nextLine ? intersectLines(prevLine, nextLine) : null;
    if (corner && Math.hypot(corner.x - coarsePx[i].x, corner.y - coarsePx[i].y) <= maxCornerShift) {
      refinedPx.push(corner);
    } else {
      refinedPx.push(coarsePx[i]);
    }
  }

  if (!isConvexQuad(refinedPx)) {
    return orderQuadClockwise(coarseQuadNorm);
  }

  return orderQuadClockwise([
    pxToNorm(refinedPx[0], width, height),
    pxToNorm(refinedPx[1], width, height),
    pxToNorm(refinedPx[2], width, height),
    pxToNorm(refinedPx[3], width, height),
  ]);
}

/**
 * Pure-TypeScript Computer Vision reference marker detector.
 * Operates directly on an RGBA pixel buffer (from HTMLCanvasElement or headless tests):
 * 1) Downsamples luminance to <= 720px for crisp small-marker segmentation.
 * 2) When seedNorm is supplied (user clicked on marker), runs local color/luma region growing.
 * 3) Otherwise uses Otsu + wide integral-image adaptive contrast segmentation,
 *    extracts convex hulls of uniform candidate blobs, simplifies hulls to 4 corners,
 *    and refines edges at full resolution via sub-pixel Huber-IRLS line snapping.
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

  const scale = Math.min(1, 720 / Math.max(width, height));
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

  // Pass 1: Seed-guided region growing when user taps directly on the marker
  if (options?.seedNorm) {
    const sx = Math.max(1, Math.min(sw - 2, Math.round(options.seedNorm.x * sw)));
    const sy = Math.max(1, Math.min(sh - 2, Math.round(options.seedNorm.y * sh)));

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
      if (colorDist <= 64) {
        seedMask[i] = 1;
      }
    }

    const res = extractQuadFromMask(seedMask, luma, sw, sh, { x: sx, y: sy }, options.markerAspect);
    if (res) {
      return {
        cornersNorm: refineQuadSubpixel(rgba, width, height, res.quad),
        confidence: res.confidence,
        method: 'seed',
      };
    }
  }

  // Pass 2: Integral image wide-window adaptive brightness + Otsu threshold for bright markers
  const integral = new Float64Array((sw + 1) * (sh + 1));
  const stride = sw + 1;
  for (let y = 0; y < sh; y++) {
    let rowSum = 0;
    for (let x = 0; x < sw; x++) {
      rowSum += luma[y * sw + x];
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }

  const rad = Math.max(18, Math.round(Math.min(sw, sh) * 0.16));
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

      const maxC = Math.max(rBuf[idx], gBuf[idx], bBuf[idx]);
      const minC = Math.min(rBuf[idx], gBuf[idx], bBuf[idx]);
      const chroma = maxC - minC;

      if (val >= Math.max(135, otsuT) && val - localMean >= 18 && chroma <= 58) {
        brightMask[idx] = 1;
      }
      if (Math.abs(val - localMean) >= 28) {
        contrastMask[idx] = 1;
      }
    }
  }

  const brightCandidate = extractQuadFromMask(brightMask, luma, sw, sh, undefined, options?.markerAspect);
  if (brightCandidate && brightCandidate.confidence >= 0.56) {
    return {
      cornersNorm: refineQuadSubpixel(rgba, width, height, brightCandidate.quad),
      confidence: brightCandidate.confidence,
      method: 'auto_bright',
    };
  }

  const contrastCandidate = extractQuadFromMask(contrastMask, luma, sw, sh, undefined, options?.markerAspect);
  if (brightCandidate && (!contrastCandidate || brightCandidate.confidence >= contrastCandidate.confidence) && brightCandidate.confidence >= 0.48) {
    return {
      cornersNorm: refineQuadSubpixel(rgba, width, height, brightCandidate.quad),
      confidence: brightCandidate.confidence,
      method: 'auto_bright',
    };
  }
  if (contrastCandidate && contrastCandidate.confidence >= 0.62) {
    return {
      cornersNorm: refineQuadSubpixel(rgba, width, height, contrastCandidate.quad),
      confidence: contrastCandidate.confidence,
      method: 'auto_contrast',
    };
  }

  return null;
}
