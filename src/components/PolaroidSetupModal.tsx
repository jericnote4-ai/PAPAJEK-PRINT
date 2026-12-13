import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Crop, Eye, EyeOff, ImagePlus, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  DEFAULT_PATTERN_CONFIG,
  DEFAULT_SHADOW_CONFIG,
  POLAROID_PATTERN_OPTIONS,
  PolaroidPatternConfig,
  PolaroidPatternId,
  PolaroidShadowConfig,
  PolaroidShadowStyle,
  drawPolaroidCardBackground,
  drawPolaroidInsetShadow,
  drawPolaroidOuterShadow,
} from '../utils/polaroidPatterns';
import {
  FULL_POLAROID_CROP,
  POLAROID_PAPERS,
  POLAROID_REFERENCE_IMAGE_URL,
  POLAROID_REF_SIZES,
  PolaroidPaperId,
  PolaroidPhotoFitMode,
  PolaroidRefSizeId,
  UploadedPolaroidPhoto,
} from '../utils/polaroidSpecs';
import { PolaroidCropModal } from './PolaroidCropModal';

export interface PolaroidInitialSetup {
  photos: UploadedPolaroidPhoto[];
  sizeId: PolaroidRefSizeId;
  paperId: PolaroidPaperId;
  themeId: string;
  patternConfig: PolaroidPatternConfig;
  shadowConfig: PolaroidShadowConfig;
}

interface PolaroidSetupModalProps {
  open: boolean;
  initialSetup?: PolaroidInitialSetup | null;
  defaultPaperId?: PolaroidPaperId;
  onBackToChooser: () => void;
  onClose: () => void;
  onConfirm: (setup: PolaroidInitialSetup) => void;
}

