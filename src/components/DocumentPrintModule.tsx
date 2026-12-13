import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Printer, Type, Upload } from 'lucide-react';
import { usePrintWithDashboardReturn } from '../hooks/usePrintProgress';
import { PaperSizeId, ReceivedFileItem, ShopSettings } from '../types/rushId';
import { ModuleShell } from './ModuleShell';
import { PrintingOverlay } from './PrintingOverlay';

interface DocumentPrintModuleProps {
  shopSettings: ShopSettings;
  incomingFile: ReceivedFileItem | null;
  isFullscreen: boolean;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onClearIncoming: () => void;
}

type DocMode = 'file' | 'text';
type DocColorMode = 'color' | 'grayscale' | 'bw';
type DocPaper = 'a4' | 'letter' | 'legal';

const DOC_PAPERS: Record<DocPaper, { label: string; wIn: number; hIn: number }> = {
  a4: { label: 'A4 (210 × 297 mm)', wIn: 8.27, hIn: 11.69 },
  letter: { label: 'Letter (8.5 × 11 in)', wIn: 8.5, hIn: 11 },
  legal: { label: 'Legal (8.5 × 14 in)', wIn: 8.5, hIn: 14 },
};

function mapDefaultDocPaper(p: PaperSizeId): DocPaper {
  if (p === 'letter') return 'letter';
  return 'a4';
}

