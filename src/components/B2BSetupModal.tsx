import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Crop, RotateCw, Trash2, Upload, X } from 'lucide-react';
import {
  B2BCropModal,
  B2BCropRect,
  FULL_CROP_RECT,
  renderCroppedCardDataUrl,
} from './B2BCropModal';
import { WebcamModal } from './WebcamModal';

export type B2BColorMode = 'color' | 'bw';
export type B2BPaperId = 'a4' | 'letter' | 'legal' | '4r';

export interface B2BCardImage {
  dataUrl: string;
  originalDataUrl: string;
  name: string;
  rotation: number; // 0, 90, 180, 270
  cropRect: B2BCropRect;
}

export interface B2BInitialSetup {
  front: B2BCardImage | null;
  back: B2BCardImage | null;
  colorMode: B2BColorMode;
  paperId: B2BPaperId;
}

interface B2BSetupModalProps {
  open: boolean;
  initialSetup?: B2BInitialSetup | null;
  defaultPaperId?: B2BPaperId;
  defaultColorMode?: B2BColorMode;
  onClose: () => void;
  onConfirm: (setup: B2BInitialSetup) => void;
}

export const B2BSetupModal: React.FC<B2BSetupModalProps> = ({
  open,
  initialSetup,
  defaultPaperId = 'a4',
  defaultColorMode = 'bw',
  onClose,
  onConfirm,
}) => {
  const frontInputRef = useRef<HTMLInputElement | null>(null);
  const backInputRef = useRef<HTMLInputElement | null>(null);

  const [front, setFront] = useState<B2BCardImage | null>(null);
  const [back, setBack] = useState<B2BCardImage | null>(null);
  const [colorMode, setColorMode] = useState<B2BColorMode>(defaultColorMode);
  const [paperId, setPaperId] = useState<B2BPaperId>(defaultPaperId);
  const [camTarget, setCamTarget] = useState<'front' | 'back' | null>(null);
  const [cropTarget, setCropTarget] = useState<'front' | 'back' | null>(null);
  const [dragSide, setDragSide] = useState<'front' | 'back' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFront(initialSetup?.front ?? null);
    setBack(initialSetup?.back ?? null);
    setColorMode(initialSetup?.colorMode ?? defaultColorMode);
    setPaperId(initialSetup?.paperId ?? defaultPaperId);
    setError(null);
  }, [open, initialSetup, defaultPaperId, defaultColorMode]);

  if (!open) return null;

  const handleFile = (side: 'front' | 'back', file: File) => {
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError(`"${file.name}" is not an image. Please upload a JPG, PNG, or WebP ID photo.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const card: B2BCardImage = {
        dataUrl: reader.result,
        originalDataUrl: reader.result,
        name: file.name,
        rotation: 0,
        cropRect: FULL_CROP_RECT,
      };
      if (side === 'front') setFront(card);
      else setBack(card);
    };
    reader.readAsDataURL(file);
  };

  const handleRotateSide = async (side: 'front' | 'back') => {
    const current = side === 'front' ? front : back;
    if (!current) return;
    const nextRot = (current.rotation + 90) % 360;
    const nextUrl = await renderCroppedCardDataUrl(
      current.originalDataUrl,
      nextRot,
      FULL_CROP_RECT
    );
    const updated: B2BCardImage = {
      ...current,
      rotation: nextRot,
      cropRect: FULL_CROP_RECT,
      dataUrl: nextUrl,
    };
    if (side === 'front') setFront(updated);
    else setBack(updated);
  };

  const handleConfirm = () => {
    if (!front && !back) return;
    onConfirm({
      front,
      back,
      colorMode,
      paperId,
    });
  };

  const renderSlot = (
    side: 'front' | 'back',
    title: string,
    card: B2BCardImage | null,
    inputRef: React.RefObject<HTMLInputElement | null>
  ) => {
    const isDragging = dragSide === side;
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragSide(side);
        }}
        onDragLeave={() => setDragSide(null)}
        onDrop={(e) => {
          e.preventDefault();
          setDragSide(null);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(side, f);
        }}
        className={`flex flex-col justify-between rounded-lg border p-3.5 transition-colors ${
          isDragging
            ? 'border-blue-600 bg-blue-50'
            : 'border-slate-200 bg-slate-50/70'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-bold text-slate-900">{title}</span>
          {card ? (
            <span className="max-w-[140px] truncate font-mono text-[11px] text-slate-500">
              {card.name}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">Empty</span>
          )}
        </div>

        {card ? (
          <button
            type="button"
            onClick={() => setCropTarget(side)}
            className="group relative flex h-36 w-full items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white p-1.5 hover:border-blue-500 transition-colors"
            title={`Click to manually crop ${title}`}
          >
            <img
              src={card.dataUrl}
              alt={title}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain"
              style={{
                filter:
                  colorMode === 'bw'
                    ? 'grayscale(100%) contrast(135%) brightness(104%)'
                    : 'none',
              }}
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex h-36 flex-col items-center justify-center rounded-md border-2 border-dashed border-slate-300 bg-white px-3 text-center hover:border-blue-600 hover:bg-blue-50/40 transition-colors"
          >
            <Upload className="h-6 w-6 text-blue-600" />
            <span className="mt-2 text-xs font-semibold text-slate-800">
              Upload {title}
            </span>
            <span className="mt-0.5 text-[11px] text-slate-500">
              Click or drop JPG / PNG
            </span>
          </button>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            {card ? 'Replace' : 'Upload'}
          </button>
          <button
            type="button"
            disabled={!card}
            onClick={() => setCropTarget(side)}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap"
            title={`Manual crop ${title}`}
          >
            <Crop className="h-3.5 w-3.5" />
            Crop
          </button>
          <button
            type="button"
            onClick={() => setCamTarget(side)}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
            title={`Capture ${title} with webcam`}
            aria-label={`Capture ${title} with webcam`}
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!card}
            onClick={() => handleRotateSide(side)}
            className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
            title="Rotate 90°"
            aria-label={`Rotate ${title} 90 degrees`}
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          {card && (
            <button
              type="button"
              onClick={() => (side === 'front' ? setFront(null) : setBack(null))}
              className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
              title={`Remove ${title}`}
              aria-label={`Remove ${title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  const activeCropCard =
    cropTarget === 'front' ? front : cropTarget === 'back' ? back : null;

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="b2b-setup-title"
    >
      <div className="flex w-full max-w-2xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
            </div>
            <div className="min-w-0">
              <h2 id="b2b-setup-title" className="font-display text-base font-bold text-slate-900">
                B2B ID Photocopy Setup
              </h2>
              <p className="text-xs text-slate-500">
                Upload Front &amp; Back ID photos, manually crop edges, and choose Colored or B/W
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close B2B ID Photocopy setup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <input
            ref={frontInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile('front', f);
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
              if (f) handleFile('back', f);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* 1. Upload Front and Back */}
          <section className="space-y-2.5">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Upload &amp; Manual Crop (Front &amp; Back ID)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {renderSlot('front', 'Front ID', front, frontInputRef)}
              {renderSlot('back', 'Back ID', back, backInputRef)}
            </div>
            {error && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}
          </section>

          {/* 2. Choose Colored or B/W + Paper Size */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                2. Color Mode
              </span>
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-300 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setColorMode('color')}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    colorMode === 'color'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  Colored
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode('bw')}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    colorMode === 'bw'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  B/W
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="b2b-paper-select"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                3. Paper Size
              </label>
              <select
                id="b2b-paper-select"
                value={paperId}
                onChange={(e) => setPaperId(e.target.value as B2BPaperId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">Letter (8.5 × 11 in)</option>
                <option value="legal">Legal (8.5 × 14 in)</option>
                <option value="4r">4R (4 × 6 in)</option>
              </select>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {front && back
              ? 'Front + Back ready'
              : front
                ? 'Front only ready'
                : back
                  ? 'Back only ready'
                  : 'Upload at least 1 side'}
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
              onClick={handleConfirm}
              disabled={!front && !back}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              Confirm
            </button>
          </div>
        </div>
      </div>

      <WebcamModal
        open={camTarget !== null}
        onClose={() => setCamTarget(null)}
        onCapture={(dataUrl) => {
          if (!camTarget) return;
          const captured: B2BCardImage = {
            dataUrl,
            originalDataUrl: dataUrl,
            name: `Camera ${camTarget === 'front' ? 'Front' : 'Back'}`,
            rotation: 0,
            cropRect: FULL_CROP_RECT,
          };
          if (camTarget === 'front') setFront(captured);
          else setBack(captured);
        }}
      />

      <B2BCropModal
        open={cropTarget !== null && activeCropCard !== null}
        title={cropTarget === 'front' ? 'Front ID' : 'Back ID'}
        originalDataUrl={activeCropCard?.originalDataUrl ?? null}
        initialRotation={activeCropCard?.rotation ?? 0}
        initialCropRect={activeCropCard?.cropRect ?? FULL_CROP_RECT}
        onClose={() => setCropTarget(null)}
        onApply={({ croppedDataUrl, rotation, cropRect }) => {
          if (cropTarget === 'front' && front) {
            setFront({ ...front, dataUrl: croppedDataUrl, rotation, cropRect });
          } else if (cropTarget === 'back' && back) {
            setBack({ ...back, dataUrl: croppedDataUrl, rotation, cropRect });
          }
          setCropTarget(null);
        }}
      />
    </div>
  );
};
