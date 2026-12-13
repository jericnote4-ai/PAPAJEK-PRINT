import React, { useEffect, useState } from 'react';
import { Printer, Settings2 } from 'lucide-react';
import {
  InstalledPrinterInfo,
  ModulePrinterKey,
  PrinterColorMode,
  PrinterPaperType,
  PrinterQualityId,
  ShopSettings,
} from '../types/rushId';
import {
  PRINTER_PAPER_TYPE_OPTIONS,
  PRINTER_QUALITY_OPTIONS,
  fetchInstalledPrinters,
  getShopPrintPreferences,
  resolveModulePrinter,
} from '../utils/printerPrefs';

interface ModulePrinterBarProps {
  moduleKey: ModulePrinterKey;
  shopSettings: ShopSettings;
  printerName: string;
  onChangePrinterName: (name: string) => void;
  paperType: PrinterPaperType;
  onChangePaperType: (paperType: PrinterPaperType) => void;
  colorMode: PrinterColorMode;
  onChangeColorMode?: (mode: PrinterColorMode) => void;
  quality: PrinterQualityId;
  onChangeQuality: (quality: PrinterQualityId) => void;
  onOpenPrinterSettings?: () => void;
}

export const ModulePrinterBar: React.FC<ModulePrinterBarProps> = ({
  moduleKey,
  shopSettings,
  printerName,
  onChangePrinterName,
  paperType,
  onChangePaperType,
  colorMode,
  onChangeColorMode,
  quality,
  onChangeQuality,
  onOpenPrinterSettings,
}) => {
  const [printers, setPrinters] = useState<InstalledPrinterInfo[]>([]);
  const [printersSupported, setPrintersSupported] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetchInstalledPrinters().then((res) => {
      if (!active) return;
      setPrintersSupported(res.supported);
      setPrinters(res.printers);
    });
    return () => {
      active = false;
    };
  }, []);

  const prefs = getShopPrintPreferences(shopSettings);
  const resolvedDefault = resolveModulePrinter(prefs, moduleKey);
  const defaultPrinterLabel = resolvedDefault.printerName
    ? `${resolvedDefault.printerName}`
    : printers.find((p) => p.isDefault)?.displayName || 'System Default Printer';

  const hasCurrentInList =
    !printerName || printers.some((p) => p.name === printerName || p.displayName === printerName);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50 px-5 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 whitespace-nowrap">
          <Printer className="h-3.5 w-3.5 text-blue-600 shrink-0" />
          <span>Printer:</span>
        </span>

        {printersSupported && printers.length > 0 ? (
          <select
            aria-label="Target Printer"
            value={printerName}
            onChange={(e) => onChangePrinterName(e.target.value)}
            className="max-w-[210px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
          >
            <option value="">Default ({defaultPrinterLabel})</option>
            {!hasCurrentInList && printerName && (
              <option value={printerName}>{printerName}</option>
            )}
            {printers.map((p) => (
              <option key={p.name} value={p.name}>
                {p.displayName}
                {p.isDefault ? ' (OS Default)' : ''}
              </option>
            ))}
          </select>
        ) : (
          <span
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 max-w-[200px] truncate"
            title={defaultPrinterLabel}
          >
            {printerName || defaultPrinterLabel}
          </span>
        )}

        <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Paper:
          </span>
          <select
            aria-label="Paper Type"
            value={paperType}
            onChange={(e) => onChangePaperType(e.target.value as PrinterPaperType)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
          >
            {PRINTER_PAPER_TYPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {onChangeColorMode && (
          <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => onChangeColorMode('color')}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                colorMode === 'color'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Colored
            </button>
            <button
              type="button"
              onClick={() => onChangeColorMode('bw')}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                colorMode === 'bw'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              B&amp;W
            </button>
          </div>
        )}

        <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Quality:
          </span>
          <select
            aria-label="Print Quality"
            value={quality}
            onChange={(e) => onChangeQuality(e.target.value as PrinterQualityId)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
          >
            {PRINTER_QUALITY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {onOpenPrinterSettings && (
        <button
          type="button"
          onClick={onOpenPrinterSettings}
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
        >
          <Settings2 className="h-3 w-3" />
          Default Printer Settings
        </button>
      )}
    </div>
  );
};
