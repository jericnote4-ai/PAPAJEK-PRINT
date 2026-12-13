import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Plus, Printer, Trash2, Upload } from 'lucide-react';
import { usePrintWithDashboardReturn } from '../hooks/usePrintProgress';
import { PaperSizeId, ReceivedFileItem, ShopSettings } from '../types/rushId';
import { DPI, MM_PER_INCH, PAPER_SPECS } from '../utils/rushIdEngine';
import { ModuleShell } from './ModuleShell';
import { PrintingOverlay } from './PrintingOverlay';

interface PolaroidPrintModuleProps {
  shopSettings: ShopSettings;
  incomingFile: ReceivedFileItem | null;
  isFullscreen: boolean;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onClearIncoming: () => void;
}

type PolaroidFormatId = 'instax-mini' | 'instax-square' | 'classic' | 'wallet';

interface PolaroidSpec {
  id: PolaroidFormatId;
  label: string;
  cardWIn: number;
  cardHIn: number;
  padSideIn: number;
  padTopIn: number;
  padBottomIn: number;
}

const POLAROID_FORMATS: Record<PolaroidFormatId, PolaroidSpec> = {
  'instax-mini': {
    id: 'instax-mini',
    label: 'Instax Mini (54×86 mm)',
    cardWIn: 54 / MM_PER_INCH,
    cardHIn: 86 / MM_PER_INCH,
    padSideIn: 4 / MM_PER_INCH,
    padTopIn: 5 / MM_PER_INCH,
    padBottomIn: 19 / MM_PER_INCH,
  },
  'instax-square': {
    id: 'instax-square',
    label: 'Instax Square (72×86 mm)',
    cardWIn: 72 / MM_PER_INCH,
    cardHIn: 86 / MM_PER_INCH,
    padSideIn: 5 / MM_PER_INCH,
    padTopIn: 6 / MM_PER_INCH,
    padBottomIn: 18 / MM_PER_INCH,
  },
  classic: {
    id: 'classic',
    label: 'Classic Polaroid (3.5×4.2")',
    cardWIn: 3.5,
    cardHIn: 4.2,
    padSideIn: 0.2,
    padTopIn: 0.22,
    padBottomIn: 0.88,
  },
  wallet: {
    id: 'wallet',
    label: 'Wallet Frame (2.5×3.5")',
    cardWIn: 2.5,
    cardHIn: 3.5,
    padSideIn: 0.16,
    padTopIn: 0.18,
    padBottomIn: 0.72,
  },
};

const FRAME_COLORS = [
  { name: 'Classic White', hex: '#FFFFFF', text: '#334155' },
  { name: 'Warm Cream', hex: '#FAF7F0', text: '#44403C' },
  { name: 'Pastel Blue', hex: '#E0F2FE', text: '#1E3A8A' },
  { name: 'Matte Slate', hex: '#1E293B', text: '#F8FAFC' },
];

interface PolaroidPhoto {
  id: string;
  name: string;
  img: HTMLImageElement;
  caption: string;
}

