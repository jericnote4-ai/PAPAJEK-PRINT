import { MM_PER_INCH } from './rushIdEngine';

export type PolaroidRefSizeId =
  | 'polaroid-go'
  | 'instax-mini'
  | 'instax-square'
  | 'instax-wide-h'
  | 'instax-wide-v'
  | 'polaroid-classic';

export type PolaroidPaperId = '4r' | '5r' | 'a4' | 'letter' | 'legal';

export interface PolaroidRefSpec {
  id: PolaroidRefSizeId;
  name: string;
  cardLabel: string;
  imageLabel: string;
  cardWmm: number;
  cardHmm: number;
  imgWmm: number;
  imgHmm: number;
  // Margins inside card in mm
  padLeftMm: number;
  padTopMm: number;
}

/**
 * Exact physical measurements from the uploaded Polaroid / Instax reference chart
 * (/assets/aistudio/image_f4b54178.png).
 */
export const POLAROID_REF_SIZES: PolaroidRefSpec[] = [
  {
    id: 'polaroid-go',
    name: 'Polaroid Go',
    cardLabel: '53.9 × 66.6 mm',
    imageLabel: 'Image: 46 × 47 mm',
    cardWmm: 53.9,
    cardHmm: 66.6,
    imgWmm: 46,
    imgHmm: 47,
    padLeftMm: (53.9 - 46) / 2,
    padTopMm: 4.0,
  },
  {
    id: 'instax-mini',
    name: 'Instax Mini',
    cardLabel: '54 × 85 mm',
    imageLabel: 'Image: 46 × 62 mm',
    cardWmm: 54,
    cardHmm: 85,
    imgWmm: 46,
    imgHmm: 62,
    padLeftMm: (54 - 46) / 2,
    padTopMm: 5.0,
  },
  {
    id: 'instax-square',
    name: 'Instax Square',
    cardLabel: '72 × 86 mm',
    imageLabel: 'Image: 62 × 62 mm',
    cardWmm: 72,
    cardHmm: 86,
    imgWmm: 62,
    imgHmm: 62,
    padLeftMm: (72 - 62) / 2,
    padTopMm: 6.0,
  },
  {
    id: 'instax-wide-h',
    name: 'Instax Wide (Horizontal)',
    cardLabel: '108 × 85 mm',
    imageLabel: 'Image: 99 × 62 mm',
    cardWmm: 108,
    cardHmm: 85,
    imgWmm: 99,
    imgHmm: 62,
    padLeftMm: (108 - 99) / 2,
    padTopMm: 5.5,
  },
  {
    id: 'instax-wide-v',
    name: 'Instax Wide (Vertical)',
    cardLabel: '85 × 108 mm',
    imageLabel: 'Image: 62 × 99 mm',
    cardWmm: 85,
    cardHmm: 108,
    imgWmm: 62,
    imgHmm: 99,
    padLeftMm: 5.5,
    padTopMm: (108 - 99) / 2,
  },
  {
    id: 'polaroid-classic',
    name: 'Polaroid',
    cardLabel: '88 × 107 mm',
    imageLabel: 'Image: 79 × 79 mm',
    cardWmm: 88,
    cardHmm: 107,
    imgWmm: 79,
    imgHmm: 79,
    padLeftMm: (88 - 79) / 2,
    padTopMm: 5.0,
  },
];

export const POLAROID_PAPERS: Record<
  PolaroidPaperId,
  { label: string; shortLabel: string; wIn: number; hIn: number }
> = {
  '4r': { label: '4R (4 × 6 in)', shortLabel: '4R', wIn: 4, hIn: 6 },
  '5r': { label: '5R (5 × 7 in)', shortLabel: '5R', wIn: 5, hIn: 7 },
  a4: { label: 'A4 (210 × 297 mm)', shortLabel: 'A4', wIn: 210 / MM_PER_INCH, hIn: 297 / MM_PER_INCH },
  letter: { label: 'Letter (8.5 × 11 in)', shortLabel: 'Letter', wIn: 8.5, hIn: 11 },
  legal: { label: 'Legal (8.5 × 14 in)', shortLabel: 'Legal', wIn: 8.5, hIn: 14 },
};

export type PolaroidPhotoFitMode = 'fill' | 'fit' | 'stretch' | 'center';

export interface PolaroidCropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export const FULL_POLAROID_CROP: PolaroidCropRect = { x: 0, y: 0, w: 1, h: 1 };

export interface UploadedPolaroidPhoto {
  id: string;
  name: string;
  dataUrl: string;
  originalDataUrl?: string;
  rotation?: number;
  cropRect?: PolaroidCropRect;
  fitMode?: PolaroidPhotoFitMode;
  panX?: number;
  panY?: number;
  zoom?: number;
  caption: string;
}

export const POLAROID_REFERENCE_IMAGE_URL = '/assets/aistudio/image_f4b54178.png';

/**
 * Draws an uploaded photo inside a Polaroid photo window (ix, iy, iw, ih)
 * respecting Fit / Fill / Stretch / Center framing, zoom, and pan offsets.
 */
export function drawPolaroidPhotoInWindow(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  ix: number,
  iy: number,
  iw: number,
  ih: number,
  photo: Pick<UploadedPolaroidPhoto, 'fitMode' | 'panX' | 'panY' | 'zoom'>,
  backdropColor = '#FFFFFF'
) {
  const fitMode: PolaroidPhotoFitMode = photo.fitMode ?? 'fill';
  const zoom = Math.max(0.4, Math.min(3, photo.zoom ?? 1));
  const panX = Math.max(-1.25, Math.min(1.25, photo.panX ?? 0));
  const panY = Math.max(-1.25, Math.min(1.25, photo.panY ?? 0));

  // Clean backdrop for Fit, Center, or panned edges
  ctx.fillStyle = backdropColor;
  ctx.fillRect(ix, iy, iw, ih);

  const srcW = Math.max(1, img.naturalWidth);
  const srcH = Math.max(1, img.naturalHeight);

  let dw = iw;
  let dh = ih;

  if (fitMode === 'fill') {
    const scale = Math.max(iw / srcW, ih / srcH) * zoom;
    dw = srcW * scale;
    dh = srcH * scale;
  } else if (fitMode === 'fit') {
    const scale = Math.min(iw / srcW, ih / srcH) * zoom;
    dw = srcW * scale;
    dh = srcH * scale;
  } else if (fitMode === 'stretch') {
    dw = iw * zoom;
    dh = ih * zoom;
  } else if (fitMode === 'center') {
    const scale = Math.min(iw / srcW, ih / srcH) * 0.82 * zoom;
    dw = srcW * scale;
    dh = srcH * scale;
  }

  const drawX = ix + (iw - dw) / 2 + panX * iw;
  const drawY = iy + (ih - dh) / 2 + panY * ih;

  ctx.drawImage(img, drawX, drawY, dw, dh);
}

