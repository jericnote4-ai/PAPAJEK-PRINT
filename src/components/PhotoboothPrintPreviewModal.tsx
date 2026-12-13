import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Crop,
  Download,
  ImagePlus,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { usePrintWithDashboardReturn } from '../hooks/usePrintProgress';
import {
  PHOTOBOOTH_LAYOUTS,
  PhotoboothLayoutId,
  computePhotoboothBoxes,
} from '../utils/photoboothLayouts';
import {
  DEFAULT_PATTERN_CONFIG,
  DEFAULT_SHADOW_CONFIG,
  POLAROID_PATTERN_OPTIONS,
  PolaroidPatternConfig,
  PolaroidPatternId,
  PolaroidShadowConfig,
  PolaroidShadowStyle,
  drawPolaroidCardBackground,
  drawPolaroidInsetShadow,
  drawPolaroidOuterShadow,
} from '../utils/polaroidPatterns';
import {
  POLAROID_PAPERS,
  PolaroidPaperId,
  PolaroidPhotoFitMode,
  UploadedPolaroidPhoto,
  drawPolaroidPhotoInWindow,
} from '../utils/polaroidSpecs';
import {
  PrinterColorMode,
  PrinterPaperType,
  PrinterQualityId,
  ShopSettings,
} from '../types/rushId';
import {
  applyGrayscaleToCanvas,
  executeModulePrint,
  getQualityDpi,
  getShopPrintPreferences,
  resolveModulePrinter,
} from '../utils/printerPrefs';
import { MM_PER_INCH } from '../utils/rushIdEngine';
import { ModulePrinterBar } from './ModulePrinterBar';
import { PhotoboothInitialSetup, PhotoboothThemeId } from './PhotoboothSetupModal';
import { PolaroidCropModal } from './PolaroidCropModal';
import { PrintingOverlay } from './PrintingOverlay';

const BOOTH_THEMES: Record<
  PhotoboothThemeId,
  { label: string; bg: string; text: string; muted: string }
> = {
  white: { label: 'Classic White', bg: '#FFFFFF', text: '#0F172A', muted: '#475569' },
  black: { label: 'Matte Black', bg: '#0F172A', text: '#F8FAFC', muted: '#94A3B8' },
  cream: { label: 'Warm Cream', bg: '#FAF7F0', text: '#44403C', muted: '#78716C' },
  blush: { label: 'Soft Blush', bg: '#FFF1F2', text: '#881337', muted: '#9F1239' },
};

type CutBorderMode = 'sides' | 'outside-ticks' | 'full' | 'none';

interface PhotoboothPrintPreviewModalProps {
  setup: PhotoboothInitialSetup | null;
  shopSettings: ShopSettings;
  onOpenPrinterSettings?: () => void;
  onClose: () => void;
  onBackToSetup: (currentSetup: PhotoboothInitialSetup) => void;
}