export const PolaroidPrintModule: React.FC<PolaroidPrintModuleProps> = ({
  shopSettings,
  incomingFile,
  isFullscreen,
  onBack,
  onToggleFullscreen,
  onClearIncoming,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [photos, setPhotos] = useState<PolaroidPhoto[]>([]);
  const [formatId, setFormatId] = useState<PolaroidFormatId>('instax-mini');
  const [paperId, setPaperId] = useState<PaperSizeId>(
    shopSettings.defaultPaper === '3r' ? '4r' : shopSettings.defaultPaper
  );
  const [frameHex, setFrameHex] = useState<string>('#FFFFFF');
  const [repeatToFill, setRepeatToFill] = useState<boolean>(true);
  const [showCutMarks, setShowCutMarks] = useState<boolean>(true);
  const [globalCaption, setGlobalCaption] = useState<string>('');
  const [printDataUrl, setPrintDataUrl] = useState<string | null>(null);
  const { printingOpen, progress, label, runPrintJob, returnImmediately } =
    usePrintWithDashboardReturn(onBack);

  const addImageUrl = useCallback((url: string, name: string) => {
    const img = new Image();
    img.onload = () => {
      setPhotos((prev) => [
        ...prev,
        { id: `${Date.now()}-${Math.random()}`, name, img, caption: '' },
      ]);
    };
    img.src = url;
  }, []);

  useEffect(() => {
    if (!incomingFile || incomingFile.kind !== 'image') return;
    addImageUrl(incomingFile.dataUrl, incomingFile.name);
    onClearIncoming();
  }, [incomingFile, addImageUrl, onClearIncoming]);

  const handleFiles = (files: FileList) => {
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') addImageUrl(reader.result, file.name);
      };
      reader.readAsDataURL(file);
    });
  };

  const computeGrid = useCallback(() => {
    const paper = PAPER_SPECS[paperId];
    const fmt = POLAROID_FORMATS[formatId];
    const gapIn = 3 / MM_PER_INCH;
    const marginIn = 4 / MM_PER_INCH;

    const tryOrient = (sw: number, sh: number) => {
      const uw = sw - marginIn * 2;
      const uh = sh - marginIn * 2;
      const cols = Math.max(0, Math.floor((uw + gapIn) / (fmt.cardWIn + gapIn)));
      const rows = Math.max(0, Math.floor((uh + gapIn) / (fmt.cardHIn + gapIn)));
      return { sw, sh, cols, rows, capacity: cols * rows };
    };

    const p = tryOrient(Math.min(paper.widthIn, paper.heightIn), Math.max(paper.widthIn, paper.heightIn));
    const l = tryOrient(Math.max(paper.widthIn, paper.heightIn), Math.min(paper.widthIn, paper.heightIn));
    return l.capacity > p.capacity ? l : p;
  }, [paperId, formatId]);

  const renderPolaroidSheet = useCallback(
    (targetDpi: number) => {
      const grid = computeGrid();
      const fmt = POLAROID_FORMATS[formatId];
      const gapIn = 3 / MM_PER_INCH;
      const frameColorObj = FRAME_COLORS.find((f) => f.hex === frameHex) || FRAME_COLORS[0];

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(grid.sw * targetDpi);
      canvas.height = Math.round(grid.sh * targetDpi);
      const ctx = canvas.getContext('2d');
      if (!ctx) return { canvas, grid };

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (grid.capacity === 0) return { canvas, grid };

      const totalW = grid.cols * fmt.cardWIn + (grid.cols - 1) * gapIn;
      const totalH = grid.rows * fmt.cardHIn + (grid.rows - 1) * gapIn;
      const startX = (grid.sw - totalW) / 2;
      const startY = (grid.sh - totalH) / 2;

      const slotCount = repeatToFill
        ? grid.capacity
        : Math.min(grid.capacity, Math.max(1, photos.length));

      for (let i = 0; i < slotCount; i++) {
        const col = i % grid.cols;
        const row = Math.floor(i / grid.cols);
        const cx = Math.round((startX + col * (fmt.cardWIn + gapIn)) * targetDpi);
        const cy = Math.round((startY + row * (fmt.cardHIn + gapIn)) * targetDpi);
        const cw = Math.round(fmt.cardWIn * targetDpi);
        const ch = Math.round(fmt.cardHIn * targetDpi);

        // Card frame background
        ctx.fillStyle = frameColorObj.hex;
        ctx.fillRect(cx, cy, cw, ch);

        const ix = cx + Math.round(fmt.padSideIn * targetDpi);
        const iy = cy + Math.round(fmt.padTopIn * targetDpi);
        const iw = cw - Math.round(fmt.padSideIn * 2 * targetDpi);
        const ih = ch - Math.round((fmt.padTopIn + fmt.padBottomIn) * targetDpi);

        const photo = photos.length > 0 ? photos[i % photos.length] : null;
        if (photo) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(ix, iy, iw, ih);
          ctx.clip();
          const scale = Math.max(iw / photo.img.naturalWidth, ih / photo.img.naturalHeight);
          const dw = photo.img.naturalWidth * scale;
          const dh = photo.img.naturalHeight * scale;
          ctx.drawImage(photo.img, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
          ctx.restore();
        } else {
          ctx.fillStyle = '#E2E8F0';
          ctx.fillRect(ix, iy, iw, ih);
        }

        const captionText = (photo?.caption || globalCaption).trim();
        if (captionText) {
          ctx.save();
          ctx.fillStyle = frameColorObj.text;
          const fontSize = Math.max(11, Math.round(targetDpi * 0.12));
          ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const bottomCenterY = iy + ih + Math.round((fmt.padBottomIn * targetDpi) / 2);
          ctx.fillText(captionText, cx + cw / 2, bottomCenterY, iw);
          ctx.restore();
        }

        if (showCutMarks) {
          ctx.save();
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = Math.max(1, targetDpi / 160);
          ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
          ctx.restore();
        }
      }

      return { canvas, grid };
    },
    [computeGrid, formatId, frameHex, repeatToFill, photos, globalCaption, showCutMarks]
  );

  useEffect(() => {
    const preview = previewCanvasRef.current;
    if (!preview) return;
    const { canvas } = renderPolaroidSheet(130);
    preview.width = canvas.width;
    preview.height = canvas.height;
    const ctx = preview.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, preview.width, preview.height);
      ctx.drawImage(canvas, 0, 0);
    }
  }, [renderPolaroidSheet]);

  const grid = computeGrid();

  const handleExport = (mime: 'image/png' | 'image/jpeg', ext: 'png' | 'jpg') => {
    const { canvas } = renderPolaroidSheet(DPI);
    const a = document.createElement('a');
    a.download = `polaroid-${formatId}-${paperId}-300dpi.${ext}`;
    a.href = canvas.toDataURL(mime, 0.96);
    a.click();
  };

  const handlePrint = () => {
    runPrintJob(
      () =>
        new Promise<void>((resolve) => {
          const { canvas } = renderPolaroidSheet(DPI);
          const url = canvas.toDataURL('image/png');
          const loader = new Image();
          loader.onload = () => {
            setPrintDataUrl(url);
            requestAnimationFrame(() => {
              window.print();
              resolve();
            });
          };
          loader.onerror = () => resolve();
          loader.src = url;
        })
    );
  };

  return (
    <ModuleShell
      title="Polaroid Print"
      isFullscreen={isFullscreen}
      onBack={onBack}
      onToggleFullscreen={onToggleFullscreen}
      navActions={
        <>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Add Photos
          </button>
          <button
            type="button"
            onClick={() => handleExport('image/png', 'png')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Export PNG
          </button>
        </>
      }
      primaryAction={
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Polaroids
        </button>
      }
    >
      <style>{`
        @media print {
          @page {
            size: ${grid.sw.toFixed(2)}in ${grid.sh.toFixed(2)}in;
            margin: 0;
          }
        }
      `}</style>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          if (e.target.files) handleFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="no-print grid flex-1 grid-cols-1 lg:grid-cols-[360px_1fr] lg:min-h-0 lg:overflow-hidden">
        <aside className="overflow-y-auto border-b lg:border-b-0 lg:border-r border-slate-200 bg-white p-5 space-y-6">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Polaroid Photos
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {photos.length} loaded
              </span>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 transition-colors"
            >
              <Upload className="h-4 w-4 text-blue-600" />
              Add 1 or Multiple Photos
            </button>

            {photos.length > 0 && (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {photos.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2"
                  >
                    <span className="font-mono text-xs text-slate-400 w-4">{idx + 1}</span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="truncate text-xs font-medium text-slate-800">{p.name}</div>
                      <input
                        type="text"
                        value={p.caption}
                        onChange={(e) =>
                          setPhotos((prev) =>
                            prev.map((item) =>
                              item.id === p.id ? { ...item, caption: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Caption (optional)"
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((item) => item.id !== p.id))}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Remove ${p.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {photos.length > 0 && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add more photos
              </button>
            )}
          </section>

          <hr className="border-slate-200" />

          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              2. Frame & Sheet Setup
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Frame Style</label>
                <select
                  value={formatId}
                  onChange={(e) => setFormatId(e.target.value as PolaroidFormatId)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  {Object.values(POLAROID_FORMATS).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Paper Size</label>
                <select
                  value={paperId}
                  onChange={(e) => setPaperId(e.target.value as PaperSizeId)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  {(['4r', '5r', 'a4', 'letter'] as PaperSizeId[]).map((pid) => (
                    <option key={pid} value={pid}>
                      {PAPER_SPECS[pid].shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Frame Color</span>
              <div className="flex items-center gap-2">
                {FRAME_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    onClick={() => setFrameHex(c.hex)}
                    className={`h-7 w-7 rounded-md border ${
                      frameHex === c.hex
                        ? 'border-blue-600 ring-2 ring-blue-200'
                        : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    aria-label={c.name}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Caption (all frames)
              </label>
              <input
                type="text"
                value={globalCaption}
                onChange={(e) => setGlobalCaption(e.target.value)}
                placeholder="e.g. Summer 2026"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={repeatToFill}
                  onChange={(e) => setRepeatToFill(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Repeat photos to fill all {grid.capacity} slots on sheet
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCutMarks}
                  onChange={(e) => setShowCutMarks(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Show cutting border lines
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleExport('image/jpeg', 'jpg')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Save JPG
              </button>
              <button
                type="button"
                onClick={() => handleExport('image/png', 'png')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Save PNG
              </button>
            </div>
          </section>
        </aside>

        {/* Live Polaroid Sheet Preview */}
        <main className="flex flex-col items-center justify-center overflow-auto bg-slate-200/75 p-6">
          <div className="mb-3 font-mono text-xs tabular-nums text-slate-600">
            {PAPER_SPECS[paperId].name} · Fits {grid.capacity} frame{grid.capacity === 1 ? '' : 's'} ({grid.cols}×{grid.rows}) · 300 DPI
          </div>
          <div
            className="bg-white shadow-[0_12px_36px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80"
            style={{
              width: `${Math.round(540 * (grid.sw / grid.sh))}px`,
              height: '540px',
            }}
          >
            <canvas ref={previewCanvasRef} className="block h-full w-full" />
          </div>
        </main>
      </div>

      {printDataUrl && (
        <div
          className="hidden print-only-sheet"
          style={{ width: `${grid.sw}in`, height: `${grid.sh}in` }}
        >
          <img
            src={printDataUrl}
            alt="Polaroid Print Sheet"
            referrerPolicy="no-referrer"
            style={{ width: `${grid.sw}in`, height: `${grid.sh}in`, display: 'block' }}
          />
        </div>
      )}

      <PrintingOverlay
        open={printingOpen}
        progress={progress}
        label={label}
        onReturnNow={returnImmediately}
      />
    </ModuleShell>
  );
};