export const PolaroidSetupModal: React.FC<PolaroidSetupModalProps> = ({
  open,
  initialSetup,
  defaultPaperId = 'a4',
  onBackToChooser,
  onClose,
  onConfirm,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const patternInputRef = useRef<HTMLInputElement | null>(null);
  const swatchCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [photos, setPhotos] = useState<UploadedPolaroidPhoto[]>([]);
  const [sizeId, setSizeId] = useState<PolaroidRefSizeId>('instax-mini');
  const [paperId, setPaperId] = useState<PolaroidPaperId>(defaultPaperId);
  const [themeId, setThemeId] = useState<string>('white');
  const [defaultFitMode, setDefaultFitMode] = useState<PolaroidPhotoFitMode>('fill');
  const [cropPhotoId, setCropPhotoId] = useState<string | null>(null);
  const [patternConfig, setPatternConfig] = useState<PolaroidPatternConfig>(DEFAULT_PATTERN_CONFIG);
  const [shadowConfig, setShadowConfig] = useState<PolaroidShadowConfig>(DEFAULT_SHADOW_CONFIG);
  const [customPatternImg, setCustomPatternImg] = useState<HTMLImageElement | null>(null);
  const [showRefChart, setShowRefChart] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initPhotos = initialSetup?.photos ?? [];
    setPhotos(initPhotos);
    setSizeId(initialSetup?.sizeId ?? 'instax-mini');
    setPaperId(initialSetup?.paperId ?? defaultPaperId);
    setThemeId(initialSetup?.themeId ?? 'white');
    setDefaultFitMode(initPhotos[0]?.fitMode ?? 'fill');
    setCropPhotoId(null);
    setPatternConfig(initialSetup?.patternConfig ?? DEFAULT_PATTERN_CONFIG);
    setShadowConfig(initialSetup?.shadowConfig ?? DEFAULT_SHADOW_CONFIG);
    setError(null);
  }, [open, initialSetup, defaultPaperId]);

  useEffect(() => {
    if (!patternConfig.customPatternUrl) {
      setCustomPatternImg(null);
      return;
    }
    const im = new Image();
    im.onload = () => setCustomPatternImg(im);
    im.src = patternConfig.customPatternUrl;
  }, [patternConfig.customPatternUrl]);

  useEffect(() => {
    const canvas = swatchCanvasRef.current;
    if (!canvas || !open) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const baseHex =
      themeId === 'cream'
        ? '#FAF7F0'
        : themeId === 'black'
          ? '#0F172A'
          : themeId === 'blue'
            ? '#E0F2FE'
            : themeId === 'pink'
              ? '#FCE7F3'
              : '#FFFFFF';
    const pad = 5;
    const cw = canvas.width - pad * 2;
    const ch = canvas.height - pad * 2;
    drawPolaroidOuterShadow(ctx, pad, pad, cw, ch, 80, shadowConfig);
    drawPolaroidCardBackground(ctx, pad, pad, cw, ch, baseHex, 90, patternConfig, customPatternImg);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(pad + 5, pad + 5, cw - 10, ch - 18);
    if (shadowConfig.insetShadow) {
      drawPolaroidInsetShadow(ctx, pad + 5, pad + 5, cw - 10, ch - 18, 90);
    }
  }, [open, themeId, patternConfig, shadowConfig, customPatternImg]);

  const activeSpec = useMemo(
    () => POLAROID_REF_SIZES.find((s) => s.id === sizeId) ?? POLAROID_REF_SIZES[1],
    [sizeId]
  );

  const cropTargetPhoto = useMemo(
    () => photos.find((p) => p.id === cropPhotoId) ?? null,
    [photos, cropPhotoId]
  );

  if (!open) return null;

  const processFiles = (fileList: FileList | File[]) => {
    setError(null);
    const files = Array.from(fileList);
    files.forEach((file) => {
      if (!file.type.startsWith('image/')) {
        setError(`"${file.name}" is not an image. Please upload JPG, PNG, or WebP photos.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        if (typeof dataUrl !== 'string') return;
        const next: UploadedPolaroidPhoto = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          dataUrl,
          originalDataUrl: dataUrl,
          rotation: 0,
          cropRect: FULL_POLAROID_CROP,
          fitMode: defaultFitMode,
          panX: 0,
          panY: 0,
          zoom: 1,
          caption: '',
        };
        setPhotos((prev) => [...prev, next]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handlePatternUpload = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') return;
      setPatternConfig((prev) => ({
        ...prev,
        patternId: 'custom',
        customPatternUrl: dataUrl,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleConfirm = () => {
    if (photos.length === 0) return;
    onConfirm({ photos, sizeId, paperId, themeId, patternConfig, shadowConfig });
  };

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="polaroid-setup-title"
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
              <h2
                id="polaroid-setup-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Polaroid Print Setup
              </h2>
              <p className="text-xs text-slate-500">
                Upload multiple photos, pick a Polaroid size, and choose a frame background pattern
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close Polaroid setup"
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
          <input
            ref={patternInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handlePatternUpload(f);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* 1. Upload Multiple Photos */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Upload Photos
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
                Drag and drop multiple JPG, PNG, or WebP photos here
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2.5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Multiple Photos
              </button>
            </div>

            {error && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            {photos.length > 0 && (
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {photos.map((photo, idx) => (
                  <div key={photo.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="font-mono text-xs text-slate-400 w-4 shrink-0">
                      {idx + 1}
                    </span>
                    <img
                      src={photo.dataUrl}
                      alt={photo.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded border border-slate-200 object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {photo.name}
                      </div>
                      <input
                        type="text"
                        value={photo.caption}
                        onChange={(e) =>
                          setPhotos((prev) =>
                            prev.map((item) =>
                              item.id === photo.id ? { ...item, caption: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Optional caption on frame"
                        className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setCropPhotoId(photo.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Crop className="h-3 w-3" />
                      Crop
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPhotos((prev) => prev.filter((item) => item.id !== photo.id))
                      }
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                      aria-label={`Remove ${photo.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Select Polaroid Sizes (Reference Chart) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                2. Select Polaroid Size
              </span>
              <button
                type="button"
                onClick={() => setShowRefChart((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                {showRefChart ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Hide Size Chart
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    View Size Reference
                  </>
                )}
              </button>
            </div>

            {showRefChart && (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 p-2">
                <img
                  src={POLAROID_REFERENCE_IMAGE_URL}
                  alt="Polaroid and Instax size reference chart"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto rounded object-contain"
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {POLAROID_REF_SIZES.map((spec) => {
                const selected = sizeId === spec.id;
                const maxThumb = 34;
                const scale = maxThumb / Math.max(spec.cardWmm, spec.cardHmm);
                const thumbW = Math.round(spec.cardWmm * scale);
                const thumbH = Math.round(spec.cardHmm * scale);
                const innerL = Math.round(spec.padLeftMm * scale);
                const innerT = Math.round(spec.padTopMm * scale);
                const innerW = Math.max(6, Math.round(spec.imgWmm * scale));
                const innerH = Math.max(6, Math.round(spec.imgHmm * scale));

                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setSizeId(spec.id)}
                    className={`flex items-center gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className="relative shrink-0 rounded-[2px] border border-slate-300 bg-white shadow-xs"
                      style={{ width: `${thumbW}px`, height: `${thumbH}px` }}
                    >
                      <div
                        className={`absolute ${selected ? 'bg-blue-500' : 'bg-slate-300'}`}
                        style={{
                          left: `${innerL}px`,
                          top: `${innerT}px`,
                          width: `${innerW}px`,
                          height: `${innerH}px`,
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-900">
                        {spec.name}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-slate-600">
                        {spec.cardLabel}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-slate-400">
                        {spec.imageLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Background Pattern Design & Paper Size */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                3. Background Pattern Design
              </span>
              <div className="flex items-center gap-3">
                <canvas
                  ref={swatchCanvasRef}
                  width={48}
                  height={62}
                  className="shrink-0 rounded-[2px] border border-slate-300 shadow-xs"
                />
                <div className="flex-1 space-y-2 min-w-0">
                  <select
                    aria-label="Background pattern design"
                    value={patternConfig.patternId}
                    onChange={(e) => {
                      const nextId = e.target.value as PolaroidPatternId;
                      if (nextId === 'custom' && !patternConfig.customPatternUrl) {
                        patternInputRef.current?.click();
                        return;
                      }
                      setPatternConfig((prev) => ({ ...prev, patternId: nextId }));
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    {POLAROID_PATTERN_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => patternInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Pattern
                    </button>
                    {patternConfig.patternId !== 'none' && patternConfig.patternId !== 'custom' && (
                      <input
                        type="color"
                        aria-label="Pattern accent color"
                        value={patternConfig.patternColor}
                        onChange={(e) =>
                          setPatternConfig((prev) => ({ ...prev, patternColor: e.target.value }))
                        }
                        className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200">
                <select
                  aria-label="Frame shadow style"
                  value={shadowConfig.shadowStyle}
                  onChange={(e) =>
                    setShadowConfig((prev) => ({
                      ...prev,
                      shadowStyle: e.target.value as PolaroidShadowStyle,
                    }))
                  }
                  className="flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-900"
                >
                  <option value="none">Shadow: None</option>
                  <option value="drop">Shadow: Drop Shadow</option>
                  <option value="curled">Shadow: Curled Edge</option>
                  <option value="drop-curled">Shadow: Drop + Curled</option>
                </select>
                <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={shadowConfig.insetShadow}
                    onChange={(e) =>
                      setShadowConfig((prev) => ({ ...prev, insetShadow: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Inset
                </label>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="polaroid-setup-theme"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Frame Base Color
                </label>
                <select
                  id="polaroid-setup-theme"
                  value={themeId}
                  onChange={(e) => setThemeId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  <option value="white">Classic White</option>
                  <option value="cream">Warm Cream</option>
                  <option value="pink">Soft Pink</option>
                  <option value="blue">Pastel Blue</option>
                  <option value="black">Matte Black</option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Photo Framing
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-300 bg-white p-1">
                  {(['fit', 'fill', 'stretch', 'center'] as PolaroidPhotoFitMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setDefaultFitMode(mode);
                        setPhotos((prev) => prev.map((p) => ({ ...p, fitMode: mode })));
                      }}
                      className={`rounded-md px-2 py-1.5 text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                        defaultFitMode === mode
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="polaroid-paper-select"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  4. Paper Size
                </label>
                <select
                  id="polaroid-paper-select"
                  value={paperId}
                  onChange={(e) => setPaperId(e.target.value as PolaroidPaperId)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {(Object.keys(POLAROID_PAPERS) as PolaroidPaperId[]).map((pid) => (
                    <option key={pid} value={pid}>
                      {POLAROID_PAPERS[pid].label}
                    </option>
                  ))}
                </select>
              </div>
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

      <PolaroidCropModal
        open={Boolean(cropTargetPhoto)}
        photo={cropTargetPhoto}
        targetAspect={activeSpec.imgWmm / activeSpec.imgHmm}
        targetLabel={`${activeSpec.name} · ${activeSpec.imageLabel}`}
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
