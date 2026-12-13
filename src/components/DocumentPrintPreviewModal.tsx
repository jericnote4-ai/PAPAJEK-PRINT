import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  Printer,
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
import {
  DocColorMode,
  DocPaperId,
  DocumentInitialSetup,
  UploadedDocumentItem,
} from './DocumentSetupModal';
import { ModulePrinterBar } from './ModulePrinterBar';
import { PrintingOverlay } from './PrintingOverlay';

export type DocFitMode = 'fit' | 'fill' | 'stretch' | 'module';

const DOC_PAPERS: Record<DocPaperId, { label: string; wIn: number; hIn: number }> = {
  a4: { label: 'A4 (210 × 297 mm)', wIn: 8.27, hIn: 11.69 },
  letter: { label: 'Letter (8.5 × 11 in)', wIn: 8.5, hIn: 11 },
  legal: { label: 'Legal (8.5 × 14 in)', wIn: 8.5, hIn: 14 },
};

interface DocumentPrintPreviewModalProps {
  setup: DocumentInitialSetup | null;
  shopSettings: ShopSettings;
  onOpenPrinterSettings?: () => void;
  onClose: () => void;
  onBackToSetup: (currentSetup: DocumentInitialSetup) => void;
}

export const DocumentPrintPreviewModal: React.FC<DocumentPrintPreviewModalProps> = ({
  setup,
  shopSettings,
  onOpenPrinterSettings,
  onClose,
  onBackToSetup,
}) => {
  const pdfFrameRef = useRef<HTMLIFrameElement | null>(null);

  const [colorMode, setColorMode] = useState<DocColorMode>('color');
  const [paperId, setPaperId] = useState<DocPaperId>('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [marginMm, setMarginMm] = useState<number>(4);
  const [moduleGapMm, setModuleGapMm] = useState<number>(2);
  const [fitMode, setFitMode] = useState<DocFitMode>('fit');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [repeatSingleModule, setRepeatSingleModule] = useState<boolean>(false);
  const [showModuleCutLines, setShowModuleCutLines] = useState<boolean>(true);

  const initialPrefs = getShopPrintPreferences(shopSettings);
  const [printerName, setPrinterName] = useState<string>(
    () => resolveModulePrinter(initialPrefs, 'document').printerName
  );
  const [paperType, setPaperType] = useState<PrinterPaperType>(initialPrefs.paperType);
  const [quality, setQuality] = useState<PrinterQualityId>(initialPrefs.quality);

  const { printingOpen, progress, label, runPrintJob, returnImmediately } =
    usePrintWithDashboardReturn(onClose);

  useEffect(() => {
    const prefs = getShopPrintPreferences(shopSettings);
    setPrinterName(resolveModulePrinter(prefs, 'document').printerName);
    setPaperType(prefs.paperType);
    setQuality(prefs.quality);
  }, [shopSettings, setup]);

  useEffect(() => {
    if (!setup) return;
    setColorMode(setup.colorMode);
    setPaperId(setup.paperId);
    setActiveIndex(0);
  }, [setup]);

  // Group documents into sheets of 4 (2x2 A6 quadrants) when in Module Print mode
  const moduleSheets = useMemo(() => {
    if (!setup || setup.documents.length === 0) return [] as (UploadedDocumentItem | null)[][];
    const docs = setup.documents;
    if (repeatSingleModule && docs.length === 1) {
      return [[docs[0], docs[0], docs[0], docs[0]]];
    }
    const sheets: (UploadedDocumentItem | null)[][] = [];
    for (let i = 0; i < docs.length; i += 4) {
      const chunk: (UploadedDocumentItem | null)[] = [
        docs[i] ?? null,
        docs[i + 1] ?? null,
        docs[i + 2] ?? null,
        docs[i + 3] ?? null,
      ];
      sheets.push(chunk);
    }
    return sheets;
  }, [setup, repeatSingleModule]);

  if (!setup || setup.documents.length === 0) return null;

  const documents = setup.documents;
  const isModuleMode = fitMode === 'module';
  const totalPages = isModuleMode ? moduleSheets.length : documents.length;
  const safeIndex = Math.min(activeIndex, Math.max(0, totalPages - 1));
  const currentDoc = documents[Math.min(safeIndex, documents.length - 1)];
  const currentModuleSheet = moduleSheets[safeIndex] ?? [null, null, null, null];

  const paperSpec = DOC_PAPERS[paperId];
  const sheetW = orientation === 'portrait' ? paperSpec.wIn : paperSpec.hIn;
  const sheetH = orientation === 'portrait' ? paperSpec.hIn : paperSpec.wIn;

  const objectFitCss: React.CSSProperties['objectFit'] =
    fitMode === 'fit' ? 'contain' : fitMode === 'fill' ? 'cover' : 'fill';

  const colorFilterCss =
    colorMode === 'black' ? 'grayscale(100%) contrast(130%) brightness(102%)' : 'none';

  const previewMaxH = 430;
  const previewW = Math.round(previewMaxH * (sheetW / sheetH));
  const previewMarginPx = Math.round((marginMm / 25.4) * (previewMaxH / sheetH));
  const previewGapPx = Math.round((moduleGapMm / 25.4) * (previewMaxH / sheetH));

  const handleSelectMode = (nextMode: DocFitMode) => {
    setFitMode(nextMode);
    setActiveIndex(0);
  };

  const printDpi = getQualityDpi(quality);

  const handlePrint = () => {
    runPrintJob(async () => {
      if (
        !isModuleMode &&
        documents.length === 1 &&
        currentDoc.kind === 'pdf' &&
        pdfFrameRef.current?.contentWindow
      ) {
        try {
          pdfFrameRef.current.contentWindow.focus();
          pdfFrameRef.current.contentWindow.print();
          return;
        } catch {
          // fallback to executeModulePrint
        }
      }
      await executeModulePrint({
        moduleKey: 'document',
        shopSettings,
        widthIn: sheetW,
        heightIn: sheetH,
        printerOverride: printerName,
        colorModeOverride: colorMode === 'black' ? 'bw' : 'color',
        qualityOverride: quality,
        paperTypeOverride: paperType,
        fallbackWebPrint: () => window.print(),
      });
    });
  };

  const drawTextInRect = (
    ctx: CanvasRenderingContext2D,
    text: string,
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    fontPt: number,
    dpi: number
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();
    ctx.fillStyle = '#0F172A';
    const fontPx = Math.max(9, Math.round((fontPt / 72) * dpi));
    ctx.font = `${fontPx}px "Public Sans", system-ui, sans-serif`;
    const lineH = Math.round(fontPx * 1.4);
    let y = ry + fontPx;
    const rawLines = text.split('\n');
    for (const raw of rawLines) {
      const words = raw.split(' ');
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > rw) {
          ctx.fillText(line, rx, y);
          y += lineH;
          line = word;
        } else {
          line = test;
        }
      }
      ctx.fillText(line, rx, y);
      y += lineH;
    }
    ctx.restore();
  };

  const handleExportPng = async () => {
    const dpi = printDpi;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sheetW * dpi);
    canvas.height = Math.round(sheetH * dpi);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pad = Math.round((marginMm / 25.4) * dpi);
    const availW = Math.max(10, canvas.width - pad * 2);
    const availH = Math.max(10, canvas.height - pad * 2);

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = src;
      });

    if (isModuleMode) {
      const gapPx = Math.round((moduleGapMm / 25.4) * dpi);
      const cellW = Math.floor((availW - gapPx) / 2);
      const cellH = Math.floor((availH - gapPx) / 2);

      for (let slot = 0; slot < 4; slot++) {
        const doc = currentModuleSheet[slot];
        const col = slot % 2;
        const row = Math.floor(slot / 2);
        const cx = pad + col * (cellW + gapPx);
        const cy = pad + row * (cellH + gapPx);

        if (doc) {
          if (doc.kind === 'image') {
            try {
              const img = await loadImg(doc.dataUrl);
              ctx.save();
              ctx.beginPath();
              ctx.rect(cx, cy, cellW, cellH);
              ctx.clip();
              ctx.filter = colorFilterCss;
              // Stretch each document cleanly into its A6 quadrant
              ctx.drawImage(img, cx, cy, cellW, cellH);
              ctx.restore();
            } catch {
              // ignore broken image
            }
          } else if (doc.kind === 'text') {
            drawTextInRect(ctx, doc.textContent || '', cx + 8, cy + 8, cellW - 16, cellH - 16, 8.5, dpi);
          }
        }

        if (showModuleCutLines) {
          ctx.save();
          ctx.strokeStyle = '#CBD5E1';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);
          ctx.restore();
        }
      }

      const a = document.createElement('a');
      a.download = `module-print-4up-a6-sheet${safeIndex + 1}-${paperId}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      return;
    }

    if (currentDoc.kind === 'pdf') return;

    if (currentDoc.kind === 'text') {
      drawTextInRect(ctx, currentDoc.textContent || '', pad, pad, availW, availH, 12, dpi);
      const a = document.createElement('a');
      a.download = `${currentDoc.name.replace(/\.[^.]+$/, '')}-${paperId}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      return;
    }

    const img = await loadImg(currentDoc.dataUrl);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, availW, availH);
    ctx.clip();
    ctx.filter = colorFilterCss;

    if (fitMode === 'stretch') {
      ctx.drawImage(img, pad, pad, availW, availH);
    } else {
      const scale =
        fitMode === 'fit'
          ? Math.min(availW / img.naturalWidth, availH / img.naturalHeight)
          : Math.max(availW / img.naturalWidth, availH / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, pad + (availW - dw) / 2, pad + (availH - dh) / 2, dw, dh);
    }
    ctx.restore();

    const a = document.createElement('a');
    a.download = `${currentDoc.name.replace(/\.[^.]+$/, '')}-${paperId}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${sheetW}in ${sheetH}in;
            margin: 0;
          }
        }
      `}</style>

      <div
        className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs no-print"
        role="dialog"
        aria-modal="true"
        aria-labelledby="doc-preview-title"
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
                  id="doc-preview-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Document Print Preview
                </h2>
                <p className="font-mono text-xs tabular-nums text-slate-500">
                  {paperSpec.label} ·{' '}
                  {isModuleMode
                    ? `Module Print (4× Stretch A6 per page) · ${moduleSheets.length} sheet${moduleSheets.length === 1 ? '' : 's'}`
                    : `${documents.length} document${documents.length === 1 ? '' : 's'}`}{' '}
                  · {colorMode === 'color' ? 'Colored' : 'Black'} · {printDpi} DPI
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Close Document print preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <ModulePrinterBar
            moduleKey="document"
            shopSettings={shopSettings}
            printerName={printerName}
            onChangePrinterName={setPrinterName}
            paperType={paperType}
            onChangePaperType={setPaperType}
            colorMode={colorMode === 'black' ? 'bw' : 'color'}
            onChangeColorMode={(mode) => setColorMode(mode === 'bw' ? 'black' : 'color')}
            quality={quality}
            onChangeQuality={setQuality}
            onOpenPrinterSettings={onOpenPrinterSettings}
          />

          {/* Adjustment Toolbar: Margin, Stretch / Fill / Fit / Module Print, Color, Orientation, Paper */}
          <div className="shrink-0 space-y-2.5 border-b border-slate-200 bg-slate-50 px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Margin Slider */}
              <div className="flex items-center gap-2.5">
                <label
                  htmlFor="doc-margin-range"
                  className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                >
                  Margin
                </label>
                <input
                  id="doc-margin-range"
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={marginMm}
                  onChange={(e) => setMarginMm(Number(e.target.value))}
                  className="w-24 accent-blue-600"
                />
                <span className="w-11 font-mono text-xs tabular-nums text-slate-700">
                  {marginMm} mm
                </span>
              </div>

              {/* Fit / Fill / Stretch + Module PRINT Button */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-lg border border-slate-300 bg-white p-0.5">
                  {(['fit', 'fill', 'stretch'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleSelectMode(mode)}
                      className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                        fitMode === mode
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleSelectMode(isModuleMode ? 'fit' : 'module')
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isModuleMode
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Module PRINT
                </button>
              </div>

              {/* Color, Orientation & Paper quick selectors */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Color mode"
                  value={colorMode}
                  onChange={(e) => setColorMode(e.target.value as DocColorMode)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900"
                >
                  <option value="color">Colored</option>
                  <option value="black">Black</option>
                </select>

                <select
                  aria-label="Orientation"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>

                <select
                  aria-label="Paper size"
                  value={paperId}
                  onChange={(e) => setPaperId(e.target.value as DocPaperId)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900"
                >
                  <option value="a4">A4</option>
                  <option value="letter">Letter</option>
                  <option value="legal">Legal</option>
                </select>
              </div>
            </div>

            {isModuleMode && (
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-2 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="module-gap-range"
                      className="font-semibold text-slate-700 whitespace-nowrap"
                    >
                      Gap
                    </label>
                    <input
                      id="module-gap-range"
                      type="range"
                      min={0}
                      max={15}
                      step={0.5}
                      value={moduleGapMm}
                      onChange={(e) => setModuleGapMm(Number(e.target.value))}
                      className="w-28 accent-blue-600"
                    />
                    <span className="w-12 font-mono tabular-nums text-slate-700">
                      {moduleGapMm} mm
                    </span>
                  </div>
                  <span>
                    4× stretched A6 per {paperId.toUpperCase()} sheet (2×2)
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  {documents.length === 1 && (
                    <label className="flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={repeatSingleModule}
                        onChange={(e) => setRepeatSingleModule(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      Repeat 1st doc ×4
                    </label>
                  )}
                  <label className="flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showModuleCutLines}
                      onChange={(e) => setShowModuleCutLines(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Cut guide lines
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Preview Stage */}
          <div className="flex-1 overflow-auto bg-slate-200/75 p-6 flex flex-col items-center justify-center gap-3">
            {totalPages > 1 && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  disabled={safeIndex === 0}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-mono tabular-nums text-slate-700">
                  {isModuleMode
                    ? `Sheet ${safeIndex + 1} of ${totalPages} (4× Stretch A6)`
                    : `Document ${safeIndex + 1} of ${totalPages} · ${currentDoc.name}`}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveIndex((i) => Math.min(totalPages - 1, i + 1))}
                  disabled={safeIndex === totalPages - 1}
                  className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <div
              className="paper-sheet bg-white shadow-[0_12px_36px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80 shrink-0 overflow-hidden"
              style={{
                width: `${previewW}px`,
                height: `${previewMaxH}px`,
                padding: `${previewMarginPx}px`,
              }}
            >
              {isModuleMode ? (
                <div
                  className="grid h-full w-full grid-cols-2 grid-rows-2"
                  style={{ gap: `${previewGapPx}px` }}
                >
                  {currentModuleSheet.map((slotDoc, idx) => (
                    <div
                      key={idx}
                      className={`h-full w-full overflow-hidden bg-white ${
                        showModuleCutLines ? 'border border-slate-300' : ''
                      }`}
                    >
                      {!slotDoc ? (
                        <div className="flex h-full w-full items-center justify-center bg-slate-50 text-[10px] font-mono text-slate-400">
                          A6 Slot {idx + 1}
                        </div>
                      ) : slotDoc.kind === 'pdf' ? (
                        <iframe
                          src={`${slotDoc.dataUrl}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                          title={`${slotDoc.name} A6 slot ${idx + 1}`}
                          className="h-full w-full border-0"
                          style={{ filter: colorFilterCss }}
                        />
                      ) : slotDoc.kind === 'text' ? (
                        <div
                          className="h-full w-full p-1.5 whitespace-pre-wrap break-words text-slate-900 overflow-hidden"
                          style={{
                            fontSize: `${Math.max(7, Math.round(7.5 * (previewMaxH / (sheetH * 72))))}px`,
                            lineHeight: 1.35,
                          }}
                        >
                          {slotDoc.textContent || ''}
                        </div>
                      ) : (
                        <img
                          src={slotDoc.dataUrl}
                          alt={slotDoc.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full block"
                          style={{
                            objectFit: 'fill',
                            filter: colorFilterCss,
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-full w-full overflow-hidden border border-dashed border-slate-200/80">
                  {currentDoc.kind === 'pdf' ? (
                    <iframe
                      ref={pdfFrameRef}
                      src={currentDoc.dataUrl}
                      title={currentDoc.name}
                      className="h-full w-full"
                      style={{ filter: colorFilterCss }}
                    />
                  ) : currentDoc.kind === 'text' ? (
                    <div
                      className="h-full w-full whitespace-pre-wrap break-words text-slate-900 overflow-hidden"
                      style={{
                        fontSize: `${Math.round(11 * (previewMaxH / (sheetH * 72)))}px`,
                        lineHeight: 1.45,
                      }}
                    >
                      {currentDoc.textContent || ''}
                    </div>
                  ) : (
                    <img
                      src={currentDoc.dataUrl}
                      alt={currentDoc.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full block"
                      style={{
                        objectFit: objectFitCss,
                        filter: colorFilterCss,
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            <button
              type="button"
              onClick={() =>
                onBackToSetup({
                  documents,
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
              {(isModuleMode || currentDoc.kind !== 'pdf') && (
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export as PNG
                </button>
              )}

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

      {/* Physical Print Output */}
      <div className="hidden print-only-sheet">
        {isModuleMode
          ? moduleSheets.map((sheetSlots, sIdx) => (
              <div
                key={sIdx}
                style={{
                  width: `${sheetW}in`,
                  height: `${sheetH}in`,
                  padding: `${marginMm}mm`,
                  boxSizing: 'border-box',
                  pageBreakAfter: sIdx < moduleSheets.length - 1 ? 'always' : 'auto',
                  background: '#ffffff',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gridTemplateRows: '1fr 1fr',
                  gap: `${moduleGapMm}mm`,
                }}
              >
                {sheetSlots.map((slotDoc, idx) => (
                  <div
                    key={idx}
                    style={{
                      width: '100%',
                      height: '100%',
                      overflow: 'hidden',
                      boxSizing: 'border-box',
                      border: showModuleCutLines ? '0.5pt solid #cbd5e1' : 'none',
                    }}
                  >
                    {!slotDoc ? null : slotDoc.kind === 'text' ? (
                      <div
                        style={{
                          padding: '2mm',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                          fontSize: '8pt',
                          lineHeight: 1.35,
                          color: '#0f172a',
                        }}
                      >
                        {slotDoc.textContent || ''}
                      </div>
                    ) : slotDoc.kind === 'image' ? (
                      <img
                        src={slotDoc.dataUrl}
                        alt={slotDoc.name}
                        referrerPolicy="no-referrer"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'fill',
                          filter: colorFilterCss,
                          display: 'block',
                        }}
                      />
                    ) : (
                      <iframe
                        src={`${slotDoc.dataUrl}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                        title={slotDoc.name}
                        style={{
                          width: '100%',
                          height: '100%',
                          border: 0,
                          filter: colorFilterCss,
                        }}
                      />
                    )}
                  </div>
                ))}
              </div>
            ))
          : documents.map((doc, idx) => (
              <div
                key={doc.id}
                style={{
                  width: `${sheetW}in`,
                  height: `${sheetH}in`,
                  padding: `${marginMm}mm`,
                  boxSizing: 'border-box',
                  pageBreakAfter: idx < documents.length - 1 ? 'always' : 'auto',
                  background: '#ffffff',
                  overflow: 'hidden',
                }}
              >
                {doc.kind === 'text' ? (
                  <div
                    style={{
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      fontSize: '11pt',
                      lineHeight: 1.45,
                      color: '#0f172a',
                    }}
                  >
                    {doc.textContent || ''}
                  </div>
                ) : doc.kind === 'image' ? (
                  <img
                    src={doc.dataUrl}
                    alt={doc.name}
                    referrerPolicy="no-referrer"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: objectFitCss,
                      filter: colorFilterCss,
                      display: 'block',
                    }}
                  />
                ) : null}
              </div>
            ))}
      </div>

      <PrintingOverlay
        open={printingOpen}
        progress={progress}
        label={label}
        onReturnNow={returnImmediately}
      />
    </>
  );
};