export const PhotoboothPrintPreviewModal: React.FC<PhotoboothPrintPreviewModalProps> = ({
  setup,
  shopSettings,
  onOpenPrinterSettings,
  onClose,
  onBackToSetup,
}) => {
  const patternInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [photos, setPhotos] = useState<UploadedPolaroidPhoto[]>([]);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [framingScope, setFramingScope] = useState<'all' | 'selected'>('all');
  const [cropTarget, setCropTarget] = useState<{
    photoId: string;
    slotAspect: number;
    slotLabel: string;
  } | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<{ stripIdx: number; boxIdx: number } | null>(null);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState<boolean>(false);

  const [layoutId, setLayoutId] = useState<PhotoboothLayoutId>('layout-a');
  const [paperId, setPaperId] = useState<PolaroidPaperId>('4r');
  const [themeId, setThemeId] = useState<PhotoboothThemeId>('white');
  const [footerText, setFooterText] = useState<string>('');
  const [secondaryText, setSecondaryText] = useState<string>('');
  const [gapMm, setGapMm] = useState<number>(2.5);
  const [duplicateStrip, setDuplicateStrip] = useState<boolean>(true);
  const [cutBorderMode, setCutBorderMode] = useState<CutBorderMode>('none');
  const [patternConfig, setPatternConfig] = useState<PolaroidPatternConfig>(DEFAULT_PATTERN_CONFIG);
  const [shadowConfig, setShadowConfig] = useState<PolaroidShadowConfig>(DEFAULT_SHADOW_CONFIG);
  const [customPatternImg, setCustomPatternImg] = useState<HTMLImageElement | null>(null);
  const [activeSheet, setActiveSheet] = useState<number>(0);

  const initialPrefs = getShopPrintPreferences(shopSettings);
  const [printerName, setPrinterName] = useState<string>(
    () => resolveModulePrinter(initialPrefs, 'photobooth').printerName
  );
  const [paperType, setPaperType] = useState<PrinterPaperType>(initialPrefs.paperType);
  const [colorMode, setColorMode] = useState<PrinterColorMode>(initialPrefs.colorMode);
  const [quality, setQuality] = useState<PrinterQualityId>(initialPrefs.quality);

  const [loadedByUrl, setLoadedByUrl] = useState<Record<string, HTMLImageElement>>({});
  const [printDataUrls, setPrintDataUrls] = useState<string[]>([]);

  const dragRef = useRef<{
    photoId: string;
    slotAspect: number;
    slotLabel: string;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    photoDisplayW: number;
    photoDisplayH: number;
    maxMovedPx: number;
  } | null>(null);

  const { printingOpen, progress, label, runPrintJob, returnImmediately } =
    usePrintWithDashboardReturn(onClose);

  useEffect(() => {
    const prefs = getShopPrintPreferences(shopSettings);
    setPrinterName(resolveModulePrinter(prefs, 'photobooth').printerName);
    setPaperType(prefs.paperType);
    setColorMode(prefs.colorMode);
    setQuality(prefs.quality);
  }, [shopSettings, setup]);

  useEffect(() => {
    if (!setup) {
      setPhotos([]);
      setSelectedPhotoId(null);
      setCropTarget(null);
      setPrintDataUrls([]);
      return;
    }
    setPhotos(setup.photos);
    setSelectedPhotoId(setup.photos[0]?.id ?? null);
    setCropTarget(null);
    setLayoutId(setup.layoutId);
    setPaperId(setup.paperId);
    setThemeId(setup.themeId);
    setFooterText(setup.footerText);
    setSecondaryText(setup.secondaryText);
    setShadowConfig(setup.shadowConfig || DEFAULT_SHADOW_CONFIG);
    setActiveSheet(0);
  }, [setup]);

  useEffect(() => {
    if (photos.length === 0) return;
    let cancelled = false;
    const urlsToLoad = Array.from(
      new Set(photos.map((p) => p.dataUrl).filter((url) => url && !loadedByUrl[url]))
    );
    if (urlsToLoad.length === 0) return;

    urlsToLoad.forEach((url) => {
      const im = new Image();
      im.onload = () => {
        if (cancelled) return;
        setLoadedByUrl((prev) => (prev[url] ? prev : { ...prev, [url]: im }));
      };
      im.src = url;
    });

    return () => {
      cancelled = true;
    };
  }, [photos, loadedByUrl]);

  useEffect(() => {
    if (!patternConfig.customPatternUrl) {
      setCustomPatternImg(null);
      return;
    }
    const im = new Image();
    im.onload = () => setCustomPatternImg(im);
    im.src = patternConfig.customPatternUrl;
  }, [patternConfig.customPatternUrl]);

  const layout = useMemo(
    () => PHOTOBOOTH_LAYOUTS.find((l) => l.id === layoutId) ?? PHOTOBOOTH_LAYOUTS[0],
    [layoutId]
  );

  // Compute how many strips fit on the chosen paper
  const packing = useMemo(() => {
    const paper = POLAROID_PAPERS[paperId];
    const tryOrient = (sw: number, sh: number) => {
      const cols = Math.max(0, Math.floor((sw + 0.01) / layout.wIn));
      const rows = Math.max(0, Math.floor((sh + 0.01) / layout.hIn));
      return { sw, sh, cols, rows, capacity: cols * rows };
    };
    const p = tryOrient(Math.min(paper.wIn, paper.hIn), Math.max(paper.wIn, paper.hIn));
    const l = tryOrient(Math.max(paper.wIn, paper.hIn), Math.min(paper.wIn, paper.hIn));
    return l.capacity > p.capacity ? l : p;
  }, [paperId, layout]);

  // Group uploaded photos into strips
  const strips = useMemo(() => {
    if (photos.length === 0) return [] as UploadedPolaroidPhoto[][];
    const list: UploadedPolaroidPhoto[][] = [];
    for (let i = 0; i < photos.length; i += layout.shotsPerStrip) {
      const stripShots: UploadedPolaroidPhoto[] = [];
      for (let s = 0; s < layout.shotsPerStrip; s++) {
        stripShots.push(photos[(i + s) % photos.length]);
      }
      list.push(stripShots);
    }
    return list;
  }, [photos, layout.shotsPerStrip]);

  // Group strips onto sheets
  const sheets = useMemo(() => {
    if (strips.length === 0 || packing.capacity === 0) return [] as UploadedPolaroidPhoto[][][];
    if (duplicateStrip && strips.length === 1 && packing.capacity > 1) {
      return [Array.from({ length: packing.capacity }, () => strips[0])];
    }
    const pages: UploadedPolaroidPhoto[][][] = [];
    for (let i = 0; i < strips.length; i += packing.capacity) {
      pages.push(strips.slice(i, i + packing.capacity));
    }
    return pages;
  }, [strips, packing.capacity, duplicateStrip]);

  const safeSheetIdx = Math.min(activeSheet, Math.max(0, sheets.length - 1));
  const currentSheetStrips = sheets[safeSheetIdx] ?? [];

  const selectedPhoto = useMemo(
    () => photos.find((p) => p.id === selectedPhotoId) ?? photos[0] ?? null,
    [photos, selectedPhotoId]
  );

  const cropTargetPhoto = useMemo(
    () => (cropTarget ? photos.find((p) => p.id === cropTarget.photoId) ?? null : null),
    [photos, cropTarget]
  );

  const defaultSlotAspect = useMemo(() => {
    const boxes = computePhotoboothBoxes(
      layout.id,
      0,
      0,
      layout.wIn,
      layout.hIn,
      0.14,
      gapMm / MM_PER_INCH
    );
    const first = boxes.photos[0];
    return first ? first.w / Math.max(0.05, first.h) : 4 / 3;
  }, [layout, gapMm]);

  const drawBoothSheetToCanvas = useCallback(
    (
      canvas: HTMLCanvasElement,
      sheetStrips: UploadedPolaroidPhoto[][],
      targetDpi: number,
      interactive: boolean
    ) => {
      canvas.width = Math.max(10, Math.round(packing.sw * targetDpi));
      canvas.height = Math.max(10, Math.round(packing.sh * targetDpi));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (packing.capacity === 0) return;

      const theme = BOOTH_THEMES[themeId];
      const stripW = Math.round(layout.wIn * targetDpi);
      const stripH = Math.round(layout.hIn * targetDpi);
      const totalGridW = packing.cols * stripW;
      const totalGridH = packing.rows * stripH;
      const startX = Math.round((canvas.width - totalGridW) / 2);
      const startY = Math.round((canvas.height - totalGridH) / 2);

      const pad = Math.round(0.14 * targetDpi);
      const gap = Math.round((gapMm / MM_PER_INCH) * targetDpi);

      sheetStrips.forEach((stripShots, sIdx) => {
        const col = sIdx % packing.cols;
        const row = Math.floor(sIdx / packing.cols);
        const sx = startX + col * stripW;
        const sy = startY + row * stripH;

        drawPolaroidCardBackground(
          ctx,
          sx,
          sy,
          stripW,
          stripH,
          theme.bg,
          targetDpi,
          patternConfig,
          customPatternImg
        );

        const boxes = computePhotoboothBoxes(layout.id, sx, sy, stripW, stripH, pad, gap);

        boxes.photos.forEach((box, idx) => {
          const photo = stripShots[idx];
          const img = photo ? loadedByUrl[photo.dataUrl] : undefined;
          const bx = Math.round(box.x);
          const by = Math.round(box.y);
          const bw = Math.round(box.w);
          const bh = Math.round(box.h);

          // Outer Drop Shadow & Curled Edge Shadow behind each photo slot on the strip
          drawPolaroidOuterShadow(ctx, bx, by, bw, bh, targetDpi, shadowConfig);

          if (img && photo) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(bx, by, bw, bh);
            ctx.clip();
            if (shadowConfig.photoShadowContrast > 100) {
              const darken = Math.max(88, 100 - (shadowConfig.photoShadowContrast - 100) * 0.14);
              ctx.filter = `contrast(${shadowConfig.photoShadowContrast}%) brightness(${darken}%)`;
            }
            drawPolaroidPhotoInWindow(ctx, img, bx, by, bw, bh, photo, theme.bg);
            ctx.restore();
          } else {
            ctx.fillStyle = '#E2E8F0';
            ctx.fillRect(bx, by, bw, bh);
          }

          // Recessed Inset Shadow inside the photo slot
          if (shadowConfig.insetShadow) {
            drawPolaroidInsetShadow(ctx, bx, by, bw, bh, targetDpi);
          }

          // Interactive screen-only selection & hover highlight
          if (interactive && photo) {
            const isHovered = hoveredSlot?.stripIdx === sIdx && hoveredSlot?.boxIdx === idx;
            const isSelected = selectedPhoto?.id === photo.id;
            if (isHovered || isSelected) {
              ctx.save();
              ctx.strokeStyle = isHovered ? '#2563EB' : 'rgba(37, 99, 235, 0.6)';
              ctx.lineWidth = isHovered ? 2.5 : 1.5;
              if (!isHovered) ctx.setLineDash([5, 4]);
              ctx.strokeRect(bx + 1, by + 1, Math.max(2, bw - 2), Math.max(2, bh - 2));
              ctx.restore();
            }
          }
        });

        // Draw primary/secondary text slots
        const mainText = footerText.trim();
        const subText = secondaryText.trim();
        boxes.texts.forEach((t) => {
          const cx = t.x + t.w / 2;
          const cy = t.y + t.h / 2;
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          if (t.role === 'primary') {
            if (mainText && subText && !layout.hasSecondaryText) {
              const titleSize = Math.max(
                11,
                Math.min(Math.round(t.h * 0.34), Math.round(targetDpi * 0.16))
              );
              const subSize = Math.max(9, Math.round(titleSize * 0.65));
              ctx.fillStyle = theme.text;
              ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
              ctx.fillText(mainText, cx, cy - subSize * 0.6, t.w * 0.92);

              ctx.fillStyle = theme.muted;
              ctx.font = `500 ${subSize}px "Public Sans", system-ui, sans-serif`;
              ctx.fillText(subText, cx, cy + titleSize * 0.72, t.w * 0.92);
            } else {
              const line = mainText || subText;
              if (line) {
                const fontSize = Math.max(
                  10,
                  Math.min(Math.round(t.h * 0.44), Math.round(targetDpi * 0.16))
                );
                ctx.fillStyle = theme.text;
                ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
                ctx.fillText(line, cx, cy, t.w * 0.92);
              }
            }
          } else {
            const line = subText || mainText;
            if (line) {
              const fontSize = Math.max(
                9,
                Math.min(Math.round(t.h * 0.45), Math.round(targetDpi * 0.12))
              );
              ctx.fillStyle = theme.muted;
              ctx.font = `600 ${fontSize}px "Public Sans", system-ui, sans-serif`;
              ctx.fillText(line, cx, cy, t.w * 0.92);
            }
          }
          ctx.restore();
        });

        // Cut border modes (Sides Only default)
        if (cutBorderMode === 'sides') {
          ctx.save();
          ctx.strokeStyle = '#94A3B8';
          ctx.setLineDash([
            Math.max(4, Math.round(targetDpi * 0.05)),
            Math.max(3, Math.round(targetDpi * 0.04)),
          ]);
          ctx.lineWidth = Math.max(1, targetDpi / 150);
          ctx.beginPath();
          ctx.moveTo(sx + 0.5, sy);
          ctx.lineTo(sx + 0.5, sy + stripH);
          ctx.moveTo(sx + stripW - 0.5, sy);
          ctx.lineTo(sx + stripW - 0.5, sy + stripH);
          ctx.stroke();
          ctx.restore();
        } else if (cutBorderMode === 'outside-ticks') {
          ctx.save();
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = Math.max(1, targetDpi / 150);
          const tick = Math.max(6, Math.round(targetDpi * 0.08));
          ctx.beginPath();
          ctx.moveTo(sx + 0.5, sy);
          ctx.lineTo(sx + 0.5, sy + tick);
          ctx.moveTo(sx + stripW - 0.5, sy);
          ctx.lineTo(sx + stripW - 0.5, sy + tick);
          ctx.moveTo(sx + 0.5, sy + stripH - tick);
          ctx.lineTo(sx + 0.5, sy + stripH);
          ctx.moveTo(sx + stripW - 0.5, sy + stripH - tick);
          ctx.lineTo(sx + stripW - 0.5, sy + stripH);
          ctx.stroke();
          ctx.restore();
        } else if (cutBorderMode === 'full') {
          ctx.save();
          ctx.strokeStyle = '#94A3B8';
          ctx.setLineDash([
            Math.max(4, Math.round(targetDpi * 0.05)),
            Math.max(3, Math.round(targetDpi * 0.04)),
          ]);
          ctx.lineWidth = Math.max(1, targetDpi / 150);
          ctx.strokeRect(sx + 0.5, sy + 0.5, stripW - 1, stripH - 1);
          ctx.restore();
        }
      });
    },
    [
      packing,
      themeId,
      layout,
      gapMm,
      footerText,
      secondaryText,
      loadedByUrl,
      cutBorderMode,
      patternConfig,
      shadowConfig,
      customPatternImg,
      hoveredSlot,
      selectedPhoto?.id,
    ]
  );

  const previewMaxH = 390;
  const previewW = Math.round(previewMaxH * (packing.sw / packing.sh));

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!setup || !canvas) return;
    const previewDpi = (previewMaxH / packing.sh) * Math.min(2, window.devicePixelRatio || 1.5);
    if (colorMode === 'bw') {
      const scratch = document.createElement('canvas');
      drawBoothSheetToCanvas(scratch, currentSheetStrips, previewDpi, true);
      const bw = applyGrayscaleToCanvas(scratch, 'bw');
      canvas.width = bw.width;
      canvas.height = bw.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bw, 0, 0);
      }
      return;
    }
    drawBoothSheetToCanvas(canvas, currentSheetStrips, previewDpi, true);
  }, [setup, currentSheetStrips, packing.sh, drawBoothSheetToCanvas, colorMode]);

  if (!setup) return null;

  const hitTestBoothSlot = (clientX: number, clientY: number) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || packing.capacity === 0 || currentSheetStrips.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ptXIn = ((clientX - rect.left) / rect.width) * packing.sw;
    const ptYIn = ((clientY - rect.top) / rect.height) * packing.sh;

    const totalGridWIn = packing.cols * layout.wIn;
    const totalGridHIn = packing.rows * layout.hIn;
    const startXIn = (packing.sw - totalGridWIn) / 2;
    const startYIn = (packing.sh - totalGridHIn) / 2;
    const padIn = 0.14;
    const gapIn = gapMm / MM_PER_INCH;

    for (let sIdx = 0; sIdx < currentSheetStrips.length; sIdx++) {
      const col = sIdx % packing.cols;
      const row = Math.floor(sIdx / packing.cols);
      const sxIn = startXIn + col * layout.wIn;
      const syIn = startYIn + row * layout.hIn;

      const boxes = computePhotoboothBoxes(
        layout.id,
        sxIn,
        syIn,
        layout.wIn,
        layout.hIn,
        padIn,
        gapIn
      );
      const stripShots = currentSheetStrips[sIdx];

      for (let bIdx = 0; bIdx < boxes.photos.length; bIdx++) {
        const box = boxes.photos[bIdx];
        const photo = stripShots[bIdx];
        if (!photo) continue;

        if (
          ptXIn >= box.x &&
          ptXIn <= box.x + box.w &&
          ptYIn >= box.y &&
          ptYIn <= box.y + box.h
        ) {
          return {
            stripIdx: sIdx,
            boxIdx: bIdx,
            photo,
            slotAspect: box.w / Math.max(0.05, box.h),
            photoDisplayW: (box.w / packing.sw) * rect.width,
            photoDisplayH: (box.h / packing.sh) * rect.height,
          };
        }
      }
    }
    return null;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const hit = hitTestBoothSlot(e.clientX, e.clientY);
    if (!hit) return;

    setSelectedPhotoId(hit.photo.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingPhoto(true);
    dragRef.current = {
      photoId: hit.photo.id,
      slotAspect: hit.slotAspect,
      slotLabel: `${layout.code} · Frame #${hit.boxIdx + 1}`,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: hit.photo.panX ?? 0,
      startPanY: hit.photo.panY ?? 0,
      photoDisplayW: Math.max(20, hit.photoDisplayW),
      photoDisplayH: Math.max(20, hit.photoDisplayH),
      maxMovedPx: 0,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (d) {
      const dxPx = e.clientX - d.startClientX;
      const dyPx = e.clientY - d.startClientY;
      d.maxMovedPx = Math.max(d.maxMovedPx, Math.hypot(dxPx, dyPx));

      if (d.maxMovedPx >= 5) {
        const nextPanX = Math.max(
          -1.0,
          Math.min(1.0, Number((d.startPanX + dxPx / d.photoDisplayW).toFixed(3)))
        );
        const nextPanY = Math.max(
          -1.0,
          Math.min(1.0, Number((d.startPanY + dyPx / d.photoDisplayH).toFixed(3)))
        );
        setPhotos((prev) =>
          prev.map((item) =>
            item.id === d.photoId ? { ...item, panX: nextPanX, panY: nextPanY } : item
          )
        );
      }
      return;
    }

    const hit = hitTestBoothSlot(e.clientX, e.clientY);
    setHoveredSlot(hit ? { stripIdx: hit.stripIdx, boxIdx: hit.boxIdx } : null);
  };

  const handleCanvasPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setIsDraggingPhoto(false);
    if (d && d.maxMovedPx < 5) {
      setCropTarget({
        photoId: d.photoId,
        slotAspect: d.slotAspect,
        slotLabel: d.slotLabel,
      });
    }
  };

  const handleSetFitMode = (mode: PolaroidPhotoFitMode) => {
    setPhotos((prev) =>
      prev.map((item) => {
        if (framingScope === 'all' || item.id === selectedPhoto?.id) {
          return {
            ...item,
            fitMode: mode,
            ...(mode === 'center' ? { panX: 0, panY: 0 } : {}),
          };
        }
        return item;
      })
    );
  };

  const handleUpdateSelectedPhoto = (patch: Partial<UploadedPolaroidPhoto>) => {
    if (!selectedPhoto) return;
    setPhotos((prev) =>
      prev.map((item) => (item.id === selectedPhoto.id ? { ...item, ...patch } : item))
    );
  };

  const printDpi = getQualityDpi(quality);

  const renderOffscreenSheet = (sheetStrips: UploadedPolaroidPhoto[][], targetDpi: number) => {
    const canvas = document.createElement('canvas');
    drawBoothSheetToCanvas(canvas, sheetStrips, targetDpi, false);
    return applyGrayscaleToCanvas(canvas, colorMode);
  };

  const handleExportPng = () => {
    const canvas = renderOffscreenSheet(currentSheetStrips, printDpi);
    const a = document.createElement('a');
    a.download = `photobooth-${layoutId}-${paperId}-sheet${safeSheetIdx + 1}-${printDpi}dpi.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  const handlePrint = () => {
    if (sheets.length === 0) return;
    runPrintJob(
      () =>
        new Promise<void>((resolve) => {
          const urls = sheets.map((s) =>
            renderOffscreenSheet(s, printDpi).toDataURL('image/png')
          );
          let loaded = 0;
          urls.forEach((url) => {
            const im = new Image();
            im.onload = () => {
              loaded += 1;
              if (loaded === urls.length) {
                setPrintDataUrls(urls);
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    void executeModulePrint({
                      moduleKey: 'photobooth',
                      shopSettings,
                      widthIn: packing.sw,
                      heightIn: packing.sh,
                      printerOverride: printerName,
                      colorModeOverride: colorMode,
                      qualityOverride: quality,
                      paperTypeOverride: paperType,
                      fallbackWebPrint: () => window.print(),
                    }).finally(() => resolve());
                  });
                });
              }
            };
            im.onerror = () => {
              loaded += 1;
              if (loaded === urls.length) resolve();
            };
            im.src = url;
          });
        })
    );
  };

  const activeFitMode: PolaroidPhotoFitMode = selectedPhoto?.fitMode ?? 'fill';
  const activeZoom = selectedPhoto?.zoom ?? 1;
  const activePanX = selectedPhoto?.panX ?? 0;
  const activePanY = selectedPhoto?.panY ?? 0;
  const selectedPhotoIndex = Math.max(
    0,
    photos.findIndex((p) => p.id === selectedPhoto?.id)
  );

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${packing.sw.toFixed(2)}in ${packing.sh.toFixed(2)}in;
            margin: 0;
          }
        }
      `}</style>

      <input
        ref={patternInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f || !f.type.startsWith('image/')) return;
          const reader = new FileReader();
          reader.onload = () => {
            const url = reader.result;
            if (typeof url === 'string') {
              setPatternConfig((prev) => ({
                ...prev,
                patternId: 'custom',
                customPatternUrl: url,
              }));
            }
          };
          reader.readAsDataURL(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div
        className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs no-print"
        role="dialog"
        aria-modal="true"
        aria-labelledby="photobooth-preview-title"
      >
        <div className="flex w-full max-w-4xl max-h-[94vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
                <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
                <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
                <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
              </div>
              <div className="min-w-0">
                <h2
                  id="photobooth-preview-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Photobooth Print Preview
                </h2>
                <p className="font-mono text-xs tabular-nums text-slate-500">
                  {layout.code} ({layout.sizeLabel}) · {POLAROID_PAPERS[paperId].shortLabel} ({packing.capacity} strip{packing.capacity === 1 ? '' : 's'}/sheet) · {colorMode === 'bw' ? 'B&W' : 'Colored'} · {printDpi} DPI
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Close Photobooth print preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <ModulePrinterBar
            moduleKey="photobooth"
            shopSettings={shopSettings}
            printerName={printerName}
            onChangePrinterName={setPrinterName}
            paperType={paperType}
            onChangePaperType={setPaperType}
            colorMode={colorMode}
            onChangeColorMode={setColorMode}
            quality={quality}
            onChangeQuality={setQuality}
            onOpenPrinterSettings={onOpenPrinterSettings}
          />

          {/* Toolbar */}
          <div className="shrink-0 space-y-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Photobooth layout"
                  value={layoutId}
                  onChange={(e) => {
                    setLayoutId(e.target.value as PhotoboothLayoutId);
                    setActiveSheet(0);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {PHOTOBOOTH_LAYOUTS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} · {l.sizeLabel} ({l.shotsPerStrip}p)
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Paper size"
                  value={paperId}
                  onChange={(e) => {
                    setPaperId(e.target.value as PolaroidPaperId);
                    setActiveSheet(0);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  <option value="4r">4R (4 × 6 in)</option>
                  <option value="5r">5R (5 × 7 in)</option>
                  <option value="a4">A4 (210 × 297 mm)</option>
                  <option value="letter">Letter (8.5 × 11 in)</option>
                </select>

                <select
                  aria-label="Strip color"
                  value={themeId}
                  onChange={(e) => setThemeId(e.target.value as PhotoboothThemeId)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {Object.entries(BOOTH_THEMES).map(([id, t]) => (
                    <option key={id} value={id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="pb-gap-range"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Photo Gap
                  </label>
                  <input
                    id="pb-gap-range"
                    type="range"
                    min={0}
                    max={8}
                    step={0.5}
                    value={gapMm}
                    onChange={(e) => setGapMm(Number(e.target.value))}
                    className="w-20 accent-blue-600"
                  />
                  <span className="w-11 font-mono text-xs tabular-nums text-slate-700">
                    {gapMm} mm
                  </span>
                </div>

                {strips.length === 1 && packing.capacity > 1 && (
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={duplicateStrip}
                      onChange={(e) => setDuplicateStrip(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Duplicate ×{packing.capacity}
                  </label>
                )}

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="pb-cut-border"
                    className="text-xs font-medium text-slate-700 whitespace-nowrap"
                  >
                    Cut border
                  </label>
                  <select
                    id="pb-cut-border"
                    value={cutBorderMode}
                    onChange={(e) => setCutBorderMode(e.target.value as CutBorderMode)}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
                  >
                    <option value="none">None</option>
                    <option value="outside-ticks">Outside Corner Marks</option>
                    <option value="full">Full Box</option>
                    <option value="sides">Sides Only (Left &amp; Right)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Row 2: Photo Fit/Fill/Stretch/Center, Pan/Zoom & Manual Crop */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  Photo
                </span>
                {photos.length > 1 && (
                  <select
                    aria-label="Selected photo"
                    value={selectedPhoto?.id ?? ''}
                    onChange={(e) => setSelectedPhotoId(e.target.value)}
                    className="max-w-[140px] truncate rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
                  >
                    {photos.map((p, i) => (
                      <option key={p.id} value={p.id}>
                        #{i + 1} · {p.name}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-0.5 rounded-lg border border-slate-300 bg-white p-0.5">
                  {(['fit', 'fill', 'stretch', 'center'] as PolaroidPhotoFitMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleSetFitMode(mode)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
                        activeFitMode === mode
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                {photos.length > 1 && (
                  <div className="flex items-center gap-0.5 rounded-lg border border-slate-300 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setFramingScope('all')}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        framingScope === 'all'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setFramingScope('selected')}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        framingScope === 'selected'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      #{selectedPhotoIndex + 1} Only
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="pb-photo-zoom"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Zoom
                  </label>
                  <input
                    id="pb-photo-zoom"
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.05}
                    value={activeZoom}
                    onChange={(e) =>
                      handleUpdateSelectedPhoto({ zoom: Number(e.target.value) })
                    }
                    className="w-20 accent-blue-600"
                  />
                  <span className="w-10 font-mono text-xs tabular-nums text-slate-700">
                    {Math.round(activeZoom * 100)}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleUpdateSelectedPhoto({ panX: 0, panY: 0, zoom: 1 })}
                  disabled={activePanX === 0 && activePanY === 0 && activeZoom === 1}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3 w-3" />
                  Center Pan
                </button>

                <button
                  type="button"
                  onClick={() =>
                    selectedPhoto &&
                    setCropTarget({
                      photoId: selectedPhoto.id,
                      slotAspect: defaultSlotAspect,
                      slotLabel: `${layout.code} · Photo #${selectedPhotoIndex + 1}`,
                    })
                  }
                  disabled={!selectedPhoto}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                >
                  <Crop className="h-3.5 w-3.5" />
                  Manual Crop
                </button>
              </div>
            </div>

            {/* Row 3: Strip Background Pattern */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2">
              <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                Pattern
              </span>
              <select
                aria-label="Strip background pattern"
                value={patternConfig.patternId}
                onChange={(e) => {
                  const nextId = e.target.value as PolaroidPatternId;
                  if (nextId === 'custom' && !patternConfig.customPatternUrl) {
                    patternInputRef.current?.click();
                    return;
                  }
                  setPatternConfig((prev) => ({ ...prev, patternId: nextId }));
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
              >
                {POLAROID_PATTERN_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => patternInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Upload Pattern
              </button>
              {patternConfig.patternId !== 'none' && patternConfig.patternId !== 'custom' && (
                <input
                  type="color"
                  aria-label="Pattern accent color"
                  value={patternConfig.patternColor}
                  onChange={(e) =>
                    setPatternConfig((prev) => ({ ...prev, patternColor: e.target.value }))
                  }
                  className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                />
              )}
              {patternConfig.patternId !== 'none' && (
                <input
                  type="range"
                  min={0.1}
                  max={0.85}
                  step={0.05}
                  value={patternConfig.patternOpacity}
                  onChange={(e) =>
                    setPatternConfig((prev) => ({
                      ...prev,
                      patternOpacity: Number(e.target.value),
                    }))
                  }
                  className="w-20 accent-blue-600"
                  aria-label="Pattern intensity"
                />
              )}
            </div>

            {/* Row 4: Photo Shadow Effects (Drop Shadow, Curled Edge, Inset Shadow, Film Contrast) */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  Shadow
                </span>
                <select
                  aria-label="Photobooth photo shadow style"
                  value={shadowConfig.shadowStyle}
                  onChange={(e) =>
                    setShadowConfig((prev) => ({
                      ...prev,
                      shadowStyle: e.target.value as PolaroidShadowStyle,
                    }))
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                >
                  <option value="none">No Border Shadow</option>
                  <option value="drop">Drop Shadow</option>
                  <option value="curled">Curled Edge Shadow</option>
                  <option value="drop-curled">Drop + Curled Shadow</option>
                </select>

                {shadowConfig.shadowStyle !== 'none' && (
                  <>
                    <input
                      type="color"
                      aria-label="Shadow tint color"
                      value={shadowConfig.shadowColor}
                      onChange={(e) =>
                        setShadowConfig((prev) => ({ ...prev, shadowColor: e.target.value }))
                      }
                      className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                      title="Shadow tint"
                    />
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-600">Depth</span>
                      <input
                        type="range"
                        min={0.15}
                        max={0.8}
                        step={0.05}
                        value={shadowConfig.shadowIntensity}
                        onChange={(e) =>
                          setShadowConfig((prev) => ({
                            ...prev,
                            shadowIntensity: Number(e.target.value),
                          }))
                        }
                        className="w-16 accent-blue-600"
                        aria-label="Shadow depth"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={shadowConfig.insetShadow}
                    onChange={(e) =>
                      setShadowConfig((prev) => ({ ...prev, insetShadow: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Inset Shadow
                </label>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="pb-photo-contrast"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Film Contrast
                  </label>
                  <input
                    id="pb-photo-contrast"
                    type="range"
                    min={100}
                    max={165}
                    step={5}
                    value={shadowConfig.photoShadowContrast}
                    onChange={(e) =>
                      setShadowConfig((prev) => ({
                        ...prev,
                        photoShadowContrast: Number(e.target.value),
                      }))
                    }
                    className="w-20 accent-blue-600"
                  />
                  <span className="w-10 font-mono text-xs tabular-nums text-slate-700">
                    {shadowConfig.photoShadowContrast}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Preview Stage */}
          <div className="flex-1 overflow-auto bg-slate-200/75 p-5 flex flex-col items-center justify-center gap-2.5">
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600">
              <span>Click any photo to crop manually</span>
              <span aria-hidden="true">·</span>
              <span>Drag any photo to pan</span>
              {selectedPhoto && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    #{selectedPhotoIndex + 1} Pan ({Math.round(activePanX * 100)}%,{' '}
                    {Math.round(activePanY * 100)}%)
                  </span>
                </>
              )}
            </div>

            {sheets.length > 1 && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveSheet((s) => Math.max(0, s - 1))}
                  disabled={safeSheetIdx === 0}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Previous sheet"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-mono tabular-nums text-slate-700">
                  Sheet {safeSheetIdx + 1} of {sheets.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSheet((s) => Math.min(sheets.length - 1, s + 1))}
                  disabled={safeSheetIdx === sheets.length - 1}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Next sheet"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <div
              className="paper-sheet bg-white shadow-[0_12px_36px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80 shrink-0 overflow-hidden"
              style={{ width: `${previewW}px`, height: `${previewMaxH}px` }}
            >
              <canvas
                ref={previewCanvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                onPointerLeave={() => {
                  if (!dragRef.current) setHoveredSlot(null);
                }}
                style={{ width: `${previewW}px`, height: `${previewMaxH}px` }}
                className={`block touch-none select-none ${
                  isDraggingPhoto
                    ? 'cursor-grabbing'
                    : hoveredSlot !== null
                      ? 'cursor-grab'
                      : 'cursor-default'
                }`}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <button
              type="button"
              onClick={() =>
                onBackToSetup({
                  photos,
                  layoutId,
                  paperId,
                  themeId,
                  footerText,
                  secondaryText,
                  shadowConfig,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Setup
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportPng}
                disabled={packing.capacity === 0 || sheets.length === 0}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Export as PNG
              </button>

              <button
                type="button"
                onClick={handlePrint}
                disabled={printingOpen || packing.capacity === 0 || sheets.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                {printingOpen ? 'Printing...' : 'Print'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Manual Crop Modal when user clicks a photo in Photobooth Print Preview */}
      <PolaroidCropModal
        open={Boolean(cropTargetPhoto)}
        photo={cropTargetPhoto}
        targetAspect={cropTarget?.slotAspect ?? defaultSlotAspect}
        targetLabel={cropTarget?.slotLabel ?? `${layout.code} · ${layout.sizeLabel}`}
        ratioLabel="Strip Slot Ratio"
        onClose={() => setCropTarget(null)}
        onApply={({ photoId, croppedDataUrl, originalDataUrl, rotation, cropRect }) => {
          setPhotos((prev) =>
            prev.map((item) =>
              item.id === photoId
                ? {
                    ...item,
                    dataUrl: croppedDataUrl,
                    originalDataUrl,
                    rotation,
                    cropRect,
                    panX: 0,
                    panY: 0,
                  }
                : item
            )
          );
          setCropTarget(null);
        }}
      />

      {/* Physical Print Output */}
      {printDataUrls.length > 0 && (
        <div className="hidden print-only-sheet">
          {printDataUrls.map((url, idx) => (
            <div
              key={idx}
              style={{
                width: `${packing.sw}in`,
                height: `${packing.sh}in`,
                pageBreakAfter: idx < printDataUrls.length - 1 ? 'always' : 'auto',
              }}
            >
              <img
                src={url}
                alt={`Photobooth Print Sheet ${idx + 1}`}
                referrerPolicy="no-referrer"
                style={{ width: `${packing.sw}in`, height: `${packing.sh}in`, display: 'block' }}
              />
            </div>
          ))}
        </div>
      )}

      <PrintingOverlay
        open={printingOpen}
        progress={progress}
        label={label}
        onReturnNow={returnImmediately}
      />
    </>
  );
};
