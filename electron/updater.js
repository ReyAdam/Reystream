const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const UPDATE_REPO = 'ReyAdam/Reystream';
const LATEST_RELEASE_API = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
const ALLOWED_UPDATE_HOSTS = new Set([
  'api.github.com',
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);
const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 15000;
const DOWNLOAD_STALL_TIMEOUT_MS = 30000;

function normalizeVersion(raw) {
  return String(raw || '').trim().replace(/^[vV]+/, '');
}

function parseSemver(raw) {
  const clean = normalizeVersion(raw);
  const match = clean.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function compareVersions(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (const key of ['major', 'minor', 'patch']) {
    if (pa[key] !== pb[key]) return pa[key] > pb[key] ? 1 : -1;
  }
  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  if (pa.prerelease.length === 0 && pb.prerelease.length > 0) return 1;
  if (pa.prerelease.length > 0 && pb.prerelease.length === 0) return -1;
  for (let i = 0; i < len; i++) {
    const ai = pa.prerelease[i];
    const bi = pb.prerelease[i];
    if (ai === undefined) return -1;
    if (bi === undefined) return 1;
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) {
      const diff = Number(ai) - Number(bi);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    } else if (ai !== bi) {
      return ai > bi ? 1 : -1;
    }
  }
  return 0;
}

function isAllowedUpdateUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_UPDATE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isAllowedReleasePageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'github.com' &&
      parsed.pathname.toLowerCase().startsWith(`/${UPDATE_REPO.toLowerCase()}/releases`)
    );
  } catch {
    return false;
  }
}

function sanitizeFileName(name) {
  const base = path.basename(String(name || 'update.exe'));
  return base.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function extractChangelog(body) {
  const text = String(body || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const marked = text.match(/<!--\s*UPDATE_NOTES_START\s*-->([\s\S]*?)<!--\s*UPDATE_NOTES_END\s*-->/i);
  const sectionMatch = !marked
    ? text.match(/###\s*(?:Apa yang baru|What's Changed|Perubahan|Changelog)\s*\n([\s\S]*?)(?=\n###\s|\n##\s|$)/i)
    : null;
  const source = marked ? marked[1] : sectionMatch ? sectionMatch[1] : text;

  const lines = [];
  for (const rawLine of source.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    // Skip boilerplate download tables, HTML comments, SmartScreen notes, SHA info, or headings
    if (/^<!--/.test(line) || /^\|/.test(line) || /^-{3,}$/.test(line)) continue;
    if (/^(##?\s*Download|###\s*(Pengguna|Catatan Windows|Verifikasi File|Full Changelog))/i.test(line)) {
      if (!marked && !sectionMatch) break;
      continue;
    }
    if (/^\*\*Full Changelog\*\*/i.test(line)) continue;
    if (/^Pilih file sesuai PC Anda/i.test(line)) continue;
    const cleaned = line
      .replace(/^[-*•]\s+/, '')
      .replace(/^#{1,6}\s+/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+by\s+@\S+\s+in\s+https?:\/\/\S+$/i, '')
      .trim();
    if (cleaned) lines.push(cleaned);
    if (lines.length >= 20) break;
  }
  return lines;
}

function pickAssetForPlatform(assets, arch, isPortable) {
  const list = Array.isArray(assets) ? assets : [];
  const exeAssets = list.filter(a => typeof a?.name === 'string' && /\.exe$/i.test(a.name));
  const safeArch = ['x64', 'ia32', 'arm64'].includes(arch) ? arch : 'x64';
  const archSuffix = new RegExp(`-${safeArch}\\.exe$`, 'i');

  const portable = exeAssets.find(a => /portable/i.test(a.name) && archSuffix.test(a.name));
  const setup = exeAssets.find(a => /setup/i.test(a.name) && archSuffix.test(a.name));
  const anyArch = exeAssets.find(a => archSuffix.test(a.name));

  let chosen = null;
  let willReplacePortable = false;
  if (isPortable && portable) {
    chosen = portable;
    willReplacePortable = true;
  } else if (setup) {
    chosen = setup;
  } else if (portable) {
    chosen = portable;
  } else if (anyArch) {
    chosen = anyArch;
  }

  const checksumAsset = list.find(a => typeof a?.name === 'string' && /^SHA256SUMS\.txt$/i.test(a.name)) || null;
  return { asset: chosen, checksumAsset, willReplacePortable };
}

function parseSha256Sums(content, targetFileName) {
  const needle = String(targetFileName || '').toLowerCase();
  const lines = String(content || '').split(/\r?\n/);
  for (const line of lines) {
    const match = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (!match) continue;
    if (match[2].trim().toLowerCase() === needle) {
      return match[1].toLowerCase();
    }
  }
  return null;
}

function httpsGetText(url, version, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    if (!isAllowedUpdateUrl(url)) {
      return reject(new Error('URL pembaruan tidak diizinkan.'));
    }

    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `Reystream-Desktop/${version}`,
          Accept: url.includes('api.github.com') ? 'application/vnd.github+json' : 'text/plain, */*',
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      res => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) return reject(new Error('Terlalu banyak pengalihan saat memeriksa update.'));
          const nextUrl = new URL(res.headers.location, url).toString();
          return resolve(httpsGetText(nextUrl, version, redirectsLeft - 1));
        }
        if (status < 200 || status >= 300) {
          res.resume();
          return reject(new Error(`Server merespons HTTP ${status}.`));
        }
        const chunks = [];
        let size = 0;
        res.on('data', chunk => {
          size += chunk.length;
          if (size > 1024 * 1024) {
            req.destroy(new Error('Respons server terlalu besar.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', reject);
      }
    );

    req.on('timeout', () => req.destroy(new Error('Koneksi timeout saat memeriksa update.')));
    req.on('error', reject);
  });
}

function hashFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
    stream.on('error', reject);
  });
}

