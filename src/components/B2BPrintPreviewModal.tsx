import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Columns2,
  Crop,
  Download,
  FlipVertical2,
  Minus,
  Plus,
  Printer,
  Rows2,
  X,
} from 'lucide-react';
import { usePrintWithDashboardReturn } from '../hooks/usePrintProgress';
import {
  PrinterPaperType,
  PrinterQualityId,
  ShopSettings,
} from '../types/rushId';
import {
  executeModulePrint,
  getQualityDpi,
  getShopPrintPreferences,
  resolveModulePrinter,
} from '../utils/printerPrefs';
import { MM_PER_INCH } from '../utils/rushIdEngine';
import { B2BCropModal, FULL_CROP_RECT } from './B2BCropModal';
import { B2BCardImage, B2BColorMode, B2BInitialSetup, B2BPaperId } from './B2BSetupModal';
import { ModulePrinterBar } from './ModulePrinterBar';
import { PrintingOverlay } from './PrintingOverlay';

export type B2BLayoutMode = 'side-by-side' | 'upside-down';

const B2B_PAPERS: Record<B2BPaperId, { label: string; wIn: number; hIn: number }> = {
  a4: { label: 'A4 (210 × 297 mm)', wIn: 210 / MM_PER_INCH, hIn: 297 / MM_PER_INCH },
  letter: { label: 'Letter (8.5 × 11 in)', wIn: 8.5, hIn: 11 },
  legal: { label: 'Legal (8.5 × 14 in)', wIn: 8.5, hIn: 14 },
  '4r': { label: '4R (4 × 6 in)', wIn: 4, hIn: 6 },
};

// Standard CR80 ID card dimensions: 85.60 × 53.98 mm
const CR80_W_IN = 85.6 / MM_PER_INCH;
const CR80_H_IN = 53.98 / MM_PER_INCH;

interface B2BPrintPreviewModalProps {
  setup: B2BInitialSetup | null;
  shopSettings: ShopSettings;
  onOpenPrinterSettings?: () => void;
  onClose: () => void;
  onBackToSetup: (currentSetup: B2BInitialSetup) => void;
}

