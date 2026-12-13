export type PolaroidPatternId =
  | 'none'
  | 'dots'
  | 'stripes'
  | 'gingham'
  | 'grid'
  | 'confetti'
  | 'hearts'
  | 'stars'
  | 'custom';

export type PolaroidShadowStyle = 'none' | 'drop' | 'curled' | 'drop-curled';

export interface PolaroidShadowConfig {
  shadowStyle: PolaroidShadowStyle;
  shadowColor: string; // hex e.g. #0F172A
  shadowIntensity: number; // 0.15 to 0.85
  insetShadow: boolean;
  photoShadowContrast: number; // 100 (normal) to 165 (deep Polaroid film shadows)
}

export const DEFAULT_SHADOW_CONFIG: PolaroidShadowConfig = {
  shadowStyle: 'none',
  shadowColor: '#0F172A',
  shadowIntensity: 0.35,
  insetShadow: false,
  photoShadowContrast: 100,
};

export interface PolaroidPatternOption {
  id: PolaroidPatternId;
  label: string;
}

export const POLAROID_PATTERN_OPTIONS: PolaroidPatternOption[] = [
  { id: 'none', label: 'Solid (No Pattern)' },
  { id: 'dots', label: 'Polka Dots' },
  { id: 'stripes', label: 'Diagonal Stripes' },
  { id: 'gingham', label: 'Gingham Check' },
  { id: 'grid', label: 'Notebook Grid' },
  { id: 'confetti', label: 'Confetti' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'stars', label: 'Sparkle Stars' },
  { id: 'custom', label: 'Custom Pattern Image' },
];

export interface PolaroidPatternConfig {
  patternId: PolaroidPatternId;
  patternColor: string;
  patternOpacity: number; // 0.1 to 0.9
  patternScale: number; // 0.6 to 1.8
  customPatternUrl: string | null;
  customPatternFit: 'cover' | 'tile';
}

