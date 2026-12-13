import React from 'react';
import { ShopSettings } from '../types/rushId';
import { resolveUiTheme } from '../utils/themes';
import { BrandLogo } from './BrandLogo';

interface SplashScreenProps {
  visible: boolean;
  fadingOut: boolean;
  progress: number;
  statusText: string;
  shopSettings: ShopSettings;
}

function splitBrandHeading(shopName: string): { primary: string; secondary: string } {
  const clean = (shopName || 'Simple Rush ID Print').trim();
  const upper = clean.toUpperCase();
  if (upper.endsWith('PRINTING SERVICES') && upper.length > 'PRINTING SERVICES'.length + 1) {
    return {
      primary: upper.slice(0, upper.length - 'PRINTING SERVICES'.length).trim(),
      secondary: 'PRINTING SERVICES',
    };
  }
  return {
    primary: upper,
    secondary: 'PRINTING SERVICES',
  };
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  visible,
  fadingOut,
  progress,
  statusText,
  shopSettings,
}) => {
  if (!visible) return null;

  const activeThemeId = resolveUiTheme(shopSettings.uiTheme);
  const isLightTheme = activeThemeId === 'clean-light';
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const { primary, secondary } = splitBrandHeading(shopSettings.shopName);

  return (
    <div
      className={`no-print fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[var(--studio-bg)] px-6 select-none transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      } ${isLightTheme ? 'text-slate-900' : 'text-white'}`}
      role="status"
      aria-live="polite"
      aria-label={`Loading ${shopSettings.shopName || 'Simple Rush ID Print'}`}
    >
      {/* Studio light beams */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_50%_45%,var(--studio-radial)_0%,var(--studio-radial-mid)_60%,var(--studio-bg)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-0 h-full w-64 -skew-x-[26deg] bg-gradient-to-b from-[var(--studio-accent-bright)]/20 via-[var(--studio-accent)]/10 to-transparent blur-[1px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-0 h-full w-64 -skew-x-[26deg] bg-gradient-to-t from-[var(--studio-accent-bright)]/20 via-[var(--studio-accent)]/10 to-transparent blur-[1px]"
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        {/* Slanted studio accent bars */}
        <div className="mb-4 flex items-center gap-1.5" aria-hidden="true">
          <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_10px_var(--studio-glow)]" />
          <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)] shadow-[0_0_10px_var(--studio-glow)]" />
          <span className="h-5 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
        </div>

        {/* Studio / Custom Shop Logo */}
        <BrandLogo
          logoUrl={shopSettings.shopLogoDataUrl}
          alt={`${shopSettings.shopName || 'Simple Rush ID Print'} Logo`}
          size="lg"
        />

        {/* Shop Title & Sub-banner */}
        <h1
          className={`mt-4 font-display text-2xl sm:text-3xl font-extrabold italic tracking-[0.06em] drop-shadow-[0_2px_18px_var(--studio-glow)] text-balance ${
            isLightTheme ? 'text-slate-900' : 'text-white'
          }`}
        >
          {primary}
        </h1>

        <div className="mt-2 flex items-center gap-2">
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="h-3.5 w-1 -skew-x-[22deg] bg-[var(--studio-stripe-1)]" />
            <span className="h-3.5 w-1 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
          </div>
          <div
            className={`border border-[var(--studio-border-strong)] px-4 py-0.5 shadow-[0_0_14px_var(--studio-glow)] ${
              isLightTheme
                ? 'bg-gradient-to-r from-blue-50 via-blue-100 to-blue-50 text-blue-900'
                : 'bg-gradient-to-r from-[var(--studio-surface)] via-[var(--studio-surface-2)] to-[var(--studio-surface)] text-white'
            }`}
          >
            <span className="font-display text-[10px] sm:text-xs font-bold tracking-[0.22em] uppercase">
              {secondary}
            </span>
          </div>
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="h-3.5 w-1 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
            <span className="h-3.5 w-1 -skew-x-[22deg] bg-[var(--studio-stripe-1)]" />
          </div>
        </div>

        {/* CMYK Accent Strip */}
        <div className="mt-2.5 flex items-center gap-1" aria-hidden="true">
          <span className="h-1 w-12 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
          <span className="h-1 w-12 bg-pink-500 shadow-[0_0_8px_rgba(236,72,153,0.75)]" />
          <span className="h-1 w-12 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]" />
        </div>

        {/* Loading Bar */}
        <div className="mt-8 w-full space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className={isLightTheme ? 'font-medium text-slate-600' : 'font-medium text-slate-300'}>
              {statusText}
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isLightTheme ? 'text-blue-700' : 'text-[var(--studio-accent-bright)]'
              }`}
            >
              {clamped}%
            </span>
          </div>

          <div
            className={`relative h-3 w-full overflow-hidden rounded-md border ${
              isLightTheme
                ? 'border-slate-300 bg-slate-200'
                : 'border-[var(--studio-border-strong)] bg-[var(--studio-surface)]'
            }`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clamped}
          >
            <div
              className="h-full origin-left bg-gradient-to-r from-[var(--studio-accent)] via-[var(--studio-accent-bright)] to-cyan-200 shadow-[0_0_16px_var(--studio-glow)] transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${clamped / 100})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
