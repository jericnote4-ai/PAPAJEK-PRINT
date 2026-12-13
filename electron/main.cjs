const { app, BrowserWindow, Menu, ipcMain, shell, session, dialog, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

process.env.ELECTRON_MANAGED_SERVER = '1';
process.env.NODE_ENV = 'production';

let mainWindow = null;
let splashWindow = null;
let serverHandle = null;
let activePort = 3000;

const ALLOWED_SPLASH_LOGO_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const SPLASH_THEME_PALETTES = {
  'cyber-cyan': {
    bg: '#020917',
    surface: '#0a1f44',
    accent: '#0284c7',
    accentBright: '#22d3ee',
    border: 'rgba(56, 189, 248, 0.45)',
    text: '#f8fafc',
    muted: '#94a3b8',
    isLight: false,
  },
  'royal-cobalt': {
    bg: '#04081a',
    surface: '#0d1b42',
    accent: '#2563eb',
    accentBright: '#60a5fa',
    border: 'rgba(96, 165, 250, 0.45)',
    text: '#f8fafc',
    muted: '#93c5fd',
    isLight: false,
  },
  'emerald-neon': {
    bg: '#02120e',
    surface: '#082c24',
    accent: '#059669',
    accentBright: '#34d399',
    border: 'rgba(52, 211, 153, 0.45)',
    text: '#f8fafc',
    muted: '#a7f3d0',
    isLight: false,
  },
  'crimson-pro': {
    bg: '#13040a',
    surface: '#2b0b18',
    accent: '#e11d48',
    accentBright: '#fb7185',
    border: 'rgba(251, 113, 133, 0.45)',
    text: '#f8fafc',
    muted: '#fda4af',
    isLight: false,
  },
  'clean-light': {
    bg: '#f1f5f9',
    surface: '#ffffff',
    accent: '#2563eb',
    accentBright: '#0284c7',
    border: 'rgba(148, 163, 184, 0.55)',
    text: '#0f172a',
    muted: '#475569',
    isLight: true,
  },
};

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readSavedSplashPrefs(dataDir) {
  let shopName = 'Simple Rush ID Print';
  let uiTheme = 'cyber-cyan';
  let shopLogoDataUrl = '';
  try {
    const cfgPath = path.join(dataDir, 'portal-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.shopName === 'string' && parsed.shopName.trim()) {
          shopName = parsed.shopName.trim().slice(0, 80);
        }
        if (typeof parsed.uiTheme === 'string' && SPLASH_THEME_PALETTES[parsed.uiTheme]) {
          uiTheme = parsed.uiTheme;
        }
        if (
          typeof parsed.shopLogoDataUrl === 'string' &&
          parsed.shopLogoDataUrl.length <= 2_800_000 &&
          ALLOWED_SPLASH_LOGO_RE.test(parsed.shopLogoDataUrl.trim())
        ) {
          shopLogoDataUrl = parsed.shopLogoDataUrl.trim();
        }
      }
    }
  } catch {
    // use defaults
  }

  const upper = shopName.toUpperCase();
  const secondary = 'PRINTING SERVICES';
  const primary =
    upper.endsWith(secondary) && upper.length > secondary.length + 1
      ? upper.slice(0, upper.length - secondary.length).trim()
      : upper;

  return {
    shopName,
    primary,
    secondary,
    shopLogoDataUrl,
    palette: SPLASH_THEME_PALETTES[uiTheme] || SPLASH_THEME_PALETTES['cyber-cyan'],
  };
}

