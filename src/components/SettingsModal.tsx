import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  Check,
  Code2,
  Download,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Lock,
  Palette,
  Printer,
  RefreshCw,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Wifi,
  X,
} from 'lucide-react';
import {
  BluetoothSettings,
  CutGuideStyle,
  InstalledPrinterInfo,
  ModulePrinterKey,
  PaperSizeId,
  PrintPreferences,
  PrinterColorMode,
  PrinterPaperSizeId,
  PrinterPaperType,
  PrinterQualityId,
  ShopSettings,
  WindowsBluetoothStatus,
  WindowsHotspotStatus,
} from '../types/rushId';
import {
  DEFAULT_BLUETOOTH_SETTINGS,
  sanitizeClientBluetoothSettings,
} from '../utils/bluetoothDefaults';
import { DEFAULT_PORTAL_HTML, buildPortalDocument } from '../utils/portalDefaults';
import {
  MODULE_PRINTER_MODULES,
  PRINTER_COLOR_MODE_OPTIONS,
  PRINTER_PAPER_SIZE_OPTIONS,
  PRINTER_PAPER_TYPE_OPTIONS,
  PRINTER_QUALITY_OPTIONS,
  fetchInstalledPrinters,
  getShopPrintPreferences,
  openSystemPrinterPreferences,
  toLegacyPaperSize,
} from '../utils/printerPrefs';
import { STUDIO_THEMES, resolveUiTheme } from '../utils/themes';
import { useTripleClickTrigger } from '../utils/tripleClick';
import {
  InstallerLockedError,
  downloadWindowsSetupExe,
} from '../utils/windowsSetupDownload';
import { BrandLogo } from './BrandLogo';

