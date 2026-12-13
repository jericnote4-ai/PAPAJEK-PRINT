import {
  IdFormatId,
  IdFormatSpec,
  PackedSheetResult,
  PaperSizeId,
  PaperSpec,
  PhotoAdjustments,
  PlacedPhotoItem,
  RushPackageSpec,
  SheetSettings,
} from '../types/rushId';

export const DPI = 300;
export const MM_PER_INCH = 25.4;

export const PAPER_SPECS: Record<PaperSizeId, PaperSpec> = {
  '4r': {
    id: '4r',
    name: '4R Photo Paper',
    shortLabel: '4R (4×6 in)',
    widthIn: 4,
    heightIn: 6,
    detailText: '4.0 × 6.0 in · 1200 × 1800 px @ 300 DPI',
  },
  '3r': {
    id: '3r',
    name: '3R Photo Paper',
    shortLabel: '3R (3.5×5 in)',
    widthIn: 3.5,
    heightIn: 5,
    detailText: '3.5 × 5.0 in · 1050 × 1500 px @ 300 DPI',
  },
  '5r': {
    id: '5r',
    name: '5R Photo Paper',
    shortLabel: '5R (5×7 in)',
    widthIn: 5,
    heightIn: 7,
    detailText: '5.0 × 7.0 in · 1500 × 2100 px @ 300 DPI',
  },
  a4: {
    id: 'a4',
    name: 'A4 Sheet',
    shortLabel: 'A4 (210×297 mm)',
    widthIn: 210 / MM_PER_INCH,
    heightIn: 297 / MM_PER_INCH,
    detailText: '8.27 × 11.69 in · 2480 × 3508 px @ 300 DPI',
  },
  letter: {
    id: 'letter',
    name: 'US Letter',
    shortLabel: 'Letter (8.5×11 in)',
    widthIn: 8.5,
    heightIn: 11,
    detailText: '8.5 × 11.0 in · 2550 × 3300 px @ 300 DPI',
  },
};

export const ID_FORMATS: Record<IdFormatId, IdFormatSpec> = {
  '2x2': {
    id: '2x2',
    label: '2×2 Standard ID',
    shortLabel: '2×2"',
    widthIn: 2,
    heightIn: 2,
    dimensionText: '2.0 × 2.0 in (50.8 × 50.8 mm)',
  },
  '1x1': {
    id: '1x1',
    label: '1×1 ID Photo',
    shortLabel: '1×1"',
    widthIn: 1,
    heightIn: 1,
    dimensionText: '1.0 × 1.0 in (25.4 × 25.4 mm)',
  },
  passport: {
    id: 'passport',
    label: 'Passport / Visa',
    shortLabel: '35×45 mm',
    widthIn: 35 / MM_PER_INCH,
    heightIn: 45 / MM_PER_INCH,
    dimensionText: '1.38 × 1.77 in (35 × 45 mm)',
  },
  '1.5x1.5': {
    id: '1.5x1.5',
    label: '1.5×1.5 Square ID',
    shortLabel: '1.5×1.5"',
    widthIn: 1.5,
    heightIn: 1.5,
    dimensionText: '1.5 × 1.5 in (38.1 × 38.1 mm)',
  },
  prc: {
    id: 'prc',
    label: 'Passport / PRC Wide',
    shortLabel: '1.8×1.4"',
    widthIn: 45 / MM_PER_INCH,
    heightIn: 35 / MM_PER_INCH,
    dimensionText: '1.77 × 1.38 in (45 × 35 mm)',
  },
  wallet: {
    id: 'wallet',
    label: 'Cute / Wallet Size',
    shortLabel: '2.5×3.5"',
    widthIn: 2.5,
    heightIn: 3.5,
    dimensionText: '2.5 × 3.5 in (63.5 × 88.9 mm)',
  },
};

export const RUSH_PACKAGES: RushPackageSpec[] = [
  {
    id: 'pkg-a',
    name: 'Package A · Classic Mix',
    summary: '4 pcs 2×2" + 4 pcs 1×1"',
    recommendedPaper: '4r',
    counts: { '2x2': 4, '1x1': 4, passport: 0, '1.5x1.5': 0, prc: 0, wallet: 0 },
  },
  {
    id: 'pkg-b',
    name: 'Package B · 1×1 Value',
    summary: '12 pcs 1×1"',
    recommendedPaper: '4r',
    counts: { '2x2': 0, '1x1': 12, passport: 0, '1.5x1.5': 0, prc: 0, wallet: 0 },
  },
  {
    id: 'pkg-c',
    name: 'Package C · 2×2 Six-Pack',
    summary: '6 pcs 2×2"',
    recommendedPaper: '4r',
    counts: { '2x2': 6, '1x1': 0, passport: 0, '1.5x1.5': 0, prc: 0, wallet: 0 },
  },
  {
    id: 'pkg-d',
    name: 'Package D · Passport Set',
    summary: '8 pcs 35×45 mm',
    recommendedPaper: '4r',
    counts: { '2x2': 0, '1x1': 0, passport: 8, '1.5x1.5': 0, prc: 0, wallet: 0 },
  },
  {
    id: 'pkg-e',
    name: 'Package E · Wallet + 1×1',
    summary: '2 pcs 2.5×3.5" + 4 pcs 1×1"',
    recommendedPaper: '4r',
    counts: { '2x2': 0, '1x1': 4, passport: 0, '1.5x1.5': 0, prc: 0, wallet: 2 },
  },
];

