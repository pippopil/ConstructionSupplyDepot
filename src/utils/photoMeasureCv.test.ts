import test from 'node:test';
import assert from 'node:assert/strict';
import {
  solveHomography,
  buildMarkerHomography,
  applyHomography,
  measureQuadMetrics,
  measureSegmentMeters,
  calibrateLinearScale,
  measureQuadLinear,
  assessHomographyQuality,
  detectReferenceMarkerQuad,
  measureRectifiedWallWithMarker,
  type Point2D,
} from './photoMeasureCv';

/**
 * Helper: simulates a tilted 3D camera observing a planar wall (Z = 0)
 * and projects 3D world metric points (X, Y) in meters onto a 1000x750 image.
 */
function projectTiltedWallPoint(X: number, Y: number, imgW: number, imgH: number): Point2D {
  // Camera tilted ~22 deg horizontally (yaw) and ~10 deg vertically (pitch)
  const yaw = 0.38;
  const pitch = 0.16;
  const camX = X - 2.1;
  const camY = Y - 1.35;
  const dist = 4.6;

  // Apply simple planar tilt rotation around wall center
  const rx = camX * Math.cos(yaw);
  const ry = camY * Math.cos(pitch);
  const rz = dist + camX * Math.sin(yaw) + camY * Math.sin(pitch);

  const focalPx = 920;
  const u = imgW * 0.5 + (rx / rz) * focalPx;
  const v = imgH * 0.5 + (ry / rz) * focalPx;
  return { x: u / imgW, y: v / imgH };
}

