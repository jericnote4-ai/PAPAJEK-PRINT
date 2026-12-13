import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Download, Printer, RotateCw, Upload } from 'lucide-react';
import { usePrintWithDashboardReturn } from '../hooks/usePrintProgress';
import { ReceivedFileItem, ShopSettings } from '../types/rushId';
import { DPI, MM_PER_INCH } from '../utils/rushIdEngine';
import { ModuleShell } from './ModuleShell';
import { PrintingOverlay } from './PrintingOverlay';
import { WebcamModal } from './WebcamModal';

interface B2BPhotocopyModuleProps {
  shopSettings: ShopSettings;
  incomingFile: ReceivedFileItem | null;
  isFullscreen: boolean;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onClearIncoming: () => void;
}

type CopyPaper = 'a4' | 'letter' | '4r';
type CopyTone = 'color' | 'grayscale' | 'bw-photocopy';
type CopyArrangement = 'stacked' | 'side-by-side';

const COPY_PAPERS: Record<CopyPaper, { label: string; wIn: number; hIn: number }> = {
  a4: { label: 'A4 (210 × 297 mm)', wIn: 8.27, hIn: 11.69 },
  letter: { label: 'Letter (8.5 × 11 in)', wIn: 8.5, hIn: 11 },
  '4r': { label: '4R (4 × 6 in)', wIn: 4, hIn: 6 },
};

// Standard CR80 ID card physical dimensions: 85.60 × 53.98 mm (3.37 × 2.125 in)
const CR80_W_IN = 85.6 / MM_PER_INCH;
const CR80_H_IN = 53.98 / MM_PER_INCH;

interface CardSide {
  img: HTMLImageElement | null;
  rotation: number; // 0, 90, 180, 270
  name: string;
}

