import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Crop, Maximize2, RotateCcw, RotateCw, X } from 'lucide-react';
import {
  FULL_POLAROID_CROP,
  PolaroidCropRect,
  UploadedPolaroidPhoto,
} from '../utils/polaroidSpecs';
import { renderCroppedCardDataUrl } from './B2BCropModal';

const MIN_CROP_SIZE = 0.08;

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';

interface PolaroidCropModalProps {
  open: boolean;
  photo: UploadedPolaroidPhoto | null;
  targetAspect: number;
  targetLabel: string;
  ratioLabel?: string;
  onClose: () => void;
  onApply: (result: {
    photoId: string;
    croppedDataUrl: string;
    originalDataUrl: string;
    rotation: number;
    cropRect: PolaroidCropRect;
  }) => void;
}

export const PolaroidCropModal: React.FC<PolaroidCropModalProps> = ({
  open,
  photo,
  targetAspect,
  targetLabel,
  ratioLabel = 'Polaroid Ratio',
  onClose,
  onApply,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [rotation, setRotation] = useState<number>(0);
  const [cropRect, setCropRect] = useState<PolaroidCropRect>(FULL_POLAROID_CROP);
  const [lockRatio, setLockRatio] = useState<boolean>(false);
  const [applying, setApplying] = useState<boolean>(false);

  const dragRef = useRef<{
    active: boolean;
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    startRect: PolaroidCropRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  const sourceDataUrl = photo ? photo.originalDataUrl || photo.dataUrl : null;

  useEffect(() => {
    if (!open || !photo || !sourceDataUrl) {
      setLoadedImg(null);
      return;
    }
    setRotation(photo.rotation ?? 0);
    setCropRect(photo.cropRect ?? FULL_POLAROID_CROP);
    setLockRatio(false);
    setApplying(false);

    const img = new Image();
    img.onload = () => setLoadedImg(img);
    img.src = sourceDataUrl;
  }, [open, photo, sourceDataUrl]);

  const getRotatedDims = useCallback(() => {
    if (!loadedImg) return { w: 400, h: 400 };
    const rot = ((rotation % 360) + 360) % 360;
    const isQuarter = rot === 90 || rot === 270;
    return {
      w: isQuarter ? loadedImg.naturalHeight : loadedImg.naturalWidth,
      h: isQuarter ? loadedImg.naturalWidth : loadedImg.naturalHeight,
    };
  }, [loadedImg, rotation]);

  const { w: rotW, h: rotH } = getRotatedDims();
  const imgAspect = rotW / Math.max(1, rotH);

  const maxBoxW = 540;
  const maxBoxH = 380;
  let displayW = maxBoxW;
  let displayH = Math.round(displayW / imgAspect);
  if (displayH > maxBoxH) {
    displayH = maxBoxH;
    displayW = Math.round(displayH * imgAspect);
  }

  const fitTargetRect = (base: PolaroidCropRect): PolaroidCropRect => {
    const targetNormRatio = targetAspect / imgAspect;
    let w = base.w;
    let h = w / targetNormRatio;
    if (h > 1) {
      h = 1;
      w = h * targetNormRatio;
    }
    if (w > 1) {
      w = 1;
      h = w / targetNormRatio;
    }
    const cx = base.x + base.w / 2;
    const cy = base.y + base.h / 2;
    const x = Math.max(0, Math.min(1 - w, cx - w / 2));
    const y = Math.max(0, Math.min(1 - h, cy - h / 2));
    return { x, y, w, h };
  };

  const handleToggleRatio = (enable: boolean) => {
    setLockRatio(enable);
    if (enable) {
      setCropRect((prev) => fitTargetRect(prev));
    }
  };

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect: { ...cropRect },
      stageW: rect.width,
      stageH: rect.height,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !d.active) return;

    const dx = (e.clientX - d.startClientX) / d.stageW;
    const dy = (e.clientY - d.startClientY) / d.stageH;
    const s = d.startRect;

    if (d.handle === 'move') {
      const nx = Math.max(0, Math.min(1 - s.w, s.x + dx));
      const ny = Math.max(0, Math.min(1 - s.h, s.y + dy));
      setCropRect({ ...s, x: nx, y: ny });
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.w;
    let bottom = s.y + s.h;

    if (d.handle.includes('w')) {
      left = Math.max(0, Math.min(right - MIN_CROP_SIZE, s.x + dx));
    }
    if (d.handle.includes('e')) {
      right = Math.min(1, Math.max(left + MIN_CROP_SIZE, s.x + s.w + dx));
    }
    if (d.handle.includes('n')) {
      top = Math.max(0, Math.min(bottom - MIN_CROP_SIZE, s.y + dy));
    }
    if (d.handle.includes('s')) {
      bottom = Math.min(1, Math.max(top + MIN_CROP_SIZE, s.y + s.h + dy));
    }

    let nw = right - left;
    let nh = bottom - top;

    if (lockRatio) {
      const targetNormRatio = targetAspect / imgAspect;
      if (d.handle === 'n' || d.handle === 's') {
        nw = nh * targetNormRatio;
        if (left + nw > 1) {
          nw = 1 - left;
          nh = nw / targetNormRatio;
        }
        if (d.handle === 'n') top = bottom - nh;
      } else {
        nh = nw / targetNormRatio;
        if (d.handle.includes('n')) {
          if (bottom - nh < 0) {
            nh = bottom;
            nw = nh * targetNormRatio;
            if (d.handle.includes('w')) left = right - nw;
          }
          top = bottom - nh;
        } else {
          if (top + nh > 1) {
            nh = 1 - top;
            nw = nh * targetNormRatio;
            if (d.handle.includes('w')) left = right - nw;
          }
        }
      }
    }

    setCropRect({
      x: Math.max(0, Math.min(1 - MIN_CROP_SIZE, left)),
      y: Math.max(0, Math.min(1 - MIN_CROP_SIZE, top)),
      w: Math.max(MIN_CROP_SIZE, Math.min(1 - left, nw)),
      h: Math.max(MIN_CROP_SIZE, Math.min(1 - top, nh)),
    });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  if (!open || !photo || !sourceDataUrl) return null;

  const handleApply = async () => {
    setApplying(true);
    const croppedDataUrl = await renderCroppedCardDataUrl(sourceDataUrl, rotation, cropRect);
    setApplying(false);
    onApply({
      photoId: photo.id,
      croppedDataUrl,
      originalDataUrl: sourceDataUrl,
      rotation,
      cropRect,
    });
  };

  const rot = ((rotation % 360) + 360) % 360;

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="polaroid-crop-title"
    >
      <div className="flex w-full max-w-2xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0 pr-3">
            <div className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
            </div>
            <div className="min-w-0">
              <h2
                id="polaroid-crop-title"
                className="truncate font-display text-base font-bold text-slate-900"
              >
                Manual Crop · {photo.name}
              </h2>
              <p className="text-xs text-slate-500">
                Drag corners or edges to frame your photo cleanly ({targetLabel})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
            aria-label="Close manual crop"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <div className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => handleToggleRatio(false)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                !lockRatio
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Crop className="h-3.5 w-3.5" />
              Free Crop
            </button>
            <button
              type="button"
              onClick={() => handleToggleRatio(true)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                lockRatio
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              {ratioLabel}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRotation((r) => (r + 90) % 360);
                setCropRect(FULL_POLAROID_CROP);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Rotate 90°
            </button>
            <button
              type="button"
              onClick={() => {
                setLockRatio(false);
                setRotation(0);
                setCropRect(FULL_POLAROID_CROP);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Interactive Crop Stage */}
        <div className="flex-1 overflow-auto bg-slate-900/90 p-6 flex items-center justify-center select-none">
          <div
            ref={stageRef}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="relative overflow-hidden bg-slate-950 shadow-xl ring-1 ring-white/15 touch-none"
            style={{
              width: `${displayW}px`,
              height: `${displayH}px`,
            }}
          >
            {loadedImg && (
              <img
                src={sourceDataUrl}
                alt={photo.name}
                referrerPolicy="no-referrer"
                draggable={false}
                className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                style={{
                  width: `${rot === 90 || rot === 270 ? displayH : displayW}px`,
                  height: `${rot === 90 || rot === 270 ? displayW : displayH}px`,
                  transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                  objectFit: 'fill',
                }}
              />
            )}

            {/* Outside Scrim */}
            <div
              className="pointer-events-none absolute border border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.58)]"
              style={{
                left: `${cropRect.x * 100}%`,
                top: `${cropRect.y * 100}%`,
                width: `${cropRect.w * 100}%`,
                height: `${cropRect.h * 100}%`,
              }}
            />

            {/* Draggable Crop Box + 8 Handles */}
            <div
              onPointerDown={(e) => startDrag('move', e)}
              className="absolute cursor-move border-2 border-blue-500"
              style={{
                left: `${cropRect.x * 100}%`,
                top: `${cropRect.y * 100}%`,
                width: `${cropRect.w * 100}%`,
                height: `${cropRect.h * 100}%`,
              }}
            >
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                <div className="border-r border-b border-white/30" />
                <div className="border-r border-b border-white/30" />
                <div className="border-b border-white/30" />
                <div className="border-r border-b border-white/30" />
                <div className="border-r border-b border-white/30" />
                <div className="border-b border-white/30" />
                <div className="border-r border-white/30" />
                <div className="border-r border-white/30" />
                <div />
              </div>

              <button
                type="button"
                aria-label="Resize top left"
                onPointerDown={(e) => startDrag('nw', e)}
                className="absolute -left-2 -top-2 h-4 w-4 cursor-nwse-resize rounded-xs border border-blue-600 bg-white shadow"
              />
              <button
                type="button"
                aria-label="Resize top right"
                onPointerDown={(e) => startDrag('ne', e)}
                className="absolute -right-2 -top-2 h-4 w-4 cursor-nesw-resize rounded-xs border border-blue-600 bg-white shadow"
              />
              <button
                type="button"
                aria-label="Resize bottom left"
                onPointerDown={(e) => startDrag('sw', e)}
                className="absolute -bottom-2 -left-2 h-4 w-4 cursor-nesw-resize rounded-xs border border-blue-600 bg-white shadow"
              />
              <button
                type="button"
                aria-label="Resize bottom right"
                onPointerDown={(e) => startDrag('se', e)}
                className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-xs border border-blue-600 bg-white shadow"
              />

              <button
                type="button"
                aria-label="Resize top edge"
                onPointerDown={(e) => startDrag('n', e)}
                className="absolute -top-1.5 left-1/2 h-3 w-8 -translate-x-1/2 cursor-ns-resize rounded-xs border border-blue-600 bg-white shadow"
              />
              <button
                type="button"
                aria-label="Resize bottom edge"
                onPointerDown={(e) => startDrag('s', e)}
                className="absolute -bottom-1.5 left-1/2 h-3 w-8 -translate-x-1/2 cursor-ns-resize rounded-xs border border-blue-600 bg-white shadow"
              />
              <button
                type="button"
                aria-label="Resize left edge"
                onPointerDown={(e) => startDrag('w', e)}
                className="absolute -left-1.5 top-1/2 h-8 w-3 -translate-y-1/2 cursor-ew-resize rounded-xs border border-blue-600 bg-white shadow"
              />
              <button
                type="button"
                aria-label="Resize right edge"
                onPointerDown={(e) => startDrag('e', e)}
                className="absolute -right-1.5 top-1/2 h-8 w-3 -translate-y-1/2 cursor-ew-resize rounded-xs border border-blue-600 bg-white shadow"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <span className="font-mono text-xs tabular-nums text-slate-600">
            Crop: {Math.round(cropRect.w * rotW)} × {Math.round(cropRect.h * rotH)} px · Rotation {rot}°
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={applying}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              {applying ? 'Applying...' : 'Apply Crop'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
