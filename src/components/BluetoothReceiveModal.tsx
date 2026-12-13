import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bluetooth,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Radio,
  RefreshCw,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ReceivedFileItem, ShopSettings, WindowsBluetoothStatus } from '../types/rushId';

interface BluetoothReceiveModalProps {
  open: boolean;
  shopSettings: ShopSettings;
  bluetoothStatus: WindowsBluetoothStatus | null;
  receivedFiles: ReceivedFileItem[];
  onRefreshBluetooth: () => Promise<WindowsBluetoothStatus | null>;
  onRefreshFiles: () => void;
  onAddLocalFiles: (files: ReceivedFileItem[]) => void;
  onDeleteFile: (id: string) => void;
  onBackToChooser: () => void;
  onOpenBluetoothSettings: () => void;
  onSendToRushId: (file: ReceivedFileItem) => void;
  onSendToDocument: (file: ReceivedFileItem) => void;
  onSendToPolaroid: (file: ReceivedFileItem) => void;
  onSendToPhotobooth: (file: ReceivedFileItem) => void;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const BluetoothReceiveModal: React.FC<BluetoothReceiveModalProps> = ({
  open,
  shopSettings,
  bluetoothStatus,
  receivedFiles,
  onRefreshBluetooth,
  onRefreshFiles,
  onAddLocalFiles,
  onDeleteFile,
  onBackToChooser,
  onOpenBluetoothSettings,
  onSendToRushId,
  onSendToDocument,
  onSendToPolaroid,
  onSendToPhotobooth,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [starting, setStarting] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<WindowsBluetoothStatus | null>(
    bluetoothStatus
  );

  useEffect(() => {
    setSessionStatus(bluetoothStatus);
  }, [bluetoothStatus]);

  const startReceiving = useCallback(
    async (forceWizard?: boolean) => {
      setStarting(true);
      setStatusMessage(null);
      try {
        const res = await fetch('/api/windows-bluetooth/receive/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            launchWizard:
              typeof forceWizard === 'boolean'
                ? forceWizard
                : shopSettings.bluetoothSettings?.autoLaunchFsquirt !== false,
          }),
        });
        const data = await res.json().catch(() => null);
        if (data?.status) {
          setSessionStatus(data.status as WindowsBluetoothStatus);
        }
        if (data?.wizardError && data?.status?.supported) {
          setStatusMessage(data.wizardError);
        } else if (data?.wizardLaunched) {
          setStatusMessage(
            'Windows Bluetooth File Transfer is open and ready to receive files.'
          );
        }
      } catch {
        setStatusMessage('Listening locally. Connect a file or import below if needed.');
      } finally {
        setStarting(false);
      }
    },
    [shopSettings.bluetoothSettings?.autoLaunchFsquirt]
  );

  const stopReceiving = useCallback(async () => {
    try {
      await fetch('/api/windows-bluetooth/receive/stop', { method: 'POST' });
    } catch {
      // ignore stop errors
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void startReceiving();
    onRefreshFiles();
    const pollId = window.setInterval(() => {
      onRefreshFiles();
    }, 2500);

    return () => {
      window.clearInterval(pollId);
      void stopReceiving();
    };
  }, [open, startReceiving, stopReceiving, onRefreshFiles]);

  if (!open) return null;

  const btConfig = shopSettings.bluetoothSettings;
  const effectiveDeviceName =
    btConfig?.deviceName?.trim() || sessionStatus?.deviceName || 'This Windows PC';
  const effectiveFolder =
    sessionStatus?.receiveFolder ||
    btConfig?.receiveFolder?.trim() ||
    'Downloads\\SimpleRushID-Bluetooth';
  const bluetoothFiles = receivedFiles.filter(
    (f) => f.source === 'bluetooth' || f.source === 'local'
  );
  const displayFiles = bluetoothFiles.length > 0 ? bluetoothFiles : receivedFiles;
  const isListening = sessionStatus?.listening ?? true;
  const isWindows = sessionStatus?.supported ?? false;
  const radioState = sessionStatus?.radioState ?? 'Unknown';

  const handleStageFiles = (fileList: FileList | File[]) => {
    Array.from(fileList).forEach((file) => {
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
            source: 'bluetooth',
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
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

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bluetooth-receive-title"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,application/pdf,text/plain"
        onChange={(e) => {
          if (e.target.files?.length) handleStageFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="flex w-full max-w-2xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Window Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Bluetooth className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="bluetooth-receive-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Receive File · Via Bluetooth
              </h2>
              <p className="text-xs text-slate-500">
                Waiting to receive file from customer phone or Bluetooth device
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                void stopReceiving();
                onOpenBluetoothSettings();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5 text-blue-600" />
              Bluetooth Settings
            </button>
            <button
              type="button"
              onClick={() => {
                void stopReceiving();
                onClose();
              }}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Close Bluetooth Receive Window"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Window Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Primary Waiting Status Hero */}
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 px-6 py-7 text-center">
            <div className="relative flex h-20 w-20 items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-blue-500/30 animate-ping"
                style={{ animationDuration: '2.2s' }}
              />
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-blue-200 bg-blue-600 text-white shadow-lg shadow-blue-600/25">
                <Bluetooth className="h-8 w-8" />
              </div>
            </div>

            <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
              {starting
                ? 'Preparing Bluetooth Receiver...'
                : isListening
                  ? 'Waiting to receive file...'
                  : 'Bluetooth Receiver Paused'}
            </h3>

            {/* Indeterminate activity sweep bar */}
            <div
              className="mt-3 h-1.5 w-64 overflow-hidden rounded-full bg-slate-200"
              aria-hidden="true"
            >
              <div className="h-full w-1/2 animate-[pulse_1.4s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 to-blue-600 mx-auto" />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">{effectiveDeviceName}</span>
              <span aria-hidden="true">·</span>
              <span>
                Radio:{' '}
                <strong className={radioState === 'On' ? 'text-emerald-700' : 'text-slate-800'}>
                  {isWindows ? radioState : 'Browser Preview'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {sessionStatus?.receivedCount || 0} incoming
              </span>
            </div>

            <div className="mt-2 inline-flex max-w-full items-center gap-1.5 text-[11px] text-slate-500">
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate font-mono">{effectiveFolder}</span>
            </div>

            {statusMessage && (
              <p className="mt-3 max-w-md rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-medium text-blue-900">
                {statusMessage}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void startReceiving(true)}
                disabled={starting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
              >
                <Radio className="h-3.5 w-3.5" />
                {isWindows ? 'Open Windows Bluetooth Receive' : 'Restart Waiting'}
              </button>

              <button
                type="button"
                onClick={() => void handleOpenWinBluetoothSettings()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                PC Bluetooth Settings
              </button>

              <button
                type="button"
                onClick={() => {
                  void onRefreshBluetooth();
                  onRefreshFiles();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
          </div>

          {/* Customer Transfer Steps */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="font-mono text-[11px] font-bold text-blue-600">01. Share from Phone</div>
              <p className="mt-1 text-slate-600 leading-relaxed">
                Select photo or document on customer phone, tap Share, then choose Bluetooth.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="font-mono text-[11px] font-bold text-blue-600">02. Pick This PC</div>
              <p className="mt-1 text-slate-600 leading-relaxed">
                Choose <strong className="text-slate-900">{effectiveDeviceName}</strong> and save to the watched folder on Windows.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="font-mono text-[11px] font-bold text-blue-600">03. Auto-Appear Here</div>
              <p className="mt-1 text-slate-600 leading-relaxed">
                Received files appear below automatically so you can print in RushID, Document, or Polaroid.
              </p>
            </div>
          </div>

          {/* Incoming Bluetooth Queue */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold uppercase tracking-wider text-slate-500">
                  Bluetooth Inbox
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {displayFiles.length} file{displayFiles.length === 1 ? '' : 's'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <Upload className="h-3 w-3" />
                Select Saved Bluetooth File
              </button>
            </div>

            {displayFiles.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
                No incoming files detected yet. Keep this window open while transferring from phone.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {displayFiles.map((file) => (
                  <div
                    key={file.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  >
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
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {file.name}
                        </div>
                        <div className="font-mono text-[11px] tabular-nums text-slate-500">
                          {formatBytes(file.sizeBytes)} · {file.kind.toUpperCase()}
                          {file.source === 'bluetooth' ? ' · Bluetooth' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {file.kind === 'image' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onSendToRushId(file)}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-600 whitespace-nowrap"
                          >
                            RushID
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendToPolaroid(file)}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-600 whitespace-nowrap"
                          >
                            Polaroid
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendToPhotobooth(file)}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-600 whitespace-nowrap"
                          >
                            Photobooth
                          </button>
                        </>
                      )}
                      {(file.kind === 'image' || file.kind === 'pdf' || file.kind === 'text') && (
                        <button
                          type="button"
                          onClick={() => onSendToDocument(file)}
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-blue-600 hover:text-blue-600 whitespace-nowrap"
                        >
                          Document
                        </button>
                      )}
                      <a
                        href={file.dataUrl}
                        download={file.name}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Download ${file.name}`}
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
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={() => {
              void stopReceiving();
              onBackToChooser();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Receive Options
          </button>

          <button
            type="button"
            onClick={() => {
              void stopReceiving();
              onClose();
            }}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
