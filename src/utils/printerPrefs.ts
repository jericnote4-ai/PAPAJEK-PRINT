import {
  InstalledPrinterInfo,
  ModulePrinterKey,
  PaperSizeId,
  PrintPreferences,
  PrinterColorMode,
  PrinterPaperSizeId,
  PrinterPaperType,
  PrinterQualityId,
  ShopSettings,
} from '../types/rushId';

export const PRINTER_PAPER_SIZE_OPTIONS: { id: PrinterPaperSizeId; label: string }[] = [
  { id: '4r', label: '4R (4 × 6 in)' },
  { id: '3r', label: '3R (3.5 × 5 in)' },
  { id: '5r', label: '5R (5 × 7 in)' },
  { id: 'a4', label: 'A4 (210 × 297 mm)' },
  { id: 'letter', label: 'Letter (8.5 × 11 in)' },
  { id: 'legal', label: 'Legal (8.5 × 14 in)' },
];

export const PRINTER_PAPER_TYPE_OPTIONS: { id: PrinterPaperType; label: string }[] = [
  { id: 'plain', label: 'Plain Paper' },
  { id: 'photo-glossy', label: 'Photo Paper Glossy' },
  { id: 'photo-matte', label: 'Photo Paper Matte' },
  { id: 'photo-satin', label: 'Photo Satin / Luster' },
  { id: 'cardstock', label: 'Heavy Cardstock' },
];

export const PRINTER_COLOR_MODE_OPTIONS: { id: PrinterColorMode; label: string }[] = [
  { id: 'color', label: 'Colored' },
  { id: 'bw', label: 'Black & White' },
];

export const PRINTER_QUALITY_OPTIONS: {
  id: PrinterQualityId;
  label: string;
  dpi: number;
}[] = [
  { id: 'draft', label: 'Draft (Fast · 150 DPI)', dpi: 150 },
  { id: 'standard', label: 'Standard (300 DPI)', dpi: 300 },
  { id: 'high', label: 'High Photo (600 DPI)', dpi: 600 },
];

export const MODULE_PRINTER_MODULES: {
  key: ModulePrinterKey;
  label: string;
  hint: string;
}[] = [
  { key: 'rushid', label: 'Rush ID Print', hint: 'ID packages & portraits' },
  { key: 'document', label: 'Document Print', hint: 'PDF, image & text sheets' },
  { key: 'b2b', label: 'B2B ID Photocopy', hint: 'Front & back ID cards' },
  { key: 'polaroid', label: 'Polaroid Print', hint: 'Instax & retro frames' },
  { key: 'photobooth', label: 'Photobooth Print', hint: 'Event strips & 4R layouts' },
];

export const DEFAULT_PRINT_PREFERENCES: PrintPreferences = {
  defaultPrinter: '',
  defaultPaperSize: '4r',
  paperType: 'photo-glossy',
  colorMode: 'color',
  quality: 'standard',
  silentPrint: false,
  modulePrinters: {},
};

const VALID_PAPER_SIZES = new Set<PrinterPaperSizeId>(['4r', '3r', '5r', 'a4', 'letter', 'legal']);
const VALID_PAPER_TYPES = new Set<PrinterPaperType>([
  'plain',
  'photo-glossy',
  'photo-matte',
  'photo-satin',
  'cardstock',
]);
const VALID_QUALITY = new Set<PrinterQualityId>(['draft', 'standard', 'high']);
const MODULE_KEYS: ModulePrinterKey[] = ['rushid', 'document', 'b2b', 'polaroid', 'photobooth'];

export function normalizePrintPreferences(
  raw: unknown,
  fallbackPaper: PaperSizeId = '4r'
): PrintPreferences {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<PrintPreferences>;
  const rawSize = src.defaultPaperSize;
  const defaultPaperSize: PrinterPaperSizeId =
    typeof rawSize === 'string' && VALID_PAPER_SIZES.has(rawSize as PrinterPaperSizeId)
      ? (rawSize as PrinterPaperSizeId)
      : fallbackPaper;

  const paperType: PrinterPaperType =
    typeof src.paperType === 'string' && VALID_PAPER_TYPES.has(src.paperType as PrinterPaperType)
      ? (src.paperType as PrinterPaperType)
      : DEFAULT_PRINT_PREFERENCES.paperType;

  const colorMode: PrinterColorMode = src.colorMode === 'bw' ? 'bw' : 'color';

  const quality: PrinterQualityId =
    typeof src.quality === 'string' && VALID_QUALITY.has(src.quality as PrinterQualityId)
      ? (src.quality as PrinterQualityId)
      : DEFAULT_PRINT_PREFERENCES.quality;

  const modulePrinters: Partial<Record<ModulePrinterKey, string>> = {};
  if (src.modulePrinters && typeof src.modulePrinters === 'object') {
    for (const key of MODULE_KEYS) {
      const val = src.modulePrinters[key];
      if (typeof val === 'string' && val.trim()) {
        modulePrinters[key] = val.trim().slice(0, 160);
      }
    }
  }

  return {
    defaultPrinter:
      typeof src.defaultPrinter === 'string' ? src.defaultPrinter.trim().slice(0, 160) : '',
    defaultPaperSize,
    paperType,
    colorMode,
    quality,
    silentPrint: Boolean(src.silentPrint),
    modulePrinters,
  };
}