function createUpdater({ app, getMainWindow, shell }) {
  let latestUpdate = null;
  let activeRequest = null;
  let activeFilePath = null;
  let isDownloading = false;
  let downloadToken = 0;

  const isPortable = () => Boolean(process.env.PORTABLE_EXECUTABLE_FILE);

  function send(channel, payload) {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }

  function cleanupFile(targetPath) {
    if (!targetPath) return;
    try {
      if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
    } catch { }
  }

  async function checkForUpdates({ silent = false } = {}) {
    const currentVersion = normalizeVersion(app.getVersion());
    try {
      const raw = await httpsGetText(LATEST_RELEASE_API, currentVersion);
      const release = JSON.parse(raw);
      const latestVersion = normalizeVersion(release.tag_name || release.name);
      const htmlUrl = isAllowedReleasePageUrl(release.html_url)
        ? release.html_url
        : `https://github.com/${UPDATE_REPO}/releases/latest`;

      if (!latestVersion || !parseSemver(latestVersion)) {
        throw new Error('Informasi versi rilis tidak valid.');
      }

      if (compareVersions(latestVersion, currentVersion) <= 0) {
        latestUpdate = null;
        return {
          status: 'up-to-date',
          currentVersion,
          latestVersion,
          htmlUrl,
        };
      }

      const portable = isPortable();
      const { asset, checksumAsset, willReplacePortable } = pickAssetForPlatform(
        release.assets,
        process.arch,
        portable
      );

      const notes = extractChangelog(release.body);
      const info = {
        status: 'available',
        currentVersion,
        latestVersion,
        tagName: release.tag_name || `v${latestVersion}`,
        releaseName: release.name || `Reystream v${latestVersion}`,
        publishedAt: release.published_at || '',
        notes: notes.length ? notes : ['Perbaikan stabilitas, keamanan, dan performa aplikasi.'],
        assetName: asset?.name || '',
        assetSize: Number(asset?.size) || 0,
        downloadUrl: asset?.browser_download_url || '',
        checksumUrl: checksumAsset?.browser_download_url || '',
        isPortable: portable,
        willReplacePortable,
        canAutoInstall: Boolean(asset?.browser_download_url) && process.platform === 'win32',
        htmlUrl,
      };

      latestUpdate = info;
      if (silent) {
        send('update:available', info);
      }
      return info;
    } catch (err) {
      return {
        status: 'error',
        currentVersion,
        message: err?.message || 'Gagal memeriksa pembaruan.',
        htmlUrl: `https://github.com/${UPDATE_REPO}/releases/latest`,
      };
    }
  }

  function downloadFile(url, destPath, version, expectedTotal, onProgress, redirectsLeft = MAX_REDIRECTS) {
    return new Promise((resolve, reject) => {
      if (!isAllowedUpdateUrl(url)) {
        return reject(new Error('URL unduhan pembaruan tidak diizinkan.'));
      }

      let settled = false;
      const done = (err, val) => {
        if (settled) return;
        settled = true;
        activeRequest = null;
        if (err) reject(err);
        else resolve(val);
      };

      const req = https.get(
        url,
        {
          headers: {
            'User-Agent': `Reystream-Desktop/${version}`,
            Accept: 'application/octet-stream, */*',
          },
          timeout: DOWNLOAD_STALL_TIMEOUT_MS,
        },
        res => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            if (redirectsLeft <= 0) return done(new Error('Terlalu banyak pengalihan saat mengunduh update.'));
            const nextUrl = new URL(res.headers.location, url).toString();
            return resolve(downloadFile(nextUrl, destPath, version, expectedTotal, onProgress, redirectsLeft - 1));
          }
          if (status < 200 || status >= 300) {
            res.resume();
            return done(new Error(`Gagal mengunduh file update (HTTP ${status}).`));
          }

          const total = Number(res.headers['content-length']) || expectedTotal || 0;
          let transferred = 0;
          let lastEmit = 0;
          const fileStream = fs.createWriteStream(destPath);

          res.on('data', chunk => {
            transferred += chunk.length;
            const now = Date.now();
            if (now - lastEmit >= 120 || (total && transferred >= total)) {
              lastEmit = now;
              const percent = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0;
              onProgress({ phase: 'downloading', percent, transferred, total });
            }
          });

          res.on('error', err => {
            fileStream.destroy();
            done(err);
          });

          fileStream.on('error', err => {
            res.destroy();
            done(err);
          });

          fileStream.on('finish', () => {
            fileStream.close(() => done(null, { transferred, total }));
          });

          res.pipe(fileStream);
        }
      );

      activeRequest = req;
      req.on('timeout', () => req.destroy(new Error('Unduhan terhenti (timeout). Silakan coba lagi.')));
      req.on('error', err => done(err));
    });
  }

  function launchInstallerAndQuit(filePath, info) {
    if (info.willReplacePortable && process.env.PORTABLE_EXECUTABLE_FILE) {
      const updateDir = path.dirname(filePath);
      const batPath = path.join(updateDir, 'apply-reystream-update.cmd');
      const batContent = [
        '@echo off',
        'setlocal',
        'set "SRC=%REYSTREAM_SRC%"',
        'set "DST=%REYSTREAM_DST%"',
        'for /L %%i in (1,1,15) do (',
        '  ping -n 2 127.0.0.1 >nul',
        '  copy /Y "%SRC%" "%DST%" >nul 2>&1 && (',
        '    del /Q "%SRC%" >nul 2>&1',
        '    start "" "%DST%"',
        '    (goto) 2>nul & del "%~f0"',
        '  )',
        ')',
        'start "" "%SRC%"',
        '(goto) 2>nul & del "%~f0"',
        '',
      ].join('\r\n');
      fs.writeFileSync(batPath, batContent, 'utf8');

      spawn('cmd.exe', ['/d', '/c', batPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: {
          ...process.env,
          REYSTREAM_SRC: filePath,
          REYSTREAM_DST: process.env.PORTABLE_EXECUTABLE_FILE,
        },
      }).unref();
    } else {
      // Installer NSIS Reystream (electron-builder): install senyap di lokasi lama + buka ulang otomatis
      spawn(filePath, ['/S', '--updated', '--force-run'], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    }

    setTimeout(() => {
      app.quit();
    }, 350);
  }

  async function downloadAndInstallUpdate() {
    if (isDownloading) {
      return { ok: false, message: 'Unduhan pembaruan sedang berjalan.' };
    }
    if (!latestUpdate || !latestUpdate.downloadUrl) {
      return { ok: false, message: 'File pembaruan untuk perangkat ini tidak ditemukan.' };
    }
    if (process.platform !== 'win32') {
      if (isAllowedReleasePageUrl(latestUpdate.htmlUrl)) {
        await shell.openExternal(latestUpdate.htmlUrl).catch(() => { });
      }
      return { ok: false, message: 'Instalasi otomatis hanya tersedia di Windows. Halaman rilis dibuka di browser.' };
    }

    const info = latestUpdate;
    const currentVersion = normalizeVersion(app.getVersion());
    const safeName = sanitizeFileName(info.assetName || `Reystream-${info.latestVersion}.exe`);
    const updateDir = path.join(os.tmpdir(), 'reystream-update');
    fs.mkdirSync(updateDir, { recursive: true });
    const partPath = path.join(updateDir, `${safeName}.part`);
    const finalPath = path.join(updateDir, safeName);

    cleanupFile(partPath);
    cleanupFile(finalPath);
    const token = ++downloadToken;
    activeFilePath = partPath;
    isDownloading = true;

    try {
      send('update:progress', {
        phase: 'downloading',
        percent: 0,
        transferred: 0,
        total: info.assetSize || 0,
        message: 'Memulai unduhan pembaruan…',
      });

      const result = await downloadFile(
        info.downloadUrl,
        partPath,
        currentVersion,
        info.assetSize || 0,
        progress => {
          if (token === downloadToken) send('update:progress', progress);
        }
      );

      if (token !== downloadToken) return { ok: false, canceled: true, message: 'Unduhan dibatalkan.' };
      if (!result || result.transferred <= 0) {
        throw new Error('File pembaruan kosong atau rusak.');
      }

      send('update:progress', {
        phase: 'verifying',
        percent: 100,
        transferred: result.transferred,
        total: info.assetSize || result.transferred,
        message: 'Memverifikasi integritas file…',
      });

      // Wajib lolos verifikasi: tanpa checksum yang sah, installer tidak pernah dijalankan.
      if (!info.checksumUrl || !isAllowedUpdateUrl(info.checksumUrl)) {
        throw new Error('Verifikasi keamanan gagal (SHA256SUMS.txt tidak tersedia). Unduh manual dari halaman rilis.');
      }
      let checksumText = '';
      try {
        checksumText = await httpsGetText(info.checksumUrl, currentVersion);
      } catch {
        checksumText = '';
      }
      if (token !== downloadToken) return { ok: false, canceled: true, message: 'Unduhan dibatalkan.' };
      const expectedHash = parseSha256Sums(checksumText, info.assetName);
      if (!expectedHash) {
        throw new Error('Verifikasi keamanan gagal (checksum file tidak ditemukan). Silakan coba lagi.');
      }
      if ((await hashFileSha256(partPath)) !== expectedHash) {
        throw new Error('Verifikasi keamanan gagal (checksum tidak cocok). Silakan coba unduh ulang.');
      }

      if (token !== downloadToken) return { ok: false, canceled: true, message: 'Unduhan dibatalkan.' };
      fs.renameSync(partPath, finalPath);
      activeFilePath = null;
      isDownloading = false;

      send('update:progress', {
        phase: 'installing',
        percent: 100,
        transferred: result.transferred,
        total: info.assetSize || result.transferred,
        message: 'Memasang pembaruan & membuka ulang Reystream…',
      });

      launchInstallerAndQuit(finalPath, info);
      return { ok: true };
    } catch (err) {
      if (token !== downloadToken) return { ok: false, canceled: true, message: 'Unduhan dibatalkan.' };
      cleanupFile(partPath);
      cleanupFile(finalPath);
      activeFilePath = null;
      isDownloading = false;
      const canceled = err?.code === 'ECONNRESET' && err?.canceledByUser;
      const message = canceled ? 'Unduhan dibatalkan.' : err?.message || 'Gagal mengunduh pembaruan.';
      send('update:progress', {
        phase: canceled ? 'canceled' : 'error',
        message,
      });
      return { ok: false, canceled, message };
    }
  }

  function cancelDownload() {
    if (!activeRequest && !isDownloading) return false;
    downloadToken += 1;
    const req = activeRequest;
    activeRequest = null;
    if (req) {
      const err = new Error('Unduhan dibatalkan.');
      err.code = 'ECONNRESET';
      err.canceledByUser = true;
      req.destroy(err);
    }
    cleanupFile(activeFilePath);
    activeFilePath = null;
    isDownloading = false;
    send('update:progress', { phase: 'canceled', message: 'Unduhan dibatalkan.' });
    return true;
  }

  async function openReleasePage(rawUrl) {
    const fallback = `https://github.com/${UPDATE_REPO}/releases/latest`;
    const target = isAllowedReleasePageUrl(rawUrl) ? rawUrl : fallback;
    await shell.openExternal(target).catch(() => { });
    return true;
  }

  return {
    checkForUpdates,
    downloadAndInstallUpdate,
    cancelDownload,
    openReleasePage,
    isPortable,
  };
}

module.exports = {
  UPDATE_REPO,
  normalizeVersion,
  compareVersions,
  extractChangelog,
  pickAssetForPlatform,
  parseSha256Sums,
  isAllowedUpdateUrl,
  isAllowedReleasePageUrl,
  createUpdater,
};
