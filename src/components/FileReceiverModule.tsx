import React, { useEffect, useRef, useState } from 'react';
import {
  ClipboardPaste,
  CreditCard,
  FileText,
  Frame,
  Inbox,
  Trash2,
  Upload,
  UserSquare2,
} from 'lucide-react';
import { AppModuleId, ReceivedFileItem } from '../types/rushId';
import { ModuleShell } from './ModuleShell';

interface FileReceiverModuleProps {
  files: ReceivedFileItem[];
  isFullscreen: boolean;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (id: string) => void;
  onClearAll: () => void;
  onRouteFile: (file: ReceivedFileItem, target: Exclude<AppModuleId, 'dashboard' | 'receiver' | 'settings'>) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const FileReceiverModule: React.FC<FileReceiverModuleProps> = ({
  files,
  isFullscreen,
  onBack,
  onToggleFullscreen,
  onAddFiles,
  onRemoveFile,
  onClearAll,
  onRouteFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pasteHint, setPasteHint] = useState<string | null>(null);

  const selectedFile = files.find((f) => f.id === selectedId) || files[0] || null;

  useEffect(() => {
    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        onAddFiles(pastedFiles);
        setPasteHint(`Added ${pastedFiles.length} pasted file${pastedFiles.length === 1 ? '' : 's'} from clipboard.`);
      }
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [onAddFiles]);

  const handleClipboardButton = async () => {
    setPasteHint(null);
    if (!navigator.clipboard?.read) {
      setPasteHint('Press Ctrl+V anywhere in this window to paste a copied customer photo.');
      return;
    }
    try {
      const clipboardItems = await navigator.clipboard.read();
      const collected: File[] = [];
      for (const clip of clipboardItems) {
        for (const type of clip.types) {
          if (type.startsWith('image/')) {
            const blob = await clip.getType(type);
            const ext = type.split('/')[1] || 'png';
            collected.push(new File([blob], `pasted-photo-${Date.now()}.${ext}`, { type }));
          }
        }
      }
      if (collected.length > 0) {
        onAddFiles(collected);
        setPasteHint(`Added ${collected.length} image from clipboard.`);
      } else {
        setPasteHint('No image found in clipboard. Copy an image first or press Ctrl+V.');
      }
    } catch {
      setPasteHint('Press Ctrl+V directly inside this window to paste an image from clipboard.');
    }
  };

  return (
    <ModuleShell
      title="File Receiver"
      isFullscreen={isFullscreen}
      onBack={onBack}
      onToggleFullscreen={onToggleFullscreen}
      navActions={
        <>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Receive Files
          </button>
          <button
            type="button"
            onClick={handleClipboardButton}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Paste Image
          </button>
        </>
      }
      primaryAction={
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="h-3.5 w-3.5" />
          Add Customer Files
        </button>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,.csv"
        onChange={(e) => {
          if (e.target.files?.length) {
            onAddFiles(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="no-print grid flex-1 grid-cols-1 lg:grid-cols-[1fr_380px] lg:min-h-0 lg:overflow-hidden">
        {/* Left Queue & Dropzone */}
        <main className="flex flex-col min-h-0 overflow-y-auto p-6 space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                onAddFiles(Array.from(e.dataTransfer.files));
              }
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50'
                : 'border-slate-300 bg-white'
            }`}
          >
            <Inbox className="mx-auto h-8 w-8 text-blue-600" />
            <h2 className="mt-2 font-display text-base font-semibold text-slate-900">
              Customer File Drop Tray
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Drag & drop photos or PDFs here, browse multiple files, or press Ctrl+V to paste a screenshot or Messenger image.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Browse Files
              </button>
              <button
                type="button"
                onClick={handleClipboardButton}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste from Clipboard
              </button>
            </div>
            {pasteHint && <p className="mt-3 text-xs text-blue-700 font-medium">{pasteHint}</p>}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Received Tray ({files.length})
              </span>
              {files.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-xs font-medium text-red-600 hover:text-red-700"
                >
                  Clear Tray
                </button>
              )}
            </div>

            {files.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No files queued yet. Drop customer photos or documents above to route them to any print station.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {files.map((item) => {
                  const active = selectedFile?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`flex items-center justify-between gap-4 px-5 py-3 cursor-pointer transition-colors ${
                        active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {item.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-xs text-slate-500 tabular-nums">
                          <span>{item.kind.toUpperCase()}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(item.sizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.receivedAt}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveFile(item.id);
                        }}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>

        {/* Right File Inspector & Station Routing */}
        <aside className="overflow-y-auto border-t lg:border-t-0 lg:border-l border-slate-200 bg-white p-5 space-y-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Preview & Send to Station
          </h2>

          {!selectedFile ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Select a received file from the tray to preview and send it to a print station.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                {selectedFile.kind === 'image' ? (
                  <img
                    src={selectedFile.dataUrl}
                    alt={selectedFile.name}
                    referrerPolicy="no-referrer"
                    className="max-h-64 w-full object-contain"
                  />
                ) : (
                  <div className="flex h-40 flex-col items-center justify-center p-4 text-slate-500">
                    <FileText className="h-8 w-8 mb-2" />
                    <span className="text-xs font-medium">{selectedFile.name}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="truncate text-sm font-semibold text-slate-900">
                  {selectedFile.name}
                </div>
                <div className="font-mono text-xs text-slate-500 tabular-nums">
                  {formatBytes(selectedFile.sizeBytes)} · {selectedFile.receivedAt}
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Route File To
                </span>

                {selectedFile.kind === 'image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onRouteFile(selectedFile, 'rushid')}
                      className="w-full inline-flex items-center justify-start gap-2.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 hover:border-blue-600 hover:bg-blue-50/50 transition-colors"
                    >
                      <UserSquare2 className="h-4 w-4 text-blue-600" />
                      Open in RUSHID PRINT
                    </button>
                    <button
                      type="button"
                      onClick={() => onRouteFile(selectedFile, 'b2b')}
                      className="w-full inline-flex items-center justify-start gap-2.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 hover:border-blue-600 hover:bg-blue-50/50 transition-colors"
                    >
                      <CreditCard className="h-4 w-4 text-blue-600" />
                      Open in B2B ID PHOTOCOPY
                    </button>
                    <button
                      type="button"
                      onClick={() => onRouteFile(selectedFile, 'polaroid')}
                      className="w-full inline-flex items-center justify-start gap-2.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 hover:border-blue-600 hover:bg-blue-50/50 transition-colors"
                    >
                      <Frame className="h-4 w-4 text-blue-600" />
                      Open in POLAROID PRINT
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onRouteFile(selectedFile, 'document')}
                  className="w-full inline-flex items-center justify-start gap-2.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 hover:border-blue-600 hover:bg-blue-50/50 transition-colors"
                >
                  <FileText className="h-4 w-4 text-blue-600" />
                  Open in DOCUMENT PRINT
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </ModuleShell>
  );
};
