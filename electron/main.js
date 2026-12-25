const { app, BrowserWindow, shell, session, ipcMain, Menu, dialog } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const APP_DIR = path.join(__dirname, '..', 'app');
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.png');
const PREFERRED_PORT = 45821;
const WINDOW_STATE_FILE = () => path.join(app.getPath('userData'), 'window-state.json');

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
]);

let mainWindow = null;
let staticServer = null;
let localOrigin = '';

function loadWindowState() {
  try {
    const raw = fs.readFileSync(WINDOW_STATE_FILE(), 'utf8');
    const data = JSON.parse(raw);
    if (typeof data.width === 'number' && typeof data.height === 'number') {
      return data;
    }
  } catch { }
  return { width: 1280, height: 800, isMaximized: false };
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
        width: Math.max(800, bounds.width || 1280),
        height: Math.max(560, bounds.height || 800),
        x: typeof bounds.x === 'number' ? bounds.x : undefined,
        y: typeof bounds.y === 'number' ? bounds.y : undefined,
        isMaximized,
      })
    );
  } catch { }
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let relPath = decodeURIComponent(reqUrl.pathname);
        if (relPath === '/' || relPath === '') relPath = '/index.html';

        const safePath = path.normalize(path.join(APP_DIR, relPath));
        const appRoot = path.resolve(APP_DIR);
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
        res.writeHead(200, {
          'Content-Type': mime,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        });
        fs.createReadStream(targetPath).pipe(res);
      } catch {
        res.writeHead(500);
        res.end('Internal server error');
      }
    });

    server.once('error', err => {
      if (err.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1', () => {
          const { port } = server.address();
          resolve({ server, origin: `http://127.0.0.1:${port}` });
        });
      } else {
        reject(err);
      }
    });

    server.listen(PREFERRED_PORT, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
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

function configureSession() {
  const ses = session.defaultSession;

  // Pastikan embed YouTube menerima Referer valid (menghindari Error 153 di localhost/desktop)
  ses.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://www.youtube.com/embed/*',
        'https://www.youtube-nocookie.com/embed/*',
      ],
    },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      if (!headers.Referer || headers.Referer.startsWith('http://127.0.0.1')) {
        headers.Referer = 'https://www.youtube.com/';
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
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><title>Reystream</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0b0b0e; color:#f4f4f6; font-family:system-ui,-apple-system,Segoe UI,sans-serif; }
  .box { text-align:center; padding:32px; max-width:420px; }
  h1 { margin:0 0 8px; font-size:22px; }
  p { margin:0 0 20px; color:#a1a1aa; font-size:14px; line-height:1.5; }
  button { background:#e50914; color:#fff; border:0; padding:10px 22px; border-radius:8px; font-weight:600; cursor:pointer; font-size:14px; }
  button:hover { filter:brightness(1.1); }
</style></head>
<body><div class="box">
  <h1>Reystream gagal dimuat</h1>
  <p>${safeMsg}</p>
  <button onclick="location.href='${localOrigin}'">Coba lagi</button>
</div></body></html>`)}`;
}

function createWindow() {
  const state = loadWindowState();

  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 800,
    minHeight: 560,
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

  // Pintasan keyboard desktop: F11 fullscreen, Esc keluar fullscreen, F5/Ctrl+R reload, Ctrl+Shift+I devtools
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
    mainWindow.loadURL(buildErrorHtml(`${errorDescription} (${validatedURL})`));
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', () => {
    saveWindowState(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(localOrigin);
}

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
    if (staticServer) {
      try { staticServer.close(); } catch { }
      staticServer = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
