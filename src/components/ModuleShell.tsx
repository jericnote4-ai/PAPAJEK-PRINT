import React from 'react';
import { ArrowLeft, Maximize2, Minimize2 } from 'lucide-react';

interface ModuleShellProps {
  title: string;
  isFullscreen: boolean;
  onBack: () => void;
  onToggleFullscreen: () => void;
  navActions?: React.ReactNode;
  primaryAction?: React.ReactNode;
  children: React.ReactNode;
}

export const ModuleShell: React.FC<ModuleShellProps> = ({
  title,
  isFullscreen,
  onBack,
  onToggleFullscreen,
  navActions,
  primaryAction,
  children,
}) => {
  return (
    <div className="flex min-h-screen lg:h-screen flex-col bg-slate-50 text-slate-900">
      <header className="no-print flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </button>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 truncate">
            {title}
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navActions}
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="inline-flex items-center gap-1.5 hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                Exit Fullscreen
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                Fullscreen
              </>
            )}
          </button>
        </nav>

        <div className="flex items-center shrink-0">{primaryAction}</div>
      </header>

      {children}
    </div>
  );
};
