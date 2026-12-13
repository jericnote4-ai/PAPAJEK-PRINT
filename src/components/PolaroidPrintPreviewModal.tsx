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
  POLAROID_REF_SIZES,
  PolaroidPaperId,
  PolaroidPhotoFitMode,
  PolaroidRefSizeId,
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
import { PolaroidCropModal } from './PolaroidCropModal';
import { PolaroidInitialSetup } from './PolaroidSetupModal';
import { PrintingOverlay } from './PrintingOverlay';

const FRAME_THEMES = [
  { id: 'white', label: 'White', hex: '#FFFFFF', text: '#334155' },
  { id: 'cream', label: 'Warm Cream', hex: '#FAF7F0', text: '#44403C' },
  { id: 'pink', label: 'Soft Pink', hex: '#FCE7F3', text: '#831843' },
  { id: 'blue', label: 'Pastel Blue', hex: '#E0F2FE', text: '#1E3A8A' },
  { id: 'black', label: 'Matte Black', hex: '#0F172A', text: '#F8FAFC' },
] as const;

type CutBorderMode = 'sides' | 'outside-ticks' | 'full' | 'none';

interface PolaroidPrintPreviewModalProps {
  setup: PolaroidInitialSetup | null;
  shopSettings: ShopSettings;
  onOpenPrinterSettings?: () => void;
  onClose: () => void;
  onBackToSetup: (currentSetup: PolaroidInitialSetup) => void;
}

