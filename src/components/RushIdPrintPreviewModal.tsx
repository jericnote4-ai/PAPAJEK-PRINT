import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, Minus, Plus, Printer, SlidersHorizontal, X } from 'lucide-react';
import { usePrintWithDashboardReturn } from '../hooks/usePrintProgress';
import {
  IdFormatId,
  PrinterColorMode,
  PrinterPaperType,
  PrinterQualityId,
  RushPackageId,
  SheetSettings,
  ShopSettings,
} from '../types/rushId';
import {
  applyGrayscaleToCanvas,
  executeModulePrint,
  getQualityDpi,
  getShopPrintPreferences,
  resolveModulePrinter,
} from '../utils/printerPrefs';
import {
  ID_FORMATS,
  PAPER_SPECS,
  RUSH_PACKAGES,
  packPhotosOnSheet,
  renderPrintSheetToCanvas,
} from '../utils/rushIdEngine';
import { ModulePrinterBar } from './ModulePrinterBar';
import { PrintingOverlay } from './PrintingOverlay';
import { RushIdInitialSetup } from './RushIdSetupModal';

interface RushIdPrintPreviewModalProps {
  setup: RushIdInitialSetup | null;
  shopSettings: ShopSettings;
  onOpenPrinterSettings?: () => void;
  onClose: () => void;
  onBackToSetup: () => void;
}

