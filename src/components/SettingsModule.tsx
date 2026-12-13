import React from 'react';
import { Download, Maximize2, Minimize2, Monitor, RotateCcw } from 'lucide-react';
import { CutGuideStyle, PaperSizeId, ShopSettings } from '../types/rushId';
import { PAPER_SPECS } from '../utils/rushIdEngine';
import { ModuleShell } from './ModuleShell';

interface SettingsModuleProps {
  settings: ShopSettings;
  isFullscreen: boolean;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onUpdateSettings: (patch: Partial<ShopSettings>) => void;
  onResetSettings: () => void;
  onOpenInstaller: () => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  settings,
  isFullscreen,
  onBack,
  onToggleFullscreen,
  onUpdateSettings,
  onResetSettings,
  onOpenInstaller,
}) => {
  return (
    <ModuleShell
      title="Settings"
      isFullscreen={isFullscreen}
      onBack={onBack}
      onToggleFullscreen={onToggleFullscreen}
      navActions={
        <button
          type="button"
          onClick={onOpenInstaller}
          className="text-blue-600 hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Windows Installer
        </button>
      }
      primaryAction={
        <button
          type="button"
          onClick={onResetSettings}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Defaults
        </button>
      }
    >
      <main className="no-print flex-1 overflow-y-auto p-6 lg:p-10">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Shop Identity */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Print Station Identity
              </h2>
              <p className="text-xs text-slate-500">
                Displayed on the Fullscreen Dashboard header and optional sheet margin footer.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Shop / Station Name
              </label>
              <input
                type="text"
                value={settings.shopName}
                onChange={(e) => onUpdateSettings({ shopName: e.target.value })}
                placeholder="Simple Rush ID Print"
                className="w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </section>

          {/* Printing Defaults */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Default Paper & Cutting Calibration
              </h2>
              <p className="text-xs text-slate-500">
                Applied automatically when launching RushID Print, Photocopy, Polaroid, or Document Print.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Default Paper Size
                </label>
                <select
                  value={settings.defaultPaper}
                  onChange={(e) =>
                    onUpdateSettings({ defaultPaper: e.target.value as PaperSizeId })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.values(PAPER_SPECS).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.shortLabel})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Default Cut Guides
                </label>
                <select
                  value={settings.defaultCutGuide}
                  onChange={(e) =>
                    onUpdateSettings({ defaultCutGuide: e.target.value as CutGuideStyle })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="corner-marks">Corner Crop Marks</option>
                  <option value="thin-border">Thin Gray Border</option>
                  <option value="none">No Cut Guides</option>
                </select>
              </div>
            </div>

            <div className="max-w-md">
              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                <span>Default B2B ID Photocopy Card Scale</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {Math.round(settings.defaultB2BScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={1.25}
                step={0.05}
                value={settings.defaultB2BScale}
                onChange={(e) =>
                  onUpdateSettings({ defaultB2BScale: Number(e.target.value) })
                }
                className="w-full accent-blue-600"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoPrintMarginNote}
                onChange={(e) =>
                  onUpdateSettings({ autoPrintMarginNote: e.target.checked })
                }
                className="rounded border-slate-300 text-blue-600"
              />
              Include shop name footer in bottom margin of Rush ID sheets
            </label>
          </section>

          {/* Kiosk Display & Windows Desktop Installer */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Fullscreen Kiosk & Windows Installer
              </h2>
              <p className="text-xs text-slate-500">
                Run the dashboard fullscreen on a shop monitor or install it locally on Windows 10 / 11.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="h-4 w-4" />
                    Exit Fullscreen Mode
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-4 w-4" />
                    Enter Fullscreen Mode
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenInstaller}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Monitor className="h-4 w-4" />
                <Download className="h-3.5 w-3.5" />
                Download Windows Installer (.zip)
              </button>
            </div>
          </section>
        </div>
      </main>
    </ModuleShell>
  );
};