function pointInPolygon(x: number, y: number, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

test('homography recovers exact real-world wall and window opening dimensions from tilted perspective photo', () => {
  const imgW = 1000;
  const imgH = 750;

  // Real wall is 4.20 m wide x 2.70 m high
  // A4 portrait marker (0.210 x 0.297 m) placed at (0.85, 1.15) m on the wall
  const markerWorld: Point2D[] = [
    { x: 0.85, y: 1.15 },
    { x: 0.85 + 0.21, y: 1.15 },
    { x: 0.85 + 0.21, y: 1.15 + 0.297 },
    { x: 0.85, y: 1.15 + 0.297 },
  ];
  const markerNorm = markerWorld.map((p) => projectTiltedWallPoint(p.x, p.y, imgW, imgH));

  // Wall outer corners in meters
  const wallWorld: Point2D[] = [
    { x: 0, y: 0 },
    { x: 4.2, y: 0 },
    { x: 4.2, y: 2.7 },
    { x: 0, y: 2.7 },
  ];
  const wallNorm = wallWorld.map((p) => projectTiltedWallPoint(p.x, p.y, imgW, imgH));

  // Window opening 1.40 x 1.50 m = 2.10 m²
  const windowWorld: Point2D[] = [
    { x: 1.8, y: 0.7 },
    { x: 3.2, y: 0.7 },
    { x: 3.2, y: 2.2 },
    { x: 1.8, y: 2.2 },
  ];
  const windowNorm = windowWorld.map((p) => projectTiltedWallPoint(p.x, p.y, imgW, imgH));

  const H = buildMarkerHomography(markerNorm, 210, 297, imgW, imgH);
  assert.ok(H, 'Homography should solve cleanly for valid convex perspective marker');

  const wallMetrics = measureQuadMetrics(H, wallNorm, imgW, imgH);
  assert.ok(wallMetrics);
  assert.ok(Math.abs(wallMetrics.widthM - 4.2) < 0.03, `Expected ~4.20 m width, got ${wallMetrics.widthM}`);
  assert.ok(Math.abs(wallMetrics.heightM - 2.7) < 0.03, `Expected ~2.70 m height, got ${wallMetrics.heightM}`);
  assert.ok(Math.abs(wallMetrics.areaM2 - 11.34) < 0.08, `Expected ~11.34 m², got ${wallMetrics.areaM2}`);

  const winMetrics = measureQuadMetrics(H, windowNorm, imgW, imgH);
  assert.ok(winMetrics);
  assert.ok(Math.abs(winMetrics.areaM2 - 2.1) < 0.04, `Expected ~2.10 m² opening, got ${winMetrics.areaM2}`);

  const diagM = measureSegmentMeters(H, wallNorm[0], wallNorm[2], imgW, imgH);
  assert.ok(diagM !== null && Math.abs(diagM - Math.hypot(4.2, 2.7)) < 0.04);
});

test('CV marker detector finds a perspective-tilted white A4 sheet on a textured brick/plaster RGBA frame', () => {
  const w = 320;
  const h = 240;
  const rgba = new Uint8ClampedArray(w * h * 4);

  // Fill background with mid-dark textured masonry/plaster wall
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const noise = ((x * 13 + y * 7) % 15) - 7;
      const mortar = y % 20 === 0 || (x + (Math.floor(y / 20) % 2) * 18) % 36 === 0 ? -18 : 0;
      rgba[idx] = Math.max(0, Math.min(255, 118 + noise + mortar));
      rgba[idx + 1] = Math.max(0, Math.min(255, 96 + noise + mortar));
      rgba[idx + 2] = Math.max(0, Math.min(255, 84 + noise + mortar));
      rgba[idx + 3] = 255;
    }
  }

  // Draw a perspective-tilted bright white A4 marker quad inside the wall
  const trueCornersPx: Point2D[] = [
    { x: 90, y: 78 },
    { x: 138, y: 72 },
    { x: 141, y: 146 },
    { x: 88, y: 142 },
  ];

  for (let y = 65; y <= 155; y++) {
    for (let x = 80; x <= 150; x++) {
      if (pointInPolygon(x, y, trueCornersPx)) {
        const idx = (y * w + x) * 4;
        rgba[idx] = 244;
        rgba[idx + 1] = 246;
        rgba[idx + 2] = 248;
      }
    }
  }

  const detected = detectReferenceMarkerQuad(rgba, w, h, { markerAspect: 210 / 297 });
  assert.ok(detected, 'Should detect the tilted white A4 marker automatically');
  assert.ok(detected.confidence >= 0.45, `Expected strong confidence, got ${detected.confidence}`);

  // Compare detected corners in pixel space to trueCornersPx
  for (let i = 0; i < 4; i++) {
    const detPx = { x: detected.cornersNorm[i].x * w, y: detected.cornersNorm[i].y * h };
    const err = Math.hypot(detPx.x - trueCornersPx[i].x, detPx.y - trueCornersPx[i].y);
    assert.ok(err <= 5.5, `Corner ${i} pixel error ${err.toFixed(1)}px exceeds tolerance`);
  }

  // Verify seed-guided detection on the same marker
  const seeded = detectReferenceMarkerQuad(rgba, w, h, {
    seedNorm: { x: 114 / w, y: 110 / h },
    markerAspect: 210 / 297,
  });
  assert.ok(seeded && seeded.method === 'seed');
});

test('homography quality checker rejects twisted/degenerate quads and warns on tiny or steep markers', () => {
  const twisted: Point2D[] = [
    { x: 0.2, y: 0.2 },
    { x: 0.4, y: 0.4 },
    { x: 0.4, y: 0.2 },
    { x: 0.2, y: 0.4 },
  ];
  assert.equal(solveHomography(twisted, [
    { x: 0, y: 0 },
    { x: 0.21, y: 0 },
    { x: 0.21, y: 0.297 },
    { x: 0, y: 0.297 },
  ]), null);

  const reportTwisted = assessHomographyQuality(twisted, 210, 297, 1000, 750);
  assert.equal(reportTwisted.valid, false);
  assert.equal(reportTwisted.level, 'poor');

  const tinyMarker: Point2D[] = [
    { x: 0.4, y: 0.4 },
    { x: 0.41, y: 0.4 },
    { x: 0.41, y: 0.415 },
    { x: 0.4, y: 0.415 },
  ];
  const reportTiny = assessHomographyQuality(tinyMarker, 210, 297, 800, 600);
  assert.equal(reportTiny.valid, true);
  assert.equal(reportTiny.level, 'poor');
});

