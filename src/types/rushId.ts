export type PaperSizeId = '4r' | '3r' | '5r' | 'a4' | 'letter';

export type PaperOrientation = 'auto' | 'portrait' | 'landscape';

export type IdFormatId = '2x2' | '1x1' | 'passport' | '1.5x1.5' | 'prc' | 'wallet';

export type RushPackageId = 'pkg-a' | 'pkg-b' | 'pkg-c' | 'pkg-d' | 'pkg-e' | 'custom';

export type CutGuideStyle = 'none' | 'thin-border' | 'corner-marks';

export type BackgroundMode = 'original' | 'replace';

export interface PaperSpec {
  id: PaperSizeId;
  name: string;
  shortLabel: string;
  widthIn: number;
  heightIn: number;
  detailText: string;
}

export interface IdFormatSpec {
  id: IdFormatId;
  label: string;
  shortLabel: string;
  widthIn: number;
  heightIn: number;
  dimensionText: string;
}

export interface RushPackageSpec {
  id: RushPackageId;
  name: string;
  summary: string;
  recommendedPaper: PaperSizeId;
  counts: Record<IdFormatId, number>;
}

export interface PhotoAdjustments {
  zoom: number; // 1.0 to 2.5
  panX: number; // -1 to 1
  panY: number; // -1 to 1
  rotation: number; // -15 to 15 degrees
  brightness: number; // 70 to 130 (%)
  contrast: number; // 70 to 130 (%)
  saturate: number; // 0 to 150 (%)
  bgMode: BackgroundMode;
  bgColor: string;
  bgTolerance: number; // 10 to 80
  bgFeather: number; // 0 to 40
}

export interface SheetSettings {
  paperId: PaperSizeId;
  orientation: PaperOrientation;
  gapMm: number;
  marginMm: number;
  cutGuide: CutGuideStyle;
  showSheetLabel: boolean;
  sheetLabel: string;
}

export interface PlacedPhotoItem {
  id: string;
  formatId: IdFormatId;
  label: string;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
}

export interface PackedSheetResult {
  sheetWidthIn: number;
  sheetHeightIn: number;
  resolvedOrientation: 'portrait' | 'landscape';
  placed: PlacedPhotoItem[];
  overflowCount: number;
  totalRequested: number;
}

export type AppModuleId =
  | 'dashboard'
  | 'rushid'
  | 'document'
  | 'b2b'
  | 'polaroid'
  | 'receiver'
  | 'settings';

export type UiThemeId =
  | 'cyber-cyan'
  | 'royal-cobalt'
  | 'emerald-neon'
  | 'crimson-pro'
  | 'clean-light';

export type PrinterPaperSizeId = PaperSizeId | 'legal';

export type PrinterPaperType =
  | 'plain'
  | 'photo-glossy'
  | 'photo-matte'
  | 'photo-satin'
  | 'cardstock';

export type PrinterColorMode = 'color' | 'bw';

export type PrinterQualityId = 'draft' | 'standard' | 'high';

export type ModulePrinterKey = 'rushid' | 'document' | 'b2b' | 'polaroid' | 'photobooth';

export interface PrintPreferences {
  defaultPrinter: string; // '' = System Default Printer
  defaultPaperSize: PrinterPaperSizeId;
  paperType: PrinterPaperType;
  colorMode: PrinterColorMode;
  quality: PrinterQualityId;
  silentPrint: boolean;
  modulePrinters: Partial<Record<ModulePrinterKey, string>>;
}

export interface InstalledPrinterInfo {
  name: string;
  displayName: string;
  description: string;
  isDefault: boolean;
}

export interface BluetoothSettings {
  deviceName: string;
  receiveFolder: string;
  autoLaunchFsquirt: boolean;
  autoImportReceived: boolean;
}

export interface WindowsBluetoothStatus {
  supported: boolean;
  platform: string;
  adapterPresent: boolean;
  radioState: 'On' | 'Off' | 'Disabled' | 'Unknown' | 'Simulated';
  deviceName: string;
  receiveFolder: string;
  listening: boolean;
  fsquirtActive: boolean;
  receivedCount: number;
  lastReceivedName?: string;
  pairedDevices: Array<{ name: string; connected: boolean }>;
  message?: string;
}

export interface ShopSettings {
  shopName: string;
  shopLogoDataUrl?: string;
  uiTheme?: UiThemeId;
  defaultPaper: PaperSizeId;
  defaultCutGuide: CutGuideStyle;
  defaultB2BScale: number; // 1.0 to 1.25
  autoPrintMarginNote: boolean;
  printPreferences?: PrintPreferences;
  hotspotEnabled: boolean;
  hotspotSsid: string;
  hotspotPassword: string;
  hotspotSecurity: 'WPA' | 'nopass';
  portalBaseUrl: string;
  portalCustomHtml: string;
  bluetoothSettings?: BluetoothSettings;
}

export interface ReceivedFileItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  receivedAt: string;
  kind: 'image' | 'pdf' | 'text' | 'other';
  source?: 'wifi' | 'bluetooth' | 'local';
}

export interface WindowsHotspotStatus {
  supported: boolean;
  platform: string;
  operationalState: 'On' | 'Off' | 'InTransition' | 'Unknown' | 'Simulated';
  enabled: boolean;
  ssid: string;
  password: string;
  clientCount: number;
  maxClientCount: number;
  hotspotIp: string | null;
  lanUrls: string[];
  message?: string;
}

export interface DesktopPrintOptions {
  deviceName?: string;
  silent?: boolean;
  color?: boolean;
  dpi?: number;
  widthIn?: number;
  heightIn?: number;
  landscape?: boolean;
  paperType?: PrinterPaperType;
}

export interface DesktopBridge {
  isDesktop?: boolean;
  platform?: string;
  minimize?: () => void;
  toggleMaximize?: () => void;
  close?: () => void;
  getPrinters?: () => Promise<InstalledPrinterInfo[]>;
  printWithSettings?: (options: DesktopPrintOptions) => Promise<{ ok: boolean; error?: string }>;
  openPrinterPreferences?: (printerName: string) => Promise<{ ok: boolean; error?: string }>;
  pickBluetoothFolder?: () => Promise<string | null>;
}

declare global {
  interface Window {
    desktopApp?: DesktopBridge;
  }
}