export const PolaroidPrintPreviewModal: React.FC<PolaroidPrintPreviewModalProps> = ({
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
  const [cropPhotoId, setCropPhotoId] = useState<string | null>(null);
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState<boolean>(false);

  const [sizeId, setSizeId] = useState<PolaroidRefSizeId>('instax-mini');
  const [paperId, setPaperId] = useState<PolaroidPaperId>('a4');
  const [gapMm, setGapMm] = useState<number>(3);
  const [marginMm, setMarginMm] = useState<number>(4);
  const [themeId, setThemeId] = useState<string>('white');
  const [patternConfig, setPatternConfig] = useState<PolaroidPatternConfig>(DEFAULT_PATTERN_CONFIG);
  const [shadowConfig, setShadowConfig] = useState<PolaroidShadowConfig>(DEFAULT_SHADOW_CONFIG);
  const [customPatternImg, setCustomPatternImg] = useState<HTMLImageElement | null>(null);
  const [cutBorderMode, setCutBorderMode] = useState<CutBorderMode>('none');
  const [repeatToFill, setRepeatToFill] = useState<boolean>(false);
  const [activeSheet, setActiveSheet] = useState<number>(0);

  const initialPrefs = getShopPrintPreferences(shopSettings);
  const [printerName, setPrinterName] = useState<string>(
    () => resolveModulePrinter(initialPrefs, 'polaroid').printerName
  );
  const [paperType, setPaperType] = useState<PrinterPaperType>(initialPrefs.paperType);
  const [colorMode, setColorMode] = useState<PrinterColorMode>(initialPrefs.colorMode);
  const [quality, setQuality] = useState<PrinterQualityId>(initialPrefs.quality);

  // Cache decoded HTMLImageElements by dataUrl so panning/zooming never triggers reloads
  const [loadedByUrl, setLoadedByUrl] = useState<Record<string, HTMLImageElement>>({});
  const [printDataUrls, setPrintDataUrls] = useState<string[]>([]);

  const dragRef = useRef<{
    photoId: string;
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
    setPrinterName(resolveModulePrinter(prefs, 'polaroid').printerName);
    setPaperType(prefs.paperType);
    setColorMode(prefs.colorMode);
    setQuality(prefs.quality);
  }, [shopSettings, setup]);

  useEffect(() => {
    if (!setup) {
      setPhotos([]);
      setSelectedPhotoId(null);
      setCropPhotoId(null);
      setPrintDataUrls([]);
      return;
    }
    setPhotos(setup.photos);
    setSelectedPhotoId(setup.photos[0]?.id ?? null);
    setCropPhotoId(null);
    setSizeId(setup.sizeId);
    setPaperId(setup.paperId);
    setThemeId(setup.themeId || 'white');
    setPatternConfig(setup.patternConfig || DEFAULT_PATTERN_CONFIG);
    setShadowConfig(setup.shadowConfig || DEFAULT_SHADOW_CONFIG);
    setActiveSheet(0);
  }, [setup]);

  // Load any missing image URLs when photos update (e.g. initial load or after manual crop)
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

  const spec = useMemo(
    () => POLAROID_REF_SIZES.find((s) => s.id === sizeId) ?? POLAROID_REF_SIZES[1],
    [sizeId]
  );

  const grid = useMemo(() => {
    const paper = POLAROID_PAPERS[paperId];
    const cardWIn = spec.cardWmm / MM_PER_INCH;
    const cardHIn = spec.cardHmm / MM_PER_INCH;
    const gapIn = gapMm / MM_PER_INCH;
    const marginIn = marginMm / MM_PER_INCH;

    const tryOrient = (sw: number, sh: number) => {
      const uw = Math.max(0.1, sw - marginIn * 2);
      const uh = Math.max(0.1, sh - marginIn * 2);
      const cols = Math.max(0, Math.floor((uw + gapIn) / (cardWIn + gapIn)));
      const rows = Math.max(0, Math.floor((uh + gapIn) / (cardHIn + gapIn)));
      return { sw, sh, cols, rows, capacity: cols * rows };
    };

    const portrait = tryOrient(Math.min(paper.wIn, paper.hIn), Math.max(paper.wIn, paper.hIn));
    const landscape = tryOrient(Math.max(paper.wIn, paper.hIn), Math.min(paper.wIn, paper.hIn));
    return landscape.capacity > portrait.capacity ? landscape : portrait;
  }, [paperId, spec, gapMm, marginMm]);

  const sheets = useMemo(() => {
    if (photos.length === 0 || grid.capacity === 0) return [] as UploadedPolaroidPhoto[][];

    if (repeatToFill && photos.length < grid.capacity) {
      const filled: UploadedPolaroidPhoto[] = [];
      for (let i = 0; i < grid.capacity; i++) {
        filled.push(photos[i % photos.length]);
      }
      return [filled];
    }

    const pages: UploadedPolaroidPhoto[][] = [];
    for (let i = 0; i < photos.length; i += grid.capacity) {
      pages.push(photos.slice(i, i + grid.capacity));
    }
    return pages;
  }, [photos, grid.capacity, repeatToFill]);

  const safeSheetIdx = Math.min(activeSheet, Math.max(0, sheets.length - 1));
  const currentSheetPhotos = sheets[safeSheetIdx] ?? [];

  const selectedPhoto = useMemo(
    () => photos.find((p) => p.id === selectedPhotoId) ?? photos[0] ?? null,
    [photos, selectedPhotoId]
  );

  const cropTargetPhoto = useMemo(
    () => photos.find((p) => p.id === cropPhotoId) ?? null,
    [photos, cropPhotoId]
  );

  const drawSheetToCanvas = useCallback(
    (
      canvas: HTMLCanvasElement,
      sheetPhotos: UploadedPolaroidPhoto[],
      targetDpi: number,
      interactive: boolean
    ) => {
      canvas.width = Math.max(10, Math.round(grid.sw * targetDpi));
      canvas.height = Math.max(10, Math.round(grid.sh * targetDpi));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (grid.capacity === 0) return;

      const cardWIn = spec.cardWmm / MM_PER_INCH;
      const cardHIn = spec.cardHmm / MM_PER_INCH;
      const gapIn = gapMm / MM_PER_INCH;
      const theme = FRAME_THEMES.find((t) => t.id === themeId) ?? FRAME_THEMES[0];
      const photoBackdrop = theme.id === 'black' ? '#1E293B' : '#FFFFFF';

      const totalW = grid.cols * cardWIn + (grid.cols - 1) * gapIn;
      const totalH = grid.rows * cardHIn + (grid.rows - 1) * gapIn;
      const startX = (grid.sw - totalW) / 2;
      const startY = (grid.sh - totalH) / 2;

      sheetPhotos.forEach((photo, idx) => {
        const col = idx % grid.cols;
        const row = Math.floor(idx / grid.cols);
        const cx = Math.round((startX + col * (cardWIn + gapIn)) * targetDpi);
        const cy = Math.round((startY + row * (cardHIn + gapIn)) * targetDpi);
        const cw = Math.round(cardWIn * targetDpi);
        const ch = Math.round(cardHIn * targetDpi);

        // Outer Drop Shadow & Curled / Warped Paper Shadow behind the Polaroid card
        drawPolaroidOuterShadow(ctx, cx, cy, cw, ch, targetDpi, shadowConfig);

        // Card background + pattern design
        drawPolaroidCardBackground(
          ctx,
          cx,
          cy,
          cw,
          ch,
          theme.hex,
          targetDpi,
          patternConfig,
          customPatternImg
        );

        const ix = cx + Math.round((spec.padLeftMm / MM_PER_INCH) * targetDpi);
        const iy = cy + Math.round((spec.padTopMm / MM_PER_INCH) * targetDpi);
        const iw = Math.round((spec.imgWmm / MM_PER_INCH) * targetDpi);
        const ih = Math.round((spec.imgHmm / MM_PER_INCH) * targetDpi);

        const img = loadedByUrl[photo.dataUrl];
        if (img) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(ix, iy, iw, ih);
          ctx.clip();
          if (shadowConfig.photoShadowContrast > 100) {
            const darken = Math.max(88, 100 - (shadowConfig.photoShadowContrast - 100) * 0.14);
            ctx.filter = `contrast(${shadowConfig.photoShadowContrast}%) brightness(${darken}%)`;
          }
          drawPolaroidPhotoInWindow(ctx, img, ix, iy, iw, ih, photo, photoBackdrop);
          ctx.restore();
        } else {
          ctx.fillStyle = '#E2E8F0';
          ctx.fillRect(ix, iy, iw, ih);
        }

        // Recessed Inset Shadow inside inner photo area
        if (shadowConfig.insetShadow) {
          drawPolaroidInsetShadow(ctx, ix, iy, iw, ih, targetDpi);
        }

        const captionText = photo.caption.trim();
        if (captionText) {
          const chinTop = iy + ih;
          const chinH = cy + ch - chinTop;
          if (chinH > Math.round(targetDpi * 0.2)) {
            ctx.save();
            ctx.fillStyle = theme.text;
            const fontSize = Math.max(10, Math.round(targetDpi * 0.11));
            ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(captionText, cx + cw / 2, chinTop + chinH / 2, iw);
            ctx.restore();
          }
        }

        if (cutBorderMode === 'sides') {
          ctx.save();
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = Math.max(1, targetDpi / 150);
          ctx.beginPath();
          ctx.moveTo(cx + 0.5, cy);
          ctx.lineTo(cx + 0.5, cy + ch);
          ctx.moveTo(cx + cw - 0.5, cy);
          ctx.lineTo(cx + cw - 0.5, cy + ch);
          ctx.stroke();
          ctx.restore();
        } else if (cutBorderMode === 'outside-ticks') {
          ctx.save();
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = Math.max(1, targetDpi / 150);
          const tick = Math.max(6, Math.round(targetDpi * 0.08));
          const gapTick = Math.max(2, Math.round(targetDpi * 0.02));
          ctx.beginPath();
          ctx.moveTo(cx - gapTick - tick, cy + 0.5);
          ctx.lineTo(cx - gapTick, cy + 0.5);
          ctx.moveTo(cx + cw + gapTick, cy + 0.5);
          ctx.lineTo(cx + cw + gapTick + tick, cy + 0.5);
          ctx.moveTo(cx - gapTick - tick, cy + ch - 0.5);
          ctx.lineTo(cx - gapTick, cy + ch - 0.5);
          ctx.moveTo(cx + cw + gapTick, cy + ch - 0.5);
          ctx.lineTo(cx + cw + gapTick + tick, cy + ch - 0.5);
          ctx.moveTo(cx + 0.5, cy - gapTick - tick);
          ctx.lineTo(cx + 0.5, cy - gapTick);
          ctx.moveTo(cx + cw - 0.5, cy - gapTick - tick);
          ctx.lineTo(cx + cw - 0.5, cy - gapTick);
          ctx.moveTo(cx + 0.5, cy + ch + gapTick);
          ctx.lineTo(cx + 0.5, cy + ch + gapTick + tick);
          ctx.moveTo(cx + cw - 0.5, cy + ch + gapTick);
          ctx.lineTo(cx + cw - 0.5, cy + ch + gapTick + tick);
          ctx.stroke();
          ctx.restore();
        } else if (cutBorderMode === 'full') {
          ctx.save();
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = Math.max(1, targetDpi / 150);
          ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
          ctx.restore();
        }

        // Interactive screen-only selection & hover outline (never rendered in PNG export / print)
        if (interactive) {
          const isHovered = hoveredSlotIdx === idx;
          const isSelected = selectedPhoto?.id === photo.id;
          if (isHovered || isSelected) {
            ctx.save();
            ctx.strokeStyle = isHovered ? '#2563EB' : 'rgba(37, 99, 235, 0.55)';
            ctx.lineWidth = isHovered ? 2.5 : 1.5;
            if (!isHovered) ctx.setLineDash([5, 4]);
            ctx.strokeRect(ix + 1, iy + 1, Math.max(2, iw - 2), Math.max(2, ih - 2));
            ctx.restore();
          }
        }
      });
    },
    [
      grid,
      spec,
      gapMm,
      themeId,
      patternConfig,
      shadowConfig,
      customPatternImg,
      loadedByUrl,
      cutBorderMode,
      hoveredSlotIdx,
      selectedPhoto?.id,
    ]
  );

  // Render interactive live preview directly onto the canvas (fast 60fps panning)
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!setup || !canvas) return;
    const previewDpi = (400 / grid.sh) * Math.min(2, window.devicePixelRatio || 1.5);
    if (colorMode === 'bw') {
      const scratch = document.createElement('canvas');
      drawSheetToCanvas(scratch, currentSheetPhotos, previewDpi, true);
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
    drawSheetToCanvas(canvas, currentSheetPhotos, previewDpi, true);
  }, [setup, currentSheetPhotos, grid.sh, drawSheetToCanvas, colorMode]);

  if (!setup) return null;

  const previewMaxH = 380;
  const previewW = Math.round(previewMaxH * (grid.sw / grid.sh));

  const hitTestSlot = (clientX: number, clientY: number) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || grid.capacity === 0 || currentSheetPhotos.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ixIn = ((clientX - rect.left) / rect.width) * grid.sw;
    const iyIn = ((clientY - rect.top) / rect.height) * grid.sh;

    const cardWIn = spec.cardWmm / MM_PER_INCH;
    const cardHIn = spec.cardHmm / MM_PER_INCH;
    const gapIn = gapMm / MM_PER_INCH;
    const totalW = grid.cols * cardWIn + (grid.cols - 1) * gapIn;
    const totalH = grid.rows * cardHIn + (grid.rows - 1) * gapIn;
    const startX = (grid.sw - totalW) / 2;
    const startY = (grid.sh - totalH) / 2;

    const photoDisplayW = ((spec.imgWmm / MM_PER_INCH) / grid.sw) * rect.width;
    const photoDisplayH = ((spec.imgHmm / MM_PER_INCH) / grid.sh) * rect.height;

    for (let idx = 0; idx < currentSheetPhotos.length; idx++) {
      const col = idx % grid.cols;
      const row = Math.floor(idx / grid.cols);
      const cxIn = startX + col * (cardWIn + gapIn);
      const cyIn = startY + row * (cardHIn + gapIn);
      if (ixIn >= cxIn && ixIn <= cxIn + cardWIn && iyIn >= cyIn && iyIn <= cyIn + cardHIn) {
        return {
          idx,
          photo: currentSheetPhotos[idx],
          photoDisplayW,
          photoDisplayH,
        };
      }
    }
    return null;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const hit = hitTestSlot(e.clientX, e.clientY);
    if (!hit) return;

    setSelectedPhotoId(hit.photo.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingPhoto(true);
    dragRef.current = {
      photoId: hit.photo.id,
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

    const hit = hitTestSlot(e.clientX, e.clientY);
    setHoveredSlotIdx(hit ? hit.idx : null);
  };

  const handleCanvasPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setIsDraggingPhoto(false);
    if (d && d.maxMovedPx < 5) {
      // Single click on photo -> open Manual Crop modal
      setCropPhotoId(d.photoId);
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

  const handlePatternUpload = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') return;
      setPatternConfig((prev) => ({
        ...prev,
        patternId: 'custom',
        customPatternUrl: dataUrl,
      }));
    };
    reader.readAsDataURL(file);
  };

  const printDpi = getQualityDpi(quality);

  const renderOffscreenSheet = (sheetPhotos: UploadedPolaroidPhoto[], targetDpi: number) => {
    const canvas = document.createElement('canvas');
    drawSheetToCanvas(canvas, sheetPhotos, targetDpi, false);
    return applyGrayscaleToCanvas(canvas, colorMode);
  };

  const handleExportPng = () => {
    const canvas = renderOffscreenSheet(currentSheetPhotos, printDpi);
    const a = document.createElement('a');
    a.download = `polaroid-${sizeId}-${paperId}-sheet${safeSheetIdx + 1}-${printDpi}dpi.png`;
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
                      moduleKey: 'polaroid',
                      shopSettings,
                      widthIn: grid.sw,
                      heightIn: grid.sh,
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

  const hasPattern = patternConfig.patternId !== 'none';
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
            size: ${grid.sw.toFixed(2)}in ${grid.sh.toFixed(2)}in;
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
          if (f) handlePatternUpload(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div
        className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs no-print"
        role="dialog"
        aria-modal="true"
        aria-labelledby="polaroid-preview-title"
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
                  id="polaroid-preview-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Polaroid Print Preview
                </h2>
                <p className="font-mono text-xs tabular-nums text-slate-500">
                  {spec.name} ({spec.cardLabel}) · {POLAROID_PAPERS[paperId].shortLabel} ({grid.cols}×{grid.rows} = {grid.capacity}/sheet) · {colorMode === 'bw' ? 'B&W' : 'Colored'} · {printDpi} DPI
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Close Polaroid print preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <ModulePrinterBar
            moduleKey="polaroid"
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

          {/* Controls Toolbar */}
          <div className="shrink-0 space-y-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
            {/* Row 1: Size, Paper, Frame Color, Fill Sheet, Cut Border */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Polaroid size"
                  value={sizeId}
                  onChange={(e) => {
                    setSizeId(e.target.value as PolaroidRefSizeId);
                    setActiveSheet(0);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {POLAROID_REF_SIZES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.cardLabel})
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
                  {(Object.keys(POLAROID_PAPERS) as PolaroidPaperId[]).map((pid) => (
                    <option key={pid} value={pid}>
                      {POLAROID_PAPERS[pid].label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Frame color"
                  value={themeId}
                  onChange={(e) => setThemeId(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {FRAME_THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      Frame: {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={repeatToFill}
                    onChange={(e) => {
                      setRepeatToFill(e.target.checked);
                      setActiveSheet(0);
                    }}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Fill sheet
                </label>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="polaroid-cut-border"
                    className="text-xs font-medium text-slate-700 whitespace-nowrap"
                  >
                    Cut border
                  </label>
                  <select
                    id="polaroid-cut-border"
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

            {/* Row 2: Photo Fit / Fill / Stretch / Center, Zoom, Pan & Manual Crop */}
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
                    htmlFor="polaroid-photo-zoom"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Zoom
                  </label>
                  <input
                    id="polaroid-photo-zoom"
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
                  title="Reset pan and zoom to center"
                >
                  <RotateCcw className="h-3 w-3" />
                  Center Pan
                </button>

                <button
                  type="button"
                  onClick={() => selectedPhoto && setCropPhotoId(selectedPhoto.id)}
                  disabled={!selectedPhoto}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                >
                  <Crop className="h-3.5 w-3.5" />
                  Manual Crop
                </button>
              </div>
            </div>

            {/* Row 3: Background Pattern Design + Gap & Margin */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  Pattern
                </span>
                <select
                  aria-label="Background pattern design"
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

                {hasPattern && patternConfig.patternId !== 'custom' && (
                  <input
                    type="color"
                    aria-label="Pattern accent color"
                    value={patternConfig.patternColor}
                    onChange={(e) =>
                      setPatternConfig((prev) => ({ ...prev, patternColor: e.target.value }))
                    }
                    className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                    title="Pattern color"
                  />
                )}

                {patternConfig.patternId === 'custom' && (
                  <select
                    aria-label="Custom pattern fit"
                    value={patternConfig.customPatternFit}
                    onChange={(e) =>
                      setPatternConfig((prev) => ({
                        ...prev,
                        customPatternFit: e.target.value as 'cover' | 'tile',
                      }))
                    }
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900"
                  >
                    <option value="cover">Cover Frame</option>
                    <option value="tile">Tile Repeat</option>
                  </select>
                )}

                {hasPattern && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-600">Intensity</span>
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
                      className="w-16 accent-blue-600"
                      aria-label="Pattern intensity"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="polaroid-gap-range"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Gap
                  </label>
                  <input
                    id="polaroid-gap-range"
                    type="range"
                    min={0}
                    max={12}
                    step={0.5}
                    value={gapMm}
                    onChange={(e) => setGapMm(Number(e.target.value))}
                    className="w-20 accent-blue-600"
                  />
                  <span className="w-11 font-mono text-xs tabular-nums text-slate-700">
                    {gapMm} mm
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="polaroid-margin-range"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Margin
                  </label>
                  <input
                    id="polaroid-margin-range"
                    type="range"
                    min={0}
                    max={15}
                    step={0.5}
                    value={marginMm}
                    onChange={(e) => setMarginMm(Number(e.target.value))}
                    className="w-20 accent-blue-600"
                  />
                  <span className="w-11 font-mono text-xs tabular-nums text-slate-700">
                    {marginMm} mm
                  </span>
                </div>
              </div>
            </div>

            {/* Row 4: Polaroid Shadow Effects (Drop Shadow, Curled Edge, Inset Shadow, Photo Shadow Contrast) */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  Shadow
                </span>
                <select
                  aria-label="Polaroid frame shadow style"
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
                    htmlFor="polaroid-photo-contrast"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Film Contrast
                  </label>
                  <input
                    id="polaroid-photo-contrast"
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

          {grid.capacity === 0 && (
            <div className="shrink-0 border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-800">
              {spec.name} ({spec.cardLabel}) does not fit on {POLAROID_PAPERS[paperId].shortLabel}. Choose A4, Letter, or 5R paper.
            </div>
          )}

          {/* Sheet Preview Stage */}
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
                  if (!dragRef.current) setHoveredSlotIdx(null);
                }}
                style={{ width: `${previewW}px`, height: `${previewMaxH}px` }}
                className={`block touch-none select-none ${
                  isDraggingPhoto
                    ? 'cursor-grabbing'
                    : hoveredSlotIdx !== null
                      ? 'cursor-grab'
                      : 'cursor-default'
                }`}
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <button
              type="button"
              onClick={() =>
                onBackToSetup({
                  photos,
                  sizeId,
                  paperId,
                  themeId,
                  patternConfig,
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
                disabled={grid.capacity === 0 || sheets.length === 0}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Export as PNG
              </button>

              <button
                type="button"
                onClick={handlePrint}
                disabled={printingOpen || grid.capacity === 0 || sheets.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                {printingOpen ? 'Printing...' : 'Print'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Manual Crop Modal when user clicks a photo in Print Preview */}
      <PolaroidCropModal
        open={Boolean(cropTargetPhoto)}
        photo={cropTargetPhoto}
        targetAspect={spec.imgWmm / spec.imgHmm}
        targetLabel={`${spec.name} · ${spec.imageLabel}`}
        onClose={() => setCropPhotoId(null)}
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
          setCropPhotoId(null);
        }}
      />

      {/* Physical 1:1 Multi-Sheet Print Target */}
      {printDataUrls.length > 0 && (
        <div className="hidden print-only-sheet">
          {printDataUrls.map((url, idx) => (
            <div
              key={idx}
              style={{
                width: `${grid.sw}in`,
                height: `${grid.sh}in`,
                pageBreakAfter: idx < printDataUrls.length - 1 ? 'always' : 'auto',
              }}
            >
              <img
                src={url}
                alt={`Polaroid Print Sheet ${idx + 1}`}
                referrerPolicy="no-referrer"
                style={{ width: `${grid.sw}in`, height: `${grid.sh}in`, display: 'block' }}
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
