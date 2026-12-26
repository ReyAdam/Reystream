/* ---------- Pembaruan otomatis dalam aplikasi (Desktop) ---------- */
(() => {
  const desktop = window.reystreamDesktop;
  const dlg = $('updateDialog');
  if (!desktop?.isDesktop || !dlg) return;

  let currentInfo = null;
  let phase = 'idle'; // idle | downloading | verifying | installing | error | canceled
  let appVersion = '';

  desktop.getVersion?.().then(v => {
    appVersion = v || '';
    const el = document.querySelector('[data-app-version]');
    if (el && appVersion) el.textContent = `Versi saat ini: v${appVersion}`;
  }).catch(() => { });

  const formatBytes = bytes => {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  };

  function renderDialog(progress = null) {
    if (!currentInfo) return;
    const info = currentInfo;
    const notes = Array.isArray(info.notes) && info.notes.length
      ? info.notes
      : ['Perbaikan bug, stabilitas, dan peningkatan performa aplikasi.'];
    const sizeText = formatBytes(info.assetSize);
    const modeNote = info.willReplacePortable
      ? 'File aplikasi portable akan diperbarui otomatis.'
      : 'Aplikasi akan diperbarui langsung tanpa menghapus data & versi lama secara manual.';

    const isBusy = phase === 'downloading' || phase === 'verifying' || phase === 'installing';
    const pct = Math.max(0, Math.min(100, Number(progress?.percent) || 0));
    const transferred = formatBytes(progress?.transferred);
    const total = formatBytes(progress?.total || info.assetSize);
    const statusText = progress?.message || (
      phase === 'downloading' ? 'Mengunduh pembaruan…'
        : phase === 'verifying' ? 'Memverifikasi integritas file…'
          : phase === 'installing' ? 'Memasang pembaruan & membuka ulang…'
            : phase === 'canceled' ? 'Unduhan dibatalkan.'
              : ''
    );

    const showProgress = isBusy || phase === 'canceled';
    const progressHtml = showProgress ? `
      <div class="upd-prog" role="status" aria-live="polite">
        <div class="upd-prog-top">
          <span>${esc(statusText)}</span>
          <strong>${phase === 'verifying' || phase === 'installing' ? '100%' : `${pct}%`}</strong>
        </div>
        <div class="upd-bar"><i style="width:${phase === 'verifying' || phase === 'installing' ? 100 : pct}%"></i></div>
        ${transferred && total ? `<small>${esc(transferred)} / ${esc(total)}</small>` : ''}
      </div>` : '';

    const errorHtml = phase === 'error'
      ? `<p class="upd-err" role="alert">${esc(progress?.message || 'Gagal mengunduh pembaruan. Periksa koneksi internet lalu coba lagi.')}</p>`
      : '';

    let actionsHtml = '';
    if (isBusy) {
      actionsHtml = phase === 'downloading'
        ? `<button type="button" class="btn" data-upd-cancel>Batal</button>
           <button type="button" class="btn red" disabled>Mengunduh…</button>`
        : `<button type="button" class="btn red" disabled>${phase === 'verifying' ? 'Memverifikasi…' : 'Memasang…'}</button>`;
    } else if (!info.canAutoInstall) {
      actionsHtml = `<button type="button" class="btn" data-upd-close>Nanti</button>
        <button type="button" class="btn red" data-upd-open>Buka Download</button>`;
    } else if (phase === 'error') {
      actionsHtml = `<button type="button" class="btn" data-upd-open>Buka GitHub</button>
        <button type="button" class="btn" data-upd-close>Tutup</button>
        <button type="button" class="btn red" data-upd-go>Coba Lagi</button>`;
    } else {
      actionsHtml = `<button type="button" class="btn" data-upd-close>Nanti</button>
        <button type="button" class="btn red" data-upd-go>Update Sekarang</button>`;
    }

    dlg.innerHTML = `
      <div class="upd-head">
        <div class="upd-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14"/></svg>
        </div>
        <div class="upd-titles">
          <h2 id="updTitle">Update Tersedia!</h2>
          <p class="upd-ver">
            <span class="upd-old">v${esc(info.currentVersion)}</span>
            <span aria-hidden="true">→</span>
            <span class="upd-new">v${esc(info.latestVersion)}</span>
            ${sizeText ? `<small>· ${esc(sizeText)}</small>` : ''}
          </p>
        </div>
        ${isBusy ? '' : `<button type="button" class="icon" data-upd-close aria-label="Tutup">${ic('x')}</button>`}
      </div>
      <div class="upd-notes">
        <h3>Apa yang baru</h3>
        <ul>${notes.map(line => `<li>${esc(line)}</li>`).join('')}</ul>
      </div>
      <p class="upd-meta">${esc(modeNote)}</p>
      ${progressHtml}
      ${errorHtml}
      <div class="upd-actions">${actionsHtml}</div>`;
  }

  function showUpdateModal(info) {
    if (!info || info.status !== 'available') return;
    currentInfo = info;
    if (phase === 'downloading' || phase === 'verifying' || phase === 'installing') {
      if (!dlg.open) dlg.showModal();
      return;
    }
    phase = 'idle';
    renderDialog();
    if (!dlg.open) dlg.showModal();
  }

  dlg.addEventListener('cancel', e => {
    if (phase === 'downloading' || phase === 'verifying' || phase === 'installing') {
      e.preventDefault();
    }
  });

  dlg.addEventListener('click', e => {
    if (e.target === dlg) {
      if (phase !== 'downloading' && phase !== 'verifying' && phase !== 'installing') {
        dlg.close();
      }
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    if ('updClose' in b.dataset) {
      dlg.close();
    } else if ('updGo' in b.dataset) {
      phase = 'downloading';
      renderDialog({ percent: 0, message: 'Memulai unduhan pembaruan…' });
      desktop.downloadAndInstallUpdate?.().then(res => {
        if (res && !res.ok && !res.canceled) {
          phase = 'error';
          renderDialog({ message: res.message });
        }
      }).catch(err => {
        phase = 'error';
        renderDialog({ message: err?.message || 'Gagal menjalankan pembaruan.' });
      });
    } else if ('updCancel' in b.dataset) {
      desktop.cancelUpdateDownload?.();
      phase = 'canceled';
      renderDialog({ percent: 0, message: 'Unduhan dibatalkan.' });
    } else if ('updOpen' in b.dataset) {
      desktop.openReleasePage?.(currentInfo?.htmlUrl);
    }
  });

  desktop.onUpdateAvailable?.(info => {
    showUpdateModal(info);
  });

  desktop.onUpdateProgress?.(progress => {
    if (!progress) return;
    if (progress.phase) phase = progress.phase;
    renderDialog(progress);
  });

  window.checkReystreamUpdate = async btn => {
    if (!desktop.checkForUpdates) return;
    const prev = btn?.textContent || 'Cek Update';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Memeriksa…';
    }
    try {
      const res = await desktop.checkForUpdates();
      if (res?.status === 'available') {
        showUpdateModal(res);
      } else if (res?.status === 'up-to-date') {
        toast(`Reystream sudah versi terbaru (v${res.currentVersion}).`);
      } else {
        toast(res?.message || 'Gagal memeriksa pembaruan.');
      }
    } catch {
      toast('Gagal memeriksa pembaruan. Cek koneksi internet.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prev;
      }
    }
  };

  window.getReystreamVersionLabel = () => (appVersion ? `Versi saat ini: v${appVersion}` : 'Aplikasi Desktop Windows');
})();