test('linear 2-point frontal calibration scales wall dimensions accurately', () => {
  const imgW = 1200;
  const imgH = 900;
  // Reference 1.00 m segment equals 200 px -> 0.005 m/px
  const mPerPx = calibrateLinearScale(
    { x: 0.2, y: 0.5 },
    { x: 0.2 + 200 / imgW, y: 0.5 },
    1000,
    imgW,
    imgH
  );
  assert.ok(mPerPx !== null);
  assert.ok(Math.abs(mPerPx - 0.005) < 1e-6);

  // Wall 800 px wide (= 4.0 m) by 540 px high (= 2.7 m)
  const wallQuad: Point2D[] = [
    { x: 0.1, y: 0.1 },
    { x: 0.1 + 800 / imgW, y: 0.1 },
    { x: 0.1 + 800 / imgW, y: 0.1 + 540 / imgH },
    { x: 0.1, y: 0.1 + 540 / imgH },
  ];
  const res = measureQuadLinear(mPerPx, wallQuad, imgW, imgH);
  assert.ok(res);
  assert.equal(res.widthM, 4);
  assert.equal(res.heightM, 2.7);
  assert.equal(res.areaM2, 10.8);
  assert.equal(applyHomography([1, 0, 0, 0, 1, 0, 0, 0, 0], { x: 1, y: 1 }), null);
});

test('full-res subpixel refinement yields accurate wall dimensions from auto-detected A4 marker', () => {
  const imgW = 960;
  const imgH = 640;
  const rgba = new Uint8ClampedArray(imgW * imgH * 4);

  // Mid-tone masonry wall background
  for (let i = 0; i < imgW * imgH; i++) {
    const p = i * 4;
    rgba[p] = 128;
    rgba[p + 1] = 94;
    rgba[p + 2] = 80;
    rgba[p + 3] = 255;
  }

  const markerWorld: Point2D[] = [
    { x: 0.85, y: 1.08 },
    { x: 0.85 + 0.21, y: 1.08 },
    { x: 0.85 + 0.21, y: 1.08 + 0.297 },
    { x: 0.85, y: 1.08 + 0.297 },
  ];
  const markerPx = markerWorld.map((pt) => {
    const n = projectTiltedWallPoint(pt.x, pt.y, imgW, imgH);
    return { x: n.x * imgW, y: n.y * imgH };
  });

  // Paint crisp anti-aliased white A4 sheet (matching real camera / HTMLCanvasElement optics)
  const minX = Math.max(0, Math.floor(Math.min(...markerPx.map((p) => p.x)) - 2));
  const maxX = Math.min(imgW - 1, Math.ceil(Math.max(...markerPx.map((p) => p.x)) + 2));
  const minY = Math.max(0, Math.floor(Math.min(...markerPx.map((p) => p.y)) - 2));
  const maxY = Math.min(imgH - 1, Math.ceil(Math.max(...markerPx.map((p) => p.y)) + 2));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let hits = 0;
      for (let sy = 0; sy < 3; sy++) {
        for (let sx = 0; sx < 3; sx++) {
          if (pointInPolygon(x + (sx + 0.5) / 3, y + (sy + 0.5) / 3, markerPx)) {
            hits++;
          }
        }
      }
      if (hits > 0) {
        const a = hits / 9;
        const idx = (y * imgW + x) * 4;
        rgba[idx] = Math.round(128 * (1 - a) + 248 * a);
        rgba[idx + 1] = Math.round(94 * (1 - a) + 250 * a);
        rgba[idx + 2] = Math.round(80 * (1 - a) + 252 * a);
      }
    }
  }

  const detected = detectReferenceMarkerQuad(rgba, imgW, imgH, { markerAspect: 210 / 297 });
  assert.ok(detected);
  assert.ok(detected.confidence >= 0.75, `Expected high confidence >= 0.75, got ${detected.confidence}`);

  const H = buildMarkerHomography(detected.cornersNorm, 210, 297, imgW, imgH);
  assert.ok(H);

  const wallNorm = [
    { x: 0, y: 0 },
    { x: 4.2, y: 0 },
    { x: 4.2, y: 2.7 },
    { x: 0, y: 2.7 },
  ].map((pt) => projectTiltedWallPoint(pt.x, pt.y, imgW, imgH));

  const measured = measureQuadMetrics(H, wallNorm, imgW, imgH);
  assert.ok(measured);
  assert.ok(Math.abs(measured.widthM - 4.2) < 0.25, `Expected ~4.20 m, got ${measured.widthM}`);
  assert.ok(Math.abs(measured.heightM - 2.7) < 0.2, `Expected ~2.70 m, got ${measured.heightM}`);
});

