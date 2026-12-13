import React, { useEffect, useState } from 'react';
import { Check, Download, Maximize2, Minimize2, Minus, Palette, Square, X } from 'lucide-react';
import { ShopSettings, UiThemeId } from '../types/rushId';
import { STUDIO_THEMES, resolveUiTheme } from '../utils/themes';
import { useTripleClickTrigger } from '../utils/tripleClick';
import {
  InstallerLockedError,
  downloadWindowsSetupExe,
} from '../utils/windowsSetupDownload';
import { BrandLogo } from './BrandLogo';

interface DashboardHomeProps {
  shopSettings: ShopSettings;
  isFullscreen: boolean;
  installerAvailable: boolean;
  installerSizeBytes: number;
  installerUnlocked: boolean;
  installerUnlockToken: string;
  onRequestInstallerUnlock: () => void;
  onInstallerLockRequired: () => void;
  onChangeTheme: (theme: UiThemeId) => void;
  onToggleFullscreen: () => void;
  onOpenRushId: () => void;
  onOpenDocument: () => void;
  onOpenB2B: () => void;
  onOpenPolaroid: () => void;
  onOpenReceiver: () => void;
  onOpenSettings: () => void;
}

function formatInstallerMb(bytes: number): string {
  if (!bytes) return '';
  return `${Math.round(bytes / (1024 * 1024))} MB`;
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

/* Custom crisp duotone cyan-and-white icons matching the sleek printing studio console */
const RushIdCameraIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" aria-hidden="true">
    <defs>
      <linearGradient id="camBody" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="55%" stopColor="#e0f2fe" />
        <stop offset="56%" stopColor="#0ea5e9" />
        <stop offset="100%" stopColor="#0369a1" />
      </linearGradient>
    </defs>
    <path
      d="M21 15l3.5-5h15L43 15h8a6 6 0 0 1 6 6v25a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V21a6 6 0 0 1 6-6h8z"
      fill="url(#camBody)"
      stroke="#bae6fd"
      strokeWidth="1.5"
    />
    <rect x="44" y="20" width="6" height="4" rx="1.5" fill="#7dd3fc" />
    <circle cx="32" cy="34" r="12" fill="#020b1a" stroke="#e0f2fe" strokeWidth="3.2" />
    <circle cx="32" cy="34" r="7" fill="#0ea5e9" stroke="#38bdf8" strokeWidth="1.5" />
    <circle cx="29.5" cy="31.5" r="2.2" fill="#e0f2fe" opacity="0.85" />
  </svg>
);

const B2BIdCardsIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" aria-hidden="true">
    <rect
      x="18"
      y="12"
      width="38"
      height="25"
      rx="4"
      fill="#071f40"
      stroke="#7dd3fc"
      strokeWidth="2.4"
      opacity="0.85"
    />
    <line x1="37" y1="20" x2="50" y2="20" stroke="#7dd3fc" strokeWidth="2.4" strokeLinecap="round" />
    <line x1="37" y1="26" x2="47" y2="26" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
    <rect
      x="7"
      y="23"
      width="41"
      height="28"
      rx="4.5"
      fill="#041226"
      stroke="#e0f2fe"
      strokeWidth="2.8"
    />
    <circle cx="19" cy="34" r="4.3" fill="#38bdf8" />
    <path d="M12.5 45c0-3.3 2.9-5.8 6.5-5.8s6.5 2.5 6.5 5.8" fill="#38bdf8" />
    <line x1="29" y1="32" x2="42" y2="32" stroke="#e0f2fe" strokeWidth="2.6" strokeLinecap="round" />
    <line x1="29" y1="38" x2="42" y2="38" stroke="#7dd3fc" strokeWidth="2.4" strokeLinecap="round" />
    <line x1="29" y1="44" x2="38" y2="44" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

const DocumentSheetIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" aria-hidden="true">
    <path
      d="M17 10h21l11 11v33a4 4 0 0 1-4 4H17a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4z"
      fill="#051833"
      stroke="#e0f2fe"
      strokeWidth="2.8"
      strokeLinejoin="round"
    />
    <path d="M38 10v11h11" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="2.2" strokeLinejoin="round" />
    <line x1="21" y1="29" x2="41" y2="29" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
    <line x1="21" y1="37" x2="41" y2="37" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
    <line x1="21" y1="45" x2="34" y2="45" stroke="#7dd3fc" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);

const PolaroidFramesIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" aria-hidden="true">
    <g transform="rotate(10 38 34)">
      <rect x="22" y="13" width="29" height="34" rx="2.5" fill="#bae6fd" stroke="#e0f2fe" strokeWidth="1.8" />
      <rect x="25" y="17" width="23" height="20" rx="1" fill="#0c4a6e" />
    </g>
    <g transform="rotate(-11 27 33)">
      <rect x="11" y="14" width="32" height="38" rx="3" fill="#f0f9ff" stroke="#ffffff" strokeWidth="1.5" />
      <rect x="15" y="18" width="24" height="22" rx="1" fill="#0369a1" />
      <circle cx="33" cy="24" r="2.6" fill="#e0f2fe" />
      <path d="M15 40l7-9 5.5 6 4-4.5 7.5 7.5H15z" fill="#38bdf8" />
    </g>
  </svg>
);

const ReceiveCloudIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" aria-hidden="true">
    <path
      d="M20 47h26a10 10 0 0 0 1.8-19.8A13.5 13.5 0 0 0 21.8 23 11 11 0 0 0 20 47z"
      fill="#051833"
      stroke="#e0f2fe"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    <path
      d="M32 25l-9 9h5.5v11h7V34H41l-9-9z"
      fill="#38bdf8"
      stroke="#7dd3fc"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

const SettingsGearIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" aria-hidden="true">
    <defs>
      <linearGradient id="gearMetal" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#f0f9ff" />
        <stop offset="100%" stopColor="#7dd3fc" />
      </linearGradient>
    </defs>
    <path
      d="M27.6 10h8.8l1.6 5.6a16.8 16.8 0 0 1 4.2 1.7l5-3 6.2 6.2-3 5c.7 1.3 1.3 2.7 1.7 4.2L57.7 31v8.8l-5.6 1.6a16.8 16.8 0 0 1-1.7 4.2l3 5-6.2 6.2-5-3c-1.3.7-2.7 1.3-4.2 1.7L36.4 57.7h-8.8L26 52.1a16.8 16.8 0 0 1-4.2-1.7l-5 3-6.2-6.2 3-5a16.8 16.8 0 0 1-1.7-4.2L6.3 39.8V31l5.6-1.6a16.8 16.8 0 0 1 1.7-4.2l-3-5 6.2-6.2 5 3c1.3-.7 2.7-1.3 4.2-1.7L27.6 10z"
      fill="url(#gearMetal)"
      stroke="#e0f2fe"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="34" r="10.5" fill="#031126" stroke="#38bdf8" strokeWidth="2.5" />
    <circle cx="32" cy="34" r="5.5" fill="#0ea5e9" />
  </svg>
);