export const RushIdPrintPreviewModal: React.FC<RushIdPrintPreviewModalProps> = ({
  setup,
  shopSettings,
  onOpenPrinterSettings,
  onClose,
  onBackToSetup,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [printDataUrl, setPrintDataUrl] = useState<string | null>(null);
  const { printingOpen, progress, label, runPrintJob, returnImmediately } =
    usePrintWithDashboardReturn(onClose);

  const [activePackage, setActivePackage] = useState<RushPackageId>('pkg-a');
  const [counts, setCounts] = useState<Record<IdFormatId, number>>({
    ...RUSH_PACKAGES[0].counts,
  });
  const [showCustomPanel, setShowCustomPanel] = useState<boolean>(false);

  const [gapMm, setGapMm] = useState<number>(2);
  const [marginMm, setMarginMm] = useState<number>(4);
  const [cutGuide, setCutGuide] = useState(shopSettings.defaultCutGuide);

  const initialPrefs = getShopPrintPreferences(shopSettings);
  const [printerName, setPrinterName] = useState<string>(
    () => resolveModulePrinter(initialPrefs, 'rushid').printerName
  );
  const [paperType, setPaperType] = useState<PrinterPaperType>(initialPrefs.paperType);
  const [colorMode, setColorMode] = useState<PrinterColorMode>(initialPrefs.colorMode);
  const [quality, setQuality] = useState<PrinterQualityId>(initialPrefs.quality);

  useEffect(() => {
    setCutGuide(shopSettings.defaultCutGuide);
    const prefs = getShopPrintPreferences(shopSettings);
    setPrinterName(resolveModulePrinter(prefs, 'rushid').printerName);
    setPaperType(prefs.paperType);
    setColorMode(prefs.colorMode);
    setQuality(prefs.quality);
  }, [shopSettings, setup]);

  useEffect(() => {
    if (!setup) {
      setLoadedImg(null);
      setPrintDataUrl(null);
      return;
    }
    setActivePackage(setup.activePackage);
    setCounts({ ...setup.counts });
    setShowCustomPanel(setup.activePackage === 'custom');

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setLoadedImg(img);
    img.src = setup.imageUrl;
  }, [setup]);

  const sheetSettings: SheetSettings = useMemo(
    () => ({
      paperId: setup?.paperId ?? shopSettings.defaultPaper,
      orientation: 'auto',
      gapMm,
      marginMm,
      cutGuide,
      showSheetLabel: shopSettings.autoPrintMarginNote,
      sheetLabel: shopSettings.shopName || 'Rush ID Print',
    }),
    [setup?.paperId, shopSettings, gapMm, marginMm, cutGuide]
  );

  const packed = useMemo(() => {
    if (!setup) return null;
    return packPhotosOnSheet(counts, sheetSettings);
  }, [setup, counts, sheetSettings]);

  useEffect(() => {
    if (!setup || !packed || !loadedImg) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const rendered = applyGrayscaleToCanvas(
      renderPrintSheetToCanvas(loadedImg, packed, setup.adjustments, sheetSettings, 140),
      colorMode
    );
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(rendered, 0, 0);
    }
  }, [setup, packed, loadedImg, sheetSettings, colorMode]);

  if (!setup || !packed) return null;

  const paperSpec = PAPER_SPECS[setup.paperId];
  const totalPhotos = Object.values(counts).reduce((sum, n) => sum + (n || 0), 0);

  const handlePackageDropdown = (value: string) => {
    if (value === 'custom') {
      setActivePackage('custom');
      setShowCustomPanel(true);
      return;
    }
    const pkg = RUSH_PACKAGES.find((p) => p.id === value);
    if (!pkg) return;
    setActivePackage(pkg.id);
    setCounts({ ...pkg.counts });
    setShowCustomPanel(false);
  };

  const handleCustomButton = () => {
    setActivePackage('custom');
    setShowCustomPanel((prev) => !prev);
  };

  const handleAdjustCount = (formatId: IdFormatId, delta: number) => {
    setActivePackage('custom');
    setCounts((prev) => ({
      ...prev,
      [formatId]: Math.max(0, Math.min(48, (prev[formatId] || 0) + delta)),
    }));
  };

  const printDpi = getQualityDpi(quality);

  const handleExportPng = () => {
    if (!loadedImg) return;
    const canvas = applyGrayscaleToCanvas(
      renderPrintSheetToCanvas(loadedImg, packed, setup.adjustments, sheetSettings, printDpi),
      colorMode
    );
    const a = document.createElement('a');
    a.download = `rush-id-${setup.paperId}-${packed.placed.length}pcs-${printDpi}dpi.png`;
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrint = () => {
    if (!loadedImg) return;
    runPrintJob(
      () =>
        new Promise<void>((resolve) => {
          const canvas = applyGrayscaleToCanvas(
            renderPrintSheetToCanvas(
              loadedImg,
              packed,
              setup.adjustments,
              sheetSettings,
              printDpi
            ),
            colorMode
          );
          const dataUrl = canvas.toDataURL('image/png');
          const preloader = new Image();
          preloader.onload = () => {
            setPrintDataUrl(dataUrl);
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                void executeModulePrint({
                  moduleKey: 'rushid',
                  shopSettings,
                  widthIn: packed.sheetWidthIn,
                  heightIn: packed.sheetHeightIn,
                  printerOverride: printerName,
                  colorModeOverride: colorMode,
                  qualityOverride: quality,
                  paperTypeOverride: paperType,
                  fallbackWebPrint: () => window.print(),
                }).finally(() => resolve());
              });
            });
          };
          preloader.onerror = () => resolve();
          preloader.src = dataUrl;
        })
    );
  };

  const sheetAspect = packed.sheetWidthIn / packed.sheetHeightIn;
  const previewMaxH = 440;
  const previewW = Math.round(previewMaxH * sheetAspect);

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${packed.sheetWidthIn.toFixed(2)}in ${packed.sheetHeightIn.toFixed(2)}in;
            margin: 0;
          }
        }
      `}</style>

      <div
        className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs no-print"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rushid-preview-title"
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
                  id="rushid-preview-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Print Preview
                </h2>
                <p className="font-mono text-xs tabular-nums text-slate-500">
                  {paperSpec.name} · {packed.sheetWidthIn.toFixed(2)}×
                  {packed.sheetHeightIn.toFixed(2)} in · {packed.placed.length} photos ·{' '}
                  {colorMode === 'bw' ? 'B&W' : 'Colored'} · {printDpi} DPI
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Close print preview window"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <ModulePrinterBar
            moduleKey="rushid"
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

          {/* Package & Paper Gap Controls Bar */}
          <div className="shrink-0 space-y-2.5 border-b border-slate-200 bg-slate-50 px-5 py-3">
            {/* Row 1: Select Package Dropdown + Custom Package Button */}
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="preview-package-select"
                className="text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                Select Package
              </label>
              <select
                id="preview-package-select"
                value={activePackage}
                onChange={(e) => handlePackageDropdown(e.target.value)}
                className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {RUSH_PACKAGES.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.name} ({pkg.summary})
                  </option>
                ))}
                <option value="custom">Custom Package ({totalPhotos} photos)</option>
              </select>

              <button
                type="button"
                onClick={handleCustomButton}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  showCustomPanel || activePackage === 'custom'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Custom Package
              </button>
            </div>

            {/* Expandable Custom Package Steppers */}
            {showCustomPanel && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
                {(Object.keys(ID_FORMATS) as IdFormatId[]).map((formatId) => {
                  const spec = ID_FORMATS[formatId];
                  const qty = counts[formatId] || 0;
                  return (
                    <div
                      key={formatId}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50/70 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {spec.label}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {spec.shortLabel}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAdjustCount(formatId, -1)}
                          disabled={qty === 0}
                          className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          aria-label={`Decrease ${spec.label}`}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center font-mono text-xs font-semibold tabular-nums text-slate-900">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAdjustCount(formatId, 1)}
                          className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          aria-label={`Increase ${spec.label}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Row 2: Photo Gap, Paper Margin & Cut Marks */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-0.5">
              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="preview-gap-range"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Photo Gap
                  </label>
                  <input
                    id="preview-gap-range"
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    value={gapMm}
                    onChange={(e) => setGapMm(Number(e.target.value))}
                    className="w-28 accent-blue-600"
                  />
                  <span className="w-12 font-mono text-xs tabular-nums text-slate-700">
                    {gapMm} mm
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="preview-margin-range"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Paper Margin
                  </label>
                  <input
                    id="preview-margin-range"
                    type="range"
                    min={0}
                    max={15}
                    step={0.5}
                    value={marginMm}
                    onChange={(e) => setMarginMm(Number(e.target.value))}
                    className="w-28 accent-blue-600"
                  />
                  <span className="w-12 font-mono text-xs tabular-nums text-slate-700">
                    {marginMm} mm
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="preview-cut-guide"
                  className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                >
                  Cut Marks
                </label>
                <select
                  id="preview-cut-guide"
                  value={cutGuide}
                  onChange={(e) =>
                    setCutGuide(e.target.value as SheetSettings['cutGuide'])
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900"
                >
                  <option value="corner-marks">Corner Marks</option>
                  <option value="thin-border">Thin Border</option>
                  <option value="none">None</option>
                </select>
              </div>
            </div>
          </div>

          {packed.overflowCount > 0 && (
            <div className="shrink-0 border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-800">
              {packed.overflowCount} photo{packed.overflowCount === 1 ? '' : 's'} did not fit on{' '}
              {paperSpec.shortLabel}. Reduce Photo Gap / Paper Margin, adjust Custom Package, or pick a larger paper size.
            </div>
          )}

          {/* Sheet Preview Stage */}
          <div className="flex-1 overflow-auto bg-slate-200/75 p-6 flex items-center justify-center">
            <div
              className="paper-sheet bg-white shadow-[0_12px_36px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80 shrink-0"
              style={{ width: `${previewW}px`, height: `${previewMaxH}px` }}
            >
              <canvas
                ref={previewCanvasRef}
                className="block h-full w-full"
                aria-label="Rush ID Print Preview Sheet"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            <button
              type="button"
              onClick={onBackToSetup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Setup
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportPng}
                disabled={!loadedImg || packed.placed.length === 0}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Export as PNG
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={!loadedImg || printingOpen || packed.placed.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                {printingOpen ? 'Printing...' : 'Print'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Physical 1:1 Print Target */}
      {printDataUrl && (
        <div
          className="hidden print-only-sheet"
          style={{
            width: `${packed.sheetWidthIn}in`,
            height: `${packed.sheetHeightIn}in`,
          }}
        >
          <img
            src={printDataUrl}
            alt="Rush ID Print Sheet"
            referrerPolicy="no-referrer"
            style={{
              width: `${packed.sheetWidthIn}in`,
              height: `${packed.sheetHeightIn}in`,
              display: 'block',
            }}
          />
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