export const DEFAULT_PATTERN_CONFIG: PolaroidPatternConfig = {
  patternId: 'none',
  patternColor: '#64748B',
  patternOpacity: 0.32,
  patternScale: 1.0,
  customPatternUrl: null,
  customPatternFit: 'cover',
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(15, 23, 42, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Renders Drop Shadow and/or Curled Paper Shadow behind the Polaroid card before
 * the card frame background itself is painted.
 */
export function drawPolaroidOuterShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  targetDpi: number,
  shadow: PolaroidShadowConfig
) {
  if (shadow.shadowStyle === 'none') return;

  const alpha = Math.max(0.08, Math.min(0.85, shadow.shadowIntensity));

  // 1. Curled / warped edge shadow along bottom corners
  if (shadow.shadowStyle === 'curled' || shadow.shadowStyle === 'drop-curled') {
    const liftY = Math.max(3, Math.round(0.095 * targetDpi));
    const liftX = Math.max(2, Math.round(0.03 * targetDpi));
    const blur = Math.max(3, Math.round(0.055 * targetDpi));

    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = hexToRgba(shadow.shadowColor, Math.min(0.85, alpha * 1.15));

    // Subtle curled shadow crescent beneath the bottom edge peaking near both corners
    ctx.beginPath();
    ctx.moveTo(cx + cw * 0.03, cy + ch - liftY * 0.25);
    ctx.quadraticCurveTo(cx + cw * 0.5, cy + ch - liftY * 0.15, cx + cw * 0.97, cy + ch - liftY * 0.25);
    ctx.lineTo(cx + cw + liftX, cy + ch + liftY * 0.85);
    ctx.quadraticCurveTo(cx + cw * 0.72, cy + ch + liftY * 0.18, cx + cw * 0.5, cy + ch + liftY * 0.12);
    ctx.quadraticCurveTo(cx + cw * 0.28, cy + ch + liftY * 0.18, cx - liftX, cy + ch + liftY * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 2. Soft offset Drop Shadow behind the card
  if (shadow.shadowStyle === 'drop' || shadow.shadowStyle === 'drop-curled') {
    const offset = Math.max(2, Math.round(0.055 * targetDpi));
    const blur = Math.max(4, Math.round(0.09 * targetDpi));

    ctx.save();
    ctx.shadowColor = hexToRgba(shadow.shadowColor, alpha);
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = offset;
    ctx.shadowOffsetY = offset;
    ctx.fillStyle = hexToRgba(shadow.shadowColor, 0.02);
    ctx.fillRect(cx, cy, cw, ch);
    ctx.restore();
  }
}

/**
 * Renders a subtle recessed Inset Shadow inside the inner Polaroid photo window
 * to give a layered, die-cut frame look.
 */
export function drawPolaroidInsetShadow(
  ctx: CanvasRenderingContext2D,
  ix: number,
  iy: number,
  iw: number,
  ih: number,
  targetDpi: number
) {
  const depth = Math.max(4, Math.round(0.075 * targetDpi));
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();

  // Top edge inner shadow
  const topGrad = ctx.createLinearGradient(ix, iy, ix, iy + depth);
  topGrad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
  topGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(ix, iy, iw, depth);

  // Left edge inner shadow
  const leftGrad = ctx.createLinearGradient(ix, iy, ix + depth, iy);
  leftGrad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  leftGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(ix, iy, depth, ih);

  // Subtle right & bottom edge shadow
  const rightGrad = ctx.createLinearGradient(ix + iw - depth * 0.6, iy, ix + iw, iy);
  rightGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  rightGrad.addColorStop(1, 'rgba(15, 23, 42, 0.14)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(ix + iw - depth * 0.6, iy, depth * 0.6, ih);

  const botGrad = ctx.createLinearGradient(ix, iy + ih - depth * 0.6, ix, iy + ih);
  botGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  botGrad.addColorStop(1, 'rgba(15, 23, 42, 0.14)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(ix, iy + ih - depth * 0.6, iw, depth * 0.6);

  // Crisp inner die-cut edge hairline
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.lineWidth = Math.max(1, targetDpi / 200);
  ctx.strokeRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1);

  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  const topCurveHeight = size * 0.3;
  ctx.moveTo(0, topCurveHeight);
  ctx.bezierCurveTo(0, 0, -size / 2, 0, -size / 2, topCurveHeight);
  ctx.bezierCurveTo(-size / 2, (size + topCurveHeight) / 2, 0, (size + topCurveHeight) / 1.35, 0, size);
  ctx.bezierCurveTo(0, (size + topCurveHeight) / 1.35, size / 2, (size + topCurveHeight) / 2, size / 2, topCurveHeight);
  ctx.bezierCurveTo(size / 2, 0, 0, 0, 0, topCurveHeight);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.34;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawPolaroidCardBackground(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  baseHex: string,
  targetDpi: number,
  config: PolaroidPatternConfig,
  customImg: HTMLImageElement | null
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx, cy, cw, ch);
  ctx.clip();

  // Base solid frame background
  ctx.fillStyle = baseHex;
  ctx.fillRect(cx, cy, cw, ch);

  if (config.patternId === 'none') {
    ctx.restore();
    return;
  }

  const unit = targetDpi * config.patternScale;

  if (config.patternId === 'custom' && customImg) {
    ctx.globalAlpha = Math.max(0.1, Math.min(1, config.patternOpacity + 0.35));
    if (config.customPatternFit === 'tile') {
      const tileW = Math.max(24, Math.round(0.85 * unit));
      const tileH = Math.max(
        24,
        Math.round(tileW * (customImg.naturalHeight / Math.max(1, customImg.naturalWidth)))
      );
      for (let ty = cy; ty < cy + ch; ty += tileH) {
        for (let tx = cx; tx < cx + cw; tx += tileW) {
          ctx.drawImage(customImg, tx, ty, tileW, tileH);
        }
      }
    } else {
      const scale = Math.max(cw / customImg.naturalWidth, ch / customImg.naturalHeight);
      const dw = customImg.naturalWidth * scale;
      const dh = customImg.naturalHeight * scale;
      ctx.drawImage(customImg, cx + (cw - dw) / 2, cy + (ch - dh) / 2, dw, dh);
    }
    ctx.restore();
    return;
  }

  ctx.globalAlpha = config.patternOpacity;
  ctx.fillStyle = config.patternColor;
  ctx.strokeStyle = config.patternColor;

  if (config.patternId === 'dots') {
    const step = Math.max(8, 0.22 * unit);
    const r = Math.max(1.5, 0.032 * unit);
    let row = 0;
    for (let y = cy + step * 0.4; y < cy + ch + step; y += step * 0.85) {
      const offset = row % 2 === 1 ? step * 0.5 : 0;
      for (let x = cx - step + offset; x < cx + cw + step; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      row++;
    }
  } else if (config.patternId === 'stripes') {
    const step = Math.max(8, 0.22 * unit);
    ctx.lineWidth = Math.max(2, 0.065 * unit);
    const diag = cw + ch;
    ctx.beginPath();
    for (let d = -ch; d < diag; d += step) {
      ctx.moveTo(cx + d, cy);
      ctx.lineTo(cx + d - ch, cy + ch);
    }
    ctx.stroke();
  } else if (config.patternId === 'gingham') {
    const step = Math.max(10, 0.26 * unit);
    const band = step * 0.5;
    for (let x = cx; x < cx + cw; x += step) {
      ctx.fillRect(x, cy, band, ch);
    }
    for (let y = cy; y < cy + ch; y += step) {
      ctx.fillRect(cx, y, cw, band);
    }
  } else if (config.patternId === 'grid') {
    const step = Math.max(8, 0.18 * unit);
    ctx.lineWidth = Math.max(1, 0.014 * unit);
    ctx.beginPath();
    for (let x = cx + step; x < cx + cw; x += step) {
      ctx.moveTo(x, cy);
      ctx.lineTo(x, cy + ch);
    }
    for (let y = cy + step; y < cy + ch; y += step) {
      ctx.moveTo(cx, y);
      ctx.lineTo(cx + cw, y);
    }
    ctx.stroke();
  } else if (config.patternId === 'confetti') {
    const step = Math.max(10, 0.22 * unit);
    const palette = [config.patternColor, '#F59E0B', '#EC4899', '#3B82F6', '#10B981'];
    let idx = 0;
    for (let gy = cy + step * 0.35; gy < cy + ch; gy += step) {
      for (let gx = cx + step * 0.35; gx < cx + cw; gx += step) {
        const jx = ((idx * 37) % 13) / 13 - 0.5;
        const jy = ((idx * 53) % 11) / 11 - 0.5;
        const px = gx + jx * step * 0.55;
        const py = gy + jy * step * 0.55;
        const angle = ((idx * 41) % 180) * (Math.PI / 180);
        ctx.fillStyle = palette[idx % palette.length];
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        if (idx % 3 === 0) {
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1.5, 0.025 * unit), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const rw = Math.max(3, 0.06 * unit);
          const rh = Math.max(1.5, 0.026 * unit);
          ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
        }
        ctx.restore();
        idx++;
      }
    }
  } else if (config.patternId === 'hearts') {
    const step = Math.max(12, 0.28 * unit);
    const size = Math.max(5, 0.095 * unit);
    let row = 0;
    for (let y = cy + step * 0.3; y < cy + ch + step; y += step * 0.9) {
      const offset = row % 2 === 1 ? step * 0.5 : 0;
      for (let x = cx - step + offset; x < cx + cw + step; x += step) {
        drawHeart(ctx, x, y, size);
      }
      row++;
    }
  } else if (config.patternId === 'stars') {
    const step = Math.max(12, 0.28 * unit);
    const r = Math.max(3, 0.06 * unit);
    let row = 0;
    for (let y = cy + step * 0.4; y < cy + ch + step; y += step * 0.9) {
      const offset = row % 2 === 1 ? step * 0.5 : 0;
      for (let x = cx - step + offset; x < cx + cw + step; x += step) {
        drawFourPointStar(ctx, x, y, row % 2 === 0 ? r : r * 0.72);
      }
      row++;
    }
  }

  ctx.restore();
}