function buildSplashHtml(prefs) {
  const { primary, secondary, shopLogoDataUrl, palette } = prefs;
  const trackBg = palette.isLight ? '#e2e8f0' : 'rgba(15, 23, 42, 0.85)';
  const bannerBg = palette.isLight
    ? 'linear-gradient(90deg, #eff6ff, #dbeafe, #eff6ff)'
    : `linear-gradient(90deg, ${palette.surface}, ${palette.bg}, ${palette.surface})`;
  const bannerText = palette.isLight ? '#1e3a8a' : '#ffffff';

  const logoBlock = shopLogoDataUrl
    ? `<div style="width:92px;height:92px;border-radius:16px;border:1px solid ${palette.border};background:${palette.surface};padding:6px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 22px ${palette.accentBright}33;">
         <img src="${shopLogoDataUrl}" alt="" style="max-width:100%;max-height:100%;object-fit:contain;display:block;" />
       </div>`
    : `<svg viewBox="0 0 120 90" width="122" height="92" aria-hidden="true" style="filter:drop-shadow(0 0 14px rgba(34,211,238,0.45));">
         <defs>
           <linearGradient id="spArc" x1="0%" y1="100%" x2="100%" y2="0%">
             <stop offset="0%" stop-color="#0284c7" />
             <stop offset="55%" stop-color="#22d3ee" />
             <stop offset="100%" stop-color="#e0f2fe" />
           </linearGradient>
           <linearGradient id="spLetter" x1="0%" y1="0%" x2="0%" y2="100%">
             <stop offset="0%" stop-color="#ffffff" />
             <stop offset="100%" stop-color="#bae6fd" />
           </linearGradient>
         </defs>
         <path d="M44 74 C16 70, 14 26, 48 12 C70 3, 94 12, 92 28 C82 14, 62 12, 46 21 C26 32, 26 60, 44 74 Z" fill="url(#spArc)" />
         <rect x="82" y="13" width="5.5" height="5.5" rx="1" fill="#38bdf8" />
         <rect x="90" y="9" width="4.5" height="4.5" rx="1" fill="#7dd3fc" />
         <rect x="92" y="18" width="4" height="4" rx="1" fill="#0ea5e9" />
         <path d="M42 66 L50 22 L76 22 C87 22, 92 31, 86 41 C82 47, 73 49, 62 49 L55 49 L52 66 Z M58 39 L65 39 C71 39, 75 36, 76 33 C76.5 30.5, 74 29, 68 29 L60 29 Z" fill="url(#spLetter)" />
         <rect x="52" y="47" width="44" height="20" rx="4" fill="#071e3e" stroke="#e0f2fe" stroke-width="2.2" />
         <rect x="61" y="42" width="26" height="7" rx="1.5" fill="#e0f2fe" />
         <path d="M59 58 L89 58 L93 78 L55 78 Z" fill="#ffffff" stroke="#0369a1" stroke-width="1.4" />
         <path d="M62 72 L70 63 L76 69 L80 65 L86 72 Z" fill="#0284c7" />
         <circle cx="80" cy="62" r="2.2" fill="#38bdf8" />
         <rect x="55" y="79" width="12" height="4" fill="#06b6d4" />
         <rect x="68" y="79" width="12" height="4" fill="#ec4899" />
         <rect x="81" y="79" width="12" height="4" fill="#facc15" />
       </svg>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    background: radial-gradient(ellipse 80% 70% at 50% 42%, ${palette.surface} 0%, ${palette.bg} 100%);
    color: ${palette.text};
    user-select: none;
  }
  .shell {
    position: relative;
    width: 100%; height: 100%;
    border: 1px solid ${palette.border};
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    padding: 26px 38px;
    text-align: center;
  }
  .bars { display: flex; gap: 6px; margin-bottom: 12px; }
  .bar { width: 6px; height: 16px; transform: skewX(-22deg); }
  .title {
    margin-top: 12px;
    font-size: 22px; font-weight: 800; font-style: italic;
    letter-spacing: 0.06em; line-height: 1.15;
    max-width: 440px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .subwrap { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
  .subbar { width: 4px; height: 12px; transform: skewX(-22deg); }
  .banner {
    border: 1px solid ${palette.border};
    background: ${bannerBg};
    color: ${bannerText};
    padding: 2px 14px;
    font-size: 10px; font-weight: 700; letter-spacing: 0.22em;
  }
  .cmyk { display: flex; gap: 4px; margin-top: 10px; }
  .cmyk span { height: 3px; width: 44px; display: block; }
  .progress-wrap { width: 100%; max-width: 360px; margin-top: 24px; }
  .progress-meta {
    display: flex; justify-content: space-between; align-items: center;
    font-size: 11px; margin-bottom: 7px;
  }
  #splash-status { color: ${palette.muted}; font-weight: 600; }
  #splash-pct {
    font-family: ui-monospace, Consolas, monospace;
    font-weight: 700; font-variant-numeric: tabular-nums;
    color: ${palette.accentBright};
  }
  .track {
    width: 100%; height: 10px; border-radius: 5px; overflow: hidden;
    background: ${trackBg};
    border: 1px solid ${palette.border};
  }
  #splash-fill {
    width: 100%; height: 100%;
    transform-origin: left center;
    transform: scaleX(0.16);
    transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
    background: linear-gradient(90deg, ${palette.accent}, ${palette.accentBright}, #a5f3fc);
    box-shadow: 0 0 12px ${palette.accentBright};
  }
</style>
</head>
<body>
  <div class="shell">
    <div class="bars">
      <span class="bar" style="background:${palette.accentBright};"></span>
      <span class="bar" style="background:${palette.accent};"></span>
      <span class="bar" style="background:${palette.muted};"></span>
    </div>
    ${logoBlock}
    <h1 class="title">${escapeHtml(primary)}</h1>
    <div class="subwrap">
      <span class="subbar" style="background:${palette.accentBright};"></span>
      <span class="subbar" style="background:${palette.accent};"></span>
      <div class="banner">${escapeHtml(secondary)}</div>
      <span class="subbar" style="background:${palette.accent};"></span>
      <span class="subbar" style="background:${palette.accentBright};"></span>
    </div>
    <div class="cmyk">
      <span style="background:#22d3ee;"></span>
      <span style="background:#ec4899;"></span>
      <span style="background:#facc15;"></span>
    </div>
    <div class="progress-wrap">
      <div class="progress-meta">
        <span id="splash-status">Starting print engine...</span>
        <span id="splash-pct">18%</span>
      </div>
      <div class="track">
        <div id="splash-fill"></div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

let splashProgressState = { pct: 18, label: 'Starting print engine...' };

function applySplashProgressToWindow() {
  if (!splashWindow || splashWindow.isDestroyed()) return;
  const { pct, label } = splashProgressState;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const scale = (clamped / 100).toFixed(3);
  const script = `(function(pct, scale, label){
    var fill = document.getElementById('splash-fill');
    var pctEl = document.getElementById('splash-pct');
    var stEl = document.getElementById('splash-status');
    if (fill) fill.style.transform = 'scaleX(' + scale + ')';
    if (pctEl) pctEl.textContent = pct + '%';
    if (stEl && label) stEl.textContent = label;
  })(${JSON.stringify(clamped)}, ${JSON.stringify(scale)}, ${JSON.stringify(String(label || ''))});`;
  try {
    void splashWindow.webContents.executeJavaScript(script).catch(() => {});
  } catch {
    // ignore splash update errors
  }
}

function createSplashWindow(prefs) {
  try {
    const win = new BrowserWindow({
      width: 520,
      height: 360,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      center: true,
      show: true,
      alwaysOnTop: true,
      skipTaskbar: false,
      title: prefs.shopName || 'Simple Rush ID Print',
      icon: resolveWindowIcon(),
      backgroundColor: prefs.palette.bg,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    const html = buildSplashHtml(prefs);
    void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    win.webContents.once('did-finish-load', () => {
      applySplashProgressToWindow();
    });
    win.on('closed', () => {
      if (splashWindow === win) {
        splashWindow = null;
      }
    });
    splashWindow = win;
    return win;
  } catch (err) {
    writeStartupLog(`createSplashWindow skipped: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function setSplashProgress(pct, statusText) {
  splashProgressState = { pct, label: statusText };
  applySplashProgressToWindow();
}

function closeSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    try {
      splashWindow.close();
    } catch {
      // ignore close errors
    }
  }
  splashWindow = null;
}

