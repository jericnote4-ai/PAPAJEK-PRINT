import crypto from 'crypto';
import express, { Express, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { ReceivedFileItem, UiThemeId } from './src/types/rushId';
import {
  DEFAULT_PORTAL_HTML,
  buildPortalDocument,
  sanitizePortalHtml,
} from './src/utils/portalDefaults';
import { DEFAULT_UI_THEME, resolveUiTheme } from './src/utils/themes';
import { execFile } from 'child_process';
import os from 'os';
import { promisify } from 'util';
import {
  DEFAULT_PRINT_PREFERENCES,
  normalizePrintPreferences,
} from './src/utils/printerPrefs';
import {
  DEFAULT_BLUETOOTH_SETTINGS,
  getWindowsBluetoothStatus,
  launchWindowsBluetoothReceiveWizard,
  normalizeBluetoothSettings,
  resolveEffectiveReceiveFolder,
  setWindowsBluetoothPower,
} from './src/utils/windowsBluetooth';
import {
  configureWindowsHotspot,
  getWindowsHotspotStatus,
  setWindowsHotspotPower,
} from './src/utils/windowsHotspot';

const execFileAsync = promisify(execFile);

const DEFAULT_PORT = 3000;

const currentDir =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

export interface ServerStartOptions {
  isProd?: boolean;
  distDir?: string;
  port?: number;
  allowPortFallback?: boolean;
  dataDir?: string;
}

export interface StartedServer {
  app: Express;
  server: http.Server;
  port: number;
}

interface ServerPortalConfig {
  shopName: string;
  shopLogoDataUrl: string;
  uiTheme: UiThemeId;
  printPreferences: ReturnType<typeof normalizePrintPreferences>;
  hotspotEnabled: boolean;
  hotspotSsid: string;
  hotspotPassword: string;
  hotspotSecurity: 'WPA' | 'nopass';
  portalBaseUrl: string;
  portalCustomHtml: string;
  bluetoothSettings: ReturnType<typeof normalizeBluetoothSettings>;
}

function generateInitialPasscode(): string {
  return String(crypto.randomInt(10000000, 99999999));
}

let portalConfig: ServerPortalConfig = {
  shopName: 'Simple Rush ID Print',
  shopLogoDataUrl: '',
  uiTheme: DEFAULT_UI_THEME,
  printPreferences: DEFAULT_PRINT_PREFERENCES,
  hotspotEnabled: true,
  hotspotSsid: 'SimpleRushID-Hotspot',
  hotspotPassword: generateInitialPasscode(),
  hotspotSecurity: 'WPA',
  portalBaseUrl: '',
  portalCustomHtml: DEFAULT_PORTAL_HTML,
  bluetoothSettings: DEFAULT_BLUETOOTH_SETTINGS,
};

let receivedFiles: ReceivedFileItem[] = [];
const sseClients = new Set<Response>();

const MAX_FILES_PER_BATCH = 20;
const MAX_STORED_FILES = 50;
const MAX_DATA_URL_LENGTH = 35 * 1024 * 1024; // ~25MB binary decoded
const ALLOWED_DATA_URL_RE =
  /^data:(image\/(png|jpeg|jpg|webp|gif|bmp)|application\/pdf|text\/plain);base64,[A-Za-z0-9+/=]+$/;
const ALLOWED_LOGO_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_LOGO_DATA_URL_LENGTH = 2_800_000;

function sanitizeShopLogoDataUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_LOGO_DATA_URL_LENGTH) return '';
  return ALLOWED_LOGO_DATA_URL_RE.test(trimmed) ? trimmed : '';
}

function sanitizePortalBaseUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 200);
  if (!trimmed) return '';
  return /^https?:\/\/[^\s"'<>]+$/i.test(trimmed) ? trimmed.replace(/\/+$/, '') : '';
}

