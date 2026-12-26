const { app, BrowserWindow, shell, session, ipcMain, Menu, dialog, screen, Notification } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createUpdater } = require('./updater');

const APP_DIR = path.join(__dirname, '..', 'app');
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.png');
const PREFERRED_PORTS = [45821, 45822, 45823, 0];
const WINDOW_STATE_FILE = () => path.join(app.getPath('userData'), 'window-state.json');
const GPU_FALLBACK_FILE = () => path.join(app.getPath('userData'), 'gpu-fallback.flag');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'wa.me',
  'api.whatsapp.com',
  't.me',
  'telegram.me',
  'www.facebook.com',
  'facebook.com',
  'x.com',
  'twitter.com',
  'www.instagram.com',
  'instagram.com',
  'github.com',
  'reyadam.github.io',
  'reystream.vercel.app',
]);

let mainWindow = null;
let staticServer = null;
let localOrigin = '';
let gpuCrashCount = 0;
let updateCheckedOnStartup = false;
const activeNotifications = new Set();

const updater = createUpdater({
  app,
  getMainWindow: () => mainWindow,
  shell,
});

// Dukungan fallback otomatis ke software rendering jika driver GPU PC bermasalah
try {
  if (fs.existsSync(GPU_FALLBACK_FILE()) || process.argv.includes('--disable-gpu')) {
    app.disableHardwareAcceleration();
  }
} catch { }

// Pastikan video/trailer bisa diputar otomatis dengan lancar di semua PC
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Tangani error tak terduga agar aplikasi tidak menutup diam-diam
process.on('uncaughtException', err => {
  console.error('[Reystream] Uncaught exception:', err);
});
process.on('unhandledRejection', reason => {
  console.error('[Reystream] Unhandled rejection:', reason);
});

function isVisibleOnAnyDisplay(bounds) {
  try {
    const displays = screen.getAllDisplays();
    return displays.some(d => {
      const wa = d.workArea;
      const overlapX = Math.min(bounds.x + bounds.width, wa.x + wa.width) - Math.max(bounds.x, wa.x);
      const overlapY = Math.min(bounds.y + bounds.height, wa.y + wa.height) - Math.max(bounds.y, wa.y);
      return overlapX >= 100 && overlapY >= 100;
    });
  } catch {
    return false;
  }
}

function loadWindowState() {
  const wa = screen.getPrimaryDisplay().workAreaSize;
  const fallbackWidth = Math.max(640, Math.min(1280, wa.width - 40));
  const fallbackHeight = Math.max(480, Math.min(800, wa.height - 40));
  const fallback = { width: fallbackWidth, height: fallbackHeight, isMaximized: false };

  try {
    const raw = fs.readFileSync(WINDOW_STATE_FILE(), 'utf8');
    const data = JSON.parse(raw);
    const width = typeof data.width === 'number' ? Math.max(640, Math.min(data.width, wa.width)) : fallbackWidth;
    const height = typeof data.height === 'number' ? Math.max(480, Math.min(data.height, wa.height)) : fallbackHeight;
    const isMaximized = Boolean(data.isMaximized);

    if (typeof data.x === 'number' && typeof data.y === 'number') {
      const candidate = { x: data.x, y: data.y, width, height };
      if (isVisibleOnAnyDisplay(candidate)) {
        return { ...candidate, isMaximized };
      }
    }
    return { width, height, isMaximized };
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? loadWindowState() : win.getBounds();
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(
      WINDOW_STATE_FILE(),
      JSON.stringify({
        width: Math.max(640, bounds.width || 1280),
        height: Math.max(480, bounds.height || 800),
        x: typeof bounds.x === 'number' ? bounds.x : undefined,
        y: typeof bounds.y === 'number' ? bounds.y : undefined,
        isMaximized,
      })
    );
  } catch { }
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = err => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server.address().port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

async function startStaticServer() {
  const appRoot = path.resolve(APP_DIR);

  const server = http.createServer((req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405);
        res.end('Method not allowed');
        return;
      }

      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/' || relPath === '') relPath = '/index.html';

      const safePath = path.normalize(path.join(appRoot, relPath));
      if (!safePath.startsWith(appRoot + path.sep) && safePath !== appRoot) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let targetPath = safePath;
      if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) {
        targetPath = path.join(targetPath, 'index.html');
      }

      if (!fs.existsSync(targetPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const ext = path.extname(targetPath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const cache = ['.html', '.js', '.css'].includes(ext) ? 'no-cache' : 'public, max-age=3600';
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': cache,
        'X-Content-Type-Options': 'nosniff',
      });

      if (method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(targetPath).pipe(res);
    } catch {
      res.writeHead(500);
      res.end('Internal server error');
    }
  });

  // Coba beberapa port tetap (agar localStorage/sesi akun konsisten), lalu fallback port acak
  // Menangani EADDRINUSE maupun EACCES (port ter-reserve oleh Hyper-V/WSL2/firewall di Windows)
  let lastError = null;
  for (const port of PREFERRED_PORTS) {
    try {
      const boundPort = await listenOnPort(server, port);
      return { server, origin: `http://127.0.0.1:${boundPort}` };
    } catch (err) {
      lastError = err;
      if (err.code !== 'EADDRINUSE' && err.code !== 'EACCES') {
        throw err;
      }
    }
  }
  throw lastError || new Error('Tidak dapat membuka server lokal internal.');
}

function isAllowedExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function getCleanChromeUserAgent(rawUa) {
  return String(rawUa || '')
    .replace(/\sElectron\/[^\s]+/gi, '')
    .replace(/\sreystream-desktop\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function configureSession() {
  const ses = session.defaultSession;

  // Gunakan User-Agent Chrome desktop standar agar provider embed video tidak memblokir Electron
  const cleanUa = getCleanChromeUserAgent(ses.getUserAgent());
  if (cleanUa) {
    ses.setUserAgent(cleanUa);
  }

  // Biarkan Chromium mengirim Referer asli (http://127.0.0.1:<port>/) agar YouTube mengizinkan embed.
  // JANGAN override ke https://www.youtube.com/ karena YouTube menolak self-referer (ERROR / tidak bisa diputar).
  ses.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://www.youtube.com/embed/*',
        'https://www.youtube-nocookie.com/embed/*',
      ],
    },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      const hasReferer = Object.keys(headers).some(k => k.toLowerCase() === 'referer' && headers[k]);
      if (!hasReferer && localOrigin) {
        headers.Referer = `${localOrigin}/`;
      }
      callback({ requestHeaders: headers });
    }
  );

  // Izinkan fullscreen/media otomatis; tolak izin sensitif seperti kamera/mikrofon/lokasi
  const allowedPermissions = new Set(['fullscreen', 'clipboard-sanitized-write', 'clipboard-read', 'mediaKeySystem']);
  ses.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });
}