export const DocumentPrintModule: React.FC<DocumentPrintModuleProps> = ({
  shopSettings,
  incomingFile,
  isFullscreen,
  onBack,
  onToggleFullscreen,
  onClearIncoming,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfFrameRef = useRef<HTMLIFrameElement | null>(null);

  const [mode, setMode] = useState<DocMode>('file');
  const [paper, setPaper] = useState<DocPaper>(() => mapDefaultDocPaper(shopSettings.defaultPaper));
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [colorMode, setColorMode] = useState<DocColorMode>('color');
  const [marginMm, setMarginMm] = useState<number>(10);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [copies, setCopies] = useState<number>(1);

  const [docName, setDocName] = useState<string>('No document loaded');
  const [docKind, setDocKind] = useState<'none' | 'image' | 'pdf'>('none');
  const [docUrl, setDocUrl] = useState<string | null>(null);
  const [plainText, setPlainText] = useState<string>(
    'SIMPLE RUSH ID PRINT — QUICK DOCUMENT SHEET\n\nType or paste any text, announcement, invoice note, or form here to print cleanly on A4, Letter, or Legal paper.'
  );
  const [fontSizePt, setFontSizePt] = useState<number>(12);
  const [error, setError] = useState<string | null>(null);
  const { printingOpen, progress, label, runPrintJob, returnImmediately } =
    usePrintWithDashboardReturn(onBack);

  useEffect(() => {
    if (!incomingFile) return;
    setError(null);
    if (incomingFile.kind === 'pdf') {
      setMode('file');
      setDocKind('pdf');
      setDocUrl(incomingFile.dataUrl);
      setDocName(incomingFile.name);
      onClearIncoming();
    } else if (incomingFile.kind === 'image') {
      setMode('file');
      setDocKind('image');
      setDocUrl(incomingFile.dataUrl);
      setDocName(incomingFile.name);
      onClearIncoming();
    } else if (incomingFile.kind === 'text') {
      setMode('text');
      fetch(incomingFile.dataUrl)
        .then((r) => r.text())
        .then((t) => setPlainText(t))
        .catch(() => {});
      setDocName(incomingFile.name);
      onClearIncoming();
    }
  }, [incomingFile, onClearIncoming]);

  const handleFile = (file: File) => {
    setError(null);
    const reader = new FileReader();
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMode('file');
          setDocKind('pdf');
          setDocUrl(reader.result);
          setDocName(file.name);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    if (file.type.startsWith('image/')) {
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMode('file');
          setDocKind('image');
          setDocUrl(reader.result);
          setDocName(file.name);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    if (file.type.startsWith('text/') || /\.(txt|md|csv|log)$/i.test(file.name)) {
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMode('text');
          setPlainText(reader.result);
          setDocName(file.name);
        }
      };
      reader.readAsText(file);
      return;
    }

    setError('Supported files: PDF, PNG, JPG, WebP, or TXT.');
  };

  const paperSpec = DOC_PAPERS[paper];
  const sheetW = orientation === 'portrait' ? paperSpec.wIn : paperSpec.hIn;
  const sheetH = orientation === 'portrait' ? paperSpec.hIn : paperSpec.wIn;

  const filterCss =
    colorMode === 'grayscale'
      ? 'grayscale(100%)'
      : colorMode === 'bw'
        ? 'grayscale(100%) contrast(165%) brightness(105%)'
        : 'none';

  const handlePrint = () => {
    runPrintJob(() => {
      if (mode === 'file' && docKind === 'pdf' && pdfFrameRef.current?.contentWindow) {
        try {
          pdfFrameRef.current.contentWindow.focus();
          pdfFrameRef.current.contentWindow.print();
          return;
        } catch {
          // Fallback to window print if iframe PDF print is blocked
        }
      }
      window.print();
    });
  };

  const handleSaveTextOrImagePng = () => {
    const dpi = 150;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sheetW * dpi);
    canvas.height = Math.round(sheetH * dpi);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pad = Math.round((marginMm / 25.4) * dpi);

    if (mode === 'text') {
      ctx.fillStyle = '#0F172A';
      const pxFont = Math.round((fontSizePt / 72) * dpi);
      ctx.font = `${pxFont}px "Public Sans", system-ui, sans-serif`;
      const maxW = canvas.width - pad * 2;
      const lineH = Math.round(pxFont * 1.45);
      let y = pad + pxFont;
      const lines = plainText.split('\n');
      for (const rawLine of lines) {
        const words = rawLine.split(' ');
        let current = '';
        for (const word of words) {
          const test = current ? `${current} ${word}` : word;
          if (ctx.measureText(test).width > maxW) {
            ctx.fillText(current, pad, y);
            y += lineH;
            current = word;
          } else {
            current = test;
          }
        }
        ctx.fillText(current, pad, y);
        y += lineH;
      }
      const a = document.createElement('a');
      a.download = `document-${paper}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      return;
    }

    if (mode === 'file' && docKind === 'image' && docUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.filter = filterCss;
        const availW = canvas.width - pad * 2;
        const availH = canvas.height - pad * 2;
        const scale =
          fitMode === 'contain'
            ? Math.min(availW / img.naturalWidth, availH / img.naturalHeight)
            : Math.max(availW / img.naturalWidth, availH / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
        const a = document.createElement('a');
        a.download = `document-${paper}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
      };
      img.src = docUrl;
    }
  };

  return (
    <ModuleShell
      title="Document Print"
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
            Open File
          </button>
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'file' ? 'text' : 'file'))}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {mode === 'file' ? 'Text Sheet' : 'File View'}
          </button>
        </>
      }
      primaryAction={
        <button
          type="button"
          onClick={handlePrint}
          disabled={mode === 'file' && docKind === 'none'}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Document
        </button>
      }
    >
      <style>{`
        @media print {
          @page {
            size: ${sheetW}in ${sheetH}in;
            margin: 0;
          }
        }
      `}</style>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,image/*,.txt,.md,.csv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="no-print grid flex-1 grid-cols-1 lg:grid-cols-[340px_1fr] lg:min-h-0 lg:overflow-hidden">
        {/* Left Controls */}
        <aside className="overflow-y-auto border-b lg:border-b-0 lg:border-r border-slate-200 bg-white p-5 space-y-6">
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Document Source
            </h2>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('file')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  mode === 'file' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                PDF / Image
              </button>
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  mode === 'text' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Type className="h-3.5 w-3.5" />
                Text Note
              </button>
            </div>

            {mode === 'file' ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 transition-colors"
                >
                  <Upload className="h-4 w-4 text-blue-600" />
                  Select PDF, Image, or TXT
                </button>
                <p className="truncate text-xs text-slate-500">{docName}</p>
                {error && (
                  <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-medium text-slate-700">
                  <span>Text Size</span>
                  <span className="font-mono tabular-nums text-slate-500">{fontSizePt} pt</span>
                </div>
                <input
                  type="range"
                  min={9}
                  max={24}
                  value={fontSizePt}
                  onChange={(e) => setFontSizePt(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
                <textarea
                  value={plainText}
                  onChange={(e) => setPlainText(e.target.value)}
                  rows={8}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                  placeholder="Type or paste document text..."
                />
              </div>
            )}
          </section>

          <hr className="border-slate-200" />

          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              2. Page Setup
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Paper</label>
                <select
                  value={paper}
                  onChange={(e) => setPaper(e.target.value as DocPaper)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  {Object.entries(DOC_PAPERS).map(([id, spec]) => (
                    <option key={id} value={id}>
                      {spec.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Orientation</label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Color Mode</label>
                <select
                  value={colorMode}
                  onChange={(e) => setColorMode(e.target.value as DocColorMode)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  <option value="color">Full Color</option>
                  <option value="grayscale">Grayscale</option>
                  <option value="bw">Crisp B&W</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Copies</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Page Margin</span>
                <span className="font-mono tabular-nums text-slate-500">{marginMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={1}
                value={marginMm}
                onChange={(e) => setMarginMm(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>

            {mode === 'file' && docKind === 'image' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Image Scaling</label>
                <select
                  value={fitMode}
                  onChange={(e) => setFitMode(e.target.value as 'contain' | 'cover')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  <option value="contain">Fit Entire Page</option>
                  <option value="cover">Fill Page (Edge-to-Edge)</option>
                </select>
              </div>
            )}

            {(mode === 'text' || docKind === 'image') && (
              <button
                type="button"
                onClick={handleSaveTextOrImagePng}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                Save Page as PNG
              </button>
            )}
          </section>
        </aside>

        {/* Preview Stage */}
        <main className="flex flex-col min-h-0 bg-slate-200/75 overflow-auto p-6 items-center justify-center">
          {mode === 'file' && docKind === 'none' ? (
            <div className="max-w-md rounded-xl border border-slate-300 bg-white p-8 text-center shadow-xs">
              <FileText className="mx-auto h-10 w-10 text-slate-400" />
              <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
                Ready for Document Printing
              </h3>
              <p className="mt-1.5 text-xs text-slate-600">
                Open a PDF, scanned document image, or switch to Text Note to type and print directly.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Choose File
              </button>
            </div>
          ) : mode === 'file' && docKind === 'pdf' && docUrl ? (
            <div className="h-[78vh] w-full max-w-4xl overflow-hidden rounded-lg border border-slate-300 bg-white shadow-lg">
              <iframe
                ref={pdfFrameRef}
                src={docUrl}
                title="PDF Document Preview"
                className="h-full w-full"
              />
            </div>
          ) : (
            <div
              className="bg-white shadow-[0_12px_36px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80 overflow-hidden"
              style={{
                width: `${Math.round(540 * (sheetW / sheetH))}px`,
                height: '540px',
                padding: `${Math.round((marginMm / 25.4) * (540 / sheetH))}px`,
              }}
            >
              {mode === 'text' ? (
                <div
                  className="h-full w-full whitespace-pre-wrap break-words text-slate-900 overflow-hidden"
                  style={{
                    fontSize: `${Math.round(fontSizePt * (540 / (sheetH * 72)))}px`,
                    lineHeight: 1.45,
                  }}
                >
                  {plainText}
                </div>
              ) : (
                docUrl && (
                  <img
                    src={docUrl}
                    alt={docName}
                    referrerPolicy="no-referrer"
                    className={`h-full w-full ${fitMode === 'contain' ? 'object-contain' : 'object-cover'}`}
                    style={{ filter: filterCss }}
                  />
                )
              )}
            </div>
          )}
        </main>
      </div>

      {/* Physical Print Output for Images & Text Notes */}
      {(mode === 'text' || (mode === 'file' && docKind === 'image' && docUrl)) && (
        <div className="hidden print-only-sheet">
          {Array.from({ length: copies }).map((_, idx) => (
            <div
              key={idx}
              style={{
                width: `${sheetW}in`,
                height: `${sheetH}in`,
                padding: `${marginMm}mm`,
                boxSizing: 'border-box',
                pageBreakAfter: idx < copies - 1 ? 'always' : 'auto',
                background: '#ffffff',
              }}
            >
              {mode === 'text' ? (
                <div
                  style={{
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    fontSize: `${fontSizePt}pt`,
                    lineHeight: 1.45,
                    color: '#0f172a',
                  }}
                >
                  {plainText}
                </div>
              ) : (
                docUrl && (
                  <img
                    src={docUrl}
                    alt={docName}
                    referrerPolicy="no-referrer"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: fitMode,
                      filter: filterCss,
                      display: 'block',
                    }}
                  />
                )
              )}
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
    </ModuleShell>
  );
};