test('measureRectifiedWallWithMarker keeps <2% error under 1.5px marker noise and detects swapped A4 orientation', () => {
  const imgW = 1920;
  const imgH = 1280;

  const wallWorld: Point2D[] = [
    { x: 0, y: 0 },
    { x: 4.2, y: 0 },
    { x: 4.2, y: 2.7 },
    { x: 0, y: 2.7 },
  ];
  const wallNorm = wallWorld.map((p) => projectTiltedWallPoint(p.x, p.y, imgW, imgH));

  const markerWorld: Point2D[] = [
    { x: 0.85, y: 1.08 },
    { x: 0.85 + 0.21, y: 1.08 },
    { x: 0.85 + 0.21, y: 1.08 + 0.297 },
    { x: 0.85, y: 1.08 + 0.297 },
  ];
  const markerTrue = markerWorld.map((p) => projectTiltedWallPoint(p.x, p.y, imgW, imgH));
  // Inject realistic 1.5 px corner error onto small marker
  const markerNoisy = markerTrue.map((p, i) => ({
    x: p.x + (i === 1 ? 1.5 / imgW : i === 2 ? -1.5 / imgW : 0),
    y: p.y + (i === 2 ? 1.5 / imgH : 0),
  }));

  // 1) Wall-rectified calibration resists lever-arm blowup (<2% error)
  const rectRes = measureRectifiedWallWithMarker(wallNorm, markerNoisy, 210, 297, imgW, imgH);
  assert.ok(rectRes);
  assert.equal(rectRes.orientationSwapSuggested, false);
  assert.ok(Math.abs(rectRes.wall.widthM - 4.2) <= 0.06, `Expected ~4.20m, got ${rectRes.wall.widthM}`);
  assert.ok(Math.abs(rectRes.wall.heightM - 2.7) <= 0.05, `Expected ~2.70m, got ${rectRes.wall.heightM}`);

  // 2) Marker-only homography with pole/extreme-warp damping does not blow up when noise causes >3x viewport warp
  const extremeNoisyMarker: Point2D[] = [
    { x: 0.2, y: 0.4 },
    { x: 0.2 + 34 / 960, y: 0.4 },
    { x: 0.2 + 39 / 960, y: 0.4 + 54 / 640 },
    { x: 0.2, y: 0.4 + 48 / 640 },
  ];
  const H_damped = buildMarkerHomography(extremeNoisyMarker, 210, 297, 960, 640);
  assert.ok(H_damped);
  const frontalWall = measureQuadMetrics(
    H_damped,
    [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.1 },
      { x: 0.9, y: 0.9 },
      { x: 0.1, y: 0.9 },
    ],
    960,
    640
  );
  assert.ok(frontalWall);
  assert.ok(
    frontalWall.widthM > 2 && frontalWall.widthM < 7 && frontalWall.heightM > 1.5 && frontalWall.heightM < 5,
    `Damped homography should stay bounded instead of exploding: ${frontalWall.widthM}x${frontalWall.heightM}`
  );

  // 3) Landscape A4 passed with Portrait A4 dimensions triggers orientationSwapSuggested
  const landscapeMarkerWorld: Point2D[] = [
    { x: 0.85, y: 1.08 },
    { x: 0.85 + 0.297, y: 1.08 },
    { x: 0.85 + 0.297, y: 1.08 + 0.21 },
    { x: 0.85, y: 1.08 + 0.21 },
  ].map((p) => projectTiltedWallPoint(p.x, p.y, imgW, imgH));
  const swappedCheck = measureRectifiedWallWithMarker(wallNorm, landscapeMarkerWorld, 210, 297, imgW, imgH);
  assert.ok(swappedCheck);
  assert.equal(swappedCheck.orientationSwapSuggested, true);
});