export type SettingsTabId = 'general' | 'printer' | 'hotspot' | 'bluetooth' | 'portal';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTabId;
  settings: ShopSettings;
  windowsHotspot: WindowsHotspotStatus | null;
  windowsBluetooth: WindowsBluetoothStatus | null;
  hotspotBusy: boolean;
  installerAvailable?: boolean;
  installerSizeBytes?: number;
  installerUnlocked?: boolean;
  installerUnlockToken?: string;
  onRequestInstallerUnlock?: () => void;
  onLockInstaller?: () => void;
  onInstallerLockRequired?: () => void;
  onSyncFromWindows: () => Promise<WindowsHotspotStatus | null>;
  onRefreshBluetooth: () => Promise<WindowsBluetoothStatus | null>;
  onToggleBluetoothPower: (enabled: boolean) => Promise<{ ok: boolean; error?: string }>;
  onOpenBluetoothWaiting?: () => void;
  onApplyHotspotToWindows: (
    ssid: string,
    password: string,
    enabled: boolean
  ) => Promise<{ ok: boolean; message?: string }>;
  onSave: (next: ShopSettings, options?: { applyToWindows?: boolean }) => Promise<void> | void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'general',
  settings,
  windowsHotspot,
  windowsBluetooth,
  hotspotBusy,
  installerAvailable = false,
  installerSizeBytes = 0,
  installerUnlocked = false,
  installerUnlockToken = '',
  onRequestInstallerUnlock,
  onLockInstaller,
  onInstallerLockRequired,
  onSyncFromWindows,
  onRefreshBluetooth,
  onToggleBluetoothPower,
  onOpenBluetoothWaiting,
  onApplyHotspotToWindows,
  onSave,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTabId>(initialTab);
  const [draft, setDraft] = useState<ShopSettings>(settings);
  const [saving, setSaving] = useState<boolean>(false);
  const [hotspotFeedback, setHotspotFeedback] = useState<string | null>(null);
  const [btBusy, setBtBusy] = useState<boolean>(false);
  const [btFeedback, setBtFeedback] = useState<string | null>(null);
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [printers, setPrinters] = useState<InstalledPrinterInfo[]>([]);
  const [printersSupported, setPrintersSupported] = useState<boolean>(false);
  const [printersLoading, setPrintersLoading] = useState<boolean>(false);
  const [printerFeedback, setPrinterFeedback] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const loadPrinters = async () => {
    setPrintersLoading(true);
    try {
      const res = await fetchInstalledPrinters();
      setPrintersSupported(res.supported);
      setPrinters(res.printers);
    } finally {
      setPrintersLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const normalizedPrefs = getShopPrintPreferences(settings);
    setDraft({
      ...settings,
      printPreferences: normalizedPrefs,
      bluetoothSettings: sanitizeClientBluetoothSettings(
        settings.bluetoothSettings ?? DEFAULT_BLUETOOTH_SETTINGS
      ),
    });
    setTab(initialTab);
    setSaving(false);
    setHotspotFeedback(null);
    setBtFeedback(null);
    setPrinterFeedback(null);
    setLogoError(null);
    setDownloadError(null);
    void loadPrinters();
    void onRefreshBluetooth();
  }, [open, settings, initialTab, onRefreshBluetooth]);

  useEffect(() => {
    if (!open) {
      document.documentElement.dataset.theme = resolveUiTheme(settings.uiTheme);
      return;
    }
    document.documentElement.dataset.theme = resolveUiTheme(draft.uiTheme);
  }, [open, draft.uiTheme, settings.uiTheme]);

  const previewSrcDoc = useMemo(
    () =>
      buildPortalDocument({
        customHtml: draft.portalCustomHtml,
        shopName: draft.shopName,
        includeUploadScript: false,
      }),
    [draft.portalCustomHtml, draft.shopName]
  );

  const handleSecretTripleClick = useTripleClickTrigger(() => {
    if (
      typeof window !== 'undefined' &&
      !window.desktopApp?.isDesktop &&
      installerAvailable &&
      !installerUnlocked
    ) {
      onRequestInstallerUnlock?.();
    }
  });

  if (!open) return null;

  const generatePasscode = () => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const code = String(10000000 + (arr[0] % 90000000));
    setDraft((prev) => ({ ...prev, hotspotPassword: code }));
  };

  const handleSyncWindows = async () => {
    setHotspotFeedback(null);
    const status = await onSyncFromWindows();
    if (status) {
      setDraft((prev) => ({
        ...prev,
        hotspotEnabled: status.enabled,
        hotspotSsid: status.ssid || prev.hotspotSsid,
        hotspotPassword: status.password || prev.hotspotPassword,
      }));
      setHotspotFeedback(
        status.supported
          ? `Synced live settings from Windows Mobile Hotspot (${status.ssid}).`
          : status.message || 'Checked hotspot status.'
      );
    }
  };

  const handleApplyWindowsNow = async () => {
    setHotspotFeedback(null);
    const res = await onApplyHotspotToWindows(
      draft.hotspotSsid,
      draft.hotspotPassword,
      draft.hotspotEnabled
    );
    setHotspotFeedback(
      res.message ||
        (res.ok
          ? 'Updated Windows Mobile Hotspot settings.'
          : 'Could not update Windows Mobile Hotspot.')
    );
  };

  const printPrefs = getShopPrintPreferences(draft);
  const bluetoothDraft: BluetoothSettings = sanitizeClientBluetoothSettings(
    draft.bluetoothSettings ?? DEFAULT_BLUETOOTH_SETTINGS
  );

  const updateBluetoothDraft = (patch: Partial<BluetoothSettings>) => {
    setDraft((prev) => ({
      ...prev,
      bluetoothSettings: {
        ...sanitizeClientBluetoothSettings(prev.bluetoothSettings ?? DEFAULT_BLUETOOTH_SETTINGS),
        ...patch,
      },
    }));
  };

  const handleBrowseBluetoothFolder = async () => {
    const pick = window.desktopApp?.pickBluetoothFolder;
    if (!pick) {
      setBtFeedback(
        'Native folder browser opens inside the Windows Desktop App (.exe), or type the folder path manually.'
      );
      return;
    }
    const chosen = await pick();
    if (chosen) {
      updateBluetoothDraft({ receiveFolder: chosen });
      setBtFeedback(null);
    }
  };

  const handleToggleBtRadio = async (enabled: boolean) => {
    setBtBusy(true);
    setBtFeedback(null);
    try {
      const res = await onToggleBluetoothPower(enabled);
      if (res.error) {
        setBtFeedback(res.error);
      } else {
        setBtFeedback(`Bluetooth radio is now ${enabled ? 'ON' : 'OFF'}.`);
      }
    } finally {
      setBtBusy(false);
    }
  };

  const handleOpenWinBluetoothSettings = async () => {
    try {
      const res = await fetch('/api/windows-bluetooth/open-settings', { method: 'POST' });
      if (!res.ok) {
        window.location.href = 'ms-settings:bluetooth';
      }
    } catch {
      window.location.href = 'ms-settings:bluetooth';
    }
  };

  const updatePrintPrefs = (patch: Partial<PrintPreferences>) => {
    setDraft((prev) => {
      const current = getShopPrintPreferences(prev);
      const nextPrefs: PrintPreferences = {
        ...current,
        ...patch,
        modulePrinters: patch.modulePrinters ?? current.modulePrinters,
      };
      const nextDefaultPaper: PaperSizeId =
        patch.defaultPaperSize !== undefined
          ? toLegacyPaperSize(patch.defaultPaperSize)
          : prev.defaultPaper;
      return {
        ...prev,
        defaultPaper: nextDefaultPaper,
        printPreferences: nextPrefs,
      };
    });
  };

  const updateModulePrinter = (key: ModulePrinterKey, value: string) => {
    updatePrintPrefs({
      modulePrinters: {
        ...printPrefs.modulePrinters,
        [key]: value,
      },
    });
  };

  const handleOpenDriverPreferences = async () => {
    setPrinterFeedback(null);
    const targetName =
      printPrefs.defaultPrinter ||
      printers.find((p) => p.isDefault)?.name ||
      printers[0]?.name ||
      '';
    const res = await openSystemPrinterPreferences(targetName);
    if (!res.ok) {
      setPrinterFeedback(
        res.error || 'Could not open Windows Printer Preferences dialog.'
      );
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft, { applyToWindows: tab === 'hotspot' });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleLogoFileSelected = (file: File) => {
    setLogoError(null);
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setLogoError('Please choose a PNG, JPG, WebP, or GIF image for your shop logo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        const maxDim = 512;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const pngDataUrl = canvas.toDataURL('image/png');
        setDraft((prev) => ({ ...prev, shopLogoDataUrl: pngDataUrl }));
      };
      img.onerror = () => {
        setLogoError('Could not read the selected image file.');
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadExe = async () => {
    if (downloadPercent !== null) return;
    if (!installerUnlocked || !installerUnlockToken) {
      onRequestInstallerUnlock?.();
      return;
    }
    setDownloadError(null);
    setDownloadPercent(0);
    try {
      await downloadWindowsSetupExe(({ percent }) => {
        setDownloadPercent(percent);
      }, installerUnlockToken);
    } catch (err) {
      if (err instanceof InstallerLockedError) {
        onInstallerLockRequired?.();
      } else {
        setDownloadError(
          err instanceof Error ? err.message : 'Failed to download Windows installer (.exe).'
        );
      }
    } finally {
      setDownloadPercent(null);
    }
  };

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="flex w-full max-w-4xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3 select-none" onClick={handleSecretTripleClick}>
            <div className="hidden sm:flex items-center gap-1" aria-hidden="true">
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
            </div>
            <div>
              <h2
                id="settings-modal-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Station &amp; Upload Portal Settings
              </h2>
              <p className="text-xs text-slate-500">
                Choose Studio Theme, configure shop defaults, control Windows Mobile Hotspot, and customize Upload Portal HTML
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close Settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-5 py-2">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'general'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            Shop &amp; Print Defaults
          </button>
          <button
            type="button"
            onClick={() => setTab('printer')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'printer'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Printer className="h-3.5 w-3.5" />
            Default Printer &amp; Modules
          </button>
          <button
            type="button"
            onClick={() => setTab('hotspot')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'hotspot'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            Hotspot &amp; Wi-Fi
          </button>
          <button
            type="button"
            onClick={() => setTab('bluetooth')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'bluetooth'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bluetooth className="h-3.5 w-3.5" />
            Bluetooth Settings
          </button>
          <button
            type="button"
            onClick={() => setTab('portal')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'portal'
                ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Upload Portal HTML
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'general' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl">
              <div>
                <label
                  htmlFor="settings-shop-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Shop Name
                </label>
                <input
                  id="settings-shop-name"
                  type="text"
                  value={draft.shopName}
                  onChange={(e) => setDraft((prev) => ({ ...prev, shopName: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandLogo
                    logoUrl={draft.shopLogoDataUrl}
                    alt={`${draft.shopName || 'Studio'} Logo Preview`}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Studio &amp; Splash Screen Logo
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Shown on the startup splash screen, top bar, and main dashboard. Upload your PNG/JPG logo or use the built-in studio emblem.
                    </p>
                    {logoError && (
                      <p className="mt-1 text-[11px] font-semibold text-red-600">{logoError}</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleLogoFileSelected(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-blue-600" />
                    {draft.shopLogoDataUrl ? 'Change Logo' : 'Add Logo'}
                  </button>
                  {draft.shopLogoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, shopLogoDataUrl: '' }))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Default
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="settings-default-printer-quick"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Default Printer
                </label>
                <div className="flex items-center gap-1.5">
                  {printersSupported && printers.length > 0 ? (
                    <select
                      id="settings-default-printer-quick"
                      value={printPrefs.defaultPrinter}
                      onChange={(e) => updatePrintPrefs({ defaultPrinter: e.target.value })}
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="">
                        System Default ({printers.find((p) => p.isDefault)?.displayName || 'Auto'})
                      </option>
                      {printPrefs.defaultPrinter &&
                        !printers.some((p) => p.name === printPrefs.defaultPrinter) && (
                          <option value={printPrefs.defaultPrinter}>
                            {printPrefs.defaultPrinter}
                          </option>
                        )}
                      {printers.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.displayName}
                          {p.isDefault ? ' (Default)' : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="settings-default-printer-quick"
                      type="text"
                      value={printPrefs.defaultPrinter}
                      onChange={(e) => updatePrintPrefs({ defaultPrinter: e.target.value })}
                      placeholder="System Default Printer (e.g. EPSON L3210 Series)"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  )}
                  <button
                    type="button"
                    onClick={loadPrinters}
                    disabled={printersLoading}
                    title="Refresh installed printers"
                    className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${printersLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="settings-default-paper"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Preference Default Size of Paper
                </label>
                <select
                  id="settings-default-paper"
                  value={printPrefs.defaultPaperSize}
                  onChange={(e) =>
                    updatePrintPrefs({
                      defaultPaperSize: e.target.value as PrinterPaperSizeId,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {PRINTER_PAPER_SIZE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="settings-paper-type"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Paper Type
                </label>
                <select
                  id="settings-paper-type"
                  value={printPrefs.paperType}
                  onChange={(e) =>
                    updatePrintPrefs({ paperType: e.target.value as PrinterPaperType })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {PRINTER_PAPER_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Colored or Black &amp; White
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-300 bg-slate-50 p-1">
                  {PRINTER_COLOR_MODE_OPTIONS.map((opt) => {
                    const active = printPrefs.colorMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updatePrintPrefs({ colorMode: opt.id as PrinterColorMode })}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="settings-print-quality"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Print Quality
                </label>
                <select
                  id="settings-print-quality"
                  value={printPrefs.quality}
                  onChange={(e) =>
                    updatePrintPrefs({ quality: e.target.value as PrinterQualityId })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {PRINTER_QUALITY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="settings-cut-guide"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Default RushID Cut Guide
                </label>
                <select
                  id="settings-cut-guide"
                  value={draft.defaultCutGuide}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      defaultCutGuide: e.target.value as CutGuideStyle,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  <option value="corner-marks">Corner Marks</option>
                  <option value="thin-border">Thin Border</option>
                  <option value="none">None</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="settings-b2b-scale"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Default B2B ID Scale
                </label>
                <div className="flex items-center gap-3 pt-1.5">
                  <input
                    id="settings-b2b-scale"
                    type="range"
                    min={1.0}
                    max={1.25}
                    step={0.05}
                    value={draft.defaultB2BScale}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, defaultB2BScale: Number(e.target.value) }))
                    }
                    className="flex-1 accent-blue-600"
                  />
                  <span className="w-12 font-mono text-xs tabular-nums font-semibold text-slate-700">
                    {draft.defaultB2BScale.toFixed(2)}×
                  </span>
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Default Printer Per Module
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Assign different printers for Rush ID, Document Print, B2B ID, Polaroid, and Photobooth.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('printer')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600" />
                  Configure Module Printers
                </button>
              </div>

              <div className="sm:col-span-2 pt-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  <Palette className="h-3.5 w-3.5 text-blue-600" />
                  <span>Studio Theme (Dashboard &amp; All Modules)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {STUDIO_THEMES.map((t) => {
                    const selected = resolveUiTheme(draft.uiTheme) === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, uiTheme: t.id }))}
                        className={`flex flex-col items-start gap-2 rounded-lg border-2 p-2.5 text-left transition-all ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-blue-500'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span
                            className="h-5 w-9 rounded border border-slate-300"
                            style={{
                              background: `linear-gradient(135deg, ${t.primarySwatch} 48%, ${t.accentSwatch} 100%)`,
                            }}
                          />
                          {selected && <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900">{t.name}</div>
                          <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                            {t.tagline}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {typeof window !== 'undefined' && !window.desktopApp?.isDesktop && installerAvailable && (
                <div
                  onClick={handleSecretTripleClick}
                  className="sm:col-span-2 space-y-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 select-none"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Windows Desktop App (.exe Setup Installer)
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        Install offline on Windows 10/11 (works on both 32-bit and 64-bit PCs) — automatic built-in Mobile Hotspot and direct Windows Printer selection run behind the scenes.
                      </p>
                    </div>
                    {installerUnlocked && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDownloadExe();
                          }}
                          disabled={downloadPercent !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-70 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadPercent !== null
                            ? `Downloading ${downloadPercent}%`
                            : `Download Setup (.exe)${
                                installerSizeBytes > 0
                                  ? ` · ${Math.round(installerSizeBytes / (1024 * 1024))} MB`
                                  : ''
                              }`}
                        </button>
                        {onLockInstaller && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLockInstaller();
                            }}
                            title="Lock installer link"
                            aria-label="Lock installer link"
                            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Lock className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {downloadError && installerUnlocked && (
                    <p className="text-[11px] font-semibold text-amber-800">{downloadError}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'printer' && (
            <div className="space-y-4 max-w-3xl">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Windows Printer Detection &amp; Preferences
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {printersSupported
                      ? printers.length > 0
                        ? `Detected ${printers.length} printer(s) installed on this Windows PC.`
                        : 'No Windows printers reported yet. Click Refresh Printers after plugging in USB printer.'
                      : 'Running in cloud browser preview. Live Windows printer list activates automatically inside the Windows Desktop App (.exe).'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadPrinters}
                    disabled={printersLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${printersLoading ? 'animate-spin' : ''}`} />
                    Refresh Printers
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenDriverPreferences}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Windows Driver Preferences
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="settings-global-printer"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Global Default Printer (Used unless a module overrides below)
                  </label>
                  {printersSupported && printers.length > 0 ? (
                    <select
                      id="settings-global-printer"
                      value={printPrefs.defaultPrinter}
                      onChange={(e) => updatePrintPrefs({ defaultPrinter: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="">
                        Use Windows System Default (
                        {printers.find((p) => p.isDefault)?.displayName || 'Auto'})
                      </option>
                      {printPrefs.defaultPrinter &&
                        !printers.some((p) => p.name === printPrefs.defaultPrinter) && (
                          <option value={printPrefs.defaultPrinter}>
                            {printPrefs.defaultPrinter}
                          </option>
                        )}
                      {printers.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.displayName}
                          {p.description ? ` — ${p.description}` : ''}
                          {p.isDefault ? ' (System Default)' : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="settings-global-printer"
                      type="text"
                      value={printPrefs.defaultPrinter}
                      onChange={(e) => updatePrintPrefs({ defaultPrinter: e.target.value })}
                      placeholder="Leave blank for System Default Printer, or enter printer name"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  )}
                </div>

                <div>
                  <label
                    htmlFor="settings-pref-paper-size"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Preference Default Size of Paper
                  </label>
                  <select
                    id="settings-pref-paper-size"
                    value={printPrefs.defaultPaperSize}
                    onChange={(e) =>
                      updatePrintPrefs({
                        defaultPaperSize: e.target.value as PrinterPaperSizeId,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    {PRINTER_PAPER_SIZE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="settings-pref-paper-type"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Paper Type
                  </label>
                  <select
                    id="settings-pref-paper-type"
                    value={printPrefs.paperType}
                    onChange={(e) =>
                      updatePrintPrefs({ paperType: e.target.value as PrinterPaperType })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    {PRINTER_PAPER_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Colored or Black &amp; White
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-300 bg-slate-50 p-1">
                    {PRINTER_COLOR_MODE_OPTIONS.map((opt) => {
                      const active = printPrefs.colorMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updatePrintPrefs({ colorMode: opt.id as PrinterColorMode })
                          }
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'text-slate-700 hover:bg-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-pref-quality"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Quality
                  </label>
                  <select
                    id="settings-pref-quality"
                    value={printPrefs.quality}
                    onChange={(e) =>
                      updatePrintPrefs({ quality: e.target.value as PrinterQualityId })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    {PRINTER_QUALITY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Direct Print Mode (Desktop App)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      When ON, clicking Print sends directly to your selected printer without opening the Windows print dialog first.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={printPrefs.silentPrint}
                    onClick={() => updatePrintPrefs({ silentPrint: !printPrefs.silentPrint })}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                      printPrefs.silentPrint
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-300 text-slate-800'
                    }`}
                  >
                    {printPrefs.silentPrint ? 'Direct Print ON' : 'Show Dialog'}
                  </button>
                </div>
              </div>

              {/* Per-Module Default Printer Assignment */}
              <div className="space-y-2.5 pt-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Default Printer Per Module
                </div>
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                  {MODULE_PRINTER_MODULES.map((mod) => {
                    const currentVal = printPrefs.modulePrinters?.[mod.key] ?? '';
                    return (
                      <div
                        key={mod.key}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-[160px]">
                          <div className="text-xs font-bold text-slate-900">{mod.label}</div>
                          <div className="text-[11px] text-slate-500">{mod.hint}</div>
                        </div>
                        <div className="w-full sm:w-72">
                          {printersSupported && printers.length > 0 ? (
                            <select
                              aria-label={`${mod.label} Default Printer`}
                              value={currentVal}
                              onChange={(e) => updateModulePrinter(mod.key, e.target.value)}
                              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                            >
                              <option value="">
                                Use Global Default (
                                {printPrefs.defaultPrinter ||
                                  printers.find((p) => p.isDefault)?.displayName ||
                                  'System Default'}
                                )
                              </option>
                              {currentVal &&
                                !printers.some((p) => p.name === currentVal) && (
                                  <option value={currentVal}>{currentVal}</option>
                                )}
                              {printers.map((p) => (
                                <option key={p.name} value={p.name}>
                                  {p.displayName}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              aria-label={`${mod.label} Default Printer`}
                              type="text"
                              value={currentVal}
                              onChange={(e) => updateModulePrinter(mod.key, e.target.value)}
                              placeholder={`Global Default (${printPrefs.defaultPrinter || 'System Default'})`}
                              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {printerFeedback && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {printerFeedback}
                </p>
              )}
            </div>
          )}

          {tab === 'hotspot' && (
            <div className="space-y-4 max-w-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-900">Windows Mobile Hotspot Power</div>
                  <div className="text-[11px] text-slate-500">
                    {windowsHotspot?.supported
                      ? 'Connected to Windows PC · Controls live Windows 10/11 Mobile Hotspot'
                      : 'Cloud preview is not connected to your Windows PC yet'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSyncWindows}
                    disabled={hotspotBusy}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Sync from PC
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.hotspotEnabled}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, hotspotEnabled: !prev.hotspotEnabled }))
                    }
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      draft.hotspotEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-300 text-slate-800'
                    }`}
                  >
                    {draft.hotspotEnabled ? 'Hotspot ON' : 'Hotspot OFF'}
                  </button>
                </div>
              </div>

              {windowsHotspot && !windowsHotspot.supported && (
                <div
                  onClick={handleSecretTripleClick}
                  className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 select-none"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <div className="font-bold">Direct Windows Control via Desktop App (.exe)</div>
                      <p className="mt-0.5 text-[11px] text-amber-900 leading-relaxed">
                        In the installed Windows Desktop App (.exe), Mobile Hotspot updates apply automatically in the background without extra downloads. While previewing in a cloud browser, open Windows Mobile Hotspot Settings directly:
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {typeof window !== 'undefined' &&
                      !window.desktopApp?.isDesktop &&
                      installerAvailable &&
                      installerUnlocked && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDownloadExe();
                          }}
                          disabled={downloadPercent !== null}
                          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-70 whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadPercent !== null
                            ? `Downloading ${downloadPercent}%`
                            : `Install Windows (.exe)${
                                installerSizeBytes > 0
                                  ? ` · ${Math.round(installerSizeBytes / (1024 * 1024))} MB`
                                  : ''
                              }`}
                        </button>
                      )}
                    <a
                      href="ms-settings:network-mobilehotspot"
                      className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open Windows Hotspot Settings
                    </a>
                    <button
                      type="button"
                      onClick={handleSyncWindows}
                      disabled={hotspotBusy}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh Status
                    </button>
                  </div>
                  {downloadError && (
                    <p className="text-[11px] font-semibold text-amber-900">{downloadError}</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="settings-hotspot-ssid"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Hotspot Network Name (SSID)
                  </label>
                  <input
                    id="settings-hotspot-ssid"
                    type="text"
                    maxLength={32}
                    value={draft.hotspotSsid}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, hotspotSsid: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-hotspot-security"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Wi-Fi Security
                  </label>
                  <select
                    id="settings-hotspot-security"
                    value={draft.hotspotSecurity}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        hotspotSecurity: e.target.value as 'WPA' | 'nopass',
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="WPA">WPA / WPA2 Password (Windows Standard)</option>
                    <option value="nopass">Open Network (QR Only)</option>
                  </select>
                </div>

                {draft.hotspotSecurity === 'WPA' && (
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="settings-hotspot-pass"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                    >
                      Wi-Fi Password (8–63 characters for Windows Hotspot)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="settings-hotspot-pass"
                        type="text"
                        maxLength={63}
                        value={draft.hotspotPassword}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, hotspotPassword: e.target.value }))
                        }
                        className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={generatePasscode}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        New Code
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyWindowsNow}
                        disabled={hotspotBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        Apply to Windows Hotspot
                      </button>
                    </div>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label
                    htmlFor="settings-portal-base"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Custom Portal Base URL (Optional)
                  </label>
                  <input
                    id="settings-portal-base"
                    type="url"
                    value={draft.portalBaseUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, portalBaseUrl: e.target.value }))
                    }
                    placeholder="Leave blank to auto-detect Windows Hotspot IP (192.168.137.1:3000)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  {windowsHotspot && windowsHotspot.lanUrls.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span>Detected PC addresses:</span>
                      {windowsHotspot.lanUrls.slice(0, 3).map((url) => (
                        <button
                          key={url}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, portalBaseUrl: url }))
                          }
                          className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:border-blue-600 hover:text-blue-600"
                        >
                          {url}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {(hotspotFeedback || windowsHotspot?.message) && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {hotspotFeedback || windowsHotspot?.message}
                </p>
              )}
            </div>
          )}

          {tab === 'bluetooth' && (
            <div className="space-y-4 max-w-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Windows Bluetooth Receiver &amp; Radio
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {windowsBluetooth?.supported
                      ? `PC Adapter: ${windowsBluetooth.adapterPresent ? 'Detected' : 'Not detected'} · Radio: ${windowsBluetooth.radioState}`
                      : 'Cloud preview runs on Linux. Full Windows Bluetooth transfer runs inside the Windows Desktop App (.exe).'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onRefreshBluetooth()}
                    disabled={btBusy}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenWinBluetoothSettings()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Windows Bluetooth
                  </button>
                  {windowsBluetooth?.supported && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={windowsBluetooth.radioState === 'On'}
                      disabled={btBusy}
                      onClick={() =>
                        void handleToggleBtRadio(windowsBluetooth.radioState !== 'On')
                      }
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-50 ${
                        windowsBluetooth.radioState === 'On'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-300 text-slate-800'
                      }`}
                    >
                      {windowsBluetooth.radioState === 'On' ? 'Bluetooth ON' : 'Turn Bluetooth ON'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="settings-bt-device-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    PC Bluetooth Display Name
                  </label>
                  <input
                    id="settings-bt-device-name"
                    type="text"
                    maxLength={64}
                    value={bluetoothDraft.deviceName}
                    onChange={(e) => updateBluetoothDraft({ deviceName: e.target.value })}
                    placeholder={windowsBluetooth?.deviceName || 'Auto-detect Windows PC Name'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-bt-receive-folder"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Bluetooth Receive Watch Folder
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="settings-bt-receive-folder"
                      type="text"
                      maxLength={260}
                      value={bluetoothDraft.receiveFolder}
                      onChange={(e) => updateBluetoothDraft({ receiveFolder: e.target.value })}
                      placeholder={
                        windowsBluetooth?.receiveFolder || 'Default (Downloads\\SimpleRushID-Bluetooth)'
                      }
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleBrowseBluetoothFolder()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-blue-600" />
                      Browse
                    </button>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Auto-Open Windows Bluetooth Receive (fsquirt.exe)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Automatically starts Windows Bluetooth File Transfer in Receive mode whenever you click Via Bluetooth.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={bluetoothDraft.autoLaunchFsquirt}
                    onClick={() =>
                      updateBluetoothDraft({
                        autoLaunchFsquirt: !bluetoothDraft.autoLaunchFsquirt,
                      })
                    }
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                      bluetoothDraft.autoLaunchFsquirt
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-300 text-slate-800'
                    }`}
                  >
                    {bluetoothDraft.autoLaunchFsquirt ? 'Auto-Open ON' : 'Manual'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Auto-Import Received Files into Print Queue
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Watches the Bluetooth folder (plus Downloads/Documents on Windows) while the Waiting window is open so incoming photos load automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={bluetoothDraft.autoImportReceived}
                    onClick={() =>
                      updateBluetoothDraft({
                        autoImportReceived: !bluetoothDraft.autoImportReceived,
                      })
                    }
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                      bluetoothDraft.autoImportReceived
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-300 text-slate-800'
                    }`}
                  >
                    {bluetoothDraft.autoImportReceived ? 'Auto-Import ON' : 'Manual'}
                  </button>
                </div>
              </div>

              {windowsBluetooth && windowsBluetooth.pairedDevices.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Paired Bluetooth Devices ({windowsBluetooth.pairedDevices.length})
                  </div>
                  <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                    {windowsBluetooth.pairedDevices.map((dev) => (
                      <div
                        key={dev.name}
                        className="flex items-center justify-between px-3.5 py-2 text-xs"
                      >
                        <span className="font-semibold text-slate-800">{dev.name}</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {dev.connected ? 'Ready' : 'Paired'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {onOpenBluetoothWaiting && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Test Bluetooth Waiting Window
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Open the Waiting to Receive File window right now to receive customer files over Bluetooth.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenBluetoothWaiting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700 whitespace-nowrap"
                  >
                    <Bluetooth className="h-3.5 w-3.5" />
                    Open Waiting Window
                  </button>
                </div>
              )}

              {(btFeedback || windowsBluetooth?.message) && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {btFeedback || windowsBluetooth?.message}
                </p>
              )}
            </div>
          )}

          {tab === 'portal' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 h-full">
              <div className="flex flex-col space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Custom Upload Portal HTML
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, portalCustomHtml: DEFAULT_PORTAL_HTML }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Default HTML
                  </button>
                </div>

                <textarea
                  aria-label="Custom Upload Portal HTML"
                  value={draft.portalCustomHtml}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, portalCustomHtml: e.target.value }))
                  }
                  spellCheck={false}
                  rows={16}
                  className="w-full flex-1 rounded-lg border border-slate-300 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100 focus:border-blue-500 focus:outline-none"
                />

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Use <code className="font-mono text-slate-700">{'{{SHOP_NAME}}'}</code> for your shop title and keep{' '}
                  <code className="font-mono text-slate-700">#portal-file-input</code> +{' '}
                  <code className="font-mono text-slate-700">#portal-upload-btn</code> (or any{' '}
                  <code className="font-mono text-slate-700">&lt;input type=&quot;file&quot;&gt;</code>). The upload script is attached automatically at <code className="font-mono text-slate-700">/portal</code>.
                </p>
              </div>

              <div className="flex flex-col space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Live Mobile Portal Preview
                </span>
                <div className="flex-1 overflow-hidden rounded-xl border border-slate-300 bg-slate-100 min-h-[360px]">
                  <iframe
                    title="Upload Portal Live Preview"
                    sandbox="allow-forms"
                    srcDoc={previewSrcDoc}
                    className="h-full w-full min-h-[360px] border-0 bg-white"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Check className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
};