function broadcastEvent(eventName: string, payload: unknown) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(String(raw || 'file')).replace(/[\x00-\x1f<>:"/\\|?*]+/g, '_');
  return base.slice(0, 120) || 'uploaded-file';
}

function detectKind(mimeType: string, name: string): ReceivedFileItem['kind'] {
  const lower = name.toLowerCase();
  if (mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) return 'image';
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (mimeType.startsWith('text/') || /\.(txt|md|csv|log)$/i.test(lower)) return 'text';
  return 'other';
}

function resolveSafeConfigFile(dataDir?: string): string | null {
  if (!dataDir) return null;
  const baseDir = path.resolve(dataDir);
  const candidate = path.resolve(baseDir, 'portal-config.json');
  if (!candidate.startsWith(baseDir + path.sep)) return null;
  return candidate;
}

function loadPersistedConfig(configFile: string | null) {
  if (!configFile || !fs.existsSync(configFile)) return;
  try {
    const raw = fs.readFileSync(configFile, 'utf8');
    const parsed = JSON.parse(raw);
    portalConfig = {
      ...portalConfig,
      shopName:
        typeof parsed.shopName === 'string' && parsed.shopName.trim()
          ? parsed.shopName.trim().slice(0, 80)
          : portalConfig.shopName,
      shopLogoDataUrl:
        typeof parsed.shopLogoDataUrl === 'string'
          ? sanitizeShopLogoDataUrl(parsed.shopLogoDataUrl)
          : portalConfig.shopLogoDataUrl,
      uiTheme: resolveUiTheme(parsed.uiTheme),
      printPreferences: parsed.printPreferences
        ? normalizePrintPreferences(parsed.printPreferences)
        : portalConfig.printPreferences,
      hotspotEnabled:
        typeof parsed.hotspotEnabled === 'boolean'
          ? parsed.hotspotEnabled
          : portalConfig.hotspotEnabled,
      hotspotSsid:
        typeof parsed.hotspotSsid === 'string' && parsed.hotspotSsid.trim()
          ? parsed.hotspotSsid.trim().slice(0, 32)
          : portalConfig.hotspotSsid,
      hotspotPassword:
        typeof parsed.hotspotPassword === 'string' && parsed.hotspotPassword
          ? parsed.hotspotPassword.slice(0, 63)
          : portalConfig.hotspotPassword,
      hotspotSecurity:
        parsed.hotspotSecurity === 'nopass' || parsed.hotspotSecurity === 'WPA'
          ? parsed.hotspotSecurity
          : portalConfig.hotspotSecurity,
      portalBaseUrl: sanitizePortalBaseUrl(parsed.portalBaseUrl),
      portalCustomHtml:
        typeof parsed.portalCustomHtml === 'string' && parsed.portalCustomHtml.trim()
          ? sanitizePortalHtml(parsed.portalCustomHtml.slice(0, 100000))
          : portalConfig.portalCustomHtml,
      bluetoothSettings: parsed.bluetoothSettings
        ? normalizeBluetoothSettings(parsed.bluetoothSettings)
        : portalConfig.bluetoothSettings,
    };
  } catch {
    // ignore corrupt config file
  }
}

function savePersistedConfig(configFile: string | null) {
  if (!configFile) return;
  try {
    fs.mkdirSync(path.dirname(configFile), { recursive: true });
    fs.writeFileSync(configFile, JSON.stringify(portalConfig, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

let cachedInstallerHash: { key: string; sha256: string } | null = null;

const INSTALLER_ACCESS_PASSWORD =
  process.env.INSTALLER_ACCESS_PASSWORD || 'papajekprintservices071388';
const INSTALLER_TOKEN_SECRET = crypto
  .createHash('sha256')
  .update(`simple-rush-installer:${INSTALLER_ACCESS_PASSWORD}`)
  .digest();
const INSTALLER_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function verifyInstallerPassword(candidate: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(INSTALLER_ACCESS_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

function createInstallerUnlockToken(): string {
  const exp = Date.now() + INSTALLER_TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', INSTALLER_TOKEN_SECRET)
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

function isValidInstallerUnlockToken(rawToken: unknown): boolean {
  if (typeof rawToken !== 'string' || !rawToken) return false;
  const parts = rawToken.trim().split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sigHex] = parts;
  if (!expStr || !nonce || !sigHex || !/^[0-9a-f]{64}$/i.test(sigHex)) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expectedSig = crypto
    .createHmac('sha256', INSTALLER_TOKEN_SECRET)
    .update(`${expStr}.${nonce}`)
    .digest();
  const actualSig = Buffer.from(sigHex, 'hex');
  if (actualSig.length !== expectedSig.length) return false;
  return crypto.timingSafeEqual(actualSig, expectedSig);
}

function resolveWindowsInstallerExe(): {
  filePath: string;
  sizeBytes: number;
  sha256: string;
} | null {
  const roots = [process.cwd(), currentDir, path.resolve(currentDir, '..')];
  const fileName = 'Simple-Rush-ID-Print-Setup-1.0.0.exe';
  for (const root of roots) {
    const releaseDir = path.resolve(root, 'release');
    const candidate = path.resolve(releaseDir, fileName);
    if (!candidate.startsWith(releaseDir + path.sep)) continue;
    try {
      const stat = fs.statSync(candidate);
      if (stat.isFile() && stat.size >= 20 * 1024 * 1024) {
        const key = `${candidate}:${stat.size}:${Math.trunc(stat.mtimeMs)}`;
        let sha256 = cachedInstallerHash?.key === key ? cachedInstallerHash.sha256 : '';
        if (!sha256) {
          sha256 = crypto.createHash('sha256').update(fs.readFileSync(candidate)).digest('hex');
          cachedInstallerHash = { key, sha256 };
        }
        return { filePath: candidate, sizeBytes: stat.size, sha256 };
      }
    } catch {
      // keep checking roots
    }
  }
  return null;
}

function listenOnce(
  app: Express,
  port: number,
  host: string
): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host, () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({ server, port: boundPort });
    });

    server.once('error', (err: NodeJS.ErrnoException) => {
      try {
        server.close();
      } catch {
        // ignore close errors
      }
      reject(err);
    });
  });
}

async function listenWithFallback(
  app: Express,
  startPort: number,
  allowFallback: boolean
): Promise<{ server: http.Server; port: number }> {
  if (!allowFallback) {
    return listenOnce(app, startPort, '0.0.0.0');
  }

  const candidatePorts: number[] = [];
  for (let i = 0; i < 16; i += 1) {
    candidatePorts.push(startPort + i);
  }
  candidatePorts.push(17320, 27320, 37320, 47320, 0);

  let lastError: unknown = null;
  for (const host of ['0.0.0.0', '127.0.0.1']) {
    const ports = host === '0.0.0.0' ? candidatePorts : [0];
    for (const port of ports) {
      try {
        return await listenOnce(app, port, host);
      } catch (err) {
        lastError = err;
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== 'EADDRINUSE' && code !== 'EACCES' && code !== 'EADDRNOTAVAIL') {
          throw err;
        }
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Could not bind local server port.');
}

export async function startServer(options?: ServerStartOptions): Promise<StartedServer> {
  const configFile = resolveSafeConfigFile(options?.dataDir);
  loadPersistedConfig(configFile);

  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '50mb' }));

  let activeServerPort = options?.port ?? DEFAULT_PORT;

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, platform: process.platform, port: activeServerPort });
  });

  app.get('/api/installer/status', (_req: Request, res: Response) => {
    const found = resolveWindowsInstallerExe();
    res.json({
      available: Boolean(found),
      fileName: 'Simple-Rush-ID-Print-Setup-1.0.0.exe',
      sizeBytes: found?.sizeBytes ?? 0,
      sha256: found?.sha256 ?? '',
    });
  });

  app.post('/api/installer/unlock', (req: Request, res: Response) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || !verifyInstallerPassword(password)) {
      res.status(401).json({ ok: false, error: 'Incorrect password.' });
      return;
    }
    res.json({ ok: true, token: createInstallerUnlockToken() });
  });

  app.get('/api/installer/verify', (req: Request, res: Response) => {
    const token = req.header('x-installer-token') || String(req.query.token || '');
    res.json({ unlocked: isValidInstallerUnlockToken(token) });
  });

  app.get('/api/download/windows-setup', (req: Request, res: Response) => {
    const token = req.header('x-installer-token') || String(req.query.token || '');
    if (!isValidInstallerUnlockToken(token)) {
      res.status(403).json({ error: 'Password unlock required to download Windows Setup (.exe).' });
      return;
    }
    const found = resolveWindowsInstallerExe();
    if (!found) {
      res.status(404).json({ error: 'Windows Setup installer is not built yet.' });
      return;
    }
    res.download(found.filePath, 'Simple-Rush-ID-Print-Setup-1.0.0.exe');
  });

  app.get('/api/download/windows-setup-chunk', async (req: Request, res: Response) => {
    const token = req.header('x-installer-token') || String(req.query.token || '');
    if (!isValidInstallerUnlockToken(token)) {
      res.status(403).json({ error: 'Password unlock required to download Windows Setup (.exe).' });
      return;
    }
    const found = resolveWindowsInstallerExe();
    if (!found) {
      res.status(404).json({ error: 'Windows Setup installer is not built yet.' });
      return;
    }

    const MAX_CHUNK_BYTES = 6 * 1024 * 1024;
    const rawOffset = Number(req.query.offset ?? 0);
    const rawLength = Number(req.query.length ?? MAX_CHUNK_BYTES);

    if (
      !Number.isSafeInteger(rawOffset) ||
      !Number.isSafeInteger(rawLength) ||
      rawOffset < 0 ||
      rawOffset >= found.sizeBytes ||
      rawLength <= 0
    ) {
      res.status(400).json({ error: 'Invalid chunk range.' });
      return;
    }

    const byteLength = Math.min(rawLength, MAX_CHUNK_BYTES, found.sizeBytes - rawOffset);
    let handle: fs.promises.FileHandle | null = null;
    try {
      handle = await fs.promises.open(found.filePath, 'r');
      const buf = Buffer.allocUnsafe(byteLength);
      let totalRead = 0;
      while (totalRead < byteLength) {
        const { bytesRead } = await handle.read(
          buf,
          totalRead,
          byteLength - totalRead,
          rawOffset + totalRead
        );
        if (bytesRead === 0) break;
        totalRead += bytesRead;
      }
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Total-Size', String(found.sizeBytes));
      res.send(totalRead === byteLength ? buf : buf.subarray(0, totalRead));
    } catch {
      res.status(500).json({ error: 'Failed to read installer chunk.' });
    } finally {
      await handle?.close().catch(() => {});
    }
  });

  app.get('/api/printers', async (_req: Request, res: Response) => {
    if (process.platform !== 'win32') {
      res.json({ supported: false, printers: [] });
      return;
    }
    try {
      const psScript =
        "Get-Printer | Select-Object Name,DriverName,Default | ConvertTo-Json -Compress";
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psScript],
        { timeout: 10000, windowsHide: true }
      );
      const parsed = stdout.trim() ? JSON.parse(stdout.trim()) : [];
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      res.json({
        supported: true,
        printers: arr.map((p: Record<string, unknown>) => ({
          name: String(p.Name || ''),
          displayName: String(p.Name || ''),
          description: String(p.DriverName || ''),
          isDefault: Boolean(p.Default),
        })),
      });
    } catch {
      res.json({ supported: true, printers: [] });
    }
  });

  app.post('/api/printers/preferences', async (req: Request, res: Response) => {
    if (process.platform !== 'win32') {
      res.status(400).json({
        ok: false,
        error: 'Driver preferences are available when running on Windows.',
      });
      return;
    }
    const requested = typeof req.body?.printerName === 'string' ? req.body.printerName.trim() : '';
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Get-Printer | Select-Object Name,Default | ConvertTo-Json -Compress',
        ],
        { timeout: 10000, windowsHide: true }
      );
      const parsed = stdout.trim() ? JSON.parse(stdout.trim()) : [];
      const arr = (Array.isArray(parsed) ? parsed : [parsed]) as Array<{
        Name?: string;
        Default?: boolean;
      }>;
      const target =
        (requested && arr.find((p) => p.Name === requested)) ||
        arr.find((p) => p.Default) ||
        arr[0];
      if (!target?.Name) {
        res.status(404).json({ ok: false, error: 'No installed printer found.' });
        return;
      }
      execFile('rundll32.exe', ['printui.dll,PrintUIEntry', '/e', '/n', target.Name]);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: 'Could not open printer preferences.' });
    }
  });

  app.get('/api/portal/config', (_req: Request, res: Response) => {
    res.json(portalConfig);
  });

  app.put('/api/portal/config', async (req: Request, res: Response) => {
    const body = req.body ?? {};
    const nextConfig: ServerPortalConfig = {
      shopName:
        typeof body.shopName === 'string' && body.shopName.trim()
          ? body.shopName.trim().slice(0, 80)
          : portalConfig.shopName,
      shopLogoDataUrl:
        typeof body.shopLogoDataUrl === 'string'
          ? sanitizeShopLogoDataUrl(body.shopLogoDataUrl)
          : portalConfig.shopLogoDataUrl,
      uiTheme:
        typeof body.uiTheme === 'string'
          ? resolveUiTheme(body.uiTheme)
          : portalConfig.uiTheme,
      printPreferences: body.printPreferences
        ? normalizePrintPreferences(body.printPreferences)
        : portalConfig.printPreferences,
      hotspotEnabled:
        typeof body.hotspotEnabled === 'boolean'
          ? body.hotspotEnabled
          : portalConfig.hotspotEnabled,
      hotspotSsid:
        typeof body.hotspotSsid === 'string' && body.hotspotSsid.trim()
          ? body.hotspotSsid.trim().slice(0, 32)
          : portalConfig.hotspotSsid,
      hotspotPassword:
        typeof body.hotspotPassword === 'string'
          ? body.hotspotPassword.slice(0, 63)
          : portalConfig.hotspotPassword,
      hotspotSecurity:
        body.hotspotSecurity === 'nopass' || body.hotspotSecurity === 'WPA'
          ? body.hotspotSecurity
          : portalConfig.hotspotSecurity,
      portalBaseUrl:
        typeof body.portalBaseUrl === 'string'
          ? sanitizePortalBaseUrl(body.portalBaseUrl)
          : portalConfig.portalBaseUrl,
      portalCustomHtml:
        typeof body.portalCustomHtml === 'string' && body.portalCustomHtml.trim()
          ? sanitizePortalHtml(body.portalCustomHtml.slice(0, 100000))
          : portalConfig.portalCustomHtml,
      bluetoothSettings: body.bluetoothSettings
        ? normalizeBluetoothSettings(body.bluetoothSettings)
        : portalConfig.bluetoothSettings,
    };

    portalConfig = nextConfig;
    savePersistedConfig(configFile);

    let windowsStatus = undefined;
    if (body.applyToWindows === true && nextConfig.hotspotSecurity === 'WPA') {
      const result = await configureWindowsHotspot({
        ssid: nextConfig.hotspotSsid,
        password: nextConfig.hotspotPassword,
        enabled: nextConfig.hotspotEnabled,
        port: activeServerPort,
        currentFallback: {
          ssid: portalConfig.hotspotSsid,
          password: portalConfig.hotspotPassword,
          enabled: portalConfig.hotspotEnabled,
        },
      });
      windowsStatus = result.status;
      if (result.ok) {
        portalConfig = {
          ...portalConfig,
          hotspotEnabled: result.status.enabled,
          hotspotSsid: result.status.ssid,
          hotspotPassword: result.status.password,
        };
        savePersistedConfig(configFile);
      }
      broadcastEvent('hotspot', result.status);
    }

    broadcastEvent('config', portalConfig);
    res.json({ ...portalConfig, windowsStatus });
  });

  app.get('/api/windows-hotspot/status', async (_req: Request, res: Response) => {
    const status = await getWindowsHotspotStatus({
      enabled: portalConfig.hotspotEnabled,
      ssid: portalConfig.hotspotSsid,
      password: portalConfig.hotspotPassword,
      port: activeServerPort,
    });

    if (status.supported) {
      portalConfig = {
        ...portalConfig,
        hotspotEnabled: status.enabled,
        hotspotSsid: status.ssid || portalConfig.hotspotSsid,
        hotspotPassword: status.password || portalConfig.hotspotPassword,
      };
      savePersistedConfig(configFile);
      broadcastEvent('config', portalConfig);
    }

    res.json(status);
  });

  app.post('/api/windows-hotspot/power', async (req: Request, res: Response) => {
    if (typeof req.body?.enabled !== 'boolean') {
      res.status(400).json({ ok: false, error: 'enabled must be a boolean.' });
      return;
    }
    const enabled = req.body.enabled;
    const result = await setWindowsHotspotPower(enabled, {
      ssid: portalConfig.hotspotSsid,
      password: portalConfig.hotspotPassword,
      port: activeServerPort,
    });

    if (result.ok || !result.status.supported) {
      portalConfig = {
        ...portalConfig,
        hotspotEnabled: result.status.enabled,
        hotspotSsid: result.status.ssid || portalConfig.hotspotSsid,
        hotspotPassword: result.status.password || portalConfig.hotspotPassword,
      };
      savePersistedConfig(configFile);
      broadcastEvent('config', portalConfig);
    }
    broadcastEvent('hotspot', result.status);

    res.status(result.ok ? 200 : 422).json(result);
  });

  app.post('/api/windows-hotspot/config', async (req: Request, res: Response) => {
    const ssid = typeof req.body?.ssid === 'string' ? req.body.ssid : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const enabled =
      typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined;

    const result = await configureWindowsHotspot({
      ssid,
      password,
      enabled,
      port: activeServerPort,
      currentFallback: {
        ssid: portalConfig.hotspotSsid,
        password: portalConfig.hotspotPassword,
        enabled: portalConfig.hotspotEnabled,
      },
    });

    if (result.ok) {
      portalConfig = {
        ...portalConfig,
        hotspotEnabled: result.status.enabled,
        hotspotSsid: result.status.ssid,
        hotspotPassword: result.status.password,
        hotspotSecurity: 'WPA',
      };
      savePersistedConfig(configFile);
      broadcastEvent('config', portalConfig);
      broadcastEvent('hotspot', result.status);
    }

    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/portal/hotspot', async (req: Request, res: Response) => {
    const enabled = Boolean(req.body?.enabled);
    const result = await setWindowsHotspotPower(enabled, {
      ssid: portalConfig.hotspotSsid,
      password: portalConfig.hotspotPassword,
      port: activeServerPort,
    });
    portalConfig = { ...portalConfig, hotspotEnabled: result.status.enabled };
    savePersistedConfig(configFile);
    broadcastEvent('config', portalConfig);
    broadcastEvent('hotspot', result.status);
    res.status(result.ok ? 200 : 422).json({
      ok: result.ok,
      hotspotEnabled: result.status.enabled,
      status: result.status,
      error: result.error,
    });
  });

  // Bluetooth Receive Session & Windows Bluetooth Controls
  let btSession: {
    listening: boolean;
    startedAtMs: number;
    receiveFolder: string;
    receivedCount: number;
    lastReceivedName?: string;
    seenKeys: Set<string>;
    timer: ReturnType<typeof setInterval> | null;
  } = {
    listening: false,
    startedAtMs: 0,
    receiveFolder: resolveEffectiveReceiveFolder(
      portalConfig.bluetoothSettings.receiveFolder,
      options?.dataDir
    ),
    receivedCount: 0,
    lastReceivedName: undefined,
    seenKeys: new Set<string>(),
    timer: null,
  };

  function extToMime(ext: string): string | null {
    switch (ext.toLowerCase()) {
      case '.png':
        return 'image/png';
      case '.jpg':
      case '.jpeg':
        return 'image/jpeg';
      case '.webp':
        return 'image/webp';
      case '.gif':
        return 'image/gif';
      case '.bmp':
        return 'image/bmp';
      case '.pdf':
        return 'application/pdf';
      case '.txt':
      case '.md':
      case '.csv':
      case '.log':
        return 'text/plain';
      default:
        return null;
    }
  }

  function scanBluetoothFoldersOnce() {
    if (!btSession.listening || !portalConfig.bluetoothSettings.autoImportReceived) return;
    const dirs = [btSession.receiveFolder];
    if (process.platform === 'win32') {
      const winDocs = path.join(os.homedir(), 'Documents');
      const winDownloads = path.join(os.homedir(), 'Downloads');
      for (const extra of [winDownloads, winDocs]) {
        if (fs.existsSync(extra) && !dirs.includes(extra)) {
          dirs.push(extra);
        }
      }
    }

    const newlyImported: ReceivedFileItem[] = [];
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) continue;
      let entries: string[] = [];
      try {
        entries = fs.readdirSync(dir);
      } catch {
        continue;
      }
      for (const entryName of entries) {
        const fullPath = path.join(dir, entryName);
        let stat: fs.Stats;
        try {
          stat = fs.statSync(fullPath);
        } catch {
          continue;
        }
        if (!stat.isFile() || stat.size <= 0 || stat.size > 25 * 1024 * 1024) continue;
        if (stat.mtimeMs < btSession.startedAtMs - 1000) continue;

        const key = `${fullPath}:${stat.size}:${Math.trunc(stat.mtimeMs)}`;
        if (btSession.seenKeys.has(key)) continue;

        const mimeType = extToMime(path.extname(entryName));
        if (!mimeType) continue;

        try {
          const buf = fs.readFileSync(fullPath);
          const dataUrl = `data:${mimeType};base64,${buf.toString('base64')}`;
          if (dataUrl.length > MAX_DATA_URL_LENGTH) continue;
          btSession.seenKeys.add(key);
          const cleanName = sanitizeFileName(entryName);
          newlyImported.push({
            id: `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
            name: cleanName,
            mimeType,
            sizeBytes: buf.length,
            dataUrl,
            receivedAt: new Date().toISOString(),
            kind: detectKind(mimeType, cleanName),
            source: 'bluetooth',
          });
        } catch {
          // file may still be copying over Bluetooth; try next scan tick
        }
      }
    }

    if (newlyImported.length > 0) {
      receivedFiles = [...newlyImported.reverse(), ...receivedFiles].slice(0, MAX_STORED_FILES);
      btSession.receivedCount += newlyImported.length;
      btSession.lastReceivedName = newlyImported[newlyImported.length - 1]?.name;
      broadcastEvent('files', { files: receivedFiles });
      broadcastEvent('bluetooth', {
        listening: btSession.listening,
        receivedCount: btSession.receivedCount,
        lastReceivedName: btSession.lastReceivedName,
        receiveFolder: btSession.receiveFolder,
      });
    }
  }

  function stopBluetoothWatcher() {
    if (btSession.timer) {
      clearInterval(btSession.timer);
      btSession.timer = null;
    }
    btSession.listening = false;
  }

  app.get('/api/windows-bluetooth/status', async (_req: Request, res: Response) => {
    const receiveFolder = resolveEffectiveReceiveFolder(
      portalConfig.bluetoothSettings.receiveFolder,
      options?.dataDir
    );
    const status = await getWindowsBluetoothStatus({
      deviceName: portalConfig.bluetoothSettings.deviceName,
      receiveFolder,
      listening: btSession.listening,
      receivedCount: btSession.receivedCount,
      lastReceivedName: btSession.lastReceivedName,
    });
    res.json(status);
  });

  app.post('/api/windows-bluetooth/power', async (req: Request, res: Response) => {
    if (typeof req.body?.enabled !== 'boolean') {
      res.status(400).json({ ok: false, error: 'enabled must be a boolean.' });
      return;
    }
    const receiveFolder = resolveEffectiveReceiveFolder(
      portalConfig.bluetoothSettings.receiveFolder,
      options?.dataDir
    );
    const result = await setWindowsBluetoothPower(req.body.enabled, {
      deviceName: portalConfig.bluetoothSettings.deviceName,
      receiveFolder,
      listening: btSession.listening,
      receivedCount: btSession.receivedCount,
      lastReceivedName: btSession.lastReceivedName,
    });
    broadcastEvent('bluetooth', result.status);
    res.status(result.ok ? 200 : 422).json(result);
  });

  app.post('/api/windows-bluetooth/receive/start', async (req: Request, res: Response) => {
    stopBluetoothWatcher();
    const receiveFolder = resolveEffectiveReceiveFolder(
      portalConfig.bluetoothSettings.receiveFolder,
      options?.dataDir
    );
    try {
      fs.mkdirSync(receiveFolder, { recursive: true });
    } catch {
      // ignore if cannot create folder
    }

    btSession.listening = true;
    btSession.startedAtMs = Date.now();
    btSession.receiveFolder = receiveFolder;
    btSession.receivedCount = 0;
    btSession.lastReceivedName = undefined;
    btSession.seenKeys = new Set<string>();
    btSession.timer = setInterval(scanBluetoothFoldersOnce, 1500);

    const launchWizard =
      req.body?.launchWizard !== false && portalConfig.bluetoothSettings.autoLaunchFsquirt;
    const wizardResult = launchWizard
      ? launchWindowsBluetoothReceiveWizard()
      : { launched: false };

    const status = await getWindowsBluetoothStatus({
      deviceName: portalConfig.bluetoothSettings.deviceName,
      receiveFolder,
      listening: true,
      receivedCount: 0,
    });
    broadcastEvent('bluetooth', status);
    res.json({
      ok: true,
      wizardLaunched: wizardResult.launched,
      wizardError: wizardResult.error,
      status,
    });
  });

  app.post('/api/windows-bluetooth/receive/stop', async (_req: Request, res: Response) => {
    stopBluetoothWatcher();
    const receiveFolder = resolveEffectiveReceiveFolder(
      portalConfig.bluetoothSettings.receiveFolder,
      options?.dataDir
    );
    const status = await getWindowsBluetoothStatus({
      deviceName: portalConfig.bluetoothSettings.deviceName,
      receiveFolder,
      listening: false,
      receivedCount: btSession.receivedCount,
      lastReceivedName: btSession.lastReceivedName,
    });
    broadcastEvent('bluetooth', status);
    res.json({ ok: true, status });
  });

  app.post('/api/windows-bluetooth/open-settings', (_req: Request, res: Response) => {
    if (process.platform !== 'win32') {
      res.status(400).json({
        ok: false,
        error: 'Windows Bluetooth Settings shortcut works when running on Windows.',
      });
      return;
    }
    try {
      execFile('explorer.exe', ['ms-settings:bluetooth'], { windowsHide: false });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, error: 'Could not open Windows Bluetooth Settings.' });
    }
  });

  app.get('/api/portal/files', (_req: Request, res: Response) => {
    res.json({ files: receivedFiles });
  });

  app.post('/api/portal/upload', (req: Request, res: Response) => {
    const rawFiles = req.body?.files;
    if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
      res.status(400).json({ error: 'Please select at least one file to upload.' });
      return;
    }
    if (rawFiles.length > MAX_FILES_PER_BATCH) {
      res.status(400).json({ error: `Max ${MAX_FILES_PER_BATCH} files per upload.` });
      return;
    }

    const added: ReceivedFileItem[] = [];
    for (const entry of rawFiles) {
      const dataUrl = typeof entry?.dataUrl === 'string' ? entry.dataUrl.trim() : '';
      if (!dataUrl || dataUrl.length > MAX_DATA_URL_LENGTH || !ALLOWED_DATA_URL_RE.test(dataUrl)) {
        res.status(400).json({
          error: 'Unsupported file format or size. Upload JPG, PNG, WebP, PDF, or TXT under 25 MB.',
        });
        return;
      }

      const name = sanitizeFileName(entry?.name);
      const mimeType =
        typeof entry?.mimeType === 'string' && entry.mimeType
          ? entry.mimeType.slice(0, 80)
          : 'application/octet-stream';
      const sizeBytes =
        typeof entry?.sizeBytes === 'number' && Number.isFinite(entry.sizeBytes) && entry.sizeBytes >= 0
          ? Math.round(entry.sizeBytes)
          : Math.round((dataUrl.length * 3) / 4);

      const source: ReceivedFileItem['source'] =
        entry?.source === 'bluetooth'
          ? 'bluetooth'
          : entry?.source === 'local'
            ? 'local'
            : 'wifi';

      added.push({
        id: `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        name,
        mimeType,
        sizeBytes,
        dataUrl,
        receivedAt: new Date().toISOString(),
        kind: detectKind(mimeType, name),
        source,
      });
    }

    receivedFiles = [...added.reverse(), ...receivedFiles].slice(0, MAX_STORED_FILES);
    broadcastEvent('files', { files: receivedFiles });
    res.json({ ok: true, added });
  });

  app.delete('/api/portal/files/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    receivedFiles = receivedFiles.filter((f) => f.id !== id);
    broadcastEvent('files', { files: receivedFiles });
    res.json({ ok: true });
  });

  app.delete('/api/portal/files', (_req: Request, res: Response) => {
    receivedFiles = [];
    broadcastEvent('files', { files: receivedFiles });
    res.json({ ok: true });
  });

  app.get('/api/portal/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(`event: files\ndata: ${JSON.stringify({ files: receivedFiles })}\n\n`);

    const keepalive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepalive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepalive);
      sseClients.delete(res);
    });
  });

  // Customer mobile Upload Portal page served with customizable HTML from Settings
  app.get('/portal', (_req: Request, res: Response) => {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none';`
    );
    const html = buildPortalDocument({
      customHtml: portalConfig.portalCustomHtml,
      shopName: portalConfig.shopName,
      nonce,
      includeUploadScript: true,
    });
    res.type('html').send(html);
  });

  const isProd = options?.isProd ?? process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = options?.distDir ?? path.resolve(currentDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) {
        res.status(404).send('Build output not found.');
        return;
      }
      res.sendFile(indexFile, (err) => {
        if (!err || res.headersSent) return;
        try {
          res.type('html').send(fs.readFileSync(indexFile, 'utf8'));
        } catch {
          res.status(500).send('Failed to load application page.');
        }
      });
    });
  }

  const { server, port } = await listenWithFallback(
    app,
    options?.port ?? DEFAULT_PORT,
    Boolean(options?.allowPortFallback)
  );
  server.once('close', () => {
    stopBluetoothWatcher();
  });
  activeServerPort = port;
  console.log(`Simple Rush ID Print server listening on http://0.0.0.0:${port}`);

  return { app, server, port };
}

if (process.env.ELECTRON_MANAGED_SERVER !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
