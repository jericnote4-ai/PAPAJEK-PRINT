import React, { useEffect, useId, useState } from 'react';

interface BrandLogoProps {
  logoUrl?: string;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-6 w-7',
  sm: 'h-12 w-16',
  md: 'h-16 w-22 sm:h-20 sm:w-28',
  lg: 'h-24 w-32 sm:h-28 sm:w-36',
};

const CUSTOM_BOX_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-6 w-6 rounded',
  sm: 'h-12 w-12 rounded-lg',
  md: 'h-18 w-18 sm:h-22 sm:w-22 rounded-xl',
  lg: 'h-24 w-24 sm:h-28 sm:w-28 rounded-2xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoUrl,
  alt = 'Studio Logo',
  size = 'md',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const cleanUrl = typeof logoUrl === 'string' ? logoUrl.trim() : '';

  if (cleanUrl && !imgFailed) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden border border-[var(--studio-border-strong)] bg-[var(--studio-surface)]/80 p-1 shadow-[0_0_20px_var(--studio-glow)] ${CUSTOM_BOX_CLASSES[size]} ${className}`}
      >
        <img
          src={cleanUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 120 90"
      className={`${SIZE_CLASSES[size]} drop-shadow-[0_0_16px_rgba(34,211,238,0.45)] ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`arcCyan-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="55%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#e0f2fe" />
        </linearGradient>
        <linearGradient id={`letterSteel-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#bae6fd" />
        </linearGradient>
      </defs>

      {/* Sweeping orbital cyan swoosh */}
      <path
        d="M44 74 C16 70, 14 26, 48 12 C70 3, 94 12, 92 28 C82 14, 62 12, 46 21 C26 32, 26 60, 44 74 Z"
        fill={`url(#arcCyan-${uid})`}
      />
      {/* Digital pixels top right */}
      <rect x="82" y="13" width="5.5" height="5.5" rx="1" fill="#38bdf8" />
      <rect x="90" y="9" width="4.5" height="4.5" rx="1" fill="#7dd3fc" />
      <rect x="92" y="18" width="4" height="4" rx="1" fill="#0ea5e9" />

      {/* Stylized bold P */}
      <path
        d="M42 66 L50 22 L76 22 C87 22, 92 31, 86 41 C82 47, 73 49, 62 49 L55 49 L52 66 Z M58 39 L65 39 C71 39, 75 36, 76 33 C76.5 30.5, 74 29, 68 29 L60 29 Z"
        fill={`url(#letterSteel-${uid})`}
      />

      {/* Compact printer silhouette + photo paper */}
      <rect x="52" y="47" width="44" height="20" rx="4" fill="#071e3e" stroke="#e0f2fe" strokeWidth="2.2" />
      <rect x="61" y="42" width="26" height="7" rx="1.5" fill="#e0f2fe" />
      <path d="M59 58 L89 58 L93 78 L55 78 Z" fill="#ffffff" stroke="#0369a1" strokeWidth="1.4" />
      <path d="M62 72 L70 63 L76 69 L80 65 L86 72 Z" fill="#0284c7" />
      <circle cx="80" cy="62" r="2.2" fill="#38bdf8" />

      {/* CMYK print bar */}
      <rect x="55" y="79" width="12" height="4" fill="#06b6d4" />
      <rect x="68" y="79" width="12" height="4" fill="#ec4899" />
      <rect x="81" y="79" width="12" height="4" fill="#facc15" />
    </svg>
  );
};