export const B2BPhotocopyModule: React.FC<B2BPhotocopyModuleProps> = ({
  shopSettings,
  incomingFile,
  isFullscreen,
  onBack,
  onToggleFullscreen,
  onClearIncoming,
}) => {
  const frontInputRef = useRef<HTMLInputElement | null>(null);
  const backInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [front, setFront] = useState<CardSide>({ img: null, rotation: 0, name: 'Front side empty' });
  const [back, setBack] = useState<CardSide>({ img: null, rotation: 0, name: 'Back side empty' });

  const [paper, setPaper] = useState<CopyPaper>(
    shopSettings.defaultPaper === 'letter'
      ? 'letter'
      : shopSettings.defaultPaper === '4r'
        ? '4r'
        : 'a4'
  );
  const [tone, setTone] = useState<CopyTone>('bw-photocopy');
  const [arrangement, setArrangement] = useState<CopyArrangement>('stacked');
  const [setsCount, setSetsCount] = useState<number>(1);
  const [cardScale, setCardScale] = useState<number>(shopSettings.defaultB2BScale || 1.0);
  const [showBorders, setShowBorders] = useState<boolean>(true);
  const [contrastBoost, setContrastBoost] = useState<number>(125);

  const [camTarget, setCamTarget] = useState<'front' | 'back' | null>(null);
  const [printDataUrl, setPrintDataUrl] = useState<string | null>(null);
  const { printingOpen, progress, label, runPrintJob, returnImmediately } =
    usePrintWithDashboardReturn(onBack);

  const loadSideFromUrl = useCallback(
    (side: 'front' | 'back', url: string, name: string) => {
      const img = new Image();
      img.onload = () => {
        const next: CardSide = { img, rotation: 0, name };
        if (side === 'front') setFront(next);
        else setBack(next);
      };
      img.src = url;
    },
    []
  );

  useEffect(() => {
    if (!incomingFile || incomingFile.kind !== 'image') return;
    if (!front.img) {
      loadSideFromUrl('front', incomingFile.dataUrl, incomingFile.name);
    } else {
      loadSideFromUrl('back', incomingFile.dataUrl, incomingFile.name);
    }
    onClearIncoming();
  }, [incomingFile, front.img, loadSideFromUrl, onClearIncoming]);

  const handleFilePick = (side: 'front' | 'back', file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadSideFromUrl(side, reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const renderPhotocopyCanvas = useCallback(
    (targetDpi: number) => {
      const pSpec = COPY_PAPERS[paper];
      const sheetW =
        arrangement === 'side-by-side' && paper === '4r' ? pSpec.hIn : pSpec.wIn;
      const sheetH =
        arrangement === 'side-by-side' && paper === '4r' ? pSpec.wIn : pSpec.hIn;

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sheetW * targetDpi);
      canvas.height = Math.round(sheetH * targetDpi);
      const ctx = canvas.getContext('2d');
      if (!ctx) return { canvas, sheetW, sheetH };

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cardW = Math.round(CR80_W_IN * cardScale * targetDpi);
      const cardH = Math.round(CR80_H_IN * cardScale * targetDpi);
      const gap = Math.round(0.28 * targetDpi);
      const setGap = Math.round(0.45 * targetDpi);

      const drawSide = (side: CardSide, x: number, y: number, placeholderText: string) => {
        ctx.save();
        if (side.img) {
          ctx.beginPath();
          ctx.rect(x, y, cardW, cardH);
          ctx.clip();

          if (tone === 'grayscale') {
            ctx.filter = `grayscale(100%) contrast(${contrastBoost}%)`;
          } else if (tone === 'bw-photocopy') {
            ctx.filter = `grayscale(100%) contrast(${Math.min(220, contrastBoost + 35)}%) brightness(106%)`;
          } else {
            ctx.filter = 'none';
          }

          const isQuarterTurn = side.rotation === 90 || side.rotation === 270;
          const srcW = isQuarterTurn ? side.img.naturalHeight : side.img.naturalWidth;
          const srcH = isQuarterTurn ? side.img.naturalWidth : side.img.naturalHeight;
          const scale = Math.max(cardW / srcW, cardH / srcH);
          const drawW = side.img.naturalWidth * scale;
          const drawH = side.img.naturalHeight * scale;

          ctx.translate(x + cardW / 2, y + cardH / 2);
          ctx.rotate((side.rotation * Math.PI) / 180);
          ctx.drawImage(side.img, -drawW / 2, -drawH / 2, drawW, drawH);
          ctx.restore();
        } else {
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(x, y, cardW, cardH);
          ctx.fillStyle = '#94A3B8';
          ctx.font = `600 ${Math.max(12, Math.round(targetDpi * 0.11))}px "Public Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(placeholderText, x + cardW / 2, y + cardH / 2);
          ctx.restore();
        }

        if (showBorders) {
          ctx.save();
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = Math.max(1, targetDpi / 150);
          ctx.strokeRect(x + 0.5, y + 0.5, cardW - 1, cardH - 1);
          ctx.restore();
        }
      };

      const totalSets = Math.max(1, Math.min(4, setsCount));

      if (arrangement === 'stacked') {
        const singleSetH = cardH * 2 + gap;
        const totalBlockH = singleSetH * totalSets + setGap * (totalSets - 1);
        const startX = Math.round((canvas.width - cardW) / 2);
        let curY = Math.round(Math.max(0.35 * targetDpi, (canvas.height - totalBlockH) / 2));

        for (let s = 0; s < totalSets; s++) {
          if (curY + singleSetH > canvas.height - 0.15 * targetDpi) break;
          drawSide(front, startX, curY, 'FRONT ID');
          drawSide(back, startX, curY + cardH + gap, 'BACK ID');
          curY += singleSetH + setGap;
        }
      } else {
        const pairW = cardW * 2 + gap;
        const totalBlockH = cardH * totalSets + setGap * (totalSets - 1);
        const startX = Math.round((canvas.width - pairW) / 2);
        let curY = Math.round(Math.max(0.35 * targetDpi, (canvas.height - totalBlockH) / 2));

        for (let s = 0; s < totalSets; s++) {
          if (curY + cardH > canvas.height - 0.15 * targetDpi) break;
          drawSide(front, startX, curY, 'FRONT ID');
          drawSide(back, startX + cardW + gap, curY, 'BACK ID');
          curY += cardH + setGap;
        }
      }

      return { canvas, sheetW, sheetH };
    },
    [paper, arrangement, cardScale, tone, contrastBoost, showBorders, setsCount, front, back]
  );

  useEffect(() => {
    const preview = previewCanvasRef.current;
    if (!preview) return;
    const { canvas } = renderPhotocopyCanvas(110);
    preview.width = canvas.width;
    preview.height = canvas.height;
    const ctx = preview.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, preview.width, preview.height);
      ctx.drawImage(canvas, 0, 0);
    }
  }, [renderPhotocopyCanvas]);

  const pSpec = COPY_PAPERS[paper];
  const sheetW = arrangement === 'side-by-side' && paper === '4r' ? pSpec.hIn : pSpec.wIn;
  const sheetH = arrangement === 'side-by-side' && paper === '4r' ? pSpec.wIn : pSpec.hIn;

  const handleDownload = (mime: 'image/png' | 'image/jpeg', ext: 'png' | 'jpg') => {
    const { canvas } = renderPhotocopyCanvas(DPI);
    const a = document.createElement('a');
    a.download = `b2b-id-photocopy-${paper}-300dpi.${ext}`;
    a.href = canvas.toDataURL(mime, 0.96);
    a.click();
  };

  const handlePrint = () => {
    runPrintJob(
      () =>
        new Promise<void>((resolve) => {
          const { canvas } = renderPhotocopyCanvas(DPI);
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
      title="B2B ID Photocopy"
      isFullscreen={isFullscreen}
      onBack={onBack}
      onToggleFullscreen={onToggleFullscreen}
      navActions={
        <>
          <button
            type="button"
            onClick={() => frontInputRef.current?.click()}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Load Front
          </button>
          <button
            type="button"
            onClick={() => backInputRef.current?.click()}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Load Back
          </button>
          <button
            type="button"
            onClick={() => handleDownload('image/png', 'png')}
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
          Print Photocopy
        </button>
      }
    >
      <style>{`
        @media print {
          @page {
            size: ${sheetW.toFixed(2)}in ${sheetH.toFixed(2)}in;
            margin: 0;
          }
        }
      `}</style>

      <input
        ref={frontInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFilePick('front', f);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={backInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFilePick('back', f);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="no-print grid flex-1 grid-cols-1 lg:grid-cols-[360px_1fr] lg:min-h-0 lg:overflow-hidden">
        <aside className="overflow-y-auto border-b lg:border-b-0 lg:border-r border-slate-200 bg-white p-5 space-y-6">
          {/* Front & Back Inputs */}
          <section className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Front & Back ID Scans
            </h2>

            {[
              { key: 'front' as const, label: 'Front Side', side: front, ref: frontInputRef },
              { key: 'back' as const, label: 'Back Side', side: back, ref: backInputRef },
            ].map((entry) => (
              <div
                key={entry.key}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{entry.label}</span>
                  <span className="max-w-[170px] truncate text-xs text-slate-500">
                    {entry.side.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => entry.ref.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Browse
                  </button>
                  <button
                    type="button"
                    onClick={() => setCamTarget(entry.key)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (entry.key === 'front') {
                        setFront((s) => ({ ...s, rotation: (s.rotation + 90) % 360 }));
                      } else {
                        setBack((s) => ({ ...s, rotation: (s.rotation + 90) % 360 }));
                      }
                    }}
                    disabled={!entry.side.img}
                    className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    title="Rotate 90 degrees"
                    aria-label={`Rotate ${entry.label}`}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </section>

          <hr className="border-slate-200" />

          {/* Copier Controls */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              2. Copier Settings
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Paper</label>
                <select
                  value={paper}
                  onChange={(e) => setPaper(e.target.value as CopyPaper)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  {Object.entries(COPY_PAPERS).map(([id, spec]) => (
                    <option key={id} value={id}>
                      {spec.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tone Mode</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value as CopyTone)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  <option value="bw-photocopy">B&W Photocopy</option>
                  <option value="grayscale">Grayscale</option>
                  <option value="color">Full Color</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Layout</label>
                <select
                  value={arrangement}
                  onChange={(e) => setArrangement(e.target.value as CopyArrangement)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  <option value="stacked">Stacked (Top/Bottom)</option>
                  <option value="side-by-side">Side by Side</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sets on Page</label>
                <select
                  value={setsCount}
                  onChange={(e) => setSetsCount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-900"
                >
                  <option value={1}>1 Set (2 cards)</option>
                  <option value={2}>2 Sets (4 cards)</option>
                  <option value={3}>3 Sets (6 cards)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Card Size Scale (CR80)</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {Math.round(cardScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.9}
                max={1.3}
                step={0.05}
                value={cardScale}
                onChange={(e) => setCardScale(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>

            {tone !== 'color' && (
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Text Sharpness / Contrast</span>
                  <span className="font-mono tabular-nums text-slate-500">{contrastBoost}%</span>
                </div>
                <input
                  type="range"
                  min={90}
                  max={175}
                  step={5}
                  value={contrastBoost}
                  onChange={(e) => setContrastBoost(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
            )}

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showBorders}
                onChange={(e) => setShowBorders(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Draw thin card outline borders
            </label>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleDownload('image/jpeg', 'jpg')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Save JPG
              </button>
              <button
                type="button"
                onClick={() => handleDownload('image/png', 'png')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Save PNG
              </button>
            </div>
          </section>
        </aside>

        {/* Live Photocopy Sheet Preview */}
        <main className="flex flex-col items-center justify-center overflow-auto bg-slate-200/75 p-6">
          <div className="mb-3 font-mono text-xs tabular-nums text-slate-600">
            {pSpec.label} · {Math.round(cardScale * 100)}% CR80 ID Size · 300 DPI Output
          </div>
          <div
            className="bg-white shadow-[0_12px_36px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80"
            style={{
              width: `${Math.round(540 * (sheetW / sheetH))}px`,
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
          style={{ width: `${sheetW}in`, height: `${sheetH}in` }}
        >
          <img
            src={printDataUrl}
            alt="B2B ID Photocopy Sheet"
            referrerPolicy="no-referrer"
            style={{ width: `${sheetW}in`, height: `${sheetH}in`, display: 'block' }}
          />
        </div>
      )}

      <WebcamModal
        open={camTarget !== null}
        onClose={() => setCamTarget(null)}
        onCapture={(dataUrl) => {
          if (camTarget) loadSideFromUrl(camTarget, dataUrl, `Camera ${camTarget}`);
        }}
      />

      <PrintingOverlay
        open={printingOpen}
        progress={progress}
        label={label}
        onReturnNow={returnImmediately}
      />
    </ModuleShell>
  );
};
