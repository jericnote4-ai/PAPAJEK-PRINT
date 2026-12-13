import { useCallback, useEffect, useState } from 'react';
import { B2BPrintPreviewModal } from './components/B2BPrintPreviewModal';
import { B2BInitialSetup, B2BSetupModal } from './components/B2BSetupModal';
import { BluetoothReceiveModal } from './components/BluetoothReceiveModal';
import { DashboardHome } from './components/DashboardHome';
import { DocumentPrintPreviewModal } from './components/DocumentPrintPreviewModal';
import {
  DocumentInitialSetup,
  DocumentSetupModal,
  UploadedDocumentItem,
} from './components/DocumentSetupModal';
import { FileReceiverModal } from './components/FileReceiverModal';
import { InstallerUnlockModal } from './components/InstallerUnlockModal';
import { PhotoboothPrintPreviewModal } from './components/PhotoboothPrintPreviewModal';
import { PhotoboothInitialSetup, PhotoboothSetupModal } from './components/PhotoboothSetupModal';
import { PolaroidChooserModal } from './components/PolaroidChooserModal';
import { PolaroidPrintPreviewModal } from './components/PolaroidPrintPreviewModal';
import { PolaroidInitialSetup, PolaroidSetupModal } from './components/PolaroidSetupModal';
import { RushIdPrintPreviewModal } from './components/RushIdPrintPreviewModal';
import { RushIdInitialSetup, RushIdSetupModal } from './components/RushIdSetupModal';
import { SettingsModal, SettingsTabId } from './components/SettingsModal';
import { SplashScreen } from './components/SplashScreen';
import {
  ReceivedFileItem,
  ShopSettings,
  UiThemeId,
  WindowsBluetoothStatus,
  WindowsHotspotStatus,
} from './types/rushId';
import {
  DEFAULT_BLUETOOTH_SETTINGS,
  sanitizeClientBluetoothSettings,
} from './utils/bluetoothDefaults';
import { DEFAULT_PATTERN_CONFIG, DEFAULT_SHADOW_CONFIG } from './utils/polaroidPatterns';
import { FULL_POLAROID_CROP, PolaroidPaperId, UploadedPolaroidPhoto } from './utils/polaroidSpecs';
import { DEFAULT_PORTAL_HTML } from './utils/portalDefaults';
import {
  DEFAULT_PRINT_PREFERENCES,
  getShopPrintPreferences,
  normalizePrintPreferences,
  toLegacyPaperSize,
} from './utils/printerPrefs';
import { DEFAULT_UI_THEME, resolveUiTheme } from './utils/themes';
import {
  configureWindowsBridge,
  probeWindowsBridge,
  setWindowsBridgePower,
} from './utils/windowsBridge';
import { verifyWindowsSetupUnlockToken } from './utils/windowsSetupDownload';

const SETTINGS_STORAGE_KEY = 'simple_rush_id_shop_settings_v2';
const INSTALLER_TOKEN_STORAGE_KEY = 'simple_rush_installer_unlock_token_v1';

function createRandomWifiPasscode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(10000000 + (arr[0] % 90000000));
}