export const DEFAULT_ADJUSTMENTS: PhotoAdjustments = {
  zoom: 1.0,
  panX: 0,
  panY: 0,
  rotation: 0,
  brightness: 100,
  contrast: 100,
  saturate: 100,
  bgMode: 'original',
  bgColor: '#FFFFFF',
  bgTolerance: 36,
  bgFeather: 16,
};

export const BG_PRESET_COLORS = [
  { name: 'Pure White', hex: '#FFFFFF' },
  { name: 'Studio Blue', hex: '#1D4ED8' },
  { name: 'Royal Blue', hex: '#2563EB' },
  { name: 'Sky Blue', hex: '#38BDF8' },
  { name: 'Crimson Red', hex: '#DC2626' },
  { name: 'Soft Gray', hex: '#E2E8F0' },
];

interface PackingItemRequest {
  formatId: IdFormatId;
  wIn: number;
  hIn: number;
  label: string;
}

function packForDimensions(
  requests: PackingItemRequest[],
  sheetW: number,
  sheetH: number,
  gapIn: number,
  marginIn: number
): { placed: PlacedPhotoItem[]; overflowCount: number } {
  const usableW = Math.max(0.2, sheetW - marginIn * 2);
  const usableH = Math.max(0.2, sheetH - marginIn * 2);

  // Sort tallest first, then widest, for clean shelf packing
  const sorted = [...requests].sort((a, b) => {
    if (Math.abs(b.hIn - a.hIn) > 0.001) return b.hIn - a.hIn;
    return b.wIn - a.wIn;
  });

  const rows: { y: number; height: number; items: PlacedPhotoItem[]; widthUsed: number }[] = [];
  let overflowCount = 0;

  for (let i = 0; i < sorted.length; i++) {
    const req = sorted[i];
    let placedInRow = false;

    for (const row of rows) {
      const nextX = row.items.length === 0 ? 0 : row.widthUsed + gapIn;
      if (nextX + req.wIn <= usableW + 0.002 && req.hIn <= row.height + 0.002) {
        row.items.push({
          id: `${req.formatId}-${i}`,
          formatId: req.formatId,
          label: req.label,
          xIn: nextX,
          yIn: row.y,
          wIn: req.wIn,
          hIn: req.hIn,
        });
        row.widthUsed = nextX + req.wIn;
        placedInRow = true;
        break;
      }
    }

    if (!placedInRow) {
      const lastRow = rows[rows.length - 1];
      const nextY = lastRow ? lastRow.y + lastRow.height + gapIn : 0;
      if (req.wIn <= usableW + 0.002 && nextY + req.hIn <= usableH + 0.002) {
        rows.push({
          y: nextY,
          height: req.hIn,
          widthUsed: req.wIn,
          items: [
            {
              id: `${req.formatId}-${i}`,
              formatId: req.formatId,
              label: req.label,
              xIn: 0,
              yIn: nextY,
              wIn: req.wIn,
              hIn: req.hIn,
            },
          ],
        });
      } else {
        overflowCount++;
      }
    }
  }

  // Center the bounding box of placed items inside the sheet
  const allPlaced = rows.flatMap((r) => r.items);
  if (allPlaced.length === 0) {
    return { placed: [], overflowCount };
  }

  const maxX = Math.max(...allPlaced.map((p) => p.xIn + p.wIn));
  const maxY = Math.max(...allPlaced.map((p) => p.yIn + p.hIn));

  const offsetX = Math.max(marginIn, (sheetW - maxX) / 2);
  const offsetY = Math.max(marginIn, (sheetH - maxY) / 2);

  return {
    placed: allPlaced.map((item) => ({
      ...item,
      xIn: item.xIn + offsetX,
      yIn: item.yIn + offsetY,
    })),
    overflowCount,
  };
}

