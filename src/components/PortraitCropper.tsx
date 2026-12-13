import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, RotateCcw } from 'lucide-react';
import { PhotoAdjustments } from '../types/rushId';
import { renderProcessedPortrait } from '../utils/rushIdEngine';

interface PortraitCropperProps {
  image: HTMLImageElement | null;
  adjustments: PhotoAdjustments;
  aspectRatio: number; // width / height
  onChange: (next: Partial<PhotoAdjustments>) => void;
  onResetCrop: () => void;
}

export const PortraitCropper: React.FC<PortraitCropperProps> = ({
  image,
  adjustments,
  aspectRatio,
  onChange,
  onResetCrop,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showGuides, setShowGuides] = useState(true);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const previewW = 280;
    const previewH = Math.round(previewW / aspectRatio);
    canvas.width = previewW;
    canvas.height = previewH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!image) {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(0, 0, previewW, previewH);
      return;
    }

    const rendered = renderProcessedPortrait(image, previewW, previewH, adjustments);
    ctx.clearRect(0, 0, previewW, previewH);
    ctx.drawImage(rendered, 0, 0);
  }, [image, adjustments, aspectRatio]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!image) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: adjustments.panX,
      origPanY: adjustments.panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - dragStateRef.current.startX) / (rect.width * 0.45);
    const dy = (e.clientY - dragStateRef.current.startY) / (rect.height * 0.45);

    onChange({
      panX: Math.max(-1, Math.min(1, dragStateRef.current.origPanX + dx)),
      panY: Math.max(-1, Math.min(1, dragStateRef.current.origPanY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current.dragging = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!image) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.06 : -0.06;
    const nextZoom = Math.max(1, Math.min(2.5, Number((adjustments.zoom + delta).toFixed(2))));
    onChange({ zoom: nextZoom });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-600">
          Drag photo to center · Scroll to zoom
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGuides((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {showGuides ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showGuides ? 'Hide Guide' : 'Show Guide'}
          </button>
          <button
            type="button"
            onClick={onResetCrop}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      <div className="relative mx-auto flex w-full max-w-[260px] items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-slate-100">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`block w-full h-auto touch-none ${image ? 'cursor-grab active:cursor-grabbing' : ''}`}
        />

        {showGuides && image && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {/* Center vertical axis */}
            <line x1="50" y1="6" x2="50" y2="94" stroke="rgba(37,99,235,0.45)" strokeWidth="0.6" strokeDasharray="2 2" />
            {/* Crown / top of head target band */}
            <line x1="22" y1="12" x2="78" y2="12" stroke="rgba(37,99,235,0.65)" strokeWidth="0.7" />
            {/* Eye level band */}
            <line x1="22" y1="42" x2="78" y2="42" stroke="rgba(37,99,235,0.65)" strokeWidth="0.7" />
            {/* Chin level band */}
            <line x1="30" y1="70" x2="70" y2="70" stroke="rgba(37,99,235,0.5)" strokeWidth="0.6" strokeDasharray="2 2" />
            {/* Head oval */}
            <ellipse
              cx="50"
              cy="42"
              rx="22"
              ry="27"
              fill="none"
              stroke="rgba(37,99,235,0.55)"
              strokeWidth="0.7"
              strokeDasharray="3 2"
            />
          </svg>
        )}

        {!image && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center">
            <span className="text-xs font-medium text-slate-500">
              Upload a photo or load sample portrait to preview crop
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