function buildInitialSettings(): ShopSettings {
  const fallback: ShopSettings = {
    shopName: 'Simple Rush ID Print',
    shopLogoDataUrl: '',
    uiTheme: DEFAULT_UI_THEME,
    defaultPaper: '4r',
    defaultCutGuide: 'corner-marks',
    defaultB2BScale: 1.0,
    autoPrintMarginNote: false,
    printPreferences: DEFAULT_PRINT_PREFERENCES,
    hotspotEnabled: true,
    hotspotSsid: 'SimpleRushID-Hotspot',
    hotspotPassword: createRandomWifiPasscode(),
    hotspotSecurity: 'WPA',
    portalBaseUrl: '',
    portalCustomHtml: DEFAULT_PORTAL_HTML,
    bluetoothSettings: DEFAULT_BLUETOOTH_SETTINGS,
  };
  try {
    const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const legacyPaper = parsed.defaultPaper || fallback.defaultPaper;
      const printPreferences = normalizePrintPreferences(parsed.printPreferences, legacyPaper);
      return {
        ...fallback,
        ...parsed,
        uiTheme: resolveUiTheme(parsed.uiTheme),
        defaultPaper: toLegacyPaperSize(printPreferences.defaultPaperSize),
        printPreferences,
        portalCustomHtml: parsed.portalCustomHtml || DEFAULT_PORTAL_HTML,
        hotspotPassword: parsed.hotspotPassword || fallback.hotspotPassword,
        bluetoothSettings: sanitizeClientBluetoothSettings(
          parsed.bluetoothSettings ?? DEFAULT_BLUETOOTH_SETTINGS
        ),
      };
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function decodeBase64Text(dataUrl: string): string {
  try {
    const idx = dataUrl.indexOf(',');
    if (idx === -1) return '';
    return atob(dataUrl.slice(idx + 1));
  } catch {
    return '';
  }
}

export default function App() {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // RushID Print modals
  const [rushIdSetupOpen, setRushIdSetupOpen] = useState<boolean>(false);
  const [rushIdInitialImage, setRushIdInitialImage] = useState<{ url: string; name: string } | null>(
    null
  );
  const [rushIdPreviewSetup, setRushIdPreviewSetup] = useState<RushIdInitialSetup | null>(null);

  // Document Print modals
  const [docSetupOpen, setDocSetupOpen] = useState<boolean>(false);
  const [docDraftSetup, setDocDraftSetup] = useState<DocumentInitialSetup | null>(null);
  const [docPreviewSetup, setDocPreviewSetup] = useState<DocumentInitialSetup | null>(null);

  // B2B ID Photocopy modals
  const [b2bSetupOpen, setB2BSetupOpen] = useState<boolean>(false);
  const [b2bDraftSetup, setB2BDraftSetup] = useState<B2BInitialSetup | null>(null);
  const [b2bPreviewSetup, setB2BPreviewSetup] = useState<B2BInitialSetup | null>(null);

  // Polaroid & Photobooth modals
  const [polaroidChooserOpen, setPolaroidChooserOpen] = useState<boolean>(false);
  const [polaroidSetupOpen, setPolaroidSetupOpen] = useState<boolean>(false);
  const [polaroidDraftSetup, setPolaroidDraftSetup] = useState<PolaroidInitialSetup | null>(null);
  const [polaroidPreviewSetup, setPolaroidPreviewSetup] = useState<PolaroidInitialSetup | null>(
    null
  );
  const [photoboothSetupOpen, setPhotoboothSetupOpen] = useState<boolean>(false);
  const [photoboothDraftSetup, setPhotoboothDraftSetup] = useState<PhotoboothInitialSetup | null>(
    null
  );
  const [photoboothPreviewSetup, setPhotoboothPreviewSetup] =
    useState<PhotoboothInitialSetup | null>(null);

  // File Receiver & Settings modals
  const [receiverOpen, setReceiverOpen] = useState<boolean>(false);
  const [bluetoothOpen, setBluetoothOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId>('general');
  const [receivedFiles, setReceivedFiles] = useState<ReceivedFileItem[]>([]);
  const [windowsHotspot, setWindowsHotspot] = useState<WindowsHotspotStatus | null>(null);
  const [windowsBluetooth, setWindowsBluetooth] = useState<WindowsBluetoothStatus | null>(null);
  const [hotspotBusy, setHotspotBusy] = useState<boolean>(false);
  const [hotspotNotice, setHotspotNotice] = useState<string | null>(null);

  const [shopSettings, setShopSettings] = useState<ShopSettings>(buildInitialSettings);
  const [installerAvailable, setInstallerAvailable] = useState<boolean>(false);
  const [installerSizeBytes, setInstallerSizeBytes] = useState<number>(0);
  const [installerUnlockToken, setInstallerUnlockToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem(INSTALLER_TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [installerUnlockOpen, setInstallerUnlockOpen] = useState<boolean>(false);
  const installerUnlocked = Boolean(installerUnlockToken);

  const handleInstallerUnlocked = useCallback((token: string) => {
    setInstallerUnlockToken(token);
    try {
      sessionStorage.setItem(INSTALLER_TOKEN_STORAGE_KEY, token);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleLockInstaller = useCallback(() => {
    setInstallerUnlockToken('');
    try {
      sessionStorage.removeItem(INSTALLER_TOKEN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleRequestInstallerUnlock = useCallback(() => {
    if (!installerUnlocked) {
      setInstallerUnlockOpen(true);
    }
  }, [installerUnlocked]);

  const handleInstallerLockRequired = useCallback(() => {
    handleLockInstaller();
    setInstallerUnlockOpen(true);
  }, [handleLockInstaller]);

  const isElectronDesktop = Boolean(typeof window !== 'undefined' && window.desktopApp?.isDesktop);
  const [splashVisible, setSplashVisible] = useState<boolean>(() => !isElectronDesktop);
  const [splashFading, setSplashFading] = useState<boolean>(false);
  const [splashProgress, setSplashProgress] = useState<number>(18);
  const [splashStatus, setSplashStatus] = useState<string>('Starting studio workspace...');

  const persistLocalSettings = useCallback((next: ShopSettings) => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const syncConfigToServer = useCallback(
    async (next: ShopSettings, applyToWindows = false) => {
      try {
        const res = await fetch('/api/portal/config', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shopName: next.shopName,
            shopLogoDataUrl: next.shopLogoDataUrl ?? '',
            uiTheme: resolveUiTheme(next.uiTheme),
            printPreferences: getShopPrintPreferences(next),
            hotspotEnabled: next.hotspotEnabled,
            hotspotSsid: next.hotspotSsid,
            hotspotPassword: next.hotspotPassword,
            hotspotSecurity: next.hotspotSecurity,
            portalBaseUrl: next.portalBaseUrl,
            portalCustomHtml: next.portalCustomHtml,
            bluetoothSettings: sanitizeClientBluetoothSettings(
              next.bluetoothSettings ?? DEFAULT_BLUETOOTH_SETTINGS
            ),
            applyToWindows,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.windowsStatus && data.windowsStatus.supported) {
            setWindowsHotspot(data.windowsStatus);
          }
        }
      } catch {
        // ignore if offline
      }
    },
    []
  );

  const applyLiveHotspotStatus = useCallback(
    (status: WindowsHotspotStatus) => {
      setWindowsHotspot(status);
      if (status.supported) {
        setShopSettings((prev) => {
          const next: ShopSettings = {
            ...prev,
            hotspotSecurity: 'WPA',
            hotspotEnabled: status.enabled,
            hotspotSsid: status.ssid || prev.hotspotSsid,
            hotspotPassword: status.password || prev.hotspotPassword,
          };
          persistLocalSettings(next);
          void syncConfigToServer(next, false);
          return next;
        });
      }
    },
    [persistLocalSettings, syncConfigToServer]
  );

  const refreshWindowsHotspot = useCallback(async (): Promise<WindowsHotspotStatus | null> => {
    try {
      const res = await fetch('/api/windows-hotspot/status');
      const serverStatus = res.ok ? ((await res.json()) as WindowsHotspotStatus) : null;
      if (serverStatus?.supported) {
        applyLiveHotspotStatus(serverStatus);
        setHotspotNotice(serverStatus.message ?? null);
        return serverStatus;
      }

      // Server is non-Windows (cloud Linux preview) -> probe local Windows Hotspot Bridge on user's PC
      const bridgeStatus = await probeWindowsBridge();
      if (bridgeStatus?.supported) {
        applyLiveHotspotStatus(bridgeStatus);
        setHotspotNotice(bridgeStatus.message || 'Connected to Local Windows Hotspot Bridge.');
        return bridgeStatus;
      }

      if (serverStatus) {
        setWindowsHotspot(serverStatus);
      }
      return serverStatus;
    } catch {
      const bridgeStatus = await probeWindowsBridge();
      if (bridgeStatus?.supported) {
        applyLiveHotspotStatus(bridgeStatus);
        return bridgeStatus;
      }
      return null;
    }
  }, [applyLiveHotspotStatus]);

  const refreshReceivedFiles = useCallback(async () => {
    try {
      const res = await fetch('/api/portal/files');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.files)) {
        setReceivedFiles(data.files);
      }
    } catch {
      // ignore network error
    }
  }, []);

  const refreshWindowsBluetooth = useCallback(async (): Promise<WindowsBluetoothStatus | null> => {
    try {
      const res = await fetch('/api/windows-bluetooth/status');
      if (!res.ok) return null;
      const status = (await res.json()) as WindowsBluetoothStatus;
      setWindowsBluetooth(status);
      return status;
    } catch {
      return null;
    }
  }, []);

  const handleToggleBluetoothPower = useCallback(
    async (enabled: boolean): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/windows-bluetooth/power', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled }),
        });
        const data = await res.json().catch(() => null);
        if (data?.status) {
          setWindowsBluetooth(data.status as WindowsBluetoothStatus);
        }
        return {
          ok: Boolean(res.ok && data?.ok),
          error: data?.error,
        };
      } catch {
        return {
          ok: false,
          error: 'Could not toggle Windows Bluetooth radio.',
        };
      }
    },
    []
  );

  // Push persisted client config to server & listen for real-time phone uploads + hotspot updates via SSE
  useEffect(() => {
    let active = true;
    const bootStartedAt = Date.now();

    const runInitialBoot = async () => {
      const hasLocalSettings = (() => {
        try {
          return Boolean(localStorage.getItem(SETTINGS_STORAGE_KEY));
        } catch {
          return false;
        }
      })();

      if (!isElectronDesktop) {
        setSplashProgress(32);
        setSplashStatus('Syncing shop settings & logo...');
      }

      if (hasLocalSettings) {
        await syncConfigToServer(shopSettings);
      } else {
        try {
          const res = await fetch('/api/portal/config');
          const serverCfg = res.ok ? await res.json() : null;
          if (serverCfg && typeof serverCfg.shopName === 'string') {
            setShopSettings((prev) => {
              const mergedPrefs = serverCfg.printPreferences
                ? normalizePrintPreferences(serverCfg.printPreferences, prev.defaultPaper)
                : getShopPrintPreferences(prev);
              const merged: ShopSettings = {
                ...prev,
                shopName: serverCfg.shopName || prev.shopName,
                shopLogoDataUrl:
                  typeof serverCfg.shopLogoDataUrl === 'string'
                    ? serverCfg.shopLogoDataUrl
                    : prev.shopLogoDataUrl,
                uiTheme: resolveUiTheme(serverCfg.uiTheme ?? prev.uiTheme),
                defaultPaper: toLegacyPaperSize(mergedPrefs.defaultPaperSize),
                printPreferences: mergedPrefs,
                hotspotEnabled:
                  typeof serverCfg.hotspotEnabled === 'boolean'
                    ? serverCfg.hotspotEnabled
                    : prev.hotspotEnabled,
                hotspotSsid: serverCfg.hotspotSsid || prev.hotspotSsid,
                hotspotPassword: serverCfg.hotspotPassword || prev.hotspotPassword,
                hotspotSecurity: serverCfg.hotspotSecurity || prev.hotspotSecurity,
                portalBaseUrl: serverCfg.portalBaseUrl ?? prev.portalBaseUrl,
                portalCustomHtml: serverCfg.portalCustomHtml || prev.portalCustomHtml,
                bluetoothSettings: serverCfg.bluetoothSettings
                  ? sanitizeClientBluetoothSettings(serverCfg.bluetoothSettings)
                  : prev.bluetoothSettings,
              };
              persistLocalSettings(merged);
              return merged;
            });
          } else {
            await syncConfigToServer(shopSettings);
          }
        } catch {
          await syncConfigToServer(shopSettings);
        }
      }

      if (!active) return;
      if (!isElectronDesktop) {
        setSplashProgress(64);
        setSplashStatus('Preparing print modules & file receiver...');
      }

      await Promise.all([
        refreshReceivedFiles(),
        refreshWindowsHotspot(),
        refreshWindowsBluetooth(),
      ]);

      if (!window.desktopApp?.isDesktop) {
        try {
          const res = await fetch('/api/installer/status');
          const info = res.ok ? await res.json() : null;
          if (info?.available) {
            setInstallerAvailable(true);
            setInstallerSizeBytes(Number(info.sizeBytes || 0));
          }
          const savedToken = (() => {
            try {
              return sessionStorage.getItem(INSTALLER_TOKEN_STORAGE_KEY) || '';
            } catch {
              return '';
            }
          })();
          if (savedToken) {
            const valid = await verifyWindowsSetupUnlockToken(savedToken);
            if (!valid && active) {
              handleLockInstaller();
            }
          }
        } catch {
          // ignore if unavailable
        }
      }

      if (!active || isElectronDesktop) return;

      setSplashProgress(100);
      setSplashStatus('Ready');

      const minSplashMs = 1150;
      const elapsed = Date.now() - bootStartedAt;
      const waitBeforeFade = Math.max(220, minSplashMs - elapsed);
      window.setTimeout(() => {
        if (!active) return;
        setSplashFading(true);
        window.setTimeout(() => {
          if (active) setSplashVisible(false);
        }, 300);
      }, waitBeforeFade);
    };

    void runInitialBoot();

    let source: EventSource | null = null;
    try {
      source = new EventSource('/api/portal/events');
      source.addEventListener('files', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data);
          if (Array.isArray(payload?.files)) {
            setReceivedFiles(payload.files);
          }
        } catch {
          // ignore
        }
      });
      source.addEventListener('hotspot', (ev) => {
        try {
          const status = JSON.parse((ev as MessageEvent).data) as WindowsHotspotStatus;
          if (status.supported) {
            setWindowsHotspot(status);
          }
        } catch {
          // ignore
        }
      });
      source.addEventListener('bluetooth', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as Partial<WindowsBluetoothStatus>;
          setWindowsBluetooth((prev) =>
            prev ? { ...prev, ...payload } : (payload as WindowsBluetoothStatus)
          );
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore SSE errors
    }

    return () => {
      active = false;
      source?.close();
    };
  }, []); // run once on mount; saves invoke syncConfigToServer explicitly

  useEffect(() => {
    document.documentElement.dataset.theme = resolveUiTheme(shopSettings.uiTheme);
  }, [shopSettings.uiTheme]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if browser/iframe restricts fullscreen
    }
  }, []);

  const handleToggleHotspot = useCallback(
    async (enabled: boolean) => {
      setHotspotBusy(true);
      setHotspotNotice(null);
      try {
        // 1. If connected to Local Windows Hotspot Bridge (or probe succeeds when server is Linux)
        if (windowsHotspot?.platform === 'win32-bridge' || !windowsHotspot?.supported) {
          const bridgeProbe =
            windowsHotspot?.platform === 'win32-bridge'
              ? windowsHotspot
              : await probeWindowsBridge();
          if (bridgeProbe?.supported) {
            const bridgeRes = await setWindowsBridgePower(enabled);
            if (bridgeRes.status) {
              applyLiveHotspotStatus(bridgeRes.status);
            }
            setHotspotNotice(
              bridgeRes.error ||
                (bridgeRes.ok
                  ? `Windows Mobile Hotspot turned ${bridgeRes.status?.enabled ? 'ON' : 'OFF'}.`
                  : 'Could not toggle Windows Mobile Hotspot.')
            );
            return;
          }
        }

        // 2. Otherwise call Express server endpoint (works directly when server runs on Windows)
        const res = await fetch('/api/windows-hotspot/power', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled }),
        });
        const data = await res.json();
        if (data?.status) {
          setWindowsHotspot(data.status);
          if (data.status.supported) {
            applyLiveHotspotStatus(data.status);
          }
        }
        if (data?.error) {
          setHotspotNotice(data.error);
        } else if (data?.status?.message) {
          setHotspotNotice(data.status.message);
        }
      } catch {
        setHotspotNotice('Could not reach Windows Mobile Hotspot controller.');
      } finally {
        setHotspotBusy(false);
      }
    },
    [applyLiveHotspotStatus, windowsHotspot]
  );

  const handleConfigureHotspot = useCallback(
    async (
      ssid: string,
      password: string,
      enabledOverride?: boolean
    ): Promise<{ ok: boolean; message?: string }> => {
      setHotspotBusy(true);
      setHotspotNotice(null);
      try {
        // 1. Try Local Windows Hotspot Bridge when running in cloud preview
        if (windowsHotspot?.platform === 'win32-bridge' || !windowsHotspot?.supported) {
          const bridgeProbe =
            windowsHotspot?.platform === 'win32-bridge'
              ? windowsHotspot
              : await probeWindowsBridge();
          if (bridgeProbe?.supported) {
            const bridgeRes = await configureWindowsBridge(ssid, password, enabledOverride);
            if (bridgeRes.status) {
              applyLiveHotspotStatus(bridgeRes.status);
            }
            const msg =
              bridgeRes.error ||
              (bridgeRes.ok
                ? `Windows Mobile Hotspot updated to "${bridgeRes.status?.ssid || ssid}".`
                : 'Could not update Windows Mobile Hotspot.');
            setHotspotNotice(msg);
            return { ok: bridgeRes.ok, message: msg };
          }
        }

        // 2. Otherwise call local Windows Express server
        const res = await fetch('/api/windows-hotspot/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ssid,
            password,
            enabled: enabledOverride,
          }),
        });
        const data = await res.json();
        if (data?.status) {
          setWindowsHotspot(data.status);
        }
        if (res.ok && data?.ok && data?.status) {
          applyLiveHotspotStatus(data.status);
          const msg = `Windows Mobile Hotspot updated to "${data.status.ssid || ssid}".`;
          setHotspotNotice(msg);
          return { ok: true, message: msg };
        }

        // Still update local QR display credentials if not connected to a Windows host, but report honestly
        const errMsg = data?.error || data?.status?.message || 'Could not update Windows Mobile Hotspot.';
        setHotspotNotice(errMsg);
        return { ok: false, message: errMsg };
      } catch {
        const errMsg = 'Could not reach server to update hotspot.';
        setHotspotNotice(errMsg);
        return { ok: false, message: errMsg };
      } finally {
        setHotspotBusy(false);
      }
    },
    [applyLiveHotspotStatus, windowsHotspot]
  );

  const handleChangeTheme = useCallback(
    (uiTheme: UiThemeId) => {
      setShopSettings((prev) => {
        const next: ShopSettings = { ...prev, uiTheme: resolveUiTheme(uiTheme) };
        persistLocalSettings(next);
        void syncConfigToServer(next, false);
        return next;
      });
    },
    [persistLocalSettings, syncConfigToServer]
  );

  const handleSaveSettings = useCallback(
    async (next: ShopSettings, options?: { applyToWindows?: boolean }) => {
      const normalizedPrefs = getShopPrintPreferences(next);
      const normalized: ShopSettings = {
        ...next,
        uiTheme: resolveUiTheme(next.uiTheme),
        defaultPaper: toLegacyPaperSize(normalizedPrefs.defaultPaperSize),
        printPreferences: normalizedPrefs,
      };
      setShopSettings(normalized);
      persistLocalSettings(normalized);
      if (options?.applyToWindows && normalized.hotspotSecurity === 'WPA') {
        if (windowsHotspot?.platform === 'win32-bridge') {
          await handleConfigureHotspot(
            normalized.hotspotSsid,
            normalized.hotspotPassword,
            normalized.hotspotEnabled
          );
          await syncConfigToServer(normalized, false);
          return;
        }
        await syncConfigToServer(normalized, true);
        return;
      }
      await syncConfigToServer(normalized, false);
    },
    [handleConfigureHotspot, persistLocalSettings, syncConfigToServer, windowsHotspot?.platform]
  );

  const handleSelectPortalBaseUrl = useCallback(
    async (baseUrl: string) => {
      const next = { ...shopSettings, portalBaseUrl: baseUrl };
      setShopSettings(next);
      persistLocalSettings(next);
      await syncConfigToServer(next, false);
    },
    [persistLocalSettings, shopSettings, syncConfigToServer]
  );

  const handleAddLocalFiles = useCallback(async (files: ReceivedFileItem[]) => {
    setReceivedFiles((prev) => [...files, ...prev]);
    try {
      await fetch('/api/portal/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: files.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
            dataUrl: f.dataUrl,
            source: f.source || 'local',
          })),
        }),
      });
    } catch {
      // keep locally staged files even if server unreachable
    }
  }, []);

  const handleDeleteReceivedFile = useCallback(async (id: string) => {
    setReceivedFiles((prev) => prev.filter((f) => f.id !== id));
    try {
      await fetch(`/api/portal/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // ignore
    }
  }, []);

  const handleClearReceivedFiles = useCallback(async () => {
    setReceivedFiles([]);
    try {
      await fetch('/api/portal/files', { method: 'DELETE' });
    } catch {
      // ignore
    }
  }, []);

  const handleConfirmRushIdSetup = useCallback((setup: RushIdInitialSetup) => {
    setRushIdSetupOpen(false);
    setRushIdInitialImage(null);
    setRushIdPreviewSetup(setup);
  }, []);

  const handleOpenDocumentSetupFresh = useCallback(() => {
    setDocDraftSetup(null);
    setDocSetupOpen(true);
  }, []);

  const handleConfirmDocumentSetup = useCallback((setup: DocumentInitialSetup) => {
    setDocSetupOpen(false);
    setDocDraftSetup(null);
    setDocPreviewSetup(setup);
  }, []);

  const handleOpenB2BFresh = useCallback(() => {
    setB2BDraftSetup(null);
    setB2BSetupOpen(true);
  }, []);

  const handleConfirmB2BSetup = useCallback((setup: B2BInitialSetup) => {
    setB2BSetupOpen(false);
    setB2BDraftSetup(null);
    setB2BPreviewSetup(setup);
  }, []);

  const handleOpenPolaroidChooser = useCallback(() => {
    setPolaroidDraftSetup(null);
    setPhotoboothDraftSetup(null);
    setPolaroidChooserOpen(true);
  }, []);

  const printPrefs = getShopPrintPreferences(shopSettings);
  const defaultDocPaper: 'a4' | 'letter' | 'legal' =
    printPrefs.defaultPaperSize === 'legal'
      ? 'legal'
      : printPrefs.defaultPaperSize === 'letter'
        ? 'letter'
        : 'a4';
  const defaultB2BPaper: 'a4' | 'letter' | 'legal' | '4r' =
    printPrefs.defaultPaperSize === 'legal'
      ? 'legal'
      : printPrefs.defaultPaperSize === 'letter'
        ? 'letter'
        : printPrefs.defaultPaperSize === '4r'
          ? '4r'
          : 'a4';
  const defaultDocColorMode = printPrefs.colorMode === 'bw' ? 'black' : 'color';
  const defaultPolaroidPaper: PolaroidPaperId =
    printPrefs.defaultPaperSize === 'letter'
      ? 'letter'
      : printPrefs.defaultPaperSize === 'a4' || printPrefs.defaultPaperSize === 'legal'
        ? 'a4'
        : printPrefs.defaultPaperSize === '5r'
          ? '5r'
          : '4r';

  const openPrinterSettings = useCallback(() => {
    setSettingsInitialTab('printer');
    setSettingsOpen(true);
  }, []);

  const handleSendReceivedToRushId = useCallback((file: ReceivedFileItem) => {
    setReceiverOpen(false);
    setBluetoothOpen(false);
    setRushIdInitialImage({ url: file.dataUrl, name: file.name });
    setRushIdSetupOpen(true);
  }, []);

  const handleSendReceivedToDocument = useCallback(
    (file: ReceivedFileItem) => {
      const docItem: UploadedDocumentItem = {
        id: file.id,
        name: file.name,
        kind: file.kind === 'pdf' ? 'pdf' : file.kind === 'text' ? 'text' : 'image',
        sizeBytes: file.sizeBytes,
        dataUrl: file.dataUrl,
        textContent: file.kind === 'text' ? decodeBase64Text(file.dataUrl) : undefined,
      };
      setReceiverOpen(false);
      setBluetoothOpen(false);
      setDocDraftSetup({
        documents: [docItem],
        colorMode: defaultDocColorMode,
        paperId: defaultDocPaper,
      });
      setDocSetupOpen(true);
    },
    [defaultDocColorMode, defaultDocPaper]
  );

  const makeReceivedPhoto = (file: ReceivedFileItem): UploadedPolaroidPhoto => ({
    id: file.id,
    name: file.name,
    dataUrl: file.dataUrl,
    originalDataUrl: file.dataUrl,
    rotation: 0,
    cropRect: FULL_POLAROID_CROP,
    fitMode: 'fill',
    panX: 0,
    panY: 0,
    zoom: 1,
    caption: '',
  });

  const handleSendReceivedToPolaroid = useCallback(
    (file: ReceivedFileItem) => {
      setReceiverOpen(false);
      setBluetoothOpen(false);
      setPolaroidDraftSetup({
        photos: [makeReceivedPhoto(file)],
        sizeId: 'instax-mini',
        paperId: defaultPolaroidPaper === '4r' ? 'a4' : defaultPolaroidPaper,
        themeId: 'white',
        patternConfig: DEFAULT_PATTERN_CONFIG,
        shadowConfig: DEFAULT_SHADOW_CONFIG,
      });
      setPolaroidSetupOpen(true);
    },
    [defaultPolaroidPaper]
  );

  const handleSendReceivedToPhotobooth = useCallback(
    (file: ReceivedFileItem) => {
      setReceiverOpen(false);
      setBluetoothOpen(false);
      setPhotoboothDraftSetup({
        photos: [makeReceivedPhoto(file)],
        layoutId: 'layout-a',
        paperId: defaultPolaroidPaper,
        themeId: 'white',
        footerText: '',
        secondaryText: '',
        shadowConfig: DEFAULT_SHADOW_CONFIG,
      });
      setPhotoboothSetupOpen(true);
    },
    [defaultPolaroidPaper]
  );

  return (
    <>
      <SplashScreen
        visible={splashVisible}
        fadingOut={splashFading}
        progress={splashProgress}
        statusText={splashStatus}
        shopSettings={shopSettings}
      />

      <DashboardHome
        shopSettings={shopSettings}
        isFullscreen={isFullscreen}
        installerAvailable={installerAvailable}
        installerSizeBytes={installerSizeBytes}
        installerUnlocked={installerUnlocked}
        installerUnlockToken={installerUnlockToken}
        onRequestInstallerUnlock={handleRequestInstallerUnlock}
        onInstallerLockRequired={handleInstallerLockRequired}
        onChangeTheme={handleChangeTheme}
        onToggleFullscreen={handleToggleFullscreen}
        onOpenRushId={() => {
          setRushIdInitialImage(null);
          setRushIdSetupOpen(true);
        }}
        onOpenDocument={handleOpenDocumentSetupFresh}
        onOpenB2B={handleOpenB2BFresh}
        onOpenPolaroid={handleOpenPolaroidChooser}
        onOpenReceiver={() => setReceiverOpen(true)}
        onOpenSettings={() => {
          setSettingsInitialTab('general');
          setSettingsOpen(true);
        }}
      />

      {/* RushID Print Flow */}
      <RushIdSetupModal
        open={rushIdSetupOpen}
        defaultPaper={shopSettings.defaultPaper}
        initialImage={rushIdInitialImage}
        onClose={() => {
          setRushIdSetupOpen(false);
          setRushIdInitialImage(null);
        }}
        onConfirm={handleConfirmRushIdSetup}
      />

      <RushIdPrintPreviewModal
        setup={rushIdPreviewSetup}
        shopSettings={shopSettings}
        onOpenPrinterSettings={openPrinterSettings}
        onClose={() => setRushIdPreviewSetup(null)}
        onBackToSetup={() => {
          setRushIdPreviewSetup(null);
          setRushIdSetupOpen(true);
        }}
      />

      {/* Document Print Flow */}
      <DocumentSetupModal
        open={docSetupOpen}
        initialDocuments={docDraftSetup?.documents}
        initialColorMode={docDraftSetup?.colorMode ?? defaultDocColorMode}
        initialPaperId={docDraftSetup?.paperId ?? defaultDocPaper}
        onClose={() => {
          setDocSetupOpen(false);
          setDocDraftSetup(null);
        }}
        onConfirm={handleConfirmDocumentSetup}
      />

      <DocumentPrintPreviewModal
        setup={docPreviewSetup}
        shopSettings={shopSettings}
        onOpenPrinterSettings={openPrinterSettings}
        onClose={() => setDocPreviewSetup(null)}
        onBackToSetup={(currentSetup) => {
          setDocPreviewSetup(null);
          setDocDraftSetup(currentSetup);
          setDocSetupOpen(true);
        }}
      />

      {/* B2B ID Photocopy Flow */}
      <B2BSetupModal
        open={b2bSetupOpen}
        initialSetup={b2bDraftSetup}
        defaultPaperId={defaultB2BPaper}
        defaultColorMode={printPrefs.colorMode}
        onClose={() => {
          setB2BSetupOpen(false);
          setB2BDraftSetup(null);
        }}
        onConfirm={handleConfirmB2BSetup}
      />

      <B2BPrintPreviewModal
        setup={b2bPreviewSetup}
        shopSettings={shopSettings}
        onOpenPrinterSettings={openPrinterSettings}
        onClose={() => setB2BPreviewSetup(null)}
        onBackToSetup={(currentSetup) => {
          setB2BPreviewSetup(null);
          setB2BDraftSetup(currentSetup);
          setB2BSetupOpen(true);
        }}
      />

      {/* Polaroid & Photobooth Flow */}
      <PolaroidChooserModal
        open={polaroidChooserOpen}
        onClose={() => setPolaroidChooserOpen(false)}
        onSelectPolaroid={() => {
          setPolaroidChooserOpen(false);
          setPolaroidSetupOpen(true);
        }}
        onSelectPhotobooth={() => {
          setPolaroidChooserOpen(false);
          setPhotoboothSetupOpen(true);
        }}
      />

      <PolaroidSetupModal
        open={polaroidSetupOpen}
        initialSetup={polaroidDraftSetup}
        defaultPaperId={defaultPolaroidPaper === '4r' ? 'a4' : defaultPolaroidPaper}
        onBackToChooser={() => {
          setPolaroidSetupOpen(false);
          setPolaroidChooserOpen(true);
        }}
        onClose={() => {
          setPolaroidSetupOpen(false);
          setPolaroidDraftSetup(null);
        }}
        onConfirm={(setup) => {
          setPolaroidSetupOpen(false);
          setPolaroidDraftSetup(null);
          setPolaroidPreviewSetup(setup);
        }}
      />

      <PolaroidPrintPreviewModal
        setup={polaroidPreviewSetup}
        shopSettings={shopSettings}
        onOpenPrinterSettings={openPrinterSettings}
        onClose={() => setPolaroidPreviewSetup(null)}
        onBackToSetup={(currentSetup) => {
          setPolaroidPreviewSetup(null);
          setPolaroidDraftSetup(currentSetup);
          setPolaroidSetupOpen(true);
        }}
      />

      <PhotoboothSetupModal
        open={photoboothSetupOpen}
        initialSetup={photoboothDraftSetup}
        defaultPaperId={defaultPolaroidPaper}
        onBackToChooser={() => {
          setPhotoboothSetupOpen(false);
          setPolaroidChooserOpen(true);
        }}
        onClose={() => {
          setPhotoboothSetupOpen(false);
          setPhotoboothDraftSetup(null);
        }}
        onConfirm={(setup) => {
          setPhotoboothSetupOpen(false);
          setPhotoboothDraftSetup(null);
          setPhotoboothPreviewSetup(setup);
        }}
      />

      <PhotoboothPrintPreviewModal
        setup={photoboothPreviewSetup}
        shopSettings={shopSettings}
        onOpenPrinterSettings={openPrinterSettings}
        onClose={() => setPhotoboothPreviewSetup(null)}
        onBackToSetup={(currentSetup) => {
          setPhotoboothPreviewSetup(null);
          setPhotoboothDraftSetup(currentSetup);
          setPhotoboothSetupOpen(true);
        }}
      />

      {/* File Receiver Flow (Key 5) */}
      <FileReceiverModal
        open={receiverOpen}
        shopSettings={shopSettings}
        windowsHotspot={windowsHotspot}
        bluetoothStatus={windowsBluetooth}
        hotspotBusy={hotspotBusy}
        hotspotNotice={hotspotNotice}
        installerAvailable={installerAvailable}
        installerSizeBytes={installerSizeBytes}
        installerUnlocked={installerUnlocked}
        installerUnlockToken={installerUnlockToken}
        onRequestInstallerUnlock={handleRequestInstallerUnlock}
        onInstallerLockRequired={handleInstallerLockRequired}
        receivedFiles={receivedFiles}
        onRefreshFiles={refreshReceivedFiles}
        onRefreshHotspot={refreshWindowsHotspot}
        onAddLocalFiles={handleAddLocalFiles}
        onDeleteFile={handleDeleteReceivedFile}
        onClearFiles={handleClearReceivedFiles}
        onToggleHotspot={handleToggleHotspot}
        onConfigureHotspot={async (ssid, password) => {
          const res = await handleConfigureHotspot(ssid, password);
          return res.ok;
        }}
        onSelectPortalBaseUrl={handleSelectPortalBaseUrl}
        onOpenBluetooth={() => {
          setReceiverOpen(false);
          setBluetoothOpen(true);
        }}
        onOpenSettings={(tab = 'portal') => {
          setReceiverOpen(false);
          setSettingsInitialTab(tab);
          setSettingsOpen(true);
        }}
        onSendToRushId={handleSendReceivedToRushId}
        onSendToDocument={handleSendReceivedToDocument}
        onSendToPolaroid={handleSendReceivedToPolaroid}
        onSendToPhotobooth={handleSendReceivedToPhotobooth}
        onClose={() => setReceiverOpen(false)}
      />

      {/* Dedicated Bluetooth Waiting Window */}
      <BluetoothReceiveModal
        open={bluetoothOpen}
        shopSettings={shopSettings}
        bluetoothStatus={windowsBluetooth}
        receivedFiles={receivedFiles}
        onRefreshBluetooth={refreshWindowsBluetooth}
        onRefreshFiles={refreshReceivedFiles}
        onAddLocalFiles={handleAddLocalFiles}
        onDeleteFile={handleDeleteReceivedFile}
        onBackToChooser={() => {
          setBluetoothOpen(false);
          setReceiverOpen(true);
        }}
        onOpenBluetoothSettings={() => {
          setBluetoothOpen(false);
          setSettingsInitialTab('bluetooth');
          setSettingsOpen(true);
        }}
        onSendToRushId={handleSendReceivedToRushId}
        onSendToDocument={handleSendReceivedToDocument}
        onSendToPolaroid={handleSendReceivedToPolaroid}
        onSendToPhotobooth={handleSendReceivedToPhotobooth}
        onClose={() => setBluetoothOpen(false)}
      />

      {/* Settings & Upload Portal HTML Customizer (Key 6) */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        settings={shopSettings}
        windowsHotspot={windowsHotspot}
        windowsBluetooth={windowsBluetooth}
        hotspotBusy={hotspotBusy}
        installerAvailable={installerAvailable}
        installerSizeBytes={installerSizeBytes}
        installerUnlocked={installerUnlocked}
        installerUnlockToken={installerUnlockToken}
        onRequestInstallerUnlock={handleRequestInstallerUnlock}
        onLockInstaller={handleLockInstaller}
        onInstallerLockRequired={handleInstallerLockRequired}
        onSyncFromWindows={refreshWindowsHotspot}
        onRefreshBluetooth={refreshWindowsBluetooth}
        onToggleBluetoothPower={handleToggleBluetoothPower}
        onOpenBluetoothWaiting={() => {
          setSettingsOpen(false);
          setBluetoothOpen(true);
        }}
        onApplyHotspotToWindows={handleConfigureHotspot}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />

      <InstallerUnlockModal
        open={installerUnlockOpen}
        onClose={() => setInstallerUnlockOpen(false)}
        onUnlocked={handleInstallerUnlocked}
      />
    </>
  );
}
