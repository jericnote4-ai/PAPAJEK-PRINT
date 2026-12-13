import React, { useState } from 'react';
import { Check, Download, FolderArchive, Monitor, ShieldCheck, X } from 'lucide-react';
import { downloadWindowsInstallerZip } from '../utils/windowsInstallerBuilder';

interface WindowsInstallerModalProps {
  open: boolean;
  onClose: () => void;
}

export const WindowsInstallerModal: React.FC<WindowsInstallerModalProps> = ({ open, onClose }) => {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  if (!open) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadWindowsInstallerZip();
      setDownloaded(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-installer-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h2 id="win-installer-title" className="text-base font-semibold text-slate-900">
                Windows 10 / 11 Offline Installer
              </h2>
              <p className="text-xs text-slate-500">
                Standalone desktop package · No internet required after setup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close Windows installer dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
              Included in SimpleRushIDPrint-Windows-Installer.zip
            </p>
            <ul className="space-y-2 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <FolderArchive className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  <span className="font-mono text-xs font-semibold text-slate-900">Setup-SimpleRushIDPrint.bat</span>
                  <span className="text-slate-500"> — Double-click installer creating Desktop & Start Menu shortcuts</span>
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  <span className="font-mono text-xs font-semibold text-slate-900">app\index.html</span>
                  <span className="text-slate-500"> — Offline Rush ID studio launching in a clean desktop window</span>
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  <span className="font-mono text-xs font-semibold text-slate-900">Uninstall-SimpleRushIDPrint.bat</span>
                  <span className="text-slate-500"> — Per-user install with Windows Apps uninstaller support (no admin needed)</span>
                </span>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Quick Installation Steps</h3>
            <ol className="space-y-1.5 text-sm text-slate-600 list-decimal list-inside">
              <li>Download and extract the ZIP folder anywhere on your Windows PC.</li>
              <li>Double-click <span className="font-mono text-xs font-medium text-slate-900">Setup-SimpleRushIDPrint.bat</span>.</li>
              <li>Open <span className="font-medium text-slate-900">Simple Rush ID Print</span> from your Desktop or Start Menu.</li>
            </ol>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <span className="text-xs text-slate-500 tabular-nums">
            Windows 10 / 11 · ~30 KB offline bundle
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {downloaded ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
              {downloading
                ? 'Packaging ZIP...'
                : downloaded
                  ? 'Downloaded Installer ZIP'
                  : 'Download Windows Installer'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
