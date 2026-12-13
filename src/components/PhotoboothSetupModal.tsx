import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, Check, Crop, Eye, EyeOff, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  PHOTOBOOTH_LAYOUTS,
  PHOTOBOOTH_REFERENCE_IMAGE_URL,
  PhotoboothLayoutId,
  PhotoboothLayoutSpec,
  computePhotoboothBoxes,
} from '../utils/photoboothLayouts';
import {
  DEFAULT_SHADOW_CONFIG,
  PolaroidShadowConfig,
  PolaroidShadowStyle,
} from '../utils/polaroidPatterns';
import {
  FULL_POLAROID_CROP,
  PolaroidPaperId,
  UploadedPolaroidPhoto,
} from '../utils/polaroidSpecs';
import { PolaroidCropModal } from './PolaroidCropModal';
import { WebcamModal } from './WebcamModal';

export type PhotoboothThemeId = 'white' | 'black' | 'cream' | 'blush';

export interface PhotoboothInitialSetup {
  photos: UploadedPolaroidPhoto[];
  layoutId: PhotoboothLayoutId;
  paperId: PolaroidPaperId;
  themeId: PhotoboothThemeId;
  footerText: string;
  secondaryText: string;
  shadowConfig?: PolaroidShadowConfig;
}

interface PhotoboothSetupModalProps {
  open: boolean;
  initialSetup?: PhotoboothInitialSetup | null;
  defaultPaperId?: PolaroidPaperId;
  onBackToChooser: () => void;
  onClose: () => void;
  onConfirm: (setup: PhotoboothInitialSetup) => void;
}

