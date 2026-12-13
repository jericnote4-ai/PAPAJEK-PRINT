import React from 'react';
import { Printer } from 'lucide-react';

interface PrintingOverlayProps {
  open: boolean;
  progress: number;
  label: string;
  onReturnNow?: () => void;
}

export const PrintingOverlay: React.FC<PrintingOverlayProps> = ({
  open,
  progress,
  label,
  onReturnNow,
}) => {
  if (!open) return null;

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs no-print"
      role="status"
      aria-live="polite"
      aria-label="Printing progress"
    >
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white shrink-0">
            <Printer className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-base font-bold text-slate-900">
              Now Printing...
            </h3>
            <p className="truncate text-xs text-slate-500">{label}</p>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-blue-600">
            {Math.round(progress)}%
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-300 ease-out"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>

        {onReturnNow && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onReturnNow}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              Return to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
