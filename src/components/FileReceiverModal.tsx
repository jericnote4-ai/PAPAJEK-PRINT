import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bluetooth,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  QrCode,
  RefreshCw,
  Settings,
  Trash2,
  Upload,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ReceivedFileItem,
  ShopSettings,
  WindowsBluetoothStatus,
  WindowsHotspotStatus,
} from '../types/rushId';
import { useTripleClickTrigger } from '../utils/tripleClick';
import {
  InstallerLockedError,
  downloadWindowsSetupExe,
} from '../utils/windowsSetupDownload';
import { QrCodeBox } from './QrCodeBox';

type ReceiverView = 'chooser' | 'hotspot' | 'send-file';

interface FileReceiverModalProps {
  open: boolean;
  shopSettings: ShopSettings;
  windowsHotspot: WindowsHotspotStatus | null;
  bluetoothStatus: WindowsBluetoothStatus | null;
  hotspotBusy: boolean;
  hotspotNotice: string | null;
  installerAvailable?: boolean;
  installerSizeBytes?: number;
  installerUnlocked?: boolean;
  installerUnlockToken?: string;
  onRequestInstallerUnlock?: () => void;
  onInstallerLockRequired?: () => void;
  receivedFiles: ReceivedFileItem[];
  onRefreshFiles: () => void;
  onRefreshHotspot: () => void;
  onAddLocalFiles: (files: ReceivedFileItem[]) => void;
  onDeleteFile: (id: string) => void;
  onClearFiles: () => void;
  onToggleHotspot: (enabled: boolean) => Promise<void> | void;
  onConfigureHotspot: (ssid: string, password: string) => Promise<boolean>;
  onSelectPortalBaseUrl: (baseUrl: string) => Promise<void> | void;
  onOpenBluetooth: () => void;
  onOpenSettings: (
    initialTab?: 'general' | 'printer' | 'hotspot' | 'bluetooth' | 'portal'
  ) => void;
  onSendToRushId: (file: ReceivedFileItem) => void;
  onSendToDocument: (file: ReceivedFileItem) => void;
  onSendToPolaroid: (file: ReceivedFileItem) => void;
  onSendToPhotobooth: (file: ReceivedFileItem) => void;
  onClose: () => void;
}

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const FileReceiverModal: React.FC<FileReceiverModalProps> = ({
  open,
  shopSettings,
  windowsHotspot,
  bluetoothStatus,
  hotspotBusy,
  hotspotNotice,
  installerAvailable = false,
  installerSizeBytes = 0,
  installerUnlocked = false,
  installerUnlockToken = '',
  onRequestInstallerUnlock,
  onInstallerLockRequired,
  receivedFiles,
  onRefreshFiles,
  onRefreshHotspot,
  onAddLocalFiles,
  onDeleteFile,
  onClearFiles,
  onToggleHotspot,
  onConfigureHotspot,
  onSelectPortalBaseUrl,
  onOpenBluetooth,
  onOpenSettings,
  onSendToRushId,
  onSendToDocument,
  onSendToPolaroid,
  onSendToPhotobooth,
  onClose,
}) => {
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const [view, setView] = useState<ReceiverView>('chooser');
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Inline Windows Hotspot SSID/Password editor
  const [editingHotspot, setEditingHotspot] = useState<boolean>(false);
  const [draftSsid, setDraftSsid] = useState<string>(shopSettings.hotspotSsid);
  const [draftPassword, setDraftPassword] = useState<string>(shopSettings.hotspotPassword);
  const [formError, setFormError] = useState<string | null>(null);
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setView('chooser');
    setCopiedKey(null);
    setEditingHotspot(false);
    setFormError(null);
    onRefreshFiles();
    onRefreshHotspot();
  }, [open, onRefreshFiles, onRefreshHotspot]);

  useEffect(() => {
    if (!editingHotspot) {
      setDraftSsid(shopSettings.hotspotSsid);
      setDraftPassword(shopSettings.hotspotPassword);
    }
  }, [shopSettings.hotspotSsid, shopSettings.hotspotPassword, editingHotspot]);

  const wifiQrValue = useMemo(() => {
    const ssid = escapeWifiField(shopSettings.hotspotSsid || 'SimpleRushID-Hotspot');
    if (shopSettings.hotspotSecurity === 'nopass' || !shopSettings.hotspotPassword) {
      return `WIFI:T:nopass;S:${ssid};;`;
    }
    const pass = escapeWifiField(shopSettings.hotspotPassword);
    return `WIFI:T:WPA;S:${ssid};P:${pass};;`;
  }, [shopSettings.hotspotSsid, shopSettings.hotspotPassword, shopSettings.hotspotSecurity]);

  const portalUrl = useMemo(() => {
    const rawBase = shopSettings.portalBaseUrl.trim().replace(/\/+$/, '');
    const safeCustomBase = /^https?:\/\/[^\s"'<>]+$/i.test(rawBase) ? rawBase : '';
    const autoHostIp =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
      windowsHotspot?.hotspotIp
        ? `http://${windowsHotspot.hotspotIp}:${window.location.port || '3000'}`
        : '';
    const origin =
      safeCustomBase ||
      autoHostIp ||
      (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');
    return `${origin}/portal`;
  }, [shopSettings.portalBaseUrl, windowsHotspot?.hotspotIp]);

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

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const generateDraftPasscode = () => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    setDraftPassword(String(10000000 + (arr[0] % 90000000)));
    setFormError(null);
  };

  const handleApplyHotspotCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSsid = draftSsid.trim();
    if (cleanSsid.length < 1 || cleanSsid.length > 32) {
      setFormError('Hotspot name (SSID) must be 1 to 32 characters.');
      return;
    }
    if (draftPassword.length < 8 || draftPassword.length > 63) {
      setFormError('Windows Mobile Hotspot requires an 8 to 63 character password.');
      return;
    }
    setFormError(null);
    const ok = await onConfigureHotspot(cleanSsid, draftPassword);
    if (ok) {
      setEditingHotspot(false);
    }
  };

  const handleLocalFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        if (typeof dataUrl !== 'string') return;
        const lower = file.name.toLowerCase();
        const kind: ReceivedFileItem['kind'] = file.type.startsWith('image/')
          ? 'image'
          : file.type === 'application/pdf' || lower.endsWith('.pdf')
            ? 'pdf'
            : file.type.startsWith('text/') || /\.(txt|md|csv|log)$/i.test(lower)
              ? 'text'
              : 'other';
        onAddLocalFiles([
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            dataUrl,
            receivedAt: new Date().toISOString(),
            kind,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const renderReceivedQueue = () => (
    <div className="space-y-2.5 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="font-semibold uppercase tracking-wider text-slate-500">
            Received Files
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-700">
            {receivedFiles.length} file{receivedFiles.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => localInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Upload className="h-3 w-3" />
            Add Local File
          </button>
          <button
            type="button"
            onClick={onRefreshFiles}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
          {receivedFiles.length > 0 && (
            <button
              type="button"
              onClick={onClearFiles}
              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {receivedFiles.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
          Waiting for customer uploads. Open <strong className="text-slate-700">Send File</strong> for the Upload Portal QR or add a local file.
        </div>
      ) : (
        <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {receivedFiles.map((file) => (
            <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {file.kind === 'image' ? (
                  <img
                    src={file.dataUrl}
                    alt={file.name}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded border border-slate-200 object-cover shrink-0"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded border border-slate-200 bg-slate-100 text-slate-600 shrink-0">
                    <FileText className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-900">{file.name}</div>
                  <div className="font-mono text-[11px] tabular-nums text-slate-500">
                    {formatBytes(file.sizeBytes)} · {file.kind.toUpperCase()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {file.kind === 'image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onSendToRushId(file)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-600 transition-colors whitespace-nowrap"
                    >
                      RushID
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToPolaroid(file)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-600 transition-colors whitespace-nowrap"
                    >
                      Polaroid
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToPhotobooth(file)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-600 transition-colors whitespace-nowrap"
                    >
                      Photobooth
                    </button>
                  </>
                )}
                {(file.kind === 'image' || file.kind === 'pdf' || file.kind === 'text') && (
                  <button
                    type="button"
                    onClick={() => onSendToDocument(file)}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-600 transition-colors whitespace-nowrap"
                  >
                    Document
                  </button>
                )}
                <a
                  href={file.dataUrl}
                  download={file.name}
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  aria-label={`Download ${file.name}`}
                  title="Download file"
                >
                  <Download className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => onDeleteFile(file.id)}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Delete ${file.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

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
      aria-labelledby="file-receiver-title"
    >
      <input
        ref={localInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,application/pdf,text/plain"
        onChange={(e) => {
          if (e.target.files?.length) handleLocalFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="flex w-full max-w-2xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1" aria-hidden="true">
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
            </div>
            <div>
              <h2
                id="file-receiver-title"
                className="font-display text-base font-bold text-slate-900"
              >
                {view === 'chooser'
                  ? 'Receive File'
                  : view === 'hotspot'
                    ? 'Via WIFI · Hotspot & Wi-Fi QR'
                    : 'Via WIFI · Upload Portal QR'}
              </h2>
              <p className="text-xs text-slate-500">
                {view === 'chooser'
                  ? 'Choose Via WIFI or Via Bluetooth to receive customer photos and documents'
                  : view === 'hotspot'
                    ? 'Scan the Wi-Fi QR code, control Windows Mobile Hotspot, then open Upload Portal QR'
                    : 'Scan the Upload Portal QR code to send photos or documents straight to this station'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close File Receiver"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {view !== 'chooser' && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setView('send-file')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  view === 'send-file'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <QrCode className="h-3.5 w-3.5 text-blue-600" />
                Upload Portal QR (Send File)
              </button>
              <button
                type="button"
                onClick={() => setView('hotspot')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  view === 'hotspot'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                Hotspot Setup ({shopSettings.hotspotEnabled ? 'ON' : 'OFF'})
              </button>
            </div>
          )}

          {view === 'chooser' && (
            <>
              {isConnected && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
                  <span className="font-semibold">
                    Connected to {shopSettings.hotspotSsid} — ready to receive via Wi-Fi Portal QR
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsConnected(false)}
                    className="text-[11px] font-semibold underline hover:text-emerald-950"
                  >
                    Clear
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setView('send-file')}
                  className="group flex flex-col items-start justify-between gap-4 rounded-xl border-2 border-slate-200 bg-white p-5 text-left transition-all hover:border-blue-600 hover:shadow-[0_10px_24px_-8px_rgba(37,99,235,0.2)]"
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-900 text-white group-hover:bg-blue-600 transition-colors">
                      {shopSettings.hotspotEnabled ? (
                        <Wifi className="h-6 w-6" />
                      ) : (
                        <WifiOff className="h-6 w-6" />
                      )}
                    </div>
                    <span className="font-mono text-xs font-semibold text-blue-600">
                      {shopSettings.hotspotEnabled ? 'Hotspot ON' : 'Upload Portal'}
                    </span>
                  </div>
                  <div>
                    <div className="font-display text-base font-bold text-slate-900">
                      Via WIFI
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Scan Hotspot Wi-Fi QR &amp; Upload Portal QR so phones send photos and documents over Wi-Fi.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenBluetooth}
                  className="group flex flex-col items-start justify-between gap-4 rounded-xl border-2 border-slate-200 bg-white p-5 text-left transition-all hover:border-blue-600 hover:shadow-[0_10px_24px_-8px_rgba(37,99,235,0.2)]"
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-900 text-white group-hover:bg-blue-600 transition-colors">
                      <Bluetooth className="h-6 w-6" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-600">
                      {bluetoothStatus?.supported
                        ? bluetoothStatus.radioState === 'On'
                          ? 'Bluetooth ON'
                          : `Radio ${bluetoothStatus.radioState}`
                        : 'Bluetooth Receive'}
                    </span>
                  </div>
                  <div>
                    <div className="font-display text-base font-bold text-slate-900">
                      Via Bluetooth
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Open the Waiting to Receive File window and accept incoming files sent via Bluetooth.
                    </p>
                  </div>
                </button>
              </div>

              {renderReceivedQueue()}
            </>
          )}

          {view === 'hotspot' && (
            <div className="flex flex-col items-center space-y-5">
              {/* Scannable Wi-Fi QR */}
              <div className="flex flex-col items-center gap-2">
                <QrCodeBox
                  value={wifiQrValue}
                  size={196}
                  dimmed={!shopSettings.hotspotEnabled}
                  alt={`Wi-Fi QR Code for ${shopSettings.hotspotSsid}`}
                />
                {!shopSettings.hotspotEnabled && (
                  <p className="text-xs font-semibold text-amber-700">
                    Hotspot is currently OFF — turn ON below so customers can connect
                  </p>
                )}
              </div>

              {/* Hotspot ON / OFF Toggle + Windows Mobile Hotspot Info & Editor */}
              <div className="w-full max-w-md space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <span>Windows Mobile Hotspot</span>
                      {windowsHotspot?.supported && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                          <Users className="h-3 w-3" />
                          {windowsHotspot.clientCount}/{windowsHotspot.maxClientCount}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {windowsHotspot?.supported
                        ? shopSettings.hotspotEnabled
                          ? 'Live Windows PC Hotspot ON'
                          : 'Live Windows PC Hotspot OFF'
                        : shopSettings.hotspotEnabled
                          ? 'Hotspot ON · QR & credentials ready'
                          : 'Hotspot OFF · QR sharing paused'}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shopSettings.hotspotEnabled}
                    disabled={hotspotBusy}
                    onClick={() => onToggleHotspot(!shopSettings.hotspotEnabled)}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                      shopSettings.hotspotEnabled
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-300 text-slate-800 hover:bg-slate-400'
                    }`}
                  >
                    {shopSettings.hotspotEnabled ? (
                      <>
                        <Wifi className="h-3.5 w-3.5" />
                        {hotspotBusy ? 'Updating...' : 'Hotspot ON'}
                      </>
                    ) : (
                      <>
                        <WifiOff className="h-3.5 w-3.5" />
                        {hotspotBusy ? 'Updating...' : 'Hotspot OFF'}
                      </>
                    )}
                  </button>
                </div>

                {!editingHotspot ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-medium">Network (SSID)</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900">
                          {shopSettings.hotspotSsid}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText('ssid', shopSettings.hotspotSsid)}
                          className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:text-slate-900"
                          aria-label="Copy Wi-Fi SSID"
                        >
                          {copiedKey === 'ssid' ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-medium">Wi-Fi Password</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {shopSettings.hotspotSecurity === 'nopass'
                            ? 'Open (No Password)'
                            : showPassword
                              ? shopSettings.hotspotPassword
                              : '••••••••'}
                        </span>
                        {shopSettings.hotspotSecurity !== 'nopass' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:text-slate-900"
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                              {showPassword ? (
                                <EyeOff className="h-3 w-3" />
                              ) : (
                                <Eye className="h-3 w-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => copyText('pass', shopSettings.hotspotPassword)}
                              className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:text-slate-900"
                              aria-label="Copy Wi-Fi password"
                            >
                              {copiedKey === 'pass' ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 text-[11px]">
                      <button
                        type="button"
                        onClick={onRefreshHotspot}
                        disabled={hotspotBusy}
                        className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Sync from PC
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDraftSsid(shopSettings.hotspotSsid);
                          setDraftPassword(shopSettings.hotspotPassword);
                          setFormError(null);
                          setEditingHotspot(true);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                      >
                        <Edit3 className="h-3 w-3" />
                        Change Name / Password
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleApplyHotspotCredentials} className="space-y-2.5 text-xs">
                    <div>
                      <label
                        htmlFor="quick-hotspot-ssid"
                        className="block text-[11px] font-semibold text-slate-600 mb-1"
                      >
                        New Hotspot Name (SSID)
                      </label>
                      <input
                        id="quick-hotspot-ssid"
                        type="text"
                        maxLength={32}
                        value={draftSsid}
                        onChange={(e) => setDraftSsid(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="quick-hotspot-pass"
                        className="block text-[11px] font-semibold text-slate-600 mb-1"
                      >
                        New Wi-Fi Password (8–63 characters)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id="quick-hotspot-pass"
                          type="text"
                          maxLength={63}
                          value={draftPassword}
                          onChange={(e) => setDraftPassword(e.target.value)}
                          className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={generateDraftPasscode}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          Random
                        </button>
                      </div>
                    </div>

                    {formError && (
                      <p className="text-[11px] font-semibold text-red-600">{formError}</p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHotspot(false);
                          setFormError(null);
                        }}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={hotspotBusy}
                        className="rounded-md bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                      >
                        {hotspotBusy ? 'Applying...' : 'Apply to Hotspot'}
                      </button>
                    </div>
                  </form>
                )}

                {(hotspotNotice || windowsHotspot?.message) && (
                  <p className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600 leading-relaxed">
                    {hotspotNotice || windowsHotspot?.message}
                  </p>
                )}

                {windowsHotspot?.supported && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900">
                    <span className="font-semibold">
                      Connected to Windows PC · Changes apply directly to Windows Mobile Hotspot
                    </span>
                  </div>
                )}

                {windowsHotspot && !windowsHotspot.supported && (
                  <div
                    onClick={handleSecretTripleClick}
                    className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-950 select-none"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <div>
                        <div className="font-bold">Automatic on Windows App (.exe)</div>
                        <p className="mt-1 text-amber-900 leading-relaxed">
                          The Windows Desktop App (.exe) controls Windows Mobile Hotspot automatically behind the scenes with nothing extra to download. From a cloud browser, open Windows Hotspot Settings directly:
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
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
                            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-70 whitespace-nowrap"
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
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open Windows Hotspot Settings
                      </a>
                      <button
                        type="button"
                        onClick={onRefreshHotspot}
                        disabled={hotspotBusy}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Refresh Status
                      </button>
                    </div>
                    {downloadError && (
                      <p className="font-semibold text-amber-900">{downloadError}</p>
                    )}
                  </div>
                )}
              </div>

              {/* I AM CONNECTED primary button -> back to Two Buttons */}
              <div className="flex w-full max-w-md items-center gap-3">
                <button
                  type="button"
                  onClick={() => setView('chooser')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsConnected(true);
                    setView('send-file');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  <Check className="h-4 w-4" />
                  I AM CONNECTED · OPEN PORTAL QR
                </button>
              </div>
            </div>
          )}

          {view === 'send-file' && (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-3">
                <QrCodeBox
                  value={portalUrl}
                  size={196}
                  alt="Upload Portal QR Code"
                />

                <div className="flex flex-wrap items-center justify-center gap-2 max-w-full">
                  <span className="truncate max-w-xs sm:max-w-md rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-700">
                    {portalUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('portal', portalUrl)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    {copiedKey === 'portal' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </>
                    )}
                  </button>
                  <a
                    href={portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Portal
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenSettings('portal')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Customize HTML
                  </button>
                </div>

                {windowsHotspot && windowsHotspot.lanUrls.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-slate-500">
                    <span>Detected PC Hotspot / LAN addresses:</span>
                    {windowsHotspot.lanUrls.slice(0, 3).map((lanUrl) => (
                      <button
                        key={lanUrl}
                        type="button"
                        onClick={() => onSelectPortalBaseUrl(lanUrl)}
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:border-blue-600 hover:text-blue-600"
                      >
                        {lanUrl}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {renderReceivedQueue()}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          {view !== 'chooser' ? (
            <button
              type="button"
              onClick={() => setView('chooser')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Two Options
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenSettings('portal')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <Settings className="h-3.5 w-3.5" />
                Wi-Fi &amp; Portal Settings
              </button>
              <button
                type="button"
                onClick={() => onOpenSettings('bluetooth')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <Bluetooth className="h-3.5 w-3.5 text-blue-600" />
                Bluetooth Settings
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
