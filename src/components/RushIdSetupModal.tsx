import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, ImagePlus, Upload, X } from 'lucide-react';
import { IdFormatId, PaperSizeId, PhotoAdjustments, RushPackageId } from '../types/rushId';
import {
  DEFAULT_ADJUSTMENTS,
  PAPER_SPECS,
  RUSH_PACKAGES,
} from '../utils/rushIdEngine';
import { PortraitCropper } from './PortraitCropper';
import { WebcamModal } from './WebcamModal';

const SAMPLE_PORTRAIT_URL = '/src/assets/images/sample_id_portrait_1796996560544.jpg';

export interface RushIdInitialSetup {
  imageUrl: string;
  imageName: string;
  adjustments: PhotoAdjustments;
  activePackage: RushPackageId;
  counts: Record<IdFormatId, number>;
  paperId: PaperSizeId;
}

interface RushIdSetupModalProps {
  open: boolean;
  defaultPaper: PaperSizeId;
  initialImage?: { url: string; name: string } | null;
  onClose: () => void;
  onConfirm: (setup: RushIdInitialSetup) => void;
}

export const RushIdSetupModal: React.FC<RushIdSetupModalProps> = ({
  open,
  defaultPaper,
  initialImage,
  onClose,
  onConfirm,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageUrl, setImageUrl] = useState<string>(SAMPLE_PORTRAIT_URL);
  const [imageName, setImageName] = useState<string>('Sample Portrait');
  const [adjustments, setAdjustments] = useState<PhotoAdjustments>(DEFAULT_ADJUSTMENTS);
  const [paperId, setPaperId] = useState<PaperSizeId>(defaultPaper);
  const [webcamOpen, setWebcamOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadPreviewUrl = (url: string, name: string, resetCrop: boolean) => {
    setError(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setImage(img);
      setImageUrl(url);
      setImageName(name);
      if (resetCrop) {
        setAdjustments((prev) => ({
          ...prev,
          zoom: 1,
          panX: 0,
          panY: 0,
          rotation: 0,
        }));
      }
    };
    img.onerror = () => {
      setError('Could not load that image. Please try another JPG, PNG, or WebP photo.');
    };
    img.src = url;
  };

  useEffect(() => {
    if (open) {
      setPaperId(defaultPaper);
      if (initialImage?.url) {
        loadPreviewUrl(initialImage.url, initialImage.name, true);
      } else if (!image) {
        loadPreviewUrl(SAMPLE_PORTRAIT_URL, 'Sample Portrait', false);
      }
    }
  }, [open, defaultPaper, initialImage, image]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose a JPG, PNG, or WebP photo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadPreviewUrl(reader.result, file.name, true);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirm = () => {
    onConfirm({
      imageUrl,
      imageName,
      adjustments,
      activePackage: 'pkg-a',
      counts: { ...RUSH_PACKAGES[0].counts },
      paperId,
    });
  };

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rushid-setup-title"
    >
      <div className="flex w-full max-w-xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Window Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
            </div>
            <div className="min-w-0">
              <h2 id="rushid-setup-title" className="font-display text-base font-bold text-slate-900">
                Rush ID Print Setup
              </h2>
              <p className="text-xs text-slate-500">
                Upload photo, adjust studio ID position, and select paper size
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close Rush ID setup window"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Window Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* 1. Upload Photo */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Upload Photo
              </span>
              <span className="max-w-[220px] truncate text-xs text-slate-500">{imageName}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                Upload Photo
              </button>
              <button
                type="button"
                onClick={() => setWebcamOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Camera className="h-4 w-4" />
                Webcam
              </button>
              <button
                type="button"
                onClick={() => loadPreviewUrl(SAMPLE_PORTRAIT_URL, 'Sample Portrait', true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <ImagePlus className="h-4 w-4" />
                Sample
              </button>
            </div>

            {error && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}
          </section>

          {/* 2. Interactive Studio ID Position Adjuster */}
          <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              2. Adjust Position for Studio ID
            </span>

            <PortraitCropper
              image={image}
              adjustments={adjustments}
              aspectRatio={1}
              onChange={(patch) => setAdjustments((prev) => ({ ...prev, ...patch }))}
              onResetCrop={() =>
                setAdjustments((prev) => ({ ...prev, zoom: 1, panX: 0, panY: 0, rotation: 0 }))
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Zoom</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {Math.round(adjustments.zoom * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.02}
                  value={adjustments.zoom}
                  onChange={(e) =>
                    setAdjustments((prev) => ({ ...prev, zoom: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Straighten</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {adjustments.rotation > 0 ? `+${adjustments.rotation}` : adjustments.rotation}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={adjustments.rotation}
                  onChange={(e) =>
                    setAdjustments((prev) => ({ ...prev, rotation: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
          </section>

          {/* 3. Paper Size Buttons */}
          <section className="space-y-2.5">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              3. Paper Size
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(Object.keys(PAPER_SPECS) as PaperSizeId[]).map((pid) => {
                const spec = PAPER_SPECS[pid];
                const selected = paperId === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setPaperId(pid)}
                    className={`rounded-lg border px-2.5 py-2 text-center transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{pid.toUpperCase()}</div>
                    <div
                      className={`mt-0.5 text-[10px] font-mono tabular-nums ${
                        selected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {spec.widthIn.toFixed(1)}×{spec.heightIn.toFixed(1)}"
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer Confirm */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Paper: {PAPER_SPECS[paperId].shortLabel}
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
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
        onCapture={(dataUrl) => loadPreviewUrl(dataUrl, 'Webcam Capture', true)}
      />
    </div>
  );
};