const LayoutThumb: React.FC<{ spec: PhotoboothLayoutSpec; selected: boolean }> = ({
  spec,
  selected,
}) => {
  const maxDim = 44;
  const scale = maxDim / Math.max(spec.wIn, spec.hIn);
  const vw = Math.round(spec.wIn * scale);
  const vh = Math.round(spec.hIn * scale);
  const pad = Math.max(2, Math.round(0.14 * scale));
  const gap = Math.max(1.5, 0.08 * scale);
  const boxes = computePhotoboothBoxes(spec.id, 0, 0, vw, vh, pad, gap);

  return (
    <svg
      width={vw}
      height={vh}
      viewBox={`0 0 ${vw} ${vh}`}
      className={`shrink-0 rounded-[2px] border shadow-xs ${
        selected ? 'border-blue-600 bg-white' : 'border-slate-300 bg-white'
      }`}
      aria-hidden="true"
    >
      {boxes.photos.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          fill={selected ? '#2563EB' : '#1E293B'}
          rx={0.5}
        />
      ))}
      {boxes.texts.map((t, i) => (
        <line
          key={`t-${i}`}
          x1={t.x + t.w * 0.15}
          x2={t.x + t.w * 0.85}
          y1={t.y + t.h / 2}
          y2={t.y + t.h / 2}
          stroke={selected ? '#93C5FD' : '#CBD5E1'}
          strokeWidth={1.5}
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
};

export const PhotoboothSetupModal: React.FC<PhotoboothSetupModalProps> = ({
  open,
  initialSetup,
  defaultPaperId = '4r',
  onBackToChooser,
  onClose,
  onConfirm,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [photos, setPhotos] = useState<UploadedPolaroidPhoto[]>([]);
  const [cropPhotoId, setCropPhotoId] = useState<string | null>(null);
  const [layoutId, setLayoutId] = useState<PhotoboothLayoutId>('layout-a');
  const [paperId, setPaperId] = useState<PolaroidPaperId>(defaultPaperId);
  const [themeId, setThemeId] = useState<PhotoboothThemeId>('white');
  const [footerText, setFooterText] = useState<string>('');
  const [secondaryText, setSecondaryText] = useState<string>('');
  const [shadowConfig, setShadowConfig] = useState<PolaroidShadowConfig>(DEFAULT_SHADOW_CONFIG);
  const [showRefChart, setShowRefChart] = useState<boolean>(false);
  const [webcamOpen, setWebcamOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPhotos(initialSetup?.photos ?? []);
    setCropPhotoId(null);
    setLayoutId(initialSetup?.layoutId ?? 'layout-a');
    setPaperId(initialSetup?.paperId ?? defaultPaperId);
    setThemeId(initialSetup?.themeId ?? 'white');
    setFooterText(initialSetup?.footerText ?? '');
    setSecondaryText(initialSetup?.secondaryText ?? '');
    setShadowConfig(initialSetup?.shadowConfig ?? DEFAULT_SHADOW_CONFIG);
    setError(null);
  }, [open, initialSetup, defaultPaperId]);

  const activeLayout = useMemo(
    () => PHOTOBOOTH_LAYOUTS.find((l) => l.id === layoutId) ?? PHOTOBOOTH_LAYOUTS[0],
    [layoutId]
  );

  const defaultSlotAspect = useMemo(() => {
    const boxes = computePhotoboothBoxes(
      activeLayout.id,
      0,
      0,
      activeLayout.wIn,
      activeLayout.hIn,
      0.14,
      0.1
    );
    const first = boxes.photos[0];
    return first ? first.w / Math.max(0.05, first.h) : 4 / 3;
  }, [activeLayout]);

  const cropTargetPhoto = useMemo(
    () => photos.find((p) => p.id === cropPhotoId) ?? null,
    [photos, cropPhotoId]
  );

  if (!open) return null;

  const processFiles = (fileList: FileList | File[]) => {
    setError(null);
    Array.from(fileList).forEach((file) => {
      if (!file.type.startsWith('image/')) {
        setError(`"${file.name}" is not an image. Please upload JPG, PNG, or WebP photos.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        if (typeof dataUrl !== 'string') return;
        setPhotos((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            dataUrl,
            originalDataUrl: dataUrl,
            rotation: 0,
            cropRect: FULL_POLAROID_CROP,
            fitMode: 'fill',
            panX: 0,
            panY: 0,
            zoom: 1,
            caption: '',
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleConfirm = () => {
    if (photos.length === 0) return;
    onConfirm({
      photos,
      layoutId,
      paperId,
      themeId,
      footerText,
      secondaryText,
      shadowConfig,
    });
  };

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photobooth-setup-title"
    >
      <div className="flex w-full max-w-3xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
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
                id="photobooth-setup-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Photobooth Print Setup
              </h2>
              <p className="text-xs text-slate-500">
                Upload multiple booth photos and pick from Layouts A–O (6×2 &amp; 6×4 Strips)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close Photobooth setup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => {
              if (e.target.files?.length) processFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* 1. Upload Multiple Photos */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Upload Booth Photos
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {photos.length} photo{photos.length === 1 ? '' : 's'}
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) processFiles(e.dataTransfer.files);
              }}
              className={`rounded-lg border-2 border-dashed p-4 text-center transition-colors ${
                isDragging ? 'border-blue-600 bg-blue-50' : 'border-slate-300 bg-slate-50/70'
              }`}
            >
              <Upload className="mx-auto h-6 w-6 text-blue-600" />
              <p className="mt-1.5 text-xs font-medium text-slate-700">
                Drag and drop multiple photos or snap shots using webcam
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Multiple Photos
                </button>
                <button
                  type="button"
                  onClick={() => setWebcamOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Snap Webcam
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            {photos.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-40 overflow-y-auto p-0.5">
                {photos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <img
                      src={photo.dataUrl}
                      alt={photo.name}
                      referrerPolicy="no-referrer"
                      onClick={() => setCropPhotoId(photo.id)}
                      className="h-16 w-full cursor-pointer object-cover"
                      title="Click to crop manually"
                    />
                    <div className="flex items-center justify-between gap-1 px-2 py-0.5 bg-white border-t border-slate-200">
                      <span className="font-mono text-[10px] text-slate-500">#{idx + 1}</span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setCropPhotoId(photo.id)}
                          className="rounded p-0.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                          aria-label={`Crop ${photo.name}`}
                          title="Manual crop"
                        >
                          <Crop className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => prev.filter((item) => item.id !== photo.id))
                          }
                          className="rounded p-0.5 text-slate-400 hover:text-red-600"
                          aria-label={`Remove ${photo.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Photobooth Strip Layouts A–O */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                2. Select Strip Layout (A – O)
              </span>
              <button
                type="button"
                onClick={() => setShowRefChart((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                {showRefChart ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Hide Layout Guide
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    View Strip Reference
                  </>
                )}
              </button>
            </div>

            {showRefChart && (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 p-2">
                <img
                  src={PHOTOBOOTH_REFERENCE_IMAGE_URL}
                  alt="Photobooth Strip Layouts A through O reference chart"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto rounded object-contain"
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {PHOTOBOOTH_LAYOUTS.map((spec) => {
                const selected = layoutId === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setLayoutId(spec.id)}
                    className={`flex flex-col items-center justify-between gap-2 rounded-lg border p-2.5 text-center transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex h-12 items-center justify-center">
                      <LayoutThumb spec={spec} selected={selected} />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900">{spec.code}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {spec.sizeLabel} · {spec.shotsPerStrip}p
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Strip Color, Paper & Text Labels */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="pb-theme-select"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                Strip Color
              </label>
              <select
                id="pb-theme-select"
                value={themeId}
                onChange={(e) => setThemeId(e.target.value as PhotoboothThemeId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
              >
                <option value="white">Classic White</option>
                <option value="black">Matte Black</option>
                <option value="cream">Warm Cream</option>
                <option value="blush">Soft Blush</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pb-paper-select"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                Paper Size
              </label>
              <select
                id="pb-paper-select"
                value={paperId}
                onChange={(e) => setPaperId(e.target.value as PolaroidPaperId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
              >
                <option value="4r">4R (4 × 6 in)</option>
                <option value="5r">5R (5 × 7 in)</option>
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">Letter (8.5 × 11 in)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pb-footer-input"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                Title / Event Text
              </label>
              <input
                id="pb-footer-input"
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="e.g. Groove & Photobooth"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="pb-subtext-input"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                Date / Subtext
              </label>
              <input
                id="pb-subtext-input"
                type="text"
                value={secondaryText}
                onChange={(e) => setSecondaryText(e.target.value)}
                placeholder="e.g. 24 · 03 · 2026"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
              />
            </div>
          </section>

          {/* 4. Photo Shadow Effect */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">
              Photo Shadow Effect
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Photo shadow style"
                value={shadowConfig.shadowStyle}
                onChange={(e) =>
                  setShadowConfig((prev) => ({
                    ...prev,
                    shadowStyle: e.target.value as PolaroidShadowStyle,
                  }))
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
              >
                <option value="none">No Border Shadow</option>
                <option value="drop">Drop Shadow</option>
                <option value="curled">Curled Edge Shadow</option>
                <option value="drop-curled">Drop + Curled Shadow</option>
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={shadowConfig.insetShadow}
                  onChange={(e) =>
                    setShadowConfig((prev) => ({ ...prev, insetShadow: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                Inset Shadow
              </label>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onBackToChooser}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add More
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={photos.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              Confirm
            </button>
          </div>
        </div>
      </div>

      <WebcamModal
        open={webcamOpen}
        onClose={() => setWebcamOpen(false)}
        onCapture={(dataUrl) => {
          setPhotos((prev) => [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              name: `Booth Shot ${prev.length + 1}`,
              dataUrl,
              originalDataUrl: dataUrl,
              rotation: 0,
              cropRect: FULL_POLAROID_CROP,
              fitMode: 'fill',
              panX: 0,
              panY: 0,
              zoom: 1,
              caption: '',
            },
          ]);
        }}
      />

      <PolaroidCropModal
        open={Boolean(cropTargetPhoto)}
        photo={cropTargetPhoto}
        targetAspect={defaultSlotAspect}
        targetLabel={`${activeLayout.code} · ${activeLayout.sizeLabel}`}
        ratioLabel="Strip Slot Ratio"
        onClose={() => setCropPhotoId(null)}
        onApply={({ photoId, croppedDataUrl, originalDataUrl, rotation, cropRect }) => {
          setPhotos((prev) =>
            prev.map((item) =>
              item.id === photoId
                ? {
                    ...item,
                    dataUrl: croppedDataUrl,
                    originalDataUrl,
                    rotation,
                    cropRect,
                    panX: 0,
                    panY: 0,
                  }
                : item
            )
          );
          setCropPhotoId(null);
        }}
      />
    </div>
  );
};