function writeStartupLog(line) {
  try {
    const userDataDir = app.getPath('userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.appendFileSync(
      path.join(userDataDir, 'startup.log'),
      `[${new Date().toISOString()}] ${line}\n`,
      'utf8'
    );
  } catch {
    // ignore logging failure
  }
}

process.on('uncaughtException', (err) => {
  const msg = err && err.stack ? err.stack : String(err);
  writeStartupLog(`uncaughtException: ${msg}`);
});

process.on('unhandledRejection', (err) => {
  const msg = err && err.stack ? err.stack : String(err);
  writeStartupLog(`unhandledRejection: ${msg}`);
});

function getServerEntry() {
  const candidates = [
    path.join(__dirname, '../dist-server/server.cjs'),
    path.join(process.resourcesPath || '', 'app/dist-server/server.cjs'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return require(candidate);
    }
  }
  throw new Error('Bundled backend dist-server/server.cjs was not found.');
}

function resolveDistDir() {
  const candidates = [
    path.join(__dirname, '../dist'),
    path.join(process.resourcesPath || '', 'app/dist'),
    path.join(process.resourcesPath || '', 'dist'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return path.join(__dirname, '../dist');
}

function resolveWindowIcon() {
  const names = process.platform === 'win32' ? ['icon.ico', 'icon.png'] : ['icon.png', 'icon.ico'];
  for (const name of names) {
    const candidates = [
      path.join(__dirname, '../build', name),
      path.join(process.resourcesPath || '', 'app/build', name),
    ];
    for (const candidate of candidates) {
      try {
        if (!candidate || !fs.existsSync(candidate)) continue;
        const img = nativeImage.createFromPath(candidate);
        if (img && !img.isEmpty()) return img;
      } catch {
        // ignore bad icon
      }
    }
  }
  return undefined;
}

function createAppMenu(localUrl) {
  try {
    const template = [
      {
        label: 'File',
        submenu: [
          {
            label: 'Print Current Sheet',
            accelerator: 'CmdOrCtrl+P',
            click: () => {
              if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.print();
            },
          },
          {
            label: 'Open Upload Portal in Browser',
            click: () => {
              shell.openExternal(`${localUrl}/portal`);
            },
          },
          { type: 'separator' },
          { role: 'quit', label: 'Exit' },
        ],
      },
      {
        label: 'View',
        submenu: [
          { role: 'reload' },
          { role: 'forceReload' },
          { type: 'separator' },
          { role: 'togglefullscreen' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { role: 'resetZoom' },
        ],
      },
    ];
    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
  } catch (err) {
    writeStartupLog(`createAppMenu skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}

const { execFile } = require('child_process');

ipcMain.on('window-minimize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
});

ipcMain.on('window-toggle-maximize', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
});

async function listInstalledPrinters() {
  if (!mainWindow || mainWindow.isDestroyed()) return [];
  try {
    const raw = await mainWindow.webContents.getPrintersAsync();
    return (Array.isArray(raw) ? raw : []).map((p) => ({
      name: String(p.name || ''),
      displayName: String(p.displayName || p.name || ''),
      description: String(p.description || ''),
      isDefault: Boolean(p.isDefault),
    }));
  } catch (err) {
    writeStartupLog(`getPrintersAsync failed: ${err instanceof Error ? err.message : String(err)}`);
    return [];
  }
}

ipcMain.handle('get-printers', async () => {
  return listInstalledPrinters();
});

ipcMain.handle('print-with-settings', async (_event, rawOpts) => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { ok: false, error: 'Main window unavailable.' };
  }
  const opts = rawOpts && typeof rawOpts === 'object' ? rawOpts : {};
  const printOpts = {
    silent: Boolean(opts.silent),
    printBackground: true,
    color: opts.color !== false,
    margins: { marginType: 'none' },
  };

  if (typeof opts.deviceName === 'string' && opts.deviceName.trim()) {
    printOpts.deviceName = opts.deviceName.trim();
  }

  const rawDpi = Number(opts.dpi);
  if (Number.isFinite(rawDpi) && rawDpi >= 72 && rawDpi <= 1200) {
    const dpiVal = Math.round(rawDpi);
    printOpts.dpi = { horizontal: dpiVal, vertical: dpiVal };
  }

  const wIn = Number(opts.widthIn);
  const hIn = Number(opts.heightIn);
  if (Number.isFinite(wIn) && wIn > 0 && Number.isFinite(hIn) && hIn > 0) {
    printOpts.pageSize = {
      width: Math.round(wIn * 25400),
      height: Math.round(hIn * 25400),
    };
  }

  return new Promise((resolve) => {
    try {
      mainWindow.webContents.print(printOpts, (success, failureReason) => {
        if (!success && failureReason) {
          writeStartupLog(`webContents.print failed: ${failureReason}`);
        }
        resolve({
          ok: Boolean(success),
          error: success ? undefined : failureReason || 'Print cancelled or failed.',
        });
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      writeStartupLog(`webContents.print exception: ${msg}`);
      resolve({ ok: false, error: msg });
    }
  });
});

ipcMain.handle('open-printer-preferences', async (_event, rawPrinterName) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Windows driver preferences are only available on Windows.' };
  }
  const requested = typeof rawPrinterName === 'string' ? rawPrinterName.trim() : '';
  const printers = await listInstalledPrinters();
  const target =
    (requested && printers.find((p) => p.name === requested || p.displayName === requested)) ||
    printers.find((p) => p.isDefault) ||
    printers[0];

  if (!target) {
    return { ok: false, error: 'No installed printer found on this Windows PC.' };
  }

  return new Promise((resolve) => {
    execFile(
      'rundll32.exe',
      ['printui.dll,PrintUIEntry', '/e', '/n', target.name],
      { windowsHide: false },
      (err) => {
        if (err) {
          resolve({ ok: false, error: err.message });
          return;
        }
        resolve({ ok: true });
      }
    );
  });
});

ipcMain.handle('pick-bluetooth-folder', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Bluetooth Receive Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
      return null;
    }
    return res.filePaths[0] || null;
  } catch {
    return null;
  }
});

async function createMainWindow() {
  const { startServer } = getServerEntry();
  const distDir = resolveDistDir();
  const dataDir = app.getPath('userData');
  const splashPrefs = readSavedSplashPrefs(dataDir);
  const splashShownAt = Date.now();

  createSplashWindow(splashPrefs);
  setSplashProgress(20, 'Starting print engine...');

  const started = await startServer({
    isProd: true,
    distDir,
    port: 3000,
    allowPortFallback: true,
    dataDir,
  });

  serverHandle = started.server;
  activePort = started.port;
  const localUrl = `http://127.0.0.1:${activePort}`;
  writeStartupLog(`Server listening at ${localUrl} (distDir=${distDir})`);

  setSplashProgress(52, 'Starting local upload portal...');

  try {
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
      const reqUrl = details?.requestingUrl || '';
      const isLocalApp =
        reqUrl.startsWith(`http://127.0.0.1:${activePort}`) ||
        reqUrl.startsWith(`http://localhost:${activePort}`);
      if (isLocalApp && (permission === 'media' || permission === 'clipboard-sanitized-write')) {
        callback(true);
        return;
      }
      callback(false);
    });
  } catch {
    // ignore permission hook failure
  }

  createAppMenu(localUrl);

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    frame: false,
    show: false,
    title: splashPrefs.shopName || 'Simple Rush ID Print',
    icon: resolveWindowIcon(),
    backgroundColor: splashPrefs.palette.bg,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('ms-settings:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    writeStartupLog(`did-fail-load code=${errorCode} desc=${errorDescription} url=${validatedURL}`);
  });

  let revealed = false;
  const revealMainWindow = () => {
    if (revealed) return;
    revealed = true;
    setSplashProgress(100, 'Ready');
    const elapsed = Date.now() - splashShownAt;
    const minHold = Math.max(220, 620 - elapsed);
    setTimeout(() => {
      closeSplashWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    }, minHold);
  };

  mainWindow.once('ready-to-show', () => {
    setSplashProgress(84, 'Loading studio dashboard...');
    revealMainWindow();
  });

  setTimeout(() => {
    revealMainWindow();
  }, 6000);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  setSplashProgress(70, 'Preparing workspace...');
  try {
    await mainWindow.loadURL(localUrl);
  } catch (err) {
    writeStartupLog(`loadURL failed (${localUrl}): ${err instanceof Error ? err.message : String(err)}`);
    await mainWindow.loadFile(path.join(distDir, 'index.html'));
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await createMainWindow();
    } catch (err) {
      closeSplashWindow();
      const msg = err instanceof Error ? err.stack || err.message : String(err);
      writeStartupLog(`Startup failed: ${msg}`);
      dialog.showErrorBox(
        'Simple Rush ID Print - Startup Error',
        err instanceof Error ? err.message : String(err)
      );
      app.quit();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });

  app.on('before-quit', () => {
    if (serverHandle) {
      try {
        serverHandle.close();
      } catch {
        // ignore close errors
      }
      serverHandle = null;
    }
  });
}
