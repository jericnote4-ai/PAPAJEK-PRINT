import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  size?: number;
  dimmed?: boolean;
  alt: string;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({
  value,
  size = 200,
  dimmed = false,
  alt,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return (
    <div
      className={`paper-sheet relative flex items-center justify-center rounded-xl border border-slate-200 bg-white p-3 shadow-xs transition-opacity ${
        dimmed ? 'opacity-35 grayscale' : 'opacity-100'
      }`}
      style={{ width: `${size + 24}px`, height: `${size + 24}px` }}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          style={{ width: `${size}px`, height: `${size}px` }}
          className="block rounded"
        />
      ) : (
        <div
          style={{ width: `${size}px`, height: `${size}px` }}
          className="flex items-center justify-center bg-slate-100 text-xs text-slate-400"
        >
          Generating QR...
        </div>
      )}
    </div>
  );
};