export function packPhotosOnSheet(
  counts: Record<IdFormatId, number>,
  settings: SheetSettings
): PackedSheetResult {
  const paper = PAPER_SPECS[settings.paperId];
  const gapIn = settings.gapMm / MM_PER_INCH;
  const marginIn = settings.marginMm / MM_PER_INCH;

  const requests: PackingItemRequest[] = [];
  (Object.keys(counts) as IdFormatId[]).forEach((formatId) => {
    const qty = Math.max(0, Math.floor(counts[formatId] || 0));
    const spec = ID_FORMATS[formatId];
    for (let i = 0; i < qty; i++) {
      requests.push({
        formatId,
        wIn: spec.widthIn,
        hIn: spec.heightIn,
        label: spec.shortLabel,
      });
    }
  });

  const portraitW = Math.min(paper.widthIn, paper.heightIn);
  const portraitH = Math.max(paper.widthIn, paper.heightIn);
  const landscapeW = portraitH;
  const landscapeH = portraitW;

  if (settings.orientation === 'portrait') {
    const res = packForDimensions(requests, portraitW, portraitH, gapIn, marginIn);
    return {
      sheetWidthIn: portraitW,
      sheetHeightIn: portraitH,
      resolvedOrientation: 'portrait',
      placed: res.placed,
      overflowCount: res.overflowCount,
      totalRequested: requests.length,
    };
  }

  if (settings.orientation === 'landscape') {
    const res = packForDimensions(requests, landscapeW, landscapeH, gapIn, marginIn);
    return {
      sheetWidthIn: landscapeW,
      sheetHeightIn: landscapeH,
      resolvedOrientation: 'landscape',
      placed: res.placed,
      overflowCount: res.overflowCount,
      totalRequested: requests.length,
    };
  }

  // Auto: choose orientation that fits more items (tie-breaker: portrait)
  const pRes = packForDimensions(requests, portraitW, portraitH, gapIn, marginIn);
  const lRes = packForDimensions(requests, landscapeW, landscapeH, gapIn, marginIn);

  if (lRes.placed.length > pRes.placed.length) {
    return {
      sheetWidthIn: landscapeW,
      sheetHeightIn: landscapeH,
      resolvedOrientation: 'landscape',
      placed: lRes.placed,
      overflowCount: lRes.overflowCount,
      totalRequested: requests.length,
    };
  }

  return {
    sheetWidthIn: portraitW,
    sheetHeightIn: portraitH,
    resolvedOrientation: 'portrait',
    placed: pRes.placed,
    overflowCount: pRes.overflowCount,
    totalRequested: requests.length,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, 'F').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Edge-seeded BFS flood fill background replacement on a cropped portrait canvas.
 * Samples corner and upper border pixels to estimate the studio backdrop color,
 * then floods connected pixels within tolerance and applies soft edge feathering.
 */
function applyBackgroundReplacement(
  canvas: HTMLCanvasElement,
  bgColor: string,
  tolerance: number,
  feather: number
) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample border reference points (top-left, top-right, left-upper, right-upper)
  const sampleCoords: [number, number][] = [
    [2, 2],
    [w - 3, 2],
    [2, Math.floor(h * 0.2)],
    [w - 3, Math.floor(h * 0.2)],
    [Math.floor(w * 0.15), 2],
    [Math.floor(w * 0.85), 2],
  ];

  let refR = 0;
  let refG = 0;
  let refB = 0;
  for (const [sx, sy] of sampleCoords) {
    const idx = (sy * w + sx) * 4;
    refR += data[idx];
    refG += data[idx + 1];
    refB += data[idx + 2];
  }
  refR /= sampleCoords.length;
  refG /= sampleCoords.length;
  refB /= sampleCoords.length;

  const [targetR, targetG, targetB] = hexToRgb(bgColor);

  const maxDist = Math.max(12, tolerance * 1.9);
  const featherRange = Math.max(1, feather * 1.25);

  const visited = new Uint8Array(w * h);
  const alphaMask = new Float32Array(w * h); // 1 = keep foreground, 0 = replace with bg
  alphaMask.fill(1);

  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueueIfBg = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    const idx = pos * 4;
    const dr = data[idx] - refR;
    const dg = data[idx + 1] - refG;
    const db = data[idx + 2] - refB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist <= maxDist) {
      alphaMask[pos] = 0;
      queue[tail++] = pos;
    } else if (dist <= maxDist + featherRange) {
      alphaMask[pos] = (dist - maxDist) / featherRange;
    }
  };

  // Seed along top, left, and right edges (leave bottom center protected for clothing)
  for (let x = 0; x < w; x++) {
    enqueueIfBg(x, 0);
  }
  for (let y = 0; y < Math.floor(h * 0.88); y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;

    if (x > 0) enqueueIfBg(x - 1, y);
    if (x < w - 1) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y < h - 1) enqueueIfBg(x, y + 1);
  }

  // Blend replaced pixels
  for (let pos = 0; pos < w * h; pos++) {
    const fgAlpha = alphaMask[pos];
    if (fgAlpha < 0.999) {
      const idx = pos * 4;
      data[idx] = Math.round(data[idx] * fgAlpha + targetR * (1 - fgAlpha));
      data[idx + 1] = Math.round(data[idx + 1] * fgAlpha + targetG * (1 - fgAlpha));
      data[idx + 2] = Math.round(data[idx + 2] * fgAlpha + targetB * (1 - fgAlpha));
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Renders a cropped, rotated, color-adjusted portrait into an offscreen canvas
 * matching the exact target pixel dimensions.
 */
export function renderProcessedPortrait(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  adj: PhotoAdjustments
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = adj.bgMode === 'replace' ? adj.bgColor : '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturate}%)`;

  // Cover-fit source image inside target aspect ratio, then apply zoom/pan/rotation
  const imgAspect = img.naturalWidth / img.naturalHeight;
  const targetAspect = canvas.width / canvas.height;

  let baseDrawW: number;
  let baseDrawH: number;
  if (imgAspect > targetAspect) {
    baseDrawH = canvas.height;
    baseDrawW = baseDrawH * imgAspect;
  } else {
    baseDrawW = canvas.width;
    baseDrawH = baseDrawW / imgAspect;
  }

  const scaledW = baseDrawW * adj.zoom;
  const scaledH = baseDrawH * adj.zoom;

  const panOffsetX = adj.panX * (canvas.width * 0.45);
  const panOffsetY = adj.panY * (canvas.height * 0.45);

  ctx.translate(canvas.width / 2 + panOffsetX, canvas.height / 2 + panOffsetY);
  ctx.rotate((adj.rotation * Math.PI) / 180);
  ctx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
  ctx.restore();

  if (adj.bgMode === 'replace') {
    applyBackgroundReplacement(canvas, adj.bgColor, adj.bgTolerance, adj.bgFeather);
  }

  return canvas;
}

/**
 * Renders the full physical print sheet at 300 DPI (or custom scale DPI) onto an HTMLCanvasElement.
 */
export function renderPrintSheetToCanvas(
  img: HTMLImageElement | null,
  packed: PackedSheetResult,
  adj: PhotoAdjustments,
  settings: SheetSettings,
  targetDpi: number = DPI
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(packed.sheetWidthIn * targetDpi);
  canvas.height = Math.round(packed.sheetHeightIn * targetDpi);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Cache rendered portraits per formatId so identical dimensions render once
  const portraitCache = new Map<string, HTMLCanvasElement>();

  for (const item of packed.placed) {
    const pxX = Math.round(item.xIn * targetDpi);
    const pxY = Math.round(item.yIn * targetDpi);
    const pxW = Math.round(item.wIn * targetDpi);
    const pxH = Math.round(item.hIn * targetDpi);

    if (img) {
      const cacheKey = `${item.formatId}-${pxW}x${pxH}`;
      let portrait = portraitCache.get(cacheKey);
      if (!portrait) {
        portrait = renderProcessedPortrait(img, pxW, pxH, adj);
        portraitCache.set(cacheKey, portrait);
      }
      ctx.drawImage(portrait, pxX, pxY, pxW, pxH);
    } else {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(pxX, pxY, pxW, pxH);
    }

    // Cut guides
    if (settings.cutGuide === 'thin-border') {
      ctx.save();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = Math.max(1, targetDpi / 150);
      ctx.strokeRect(pxX + 0.5, pxY + 0.5, pxW - 1, pxH - 1);
      ctx.restore();
    } else if (settings.cutGuide === 'corner-marks') {
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1, targetDpi / 140);
      const tick = Math.round(targetDpi * 0.07);
      const corners = [
        [pxX, pxY, 1, 1],
        [pxX + pxW, pxY, -1, 1],
        [pxX, pxY + pxH, 1, -1],
        [pxX + pxW, pxY + pxH, -1, -1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * tick);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * tick, cy);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (settings.showSheetLabel && settings.sheetLabel.trim()) {
    ctx.save();
    ctx.fillStyle = '#64748B';
    const fontSize = Math.max(18, Math.round(targetDpi * 0.085));
    ctx.font = `500 ${fontSize}px "Public Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(
      settings.sheetLabel.trim(),
      canvas.width / 2,
      canvas.height - Math.round(targetDpi * 0.08)
    );
    ctx.restore();
  }

  return canvas;
}