function buildErrorHtml(message) {
  const safeMsg = String(message || 'Koneksi terputus').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const retryUrl = localOrigin ? localOrigin.replace(/'/g, '') : '';
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><title>Reystream</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0b0b0e; color:#f4f4f6; font-family:system-ui,-apple-system,Segoe UI,sans-serif; }
  .box { text-align:center; padding:32px; max-width:440px; }
  h1 { margin:0 0 8px; font-size:22px; }
  p { margin:0 0 20px; color:#a1a1aa; font-size:14px; line-height:1.5; }
  button { background:#e50914; color:#fff; border:0; padding:10px 22px; border-radius:8px; font-weight:600; cursor:pointer; font-size:14px; }
  button:hover { filter:brightness(1.1); }
</style></head>
<body><div class="box">
  <h1>Reystream gagal dimuat</h1>
  <p>${safeMsg}</p>
  <button onclick="${retryUrl ? `location.href='${retryUrl}'` : 'location.reload()'}">Coba lagi</button>
</div></body></html>`)}`;
}

function friendlyLoadError(errorCode, errorDescription, validatedURL) {
  if (errorCode === -106 || errorCode === -105 || errorCode === -118) {
    return 'Tidak ada koneksi internet atau server tidak terjangkau. Periksa koneksi lalu klik Coba lagi.';
  }
  return `${errorDescription || 'Gagal memuat halaman'} (${validatedURL || ''})`;
}

function createWindow() {
  const state = loadWindowState();

  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 640,
    minHeight: 480,
    title: 'Reystream',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    backgroundColor: '#0b0b0e',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  // Blokir semua popup iklan dari iframe pihak ketiga; hanya izinkan link sosial resmi di browser sistem
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url).catch(() => { });
    }
    return { action: 'deny' };
  });

  // Cegah pengalihan halaman utama oleh iklan/script iframe
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(localOrigin) || url.startsWith('data:text/html')) {
      return;
    }
    event.preventDefault();
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url).catch(() => { });
    }
  });

  // Saat pengguna menutup jendela/reload ketika player terbuka (noShield memasang beforeunload), izinkan tanpa dialog macet.
  // Pengalihan halaman utama oleh iklan sudah diblokir oleh handler will-navigate di atas.
  mainWindow.webContents.on('will-prevent-unload', event => {
    event.preventDefault();
  });

  // Pintasan keyboard desktop: F11 fullscreen, F5/Ctrl+R reload, Ctrl+Shift+I devtools
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    } else if (input.key === 'F5' || ((input.control || input.meta) && input.key.toLowerCase() === 'r')) {
      event.preventDefault();
      if (input.shift) mainWindow.webContents.reloadIgnoringCache();
      else mainWindow.webContents.reload();
    } else if ((input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i') {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return; // Abaikan ERR_ABORTED
    mainWindow.loadURL(buildErrorHtml(friendlyLoadError(errorCode, errorDescription, validatedURL)));
  });

  // Pemulihan otomatis jika renderer mengalami crash pada PC dengan RAM terbatas / iklan berat
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (!mainWindow || mainWindow.isDestroyed() || details.reason === 'clean-exit') return;
    dialog
      .showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Reystream',
        message: 'Tampilan Reystream mengalami gangguan.',
        detail: `Alasan: ${details.reason}. Muat ulang aplikasi sekarang?`,
        buttons: ['Muat Ulang', 'Tutup'],
        defaultId: 0,
        cancelId: 1,
      })
      .then(res => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (res.response === 0) mainWindow.loadURL(localOrigin);
        else mainWindow.close();
      })
      .catch(() => { });
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    if (updateCheckedOnStartup) return;
    const loadedUrl = mainWindow?.webContents.getURL() || '';
    if (!localOrigin || !loadedUrl.startsWith(localOrigin)) return;
    updateCheckedOnStartup = true;
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        updater.checkForUpdates({ silent: true }).catch(() => { });
      }
    }, 1800);
  });

  mainWindow.on('close', () => {
    saveWindowState(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(localOrigin);
}

// Pemulihan otomatis jika proses GPU crash berulang kali (driver GPU lama / bermasalah)
app.on('child-process-gone', (_event, details) => {
  if (details.type === 'GPU' && details.reason !== 'clean-exit') {
    gpuCrashCount += 1;
    if (gpuCrashCount >= 2 && !fs.existsSync(GPU_FALLBACK_FILE())) {
      try {
        fs.mkdirSync(app.getPath('userData'), { recursive: true });
        fs.writeFileSync(GPU_FALLBACK_FILE(), '1');
      } catch { }
      app.relaunch({ args: process.argv.slice(1).concat(['--disable-gpu']) });
      app.exit(0);
    }
  }
});

ipcMain.handle('window:toggle-fullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('window:is-fullscreen', () => {
  return mainWindow ? mainWindow.isFullScreen() : false;
});

ipcMain.handle('app:version', () => app.getVersion());

ipcMain.handle('update:check', () => updater.checkForUpdates({ silent: false }));
ipcMain.handle('update:download-install', () => updater.downloadAndInstallUpdate());
ipcMain.handle('update:cancel', () => updater.cancelDownload());
ipcMain.handle('update:open-release', (_event, url) => updater.openReleasePage(url));

ipcMain.handle('notif:show', (_event, payload) => {
  try {
    if (!Notification || !Notification.isSupported()) {
      return { ok: false, reason: 'unsupported' };
    }
    const title = String(payload?.title || 'Reystream').slice(0, 120);
    const body = String(payload?.body || '').slice(0, 280);
    const tag = String(payload?.tag || '').slice(0, 120);
    const rawRoute = String(payload?.route || '#home').trim();
    const route = rawRoute.startsWith('#') ? rawRoute.slice(0, 160) : '#home';

    const notif = new Notification({
      title,
      body,
      icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
      silent: false,
    });
    activeNotifications.add(notif);
    const cleanup = () => activeNotifications.delete(notif);
    notif.on('close', cleanup);
    notif.on('failed', cleanup);
    notif.on('click', () => {
      cleanup();
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        if (!mainWindow.isVisible()) mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('notif:clicked', { route, tag });
      }
    });
    notif.show();
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'error' };
  }
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    app.setAppUserModelId('com.reystream.desktop');

    try {
      configureSession();
      const started = await startStaticServer();
      staticServer = started.server;
      localOrigin = started.origin;
      createWindow();
    } catch (err) {
      dialog.showErrorBox('Reystream', `Gagal memulai aplikasi:\n${err.message || err}`);
      app.quit();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && localOrigin) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    updater.cancelDownload();
    if (staticServer) {
      try { staticServer.close(); } catch { }
      staticServer = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
