export type PhotoboothLayoutId =
  | 'layout-a'
  | 'layout-b'
  | 'layout-c'
  | 'layout-d'
  | 'layout-e'
  | 'layout-f'
  | 'layout-g'
  | 'layout-h'
  | 'layout-i'
  | 'layout-j'
  | 'layout-k'
  | 'layout-l'
  | 'layout-m'
  | 'layout-n'
  | 'layout-o';

export interface PhotoboothLayoutSpec {
  id: PhotoboothLayoutId;
  code: string;
  sizeLabel: string;
  shotsPerStrip: number;
  wIn: number;
  hIn: number;
  hasSecondaryText: boolean;
}

export const PHOTOBOOTH_REFERENCE_IMAGE_URL = '/assets/aistudio/image_78f908bb.png';

export const PHOTOBOOTH_LAYOUTS: PhotoboothLayoutSpec[] = [
  { id: 'layout-a', code: 'Layout A', sizeLabel: '6×2 Strip', shotsPerStrip: 3, wIn: 2, hIn: 6, hasSecondaryText: false },
  { id: 'layout-b', code: 'Layout B', sizeLabel: '6×2 Strip', shotsPerStrip: 3, wIn: 2, hIn: 6, hasSecondaryText: true },
  { id: 'layout-c', code: 'Layout C', sizeLabel: '6×2 Strip', shotsPerStrip: 3, wIn: 2, hIn: 6, hasSecondaryText: false },
  { id: 'layout-d', code: 'Layout D', sizeLabel: '6×2 Strip', shotsPerStrip: 4, wIn: 2, hIn: 6, hasSecondaryText: false },
  { id: 'layout-e', code: 'Layout E', sizeLabel: '6×2 Strip', shotsPerStrip: 4, wIn: 2, hIn: 6, hasSecondaryText: false },
  { id: 'layout-f', code: 'Layout F', sizeLabel: '6×2 Strip', shotsPerStrip: 2, wIn: 2, hIn: 6, hasSecondaryText: true },
  { id: 'layout-g', code: 'Layout G', sizeLabel: '6×2 Strip', shotsPerStrip: 2, wIn: 2, hIn: 6, hasSecondaryText: true },
  { id: 'layout-h', code: 'Layout H', sizeLabel: '6×2 Strip', shotsPerStrip: 2, wIn: 6, hIn: 2, hasSecondaryText: false },
  { id: 'layout-i', code: 'Layout I', sizeLabel: '6×4 Strip', shotsPerStrip: 1, wIn: 6, hIn: 4, hasSecondaryText: false },
  { id: 'layout-j', code: 'Layout J', sizeLabel: '6×4 Strip', shotsPerStrip: 4, wIn: 6, hIn: 4, hasSecondaryText: false },
  { id: 'layout-k', code: 'Layout K', sizeLabel: '6×4 Strip', shotsPerStrip: 3, wIn: 6, hIn: 4, hasSecondaryText: false },
  { id: 'layout-l', code: 'Layout L', sizeLabel: '6×4 Strip', shotsPerStrip: 3, wIn: 6, hIn: 4, hasSecondaryText: false },
  { id: 'layout-m', code: 'Layout M', sizeLabel: '6×4 Strip', shotsPerStrip: 2, wIn: 6, hIn: 4, hasSecondaryText: true },
  { id: 'layout-n', code: 'Layout N', sizeLabel: '6×4 Strip', shotsPerStrip: 4, wIn: 6, hIn: 4, hasSecondaryText: false },
  { id: 'layout-o', code: 'Layout O', sizeLabel: '6×4 Strip', shotsPerStrip: 2, wIn: 4, hIn: 6, hasSecondaryText: false },
];

export interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextSlotRect extends BoxRect {
  role: 'primary' | 'secondary';
}

export interface ComputedPhotoboothBoxes {
  photos: BoxRect[];
  texts: TextSlotRect[];
}

