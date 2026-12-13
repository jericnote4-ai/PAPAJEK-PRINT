import React, { useEffect, useRef } from 'react';
import { PackedSheetResult, PhotoAdjustments, SheetSettings } from '../types/rushId';
import { renderPrintSheetToCanvas } from '../utils/rushIdEngine';

interface PrintSheetPreviewProps {
  image: HTMLImageElement | null;
  packed: PackedSheetResult;
  adjustments: PhotoAdjustments;
  settings: SheetSettings;
  previewZoom: number; // 0.6 to 1.4
  printDataUrl: string | null;
}

export const PrintSheetPreview: React.FC<PrintSheetPreviewProps> = ({
  image,
  packed,
  adjustments,
  settings,
  previewZoom,
  printDataUrl,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Render screen preview at 130 DPI for instantaneous interactive response
    const rendered = renderPrintSheetToCanvas(image, packed, adjustments, settings, 130);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(rendered, 0, 0);
    }
  }, [image, packed, adjustments, settings]);

  // Base visual width scaled cleanly for desktop viewport while preserving exact paper aspect ratio
  const aspect = packed.sheetWidthIn / packed.sheetHeightIn;
  const baseMaxHeightPx = 560 * previewZoom;
  const displayHeightPx = baseMaxHeightPx;
  const displayWidthPx = displayHeightPx * aspect;

  return (
    <>
      {/* Dynamic @page rule so browser print dialog automatically matches paper dimensions */}
      <style>{`
        @media print {
          @page {
            size: ${packed.sheetWidthIn.toFixed(2)}in ${packed.sheetHeightIn.toFixed(2)}in;
            margin: 0;
          }
        }
      `}</style>

      {/* Screen Preview */}
      <div className="no-print flex items-center justify-center overflow-auto p-6">
        <div
          className="paper-sheet relative bg-white shadow-[0_12px_36px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/80 transition-transform duration-150"
          style={{
            width: `${Math.round(displayWidthPx)}px`,
            height: `${Math.round(displayHeightPx)}px`,
            flexShrink: 0,
          }}
        >
          <canvas
            ref={canvasRef}
            className="block h-full w-full"
            aria-label="Live print sheet preview"
          />
        </div>
      </div>

      {/* Physical 1:1 Print Target (Hidden on screen, active only during window.print()) */}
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
    </>
  );
};
