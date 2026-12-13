import React, { useEffect, useRef, useState } from 'react';
import { Check, FileText, Plus, Trash2, Upload, X } from 'lucide-react';

export type DocColorMode = 'color' | 'black';
export type DocPaperId = 'a4' | 'letter' | 'legal';

export interface UploadedDocumentItem {
  id: string;
  name: string;
  kind: 'image' | 'pdf' | 'text';
  sizeBytes: number;
  dataUrl: string;
  textContent?: string;
}

export interface DocumentInitialSetup {
  documents: UploadedDocumentItem[];
  colorMode: DocColorMode;
  paperId: DocPaperId;
}

interface DocumentSetupModalProps {
  open: boolean;
  initialDocuments?: UploadedDocumentItem[];
  initialColorMode?: DocColorMode;
  initialPaperId?: DocPaperId;
  onClose: () => void;
  onConfirm: (setup: DocumentInitialSetup) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DocumentSetupModal: React.FC<DocumentSetupModalProps> = ({
  open,
  initialDocuments,
  initialColorMode = 'color',
  initialPaperId = 'a4',
  onClose,
  onConfirm,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [documents, setDocuments] = useState<UploadedDocumentItem[]>(initialDocuments ?? []);
  const [colorMode, setColorMode] = useState<DocColorMode>(initialColorMode);
  const [paperId, setPaperId] = useState<DocPaperId>(initialPaperId);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDocuments(initialDocuments ?? []);
      setColorMode(initialColorMode);
      setPaperId(initialPaperId);
      setError(null);
    }
  }, [open, initialDocuments, initialColorMode, initialPaperId]);

  if (!open) return null;

  const processFiles = (fileList: FileList | File[]) => {
    setError(null);
    const arr = Array.from(fileList);
    arr.forEach((file) => {
      const lower = file.name.toLowerCase();
      const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
      const isImage = file.type.startsWith('image/');
      const isText = file.type.startsWith('text/') || /\.(txt|md|csv|log)$/i.test(lower);

      if (!isPdf && !isImage && !isText) {
        setError(`Unsupported file "${file.name}". Upload PDF, JPG, PNG, WebP, or TXT.`);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const item: UploadedDocumentItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          kind: isPdf ? 'pdf' : isImage ? 'image' : 'text',
          sizeBytes: file.size,
          dataUrl: reader.result,
        };
        if (isText) {
          const textReader = new FileReader();
          textReader.onload = () => {
            setDocuments((prev) => [
              ...prev,
              {
                ...item,
                textContent: typeof textReader.result === 'string' ? textReader.result : '',
              },
            ]);
          };
          textReader.readAsText(file);
        } else {
          setDocuments((prev) => [...prev, item]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleConfirm = () => {
    if (documents.length === 0) return;
    onConfirm({
      documents,
      colorMode,
      paperId,
    });
  };

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-setup-title"
    >
      <div className="flex w-full max-w-xl max-h-[92vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
            </div>
            <div className="min-w-0">
              <h2 id="doc-setup-title" className="font-display text-base font-bold text-slate-900">
                Document Print Setup
              </h2>
              <p className="text-xs text-slate-500">
                Upload one or more documents and choose Colored or Black print mode
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close Document setup window"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,image/*,.txt,.md,.csv"
            onChange={(e) => {
              if (e.target.files?.length) processFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* 1. Upload Documents */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Upload Documents
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {documents.length} file{documents.length === 1 ? '' : 's'}
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) processFiles(e.dataTransfer.files);
              }}
              className={`rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
                isDragging ? 'border-blue-600 bg-blue-50' : 'border-slate-300 bg-slate-50/70'
              }`}
            >
              <Upload className="mx-auto h-7 w-7 text-blue-600" />
              <p className="mt-2 text-xs font-medium text-slate-700">
                Drag and drop PDF, JPG, PNG, WebP, or TXT documents here
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Documents
              </button>
            </div>

            {error && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            {documents.length > 0 && (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {documents.map((doc, idx) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs text-slate-400 w-4 shrink-0">
                        {idx + 1}
                      </span>
                      {doc.kind === 'image' ? (
                        <img
                          src={doc.dataUrl}
                          alt={doc.name}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 rounded border border-slate-200 object-cover shrink-0"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-500 shrink-0">
                          <FileText className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {doc.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {doc.kind.toUpperCase()} · {formatBytes(doc.sizeBytes)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDocuments((prev) => prev.filter((item) => item.id !== doc.id))
                      }
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                      aria-label={`Remove ${doc.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Colored or Black Dropdown + Paper Size */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="doc-color-select"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                2. Print Color
              </label>
              <select
                id="doc-color-select"
                value={colorMode}
                onChange={(e) => setColorMode(e.target.value as DocColorMode)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="color">Colored</option>
                <option value="black">Black (Grayscale / B&W)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="doc-paper-select"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                3. Paper Size
              </label>
              <select
                id="doc-paper-select"
                value={paperId}
                onChange={(e) => setPaperId(e.target.value as DocPaperId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">Letter (8.5 × 11 in)</option>
                <option value="legal">Legal (8.5 × 14 in)</option>
              </select>
            </div>
          </section>
        </div>

        {/* Footer: Cancel + Add More + Confirm */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add More
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={documents.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              Confirm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
