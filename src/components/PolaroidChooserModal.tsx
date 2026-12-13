import React from 'react';
import { ArrowRight, Camera, Frame, X } from 'lucide-react';

interface PolaroidChooserModalProps {
  open: boolean;
  onClose: () => void;
  onSelectPolaroid: () => void;
  onSelectPhotobooth: () => void;
}

export const PolaroidChooserModal: React.FC<PolaroidChooserModalProps> = ({
  open,
  onClose,
  onSelectPolaroid,
  onSelectPhotobooth,
}) => {
  if (!open) return null;

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="polaroid-chooser-title"
    >
      <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
            </div>
            <div className="min-w-0">
              <h2
                id="polaroid-chooser-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Select Print Type
              </h2>
              <p className="text-xs text-slate-500">
                Choose Polaroid frame printing or multi-shot Photobooth strips
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close Polaroid mode selector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 2 Mode Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5">
          <button
            type="button"
            onClick={onSelectPolaroid}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-5 text-left transition-all duration-150 hover:border-blue-600 hover:bg-white hover:shadow-[0_10px_28px_-8px_rgba(37,99,235,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-900 text-white transition-colors group-hover:bg-blue-600">
                <Frame className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-bold tracking-tight text-slate-900">
                POLAROID PRINT
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Upload multiple photos and select Polaroid Go, Instax Mini, Square, Wide, or Classic frames.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-slate-200/80 pt-3 text-xs font-semibold text-blue-600">
              <span>Open Polaroid</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </div>
          </button>

          <button
            type="button"
            onClick={onSelectPhotobooth}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-5 text-left transition-all duration-150 hover:border-blue-600 hover:bg-white hover:shadow-[0_10px_28px_-8px_rgba(37,99,235,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-900 text-white transition-colors group-hover:bg-blue-600">
                <Camera className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-base font-bold tracking-tight text-slate-900">
                PHOTOBOOTH PRINT
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Upload multiple shots or capture live to build 2×6 strips and 4×6 multi-shot booth grids.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-slate-200/80 pt-3 text-xs font-semibold text-blue-600">
              <span>Open Photobooth</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </div>
          </button>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