/* Brand logo moved to shared BrandLogo component */

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  shopSettings,
  isFullscreen,
  installerAvailable,
  installerSizeBytes,
  installerUnlocked,
  installerUnlockToken,
  onRequestInstallerUnlock,
  onInstallerLockRequired,
  onChangeTheme,
  onToggleFullscreen,
  onOpenRushId,
  onOpenDocument,
  onOpenB2B,
  onOpenPolaroid,
  onOpenReceiver,
  onOpenSettings,
}) => {
  const isDesktop = Boolean(typeof window !== 'undefined' && window.desktopApp?.isDesktop);
  const { primary, secondary } = splitBrandHeading(shopSettings.shopName);
  const activeThemeId = resolveUiTheme(shopSettings.uiTheme);
  const isLightTheme = activeThemeId === 'clean-light';
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleSecretTripleClick = useTripleClickTrigger(() => {
    if (!isDesktop && installerAvailable && !installerUnlocked) {
      onRequestInstallerUnlock();
    }
  });

  const handleDownloadExe = async () => {
    if (downloadPercent !== null) return;
    if (!installerUnlocked || !installerUnlockToken) {
      onRequestInstallerUnlock();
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
        onInstallerLockRequired();
      } else {
        setDownloadError(
          err instanceof Error ? err.message : 'Failed to download Windows installer (.exe).'
        );
      }
    } finally {
      setDownloadPercent(null);
    }
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') {
        onOpenRushId();
      } else if (e.key === '2') {
        onOpenB2B();
      } else if (e.key === '3') {
        onOpenDocument();
      } else if (e.key === '4') {
        onOpenPolaroid();
      } else if (e.key === '5') {
        onOpenReceiver();
      } else if (e.key === '6') {
        onOpenSettings();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onOpenRushId, onOpenB2B, onOpenDocument, onOpenPolaroid, onOpenReceiver, onOpenSettings]);

  const cards = [
    {
      id: 'rushid',
      label: 'RUSH ID PRINT',
      shortcut: '1',
      onClick: onOpenRushId,
      icon: <RushIdCameraIcon />,
    },
    {
      id: 'b2b',
      label: 'B2B ID PRINT',
      shortcut: '2',
      onClick: onOpenB2B,
      icon: <B2BIdCardsIcon />,
    },
    {
      id: 'document',
      label: 'DOCUMENT PRINT',
      shortcut: '3',
      onClick: onOpenDocument,
      icon: <DocumentSheetIcon />,
    },
    {
      id: 'polaroid',
      label: 'POLAROID PRINT',
      shortcut: '4',
      onClick: onOpenPolaroid,
      icon: <PolaroidFramesIcon />,
    },
    {
      id: 'receiver',
      label: 'RECEIVE FILE',
      shortcut: '5',
      onClick: onOpenReceiver,
      icon: <ReceiveCloudIcon />,
    },
    {
      id: 'settings',
      label: 'SETTINGS',
      shortcut: '6',
      onClick: onOpenSettings,
      icon: <SettingsGearIcon />,
    },
  ];

  return (
    <div
      className={`no-print relative flex min-h-screen flex-col justify-between overflow-hidden bg-[var(--studio-bg)] select-none ${
        isLightTheme ? 'text-slate-900' : 'text-white'
      }`}
    >
      {/* Radial & Diagonal Studio Light Beams */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_50%_42%,var(--studio-radial)_0%,var(--studio-radial-mid)_58%,var(--studio-bg)_100%)]"
      />
      {/* Left Diagonal Light Slash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-0 h-full w-64 -skew-x-[26deg] bg-gradient-to-b from-[var(--studio-accent-bright)]/20 via-[var(--studio-accent)]/10 to-transparent blur-[1px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-4 top-20 h-full w-10 -skew-x-[26deg] bg-gradient-to-b from-[var(--studio-accent-bright)]/25 via-[var(--studio-accent)]/10 to-transparent"
      />
      {/* Right Diagonal Light Slash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-0 h-full w-64 -skew-x-[26deg] bg-gradient-to-t from-[var(--studio-accent-bright)]/20 via-[var(--studio-accent)]/10 to-transparent blur-[1px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-24 top-0 h-full w-8 -skew-x-[26deg] bg-gradient-to-b from-transparent via-[var(--studio-accent-bright)]/10 to-[var(--studio-accent)]/20"
      />

      {/* Top Desktop Titlebar */}
      <header
        className={`app-drag relative z-20 flex h-11 shrink-0 items-center justify-between border-b border-[var(--studio-border-strong)] px-4 shadow-[0_2px_20px_var(--studio-glow)] ${
          isLightTheme ? 'bg-white/95' : 'bg-[var(--studio-surface)]/95'
        }`}
      >
        <div
          className="app-no-drag flex items-center gap-3 min-w-0 select-none"
          onClick={handleSecretTripleClick}
        >
          {/* /// Futuristic Slanted Bars */}
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="h-4 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-1)] shadow-[0_0_8px_var(--studio-glow)]" />
            <span className="h-4 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-2)] shadow-[0_0_8px_var(--studio-glow)]" />
            <span className="h-4 w-1.5 -skew-x-[22deg] bg-[var(--studio-stripe-3)]" />
          </div>
          <BrandLogo
            logoUrl={shopSettings.shopLogoDataUrl}
            alt={`${shopSettings.shopName || 'Simple Rush ID Print'} Logo`}
            size="xs"
            className="shrink-0"
          />
          <span
            className={`truncate font-display text-xs sm:text-sm font-bold tracking-[0.08em] uppercase ${
              isLightTheme ? 'text-slate-900' : 'text-white'
            }`}
          >
            {shopSettings.shopName || 'Simple Rush ID Print'}
          </span>
        </div>

        <div className="app-no-drag flex items-center gap-2 shrink-0">
          {/* Studio Theme Selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setThemeMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border border-[var(--studio-border)] px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isLightTheme
                  ? 'bg-slate-100 text-slate-800 hover:border-blue-600'
                  : 'bg-[var(--studio-surface-2)] text-slate-100 hover:border-[var(--studio-border-strong)]'
              }`}
              title="Switch Studio Theme"
            >
              <Palette className="h-3.5 w-3.5 text-[var(--studio-accent-bright)]" />
              Themes
            </button>

            {themeMenuOpen && (
              <div
                className={`absolute right-0 mt-1.5 w-56 rounded-xl border border-[var(--studio-border-strong)] p-1.5 shadow-2xl z-30 ${
                  isLightTheme ? 'bg-white text-slate-900' : 'bg-[var(--studio-surface)] text-white'
                }`}
              >
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--studio-muted)]">
                  Studio Themes
                </div>
                {STUDIO_THEMES.map((t) => {
                  const selected = t.id === activeThemeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onChangeTheme(t.id);
                        setThemeMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        selected
                          ? 'bg-[var(--studio-accent-soft)] font-semibold'
                          : isLightTheme
                            ? 'hover:bg-slate-100'
                            : 'hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                          style={{
                            background: `linear-gradient(135deg, ${t.primarySwatch} 45%, ${t.accentSwatch} 100%)`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="truncate leading-tight">{t.name}</div>
                        </div>
                      </div>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--studio-accent-bright)]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {!isDesktop && installerAvailable && installerUnlocked && (
            <button
              type="button"
              onClick={handleDownloadExe}
              disabled={downloadPercent !== null}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--studio-border-strong)] bg-[var(--studio-accent-soft)] px-3 py-1 text-[11px] font-bold tracking-wide text-[var(--studio-text)] shadow-[0_0_12px_var(--studio-glow)] hover:brightness-110 disabled:opacity-75 transition-all whitespace-nowrap shrink-0"
              title="Download & Install Standalone Windows App (.exe)"
            >
              <Download className="h-3.5 w-3.5 text-[var(--studio-accent-bright)]" />
              {downloadPercent !== null
                ? `Downloading .exe ${downloadPercent}%`
                : `Install Windows (.exe)${
                    installerSizeBytes > 0 ? ` · ${formatInstallerMb(installerSizeBytes)}` : ''
                  }`}
            </button>
          )}

          {isDesktop ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => window.desktopApp?.minimize?.()}
                className="flex h-7 w-8 items-center justify-center rounded text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                aria-label="Minimize window"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => window.desktopApp?.toggleMaximize?.()}
                className="flex h-7 w-8 items-center justify-center rounded text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                aria-label="Maximize or restore window"
              >
                <Square className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => window.desktopApp?.close?.()}
                className="flex h-7 w-8 items-center justify-center rounded text-slate-300 hover:bg-red-600 hover:text-white transition-colors"
                aria-label="Close application"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className={`inline-flex items-center gap-1.5 rounded-md border border-[var(--studio-border)] px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isLightTheme
                  ? 'bg-slate-100 text-slate-800 hover:border-blue-600'
                  : 'bg-[var(--studio-surface-2)] text-slate-100 hover:border-[var(--studio-border-strong)]'
              }`}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  Exit
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  Fullscreen
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {downloadError && (
        <div className="relative z-20 mx-auto mt-2 flex max-w-2xl items-center justify-between gap-3 rounded-lg border border-amber-400/60 bg-amber-950/90 px-3.5 py-2 text-xs text-amber-100 shadow-lg">
          <span>{downloadError}</span>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={typeof window !== 'undefined' ? window.location.href : '/'}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
            >
              Open New Tab
            </a>
            <button
              type="button"
              onClick={() => setDownloadError(null)}
              className="rounded p-0.5 text-amber-200 hover:text-white"
              aria-label="Dismiss message"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Center Stage: Emblem + 2x3 Glowing Station Cards */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-5 py-5 sm:px-8">
        {/* Center Brand Identity */}
        <div
          className="mb-6 sm:mb-7 flex flex-col items-center text-center select-none"
          onClick={handleSecretTripleClick}
        >
          <BrandLogo
            logoUrl={shopSettings.shopLogoDataUrl}
            alt={`${shopSettings.shopName || 'Simple Rush ID Print'} Logo`}
            size="md"
          />

          <h1
            className={`mt-1 font-display text-2xl sm:text-4xl font-extrabold italic tracking-[0.06em] drop-shadow-[0_2px_18px_var(--studio-glow)] text-balance ${
              isLightTheme ? 'text-slate-900' : 'text-white'
            }`}
          >
            {primary}
          </h1>

          {/* Angled Sub-banner */}
          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex items-center gap-1" aria-hidden="true">
              <span className="h-4 w-1 -skew-x-[22deg] bg-[var(--studio-stripe-1)]" />
              <span className="h-4 w-1 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
            </div>
            <div
              className={`border border-[var(--studio-border-strong)] px-5 py-0.5 shadow-[0_0_14px_var(--studio-glow)] ${
                isLightTheme
                  ? 'bg-gradient-to-r from-blue-50 via-blue-100 to-blue-50 text-blue-900'
                  : 'bg-gradient-to-r from-[var(--studio-surface)] via-[var(--studio-surface-2)] to-[var(--studio-surface)] text-white'
              }`}
            >
              <span className="font-display text-[11px] sm:text-xs font-bold tracking-[0.22em] uppercase">
                {secondary}
              </span>
            </div>
            <div className="flex items-center gap-1" aria-hidden="true">
              <span className="h-4 w-1 -skew-x-[22deg] bg-[var(--studio-stripe-2)]" />
              <span className="h-4 w-1 -skew-x-[22deg] bg-[var(--studio-stripe-1)]" />
            </div>
          </div>

          {/* CMYK Accent Strip */}
          <div className="mt-2 flex items-center gap-1" aria-hidden="true">
            <span className="h-1 w-14 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
            <span className="h-1 w-14 bg-pink-500 shadow-[0_0_8px_rgba(236,72,153,0.75)]" />
            <span className="h-1 w-14 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]" />
          </div>
        </div>

        {/* 2 x 3 Glowing Action Cards */}
        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5">
          {cards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className="group relative flex h-36 sm:h-40 flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--studio-border-strong)] bg-gradient-to-b from-[var(--studio-card-top)] via-[var(--studio-card-mid)] to-[var(--studio-card-bot)] px-4 py-4 text-center shadow-[0_0_24px_-6px_var(--studio-glow),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_0_36px_var(--studio-glow),inset_0_1px_0_rgba(255,255,255,0.4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--studio-accent-bright)]"
            >
              {/* Left diagonal gloss accent matching reference screenshot */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-24 -skew-x-[24deg] -translate-x-8 bg-gradient-to-b from-[var(--studio-accent-bright)]/20 via-[var(--studio-accent)]/10 to-transparent transition-opacity duration-150 group-hover:from-[var(--studio-accent-bright)]/35"
              />
              {/* Bottom glow flare */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-1/2 h-[2px] w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-[var(--studio-accent-bright)] to-transparent opacity-85 blur-[0.5px]"
              />
              {/* Top hairline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-1/2 h-[1px] w-1/2 -translate-x-1/2 bg-gradient-to-r from-transparent via-[var(--studio-accent-bright)]/70 to-transparent"
              />

              {/* Shortcut Key Hint */}
              <span
                className={`absolute right-3 top-2.5 font-mono text-[10px] font-semibold tabular-nums transition-colors ${
                  isLightTheme
                    ? 'text-slate-400 group-hover:text-blue-600'
                    : 'text-[var(--studio-accent-bright)]/50 group-hover:text-[var(--studio-accent-bright)]'
                }`}
              >
                {card.shortcut}
              </span>

              <div className="relative z-10 flex flex-col items-center justify-center gap-2.5">
                <div className="transition-transform duration-150 group-hover:scale-105">
                  {card.icon}
                </div>
                <span
                  className={`font-display text-base sm:text-lg font-extrabold tracking-[0.06em] uppercase ${
                    isLightTheme
                      ? 'text-slate-900'
                      : 'text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.6)]'
                  }`}
                >
                  {card.label}
                </span>
              </div>
            </button>
          ))}
        </div>
      </main>

      {/* Bottom Angled Wing Footer Bar */}
      <footer
        className={`relative z-10 flex h-9 shrink-0 items-center justify-center border-t border-[var(--studio-border)] px-6 shadow-[0_-2px_18px_var(--studio-glow)] ${
          isLightTheme ? 'bg-white/95' : 'bg-[var(--studio-bg)]/95'
        }`}
      >
        {/* Left & Right Angled Wing Trim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 h-full w-24 sm:w-44 bg-gradient-to-r from-[var(--studio-accent-bright)]/70 via-[var(--studio-accent)]/40 to-transparent [clip-path:polygon(0_0,78%_0,100%_100%,0_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-full w-24 sm:w-44 bg-gradient-to-l from-[var(--studio-accent-bright)]/70 via-[var(--studio-accent)]/40 to-transparent [clip-path:polygon(22%_0,100%_0,100%_100%,0_100%)]"
        />

        <span
          onClick={handleSecretTripleClick}
          className={`relative z-10 font-display text-[11px] sm:text-xs font-semibold tracking-[0.26em] uppercase select-none ${
            isLightTheme ? 'text-slate-800' : 'text-[var(--studio-text)]'
          }`}
        >
          {shopSettings.shopName || 'Simple Rush ID Print'}
        </span>
      </footer>
    </div>
  );
};