export function computePhotoboothBoxes(
  layoutId: PhotoboothLayoutId,
  originX: number,
  originY: number,
  cardW: number,
  cardH: number,
  pad: number,
  gap: number
): ComputedPhotoboothBoxes {
  const ix = originX + pad;
  const iy = originY + pad;
  const iw = Math.max(10, cardW - pad * 2);
  const ih = Math.max(10, cardH - pad * 2);

  const stackVertical = (startY: number, totalH: number, count: number): BoxRect[] => {
    const ch = (totalH - gap * (count - 1)) / count;
    return Array.from({ length: count }, (_, i) => ({
      x: ix,
      y: startY + i * (ch + gap),
      w: iw,
      h: Math.max(4, ch),
    }));
  };

  switch (layoutId) {
    case 'layout-a': {
      const botH = ih * 0.22;
      const photosH = ih - botH - gap;
      return {
        photos: stackVertical(iy, photosH, 3),
        texts: [{ x: ix, y: iy + photosH + gap, w: iw, h: botH, role: 'primary' }],
      };
    }

    case 'layout-b': {
      const topH = ih * 0.13;
      const botH = ih * 0.15;
      const photosH = ih - topH - botH - gap * 2;
      return {
        photos: stackVertical(iy + topH + gap, photosH, 3),
        texts: [
          { x: ix, y: iy, w: iw, h: topH, role: 'secondary' },
          { x: ix, y: iy + topH + gap + photosH + gap, w: iw, h: botH, role: 'primary' },
        ],
      };
    }

    case 'layout-c': {
      const topH = ih * 0.22;
      const photosH = ih - topH - gap;
      return {
        photos: stackVertical(iy + topH + gap, photosH, 3),
        texts: [{ x: ix, y: iy, w: iw, h: topH, role: 'primary' }],
      };
    }

    case 'layout-d': {
      const botH = ih * 0.11;
      const photosH = ih - botH - gap;
      return {
        photos: stackVertical(iy, photosH, 4),
        texts: [{ x: ix, y: iy + photosH + gap, w: iw, h: botH, role: 'primary' }],
      };
    }

    case 'layout-e': {
      const topH = ih * 0.11;
      const photosH = ih - topH - gap;
      return {
        photos: stackVertical(iy + topH + gap, photosH, 4),
        texts: [{ x: ix, y: iy, w: iw, h: topH, role: 'primary' }],
      };
    }

    case 'layout-f': {
      const topH = ih * 0.22;
      const botH = ih * 0.14;
      const photosH = ih - topH - botH - gap * 2;
      return {
        photos: stackVertical(iy + topH + gap, photosH, 2),
        texts: [
          { x: ix, y: iy, w: iw, h: topH, role: 'primary' },
          { x: ix, y: iy + topH + gap + photosH + gap, w: iw, h: botH, role: 'secondary' },
        ],
      };
    }

    case 'layout-g': {
      const topH = ih * 0.14;
      const botH = ih * 0.22;
      const photosH = ih - topH - botH - gap * 2;
      return {
        photos: stackVertical(iy + topH + gap, photosH, 2),
        texts: [
          { x: ix, y: iy, w: iw, h: topH, role: 'secondary' },
          { x: ix, y: iy + topH + gap + photosH + gap, w: iw, h: botH, role: 'primary' },
        ],
      };
    }

    case 'layout-h': {
      const rightW = iw * 0.28;
      const photosW = iw - rightW - gap;
      const photoW = (photosW - gap) / 2;
      return {
        photos: [
          { x: ix, y: iy, w: photoW, h: ih },
          { x: ix + photoW + gap, y: iy, w: photoW, h: ih },
        ],
        texts: [{ x: ix + photosW + gap, y: iy, w: rightW, h: ih, role: 'primary' }],
      };
    }

    case 'layout-i': {
      const botH = ih * 0.13;
      const photoH = ih - botH - gap;
      return {
        photos: [{ x: ix, y: iy, w: iw, h: photoH }],
        texts: [{ x: ix, y: iy + photoH + gap, w: iw, h: botH, role: 'primary' }],
      };
    }

    case 'layout-j': {
      const topH = (ih - gap) * 0.57;
      const botH = ih - gap - topH;
      const topLeftW = (iw - gap) * 0.65;
      const topRightW = iw - gap - topLeftW;
      const botW = (iw - gap * 2) / 3;
      return {
        photos: [
          { x: ix, y: iy, w: topLeftW, h: topH },
          { x: ix, y: iy + topH + gap, w: botW, h: botH },
          { x: ix + botW + gap, y: iy + topH + gap, w: botW, h: botH },
          { x: ix + (botW + gap) * 2, y: iy + topH + gap, w: botW, h: botH },
        ],
        texts: [{ x: ix + topLeftW + gap, y: iy, w: topRightW, h: topH, role: 'primary' }],
      };
    }

    case 'layout-k': {
      const colW = (iw - gap) / 2;
      const rowH = (ih - gap) / 2;
      return {
        photos: [
          { x: ix, y: iy, w: colW, h: rowH },
          { x: ix, y: iy + rowH + gap, w: colW, h: rowH },
          { x: ix + colW + gap, y: iy + rowH + gap, w: colW, h: rowH },
        ],
        texts: [{ x: ix + colW + gap, y: iy, w: colW, h: rowH, role: 'primary' }],
      };
    }

    case 'layout-l': {
      const colW = (iw - gap) / 2;
      const rowH = (ih - gap) / 2;
      return {
        photos: [
          { x: ix + colW + gap, y: iy, w: colW, h: rowH },
          { x: ix, y: iy + rowH + gap, w: colW, h: rowH },
          { x: ix + colW + gap, y: iy + rowH + gap, w: colW, h: rowH },
        ],
        texts: [{ x: ix, y: iy, w: colW, h: rowH, role: 'primary' }],
      };
    }

    case 'layout-m': {
      const topH = ih * 0.16;
      const botH = ih * 0.16;
      const photosH = ih - topH - botH - gap * 2;
      const colW = (iw - gap) / 2;
      return {
        photos: [
          { x: ix, y: iy + topH + gap, w: colW, h: photosH },
          { x: ix + colW + gap, y: iy + topH + gap, w: colW, h: photosH },
        ],
        texts: [
          { x: ix, y: iy, w: iw, h: topH, role: 'primary' },
          { x: ix, y: iy + topH + gap + photosH + gap, w: iw, h: botH, role: 'secondary' },
        ],
      };
    }

    case 'layout-n': {
      const botH = ih * 0.13;
      const gridH = ih - botH - gap;
      const colW = (iw - gap) / 2;
      const rowH = (gridH - gap) / 2;
      return {
        photos: [
          { x: ix, y: iy, w: colW, h: rowH },
          { x: ix + colW + gap, y: iy, w: colW, h: rowH },
          { x: ix, y: iy + rowH + gap, w: colW, h: rowH },
          { x: ix + colW + gap, y: iy + rowH + gap, w: colW, h: rowH },
        ],
        texts: [{ x: ix, y: iy + gridH + gap, w: iw, h: botH, role: 'primary' }],
      };
    }

    case 'layout-o': {
      const botH = ih * 0.15;
      const photosH = ih - botH - gap;
      return {
        photos: stackVertical(iy, photosH, 2),
        texts: [{ x: ix, y: iy + photosH + gap, w: iw, h: botH, role: 'primary' }],
      };
    }
  }
}