export const B2BPrintPreviewModal: React.FC<B2BPrintPreviewModalProps> = ({
  setup,
  shopSettings,
  onOpenPrinterSettings,
  onClose,
  onBackToSetup,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [frontCard, setFrontCard] = useState<B2BCardImage | null>(null);
  const [backCard, setBackCard] = useState<B2BCardImage | null>(null);
  const [colorMode, setColorMode] = useState<B2BColorMode>('bw');
  const [paperId, setPaperId] = useState<B2BPaperId>('a4');
  const [layoutMode, setLayoutMode] = useState<B2BLayoutMode>('upside-down');
  const [gapMm, setGapMm] = useState<number>(8);
  const [flipBack180, setFlipBack180] = useState<boolean>(false);
  const [showBorders, setShowBorders] = useState<boolean>(true);
  const [cardScale, setCardScale] = useState<number>(shopSettings.defaultB2BScale || 1.0);
  const [cropTarget, setCropTarget] = useState<'front' | 'back' | null>(null);

  const initialPrefs = getShopPrintPreferences(shopSettings);
  const [printerName, setPrinterName] = useState<string>(
    () => resolveModulePrinter(initialPrefs, 'b2b').printerName
  );
  const [paperType, setPaperType] = useState<PrinterPaperType>(initialPrefs.paperType);
  const [quality, setQuality] = useState<PrinterQualityId>(initialPrefs.quality);

  const [frontImg, setFrontImg] = useState<HTMLImageElement | null>(null);
  const [backImg, setBackImg] = useState<HTMLImageElement | null>(null);
  const [printDataUrl, setPrintDataUrl] = useState<string | null>(null);

  const { printingOpen, progress, label, runPrintJob, returnImmediately } =
    usePrintWithDashboardReturn(onClose);

  useEffect(() => {
    const prefs = getShopPrintPreferences(shopSettings);
    setPrinterName(resolveModulePrinter(prefs, 'b2b').printerName);
    setPaperType(prefs.paperType);
    setQuality(prefs.quality);
  }, [shopSettings, setup]);

  useEffect(() => {
    if (!setup) {
      setFrontCard(null);
      setBackCard(null);
      setFrontImg(null);
      setBackImg(null);
      setPrintDataUrl(null);
      return;
    }

    setFrontCard(setup.front);
    setBackCard(setup.back);
    setColorMode(setup.colorMode);
    setPaperId(setup.paperId);
    setCardScale(shopSettings.defaultB2BScale || 1.0);
  }, [setup, shopSettings.defaultB2BScale]);

  useEffect(() => {
    if (!frontCard?.dataUrl) {
      setFrontImg(null);
      return;
    }
    const im = new Image();
    im.onload = () => setFrontImg(im);
    im.src = frontCard.dataUrl;
  }, [frontCard?.dataUrl]);

  useEffect(() => {
    if (!backCard?.dataUrl) {
      setBackImg(null);
      return;
    }
    const im = new Image();
    im.onload = () => setBackImg(im);
    im.src = backCard.dataUrl;
  }, [backCard?.dataUrl]);

  const paperSpec = B2B_PAPERS[paperId];
  const sheetW =
    layoutMode === 'side-by-side' && paperId === '4r' ? paperSpec.hIn : paperSpec.wIn;
  const sheetH =
    layoutMode === 'side-by-side' && paperId === '4r' ? paperSpec.wIn : paperSpec.hIn;

  const getCardSizePx = (
    card: B2BCardImage | null,
    img: HTMLImageElement | null,
    targetDpi: number
  ) => {
    const baseW = Math.round(CR80_W_IN * cardScale * targetDpi);
    const baseH = Math.round(CR80_H_IN * cardScale * targetDpi);
    if (!card || !img) return { w: baseW, h: baseH };

    const isManuallyCropped =
      card.cropRect.w < 0.99 || card.cropRect.h < 0.99 || card.cropRect.x > 0.005 || card.cropRect.y > 0.005;

    if (!isManuallyCropped) {
      return { w: baseW, h: baseH };
    }

    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    if (aspect >= 1) {
      return {
        w: baseW,
        h: Math.max(Math.round(baseW * 0.3), Math.min(baseW, Math.round(baseW / aspect))),
      };
    }
    // Vertical ID card
    return {
      w: Math.max(Math.round(baseW * 0.35), Math.round(baseW * aspect)),
      h: baseW,
    };
  };

  const renderSheetCanvas = useCallback(
    (targetDpi: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sheetW * targetDpi);
      canvas.height = Math.round(sheetH * targetDpi);
      const ctx = canvas.getContext('2d');
      if (!ctx) return canvas;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      let frontSize = getCardSizePx(frontCard, frontImg, targetDpi);
      let backSize = getCardSizePx(backCard, backImg, targetDpi);
      const gapPx = Math.round((gapMm / MM_PER_INCH) * targetDpi);
      const safeMargin = Math.round(0.25 * targetDpi);

      if (layoutMode === 'side-by-side') {
        const pairW = frontSize.w + backSize.w;
        const maxPairW = Math.max(40, canvas.width - safeMargin * 2 - gapPx);
        if (pairW > maxPairW) {
          const ratio = maxPairW / pairW;
          frontSize = {
            w: Math.floor(frontSize.w * ratio),
            h: Math.floor(frontSize.h * ratio),
          };
          backSize = {
            w: Math.floor(backSize.w * ratio),
            h: Math.floor(backSize.h * ratio),
          };
        }
      } else {
        const stackH = frontSize.h + backSize.h;
        const maxStackH = Math.max(40, canvas.height - safeMargin * 2 - gapPx);
        if (stackH > maxStackH) {
          const ratio = maxStackH / stackH;
          frontSize = {
            w: Math.floor(frontSize.w * ratio),
            h: Math.floor(frontSize.h * ratio),
          };
          backSize = {
            w: Math.floor(backSize.w * ratio),
            h: Math.floor(backSize.h * ratio),
          };
        }
      }

      const drawCard = (
        card: B2BCardImage | null,
        img: HTMLImageElement | null,
        extraFlip180: boolean,
        x: number,
        y: number,
        w: number,
        h: number,
        emptyText: string
      ) => {
        ctx.save();
        if (img && card) {
          ctx.beginPath();
          ctx.rect(x, y, w, h);
          ctx.clip();

          ctx.filter =
            colorMode === 'bw'
              ? 'grayscale(100%) contrast(145%) brightness(104%)'
              : 'none';

          const isManuallyCropped =
            card.cropRect.w < 0.99 ||
            card.cropRect.h < 0.99 ||
            card.cropRect.x > 0.005 ||
            card.cropRect.y > 0.005;

          ctx.translate(x + w / 2, y + h / 2);
          if (extraFlip180) ctx.rotate(Math.PI);

          if (isManuallyCropped) {
            ctx.drawImage(img, -w / 2, -h / 2, w, h);
          } else {
            const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
            const drawW = img.naturalWidth * scale;
            const drawH = img.naturalHeight * scale;
            ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
          }
          ctx.restore();
        } else {
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = '#94A3B8';
          ctx.font = `600 ${Math.max(10, Math.round(targetDpi * 0.1))}px "Public Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(emptyText, x + w / 2, y + h / 2);
          ctx.restore();
        }

        if (showBorders) {
          ctx.save();
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = Math.max(1, targetDpi / 150);
          ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
          ctx.restore();
        }
      };

      if (layoutMode === 'side-by-side') {
        const totalW = frontSize.w + backSize.w + gapPx;
        const maxH = Math.max(frontSize.h, backSize.h);
        const startX = Math.round((canvas.width - totalW) / 2);
        const rowY = Math.round((canvas.height - maxH) / 2);
        drawCard(
          frontCard,
          frontImg,
          false,
          startX,
          rowY + Math.round((maxH - frontSize.h) / 2),
          frontSize.w,
          frontSize.h,
          'FRONT ID'
        );
        drawCard(
          backCard,
          backImg,
          flipBack180,
          startX + frontSize.w + gapPx,
          rowY + Math.round((maxH - backSize.h) / 2),
          backSize.w,
          backSize.h,
          'BACK ID'
        );
      } else {
        const totalH = frontSize.h + backSize.h + gapPx;
        const startY = Math.round(Math.max(safeMargin, (canvas.height - totalH) / 2));
        drawCard(
          frontCard,
          frontImg,
          false,
          Math.round((canvas.width - frontSize.w) / 2),
          startY,
          frontSize.w,
          frontSize.h,
          'FRONT ID'
        );
        drawCard(
          backCard,
          backImg,
          flipBack180,
          Math.round((canvas.width - backSize.w) / 2),
          startY + frontSize.h + gapPx,
          backSize.w,
          backSize.h,
          'BACK ID'
        );
      }

      return canvas;
    },
    [
      sheetW,
      sheetH,
      cardScale,
      gapMm,
      layoutMode,
      colorMode,
      showBorders,
      frontCard,
      backCard,
      frontImg,
      backImg,
      flipBack180,
    ]
  );

  useEffect(() => {
    if (!setup) return;
    const preview = previewCanvasRef.current;
    if (!preview) return;
    const rendered = renderSheetCanvas(120);
    preview.width = rendered.width;
    preview.height = rendered.height;
    const ctx = preview.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, preview.width, preview.height);
      ctx.drawImage(rendered, 0, 0);
    }
  }, [setup, renderSheetCanvas]);

  if (!setup) return null;

  const previewMaxH = 420;
  const previewW = Math.round(previewMaxH * (sheetW / sheetH));

  const adjustGap = (delta: number) => {
    setGapMm((prev) => Math.max(0, Math.min(40, prev + delta)));
  };

  const printDpi = getQualityDpi(quality);

  const handleExportPng = () => {
    const canvas = renderSheetCanvas(printDpi);
    const a = document.createElement('a');
    a.download = `b2b-id-photocopy-${layoutMode}-${colorMode}-${paperId}-${printDpi}dpi.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  const handlePrint = () => {
    runPrintJob(
      () =>
        new Promise<void>((resolve) => {
          const canvas = renderSheetCanvas(printDpi);
          const dataUrl = canvas.toDataURL('image/png');
          const loader = new Image();
          loader.onload = () => {
            setPrintDataUrl(dataUrl);
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                void executeModulePrint({
                  moduleKey: 'b2b',
                  shopSettings,
                  widthIn: sheetW,
                  heightIn: sheetH,
                  printerOverride: printerName,
                  colorModeOverride: colorMode,
                  qualityOverride: quality,
                  paperTypeOverride: paperType,
                  fallbackWebPrint: () => window.print(),
                }).finally(() => resolve());
              });
            });
          };
          loader.onerror = () => resolve();
          loader.src = dataUrl;
        })
    );
  };

  const activeCropCard =
    cropTarget === 'front' ? frontCard : cropTarget === 'back' ? backCard : null;

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${sheetW.toFixed(2)}in ${sheetH.toFixed(2)}in;
            margin: 0;
          }
        }
      `}</style>

      <div
        className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs no-print"
        role="dialog"
        aria-modal="true"
        aria-labelledby="b2b-preview-title"
      >
        <div className="flex w-full max-w-4xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
                <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
                <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
                <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
              </div>
              <div className="min-w-0">
                <h2
                  id="b2b-preview-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  B2B ID Photocopy Preview
                </h2>
                <p className="font-mono text-xs tabular-nums text-slate-500">
                  {paperSpec.label} · {layoutMode === 'side-by-side' ? 'Side by Side' : 'Upside Down'} ·{' '}
                  {colorMode === 'color' ? 'Colored' : 'B/W'} · Gap {gapMm} mm · {printDpi} DPI
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Close B2B print preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <ModulePrinterBar
            moduleKey="b2b"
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
          <div className="shrink-0 space-y-2.5 border-b border-slate-200 bg-slate-50 px-5 py-3">
            {/* Row 1: Side by Side / Upside Down + Flip Back 180 + Manual Crop + Color + Paper */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-lg border border-slate-300 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setLayoutMode('side-by-side')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      layoutMode === 'side-by-side'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    Side by Side
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode('upside-down')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      layoutMode === 'upside-down'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Rows2 className="h-3.5 w-3.5" />
                    Upside Down
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setFlipBack180((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    flipBack180
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <FlipVertical2 className="h-3.5 w-3.5" />
                  Flip Back 180°
                </button>

                {frontCard && (
                  <button
                    type="button"
                    onClick={() => setCropTarget('front')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700 transition-colors whitespace-nowrap"
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop Front
                  </button>
                )}

                {backCard && (
                  <button
                    type="button"
                    onClick={() => setCropTarget('back')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700 transition-colors whitespace-nowrap"
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop Back
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Color mode"
                  value={colorMode}
                  onChange={(e) => setColorMode(e.target.value as B2BColorMode)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  <option value="color">Colored</option>
                  <option value="bw">B/W</option>
                </select>

                <select
                  aria-label="Paper size"
                  value={paperId}
                  onChange={(e) => setPaperId(e.target.value as B2BPaperId)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  <option value="a4">A4</option>
                  <option value="letter">Letter</option>
                  <option value="legal">Legal</option>
                  <option value="4r">4R</option>
                </select>
              </div>
            </div>

            {/* Row 2: Gap Between Photo Buttons + Slider + Card Scale + Cut Border */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  Gap Between Photo
                </span>
                <div className="inline-flex items-center rounded-md border border-slate-300 bg-white">
                  <button
                    type="button"
                    onClick={() => adjustGap(-2)}
                    disabled={gapMm <= 0}
                    className="flex h-7 w-7 items-center justify-center border-r border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    aria-label="Decrease gap between photos"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-14 text-center font-mono text-xs font-semibold tabular-nums text-slate-900">
                    {gapMm} mm
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustGap(2)}
                    disabled={gapMm >= 40}
                    className="flex h-7 w-7 items-center justify-center border-l border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    aria-label="Increase gap between photos"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={gapMm}
                  onChange={(e) => setGapMm(Number(e.target.value))}
                  className="w-24 accent-blue-600"
                  aria-label="Gap between photo slider"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="b2b-scale-range"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    ID Size
                  </label>
                  <input
                    id="b2b-scale-range"
                    type="range"
                    min={0.9}
                    max={1.3}
                    step={0.05}
                    value={cardScale}
                    onChange={(e) => setCardScale(Number(e.target.value))}
                    className="w-20 accent-blue-600"
                  />
                  <span className="w-10 font-mono text-xs tabular-nums text-slate-700">
                    {Math.round(cardScale * 100)}%
                  </span>
                </div>

                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showBorders}
                    onChange={(e) => setShowBorders(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Cut border
                </label>
              </div>
            </div>
          </div>

          {/* Preview Canvas */}
          <div className="flex-1 overflow-auto bg-slate-200/75 p-6 flex items-center justify-center">
            <div
              className="paper-sheet bg-white shadow-[0_12px_36px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80 shrink-0"
              style={{
                width: `${previewW}px`,
                height: `${previewMaxH}px`,
              }}
            >
              <canvas
                ref={previewCanvasRef}
                className="block h-full w-full"
                aria-label="B2B ID Photocopy Preview Sheet"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            <button
              type="button"
              onClick={() =>
                onBackToSetup({
                  front: frontCard,
                  back: backCard,
                  colorMode,
                  paperId,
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
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Export as PNG
              </button>

              <button
                type="button"
                onClick={handlePrint}
                disabled={printingOpen}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                {printingOpen ? 'Printing...' : 'Print'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Physical 1:1 Print Output */}
      {printDataUrl && (
        <div
          className="hidden print-only-sheet"
          style={{ width: `${sheetW}in`, height: `${sheetH}in` }}
        >
          <img
            src={printDataUrl}
            alt="B2B ID Photocopy Print Sheet"
            referrerPolicy="no-referrer"
            style={{ width: `${sheetW}in`, height: `${sheetH}in`, display: 'block' }}
          />
        </div>
      )}

      <B2BCropModal
        open={cropTarget !== null && activeCropCard !== null}
        title={cropTarget === 'front' ? 'Front ID' : 'Back ID'}
        originalDataUrl={activeCropCard?.originalDataUrl ?? null}
        initialRotation={activeCropCard?.rotation ?? 0}
        initialCropRect={activeCropCard?.cropRect ?? FULL_CROP_RECT}
        onClose={() => setCropTarget(null)}
        onApply={({ croppedDataUrl, rotation, cropRect }) => {
          if (cropTarget === 'front' && frontCard) {
            setFrontCard({ ...frontCard, dataUrl: croppedDataUrl, rotation, cropRect });
          } else if (cropTarget === 'back' && backCard) {
            setBackCard({ ...backCard, dataUrl: croppedDataUrl, rotation, cropRect });
          }
          setCropTarget(null);
        }}
      />

      <PrintingOverlay
        open={printingOpen}
        progress={progress}
        label={label}
        onReturnNow={returnImmediately}
      />
    </>
  );
};
