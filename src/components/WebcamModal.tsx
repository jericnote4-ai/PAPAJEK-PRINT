import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X } from 'lucide-react';

interface WebcamModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
}

export const WebcamModal: React.FC<WebcamModalProps> = ({ open, onClose, onCapture }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setReady(false);
  };

  const startCamera = async () => {
    setError(null);
    setReady(false);
    stopStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setReady(true);
      }
    } catch {
      setError('Camera access was blocked or no webcam was detected. Check browser permissions or upload a photo file.');
    }
  };

  useEffect(() => {
    if (open) {
      startCamera();
    } else {
      stopStream();
    }
    return () => stopStream();
  }, [open]);

  if (!open) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Mirror horizontally to match natural selfie preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    onCapture(canvas.toDataURL('image/png'));
    onClose();
  };

  return (
    <div
      className="studio-modal-shell fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="webcam-dialog-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
            </div>
            <div className="min-w-0">
              <h2 id="webcam-dialog-title" className="text-base font-semibold text-slate-900">
                Capture ID Photo
              </h2>
              <p className="text-xs text-slate-500">Center head and shoulders inside the alignment guide</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close camera modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative bg-slate-900 aspect-[4/3] w-full overflow-hidden">
          {error ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
              <p className="max-w-sm text-sm text-slate-300">{error}</p>
              <button
                type="button"
                onClick={startCamera}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Camera
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover -scale-x-100"
              />
              {/* Head & Shoulder Guide Overlay */}
              <svg
                viewBox="0 0 400 300"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                <ellipse
                  cx="200"
                  cy="125"
                  rx="56"
                  ry="74"
                  fill="none"
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                />
                <path
                  d="M 105 295 C 110 232 145 215 200 215 C 255 215 290 232 295 295"
                  fill="none"
                  stroke="rgba(255,255,255,0.65)"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                />
                <line
                  x1="130"
                  y1="115"
                  x2="270"
                  y2="115"
                  stroke="rgba(96,165,250,0.75)"
                  strokeWidth="1"
                />
              </svg>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={handleSnap}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="h-4 w-4" />
            Take Photo
          </button>
        </div>
      </div>
    </div>
  );
};