export function getShopPrintPreferences(settings: ShopSettings): PrintPreferences {
  return normalizePrintPreferences(settings.printPreferences, settings.defaultPaper);
}

export function toLegacyPaperSize(size: PrinterPaperSizeId): PaperSizeId {
  return size === 'legal' ? 'a4' : size;
}

export function getQualityDpi(quality: PrinterQualityId): number {
  return PRINTER_QUALITY_OPTIONS.find((q) => q.id === quality)?.dpi ?? 300;
}

export function getPaperTypeLabel(paperType: PrinterPaperType): string {
  return PRINTER_PAPER_TYPE_OPTIONS.find((t) => t.id === paperType)?.label ?? 'Plain Paper';
}

export function getQualityLabel(quality: PrinterQualityId): string {
  return PRINTER_QUALITY_OPTIONS.find((q) => q.id === quality)?.label ?? 'Standard (300 DPI)';
}

export function resolveModulePrinter(
  prefs: PrintPreferences,
  moduleKey: ModulePrinterKey
): { printerName: string; isModuleSpecific: boolean } {
  const override = prefs.modulePrinters?.[moduleKey]?.trim();
  if (override) {
    return { printerName: override, isModuleSpecific: true };
  }
  return { printerName: prefs.defaultPrinter.trim(), isModuleSpecific: false };
}

export async function fetchInstalledPrinters(): Promise<{
  supported: boolean;
  printers: InstalledPrinterInfo[];
}> {
  if (typeof window !== 'undefined' && window.desktopApp?.getPrinters) {
    try {
      const list = await window.desktopApp.getPrinters();
      return { supported: true, printers: Array.isArray(list) ? list : [] };
    } catch {
      return { supported: true, printers: [] };
    }
  }

  try {
    const res = await fetch('/api/printers', { cache: 'no-store' });
    if (!res.ok) return { supported: false, printers: [] };
    const data = (await res.json()) as {
      supported?: boolean;
      printers?: InstalledPrinterInfo[];
    };
    return {
      supported: Boolean(data.supported),
      printers: Array.isArray(data.printers) ? data.printers : [],
    };
  } catch {
    return { supported: false, printers: [] };
  }
}

export async function openSystemPrinterPreferences(
  printerName: string
): Promise<{ ok: boolean; error?: string }> {
  if (typeof window !== 'undefined' && window.desktopApp?.openPrinterPreferences) {
    return window.desktopApp.openPrinterPreferences(printerName);
  }
  try {
    const res = await fetch('/api/printers/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ printerName }),
    });
    return (await res.json()) as { ok: boolean; error?: string };
  } catch {
    return { ok: false, error: 'Driver preferences are available in the Windows Desktop app.' };
  }
}

export function applyGrayscaleToCanvas(
  source: HTMLCanvasElement,
  colorMode: PrinterColorMode
): HTMLCanvasElement {
  if (colorMode !== 'bw') return source;
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.filter = 'grayscale(100%) contrast(1.06)';
  ctx.drawImage(source, 0, 0);
  ctx.filter = 'none';
  return out;
}

export async function executeModulePrint(params: {
  moduleKey: ModulePrinterKey;
  shopSettings: ShopSettings;
  widthIn: number;
  heightIn: number;
  printerOverride?: string;
  colorModeOverride?: PrinterColorMode;
  qualityOverride?: PrinterQualityId;
  paperTypeOverride?: PrinterPaperType;
  silentOverride?: boolean;
  fallbackWebPrint?: () => void;
}): Promise<void> {
  const prefs = getShopPrintPreferences(params.shopSettings);
  const resolved = resolveModulePrinter(prefs, params.moduleKey);
  const deviceName =
    params.printerOverride !== undefined ? params.printerOverride : resolved.printerName;
  const colorMode = params.colorModeOverride ?? prefs.colorMode;
  const quality = params.qualityOverride ?? prefs.quality;
  const paperType = params.paperTypeOverride ?? prefs.paperType;
  const silent = params.silentOverride ?? prefs.silentPrint;
  const dpi = getQualityDpi(quality);

  if (typeof window !== 'undefined' && window.desktopApp?.printWithSettings) {
    try {
      const result = await window.desktopApp.printWithSettings({
        deviceName: deviceName || undefined,
        silent,
        color: colorMode !== 'bw',
        dpi,
        widthIn: params.widthIn,
        heightIn: params.heightIn,
        landscape: params.widthIn > params.heightIn,
        paperType,
      });
      if (result.ok) return;
    } catch {
      // fall through to browser print
    }
  }

  if (params.fallbackWebPrint) {
    params.fallbackWebPrint();
    return;
  }
  window.print();
}
