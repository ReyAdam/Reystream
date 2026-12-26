/* ---------- Notifikasi katalog (Desktop + Web) & dropdown lonceng ---------- */
(() => {
  const desktop = window.reystreamDesktop;
  const INBOX_KEY = 'reystream_notif_inbox';
  const SENT_KEY = 'reystream_notif_sent';
  const SEEN_KEY = 'reystream_notif_seen';
  const MAX_INBOX = 25;
  const MAX_SENT = 200;
  const MAX_SEEN_IDS = 120;
  const COOLDOWN_MS = 5000;
  const CHECK_INTERVAL_MS = 15 * 60 * 1000; // 15 menit saat aktif
  const ACTIVE_THROTTLE_MS = 5 * 60 * 1000; // minimal jeda cek saat tab kembali aktif

  const btn = $('notifBtn');
  const badge = $('notifBadge');
  const panel = $('notifMenu');
  if (!btn || !badge || !panel) return;

  let pollTimer = null;
  let checking = false;
  let lastCheckAt = 0;
  let lastEmitAt = 0;
  let cooldownTimer = null;
  let pendingEmit = null;

  const isEnabled = () => {
    const p = typeof prefs === 'function' ? prefs() : {};
    return typeof p.notificationsEnabled === 'boolean' ? p.notificationsEnabled : true;
  };

  const readObj = (k, fallback) => {
    try {
      const v = JSON.parse(read(k, ''));
      return v && typeof v === 'object' ? v : fallback;
    } catch { return fallback; }
  };

  let inbox = readList(INBOX_KEY).filter(x => x && x.id && x.tag).slice(0, MAX_INBOX);
  let sentSet = new Set(readList(SENT_KEY).slice(-MAX_SENT));
  let seen = readObj(SEEN_KEY, { seeded: false, movies: [], tv: [], episodes: {} });
  if (!Array.isArray(seen.movies)) seen.movies = [];
  if (!Array.isArray(seen.tv)) seen.tv = [];
  if (!seen.episodes || typeof seen.episodes !== 'object') seen.episodes = {};

  const saveInbox = () => write(INBOX_KEY, JSON.stringify(inbox.slice(0, MAX_INBOX)));
  const saveSent = () => write(SENT_KEY, JSON.stringify([...sentSet].slice(-MAX_SENT)));
  const saveSeen = () => write(SEEN_KEY, JSON.stringify({
    seeded: !!seen.seeded,
    movies: seen.movies.slice(-MAX_SEEN_IDS),
    tv: seen.tv.slice(-MAX_SEEN_IDS),
    episodes: Object.fromEntries(Object.entries(seen.episodes).slice(-60)),
  }));

  const unreadCount = () => inbox.reduce((n, x) => n + (x.read ? 0 : 1), 0);

  function relativeTime(ts) {
    const diff = Math.max(0, Math.floor((Date.now() - Number(ts || 0)) / 1000));
    if (diff < 60) return 'Baru saja';
    if (diff < 3600) return `${Math.floor(diff / 60)} mnt lalu`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
    return `${Math.floor(diff / 86400)} hr lalu`;
  }

  function updateBadge() {
    const n = unreadCount();
    badge.hidden = n <= 0;
    badge.textContent = n > 9 ? '9+' : String(n);
    btn.setAttribute('aria-label', n > 0 ? `Notifikasi (${n} belum dibaca)` : 'Notifikasi');
  }

  function notifPanel(open) {
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) {
      if (typeof userMenu === 'function') userMenu(false);
      const gp = $('gPanel');
      if (gp && !gp.hidden) { gp.hidden = true; $('gBtn')?.setAttribute('aria-expanded', 'false'); }
      renderPanel();
    }
  }

  function renderPanel() {
    const unread = unreadCount();
    const enabled = isEnabled();
    const head = `<div class="nhead">
      <div class="nhead-left"><strong>Notifikasi</strong>${unread ? `<span class="ncount" aria-label="${unread} belum dibaca">${unread > 99 ? '99+' : unread}</span>` : ''}</div>
      <div class="nhead-right">${unread ? '<button type="button" class="nact" data-nreadall>Tandai dibaca</button>' : ''}<button type="button" class="nicon" data-nsettings aria-label="Pengaturan notifikasi">${ic('gear')}</button></div>
    </div>`;
    const offBanner = !enabled
      ? '<div class="nwarn"><span>Notifikasi dimatikan di Pengaturan.</span><button type="button" data-nsettings>Aktifkan</button></div>'
      : '';
    const rows = inbox.length
      ? `<div class="nlist">${inbox.map(n => {
        const img = n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy">` : `<span class="nph">${ic('bell')}</span>`;
        const parts = String(n.body || '').split(' · ').map(s => s.trim()).filter(Boolean);
        const tagText = parts[0] || 'Info';
        const restMeta = parts.slice(1).map(p => p.startsWith('★') ? `<span class="nstar">${esc(p)}</span>` : `<span>${esc(p)}</span>`).join('<i class="nsep" aria-hidden="true">·</i>');
        return `<button type="button" class="nitem${n.read ? ' read' : ' unread'}" data-nid="${esc(n.id)}" data-ntag="${esc(n.tag)}" data-nroute="${esc(n.route || '#home')}">
          <span class="nthumb">${img}${n.read ? '' : '<i class="ndot" aria-label="Belum dibaca"></i>'}</span>
          <span class="ntext">
            <span class="ntitle"><b>${esc(n.title)}</b></span>
            <span class="nmeta"><span class="ntag">${esc(tagText)}</span>${restMeta ? `<span class="nrest">${restMeta}</span>` : ''}</span>
            <small class="ntime">${esc(relativeTime(n.ts))}</small>
          </span>
        </button>`;
      }).join('')}</div><div class="nfoot"><button type="button" data-nclear>${ic('trash')}<span>Hapus semua notifikasi</span></button></div>`
      : `<div class="nempty"><span class="nempty-ic">${ic('bell')}</span><p>Belum ada notifikasi baru.</p><small>Rilis film, series, dan episode terbaru akan muncul di sini.</small></div>`;
    panel.innerHTML = head + offBanner + rows;
  }

  async function openNotifRoute(route) {
    const r = String(route || '#home').trim();
    const m = r.match(/^#title\/(movie|tv)\/(\d+)$/);
    if (m) {
      const [, type, idStr] = m;
      const key = `${type}-${Number(idStr)}`;
      let item = state.items.get(key);
      if (!item) {
        try {
          item = normalize(await tmdb(`/${type}/${idStr}`), type);
          state.items.set(key, item);
        } catch {
          toast('Judul gagal dimuat. Cek koneksi.');
          return;
        }
      }
      if (typeof info === 'function') info(item, btn);
      return;
    }
    if (r === '#settings') { go('settings'); return; }
    if (r === '#home') go('home');
  }

  function deliverPopup(payload) {
    if (!isEnabled()) return;
    const { title, body, tag, route } = payload;
    // Desktop Electron: gunakan IPC/preload native Notification
    if (desktop?.isDesktop && typeof desktop.showNotification === 'function') {
      desktop.showNotification({ title, body, tag, route }).then(res => {
        if (!res?.ok && isEnabled()) toast(`${title} — ${body}`);
      }).catch(() => {
        if (isEnabled()) toast(`${title} — ${body}`);
      });
      return;
    }
    // Web: Notification API bila izin sudah granted; fallback toast + badge bila denied/default/unsupported
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(title, {
          body,
          tag,
          icon: 'assets/favicon.png',
        });
        n.onclick = () => {
          try { window.focus(); } catch { }
          try { n.close(); } catch { }
          openNotifRoute(route);
        };
        return;
      } catch { }
    }
    toast(`${title} — ${body}`);
  }

  function emitNotification(raw) {
    if (!isEnabled() || !raw) return;
    const id = String(raw.id || raw.route || 'summary');
    const tag = String(raw.tag || id);
    const dedupKey = `${id}::${tag}`;
    if (sentSet.has(dedupKey)) return;

    const payload = {
      title: String(raw.title || 'Reystream'),
      body: String(raw.body || ''),
      tag,
      route: String(raw.route || '#home'),
    };

    const now = Date.now();
    const wait = COOLDOWN_MS - (now - lastEmitAt);
    if (wait > 0) {
      // Cooldown 5s: tunda 1 payload terbaru agar tidak spam beruntun
      pendingEmit = { dedupKey, payload };
      if (!cooldownTimer) {
        cooldownTimer = setTimeout(() => {
          cooldownTimer = null;
          if (!isEnabled() || !pendingEmit) { pendingEmit = null; return; }
          const next = pendingEmit;
          pendingEmit = null;
          if (sentSet.has(next.dedupKey)) return;
          sentSet.add(next.dedupKey); saveSent();
          lastEmitAt = Date.now();
          deliverPopup(next.payload);
        }, wait);
      }
      return;
    }

    sentSet.add(dedupKey); saveSent();
    lastEmitAt = now;
    deliverPopup(payload);
  }

  function pushInboxItems(items) {
    if (!items.length) return;
    const existingKeys = new Set(inbox.map(x => `${x.id}::${x.tag}`));
    const fresh = items.filter(x => !existingKeys.has(`${x.id}::${x.tag}`));
    if (!fresh.length) return;
    inbox = [...fresh, ...inbox].slice(0, MAX_INBOX);
    saveInbox();
    updateBadge();
    if (!panel.hidden) renderPanel();
  }

  function toEntry(item, kind, epLabel = '') {
    const type = item.media_type === 'tv' ? 'tv' : 'movie';
    const isEp = kind === 'episode';
    const tag = isEp ? `ep-${type}-${item.id}-${epLabel}` : `${type}-${item.id}`;
    const label = isEp ? `Episode Baru · ${epLabel}` : type === 'tv' ? 'Series Baru' : 'Film Baru';
    const extra = [item.year, item.vote_average && `★ ${item.vote_average}`].filter(Boolean).join(' · ');
    return {
      id: `${type}-${item.id}`,
      tag,
      title: item.title,
      body: extra ? `${label} · ${extra}` : label,
      route: `#title/${type}/${item.id}`,
      image: item.backdrop_path || item.poster_path || '',
      ts: Date.now(),
      read: false,
    };
  }

  async function checkCatalogUpdates(force = false) {
    if (checking || document.hidden) return;
    if (!isEnabled() && seen.seeded) return; // OFF: blokir total cek/notif baru
    const now = Date.now();
    if (!force && now - lastCheckAt < ACTIVE_THROTTLE_MS) return;
    lastCheckAt = now;
    checking = true;

    try {
      const [np, ota] = await Promise.all([
        tmdb('/movie/now_playing?page=1'),
        tmdb('/tv/on_the_air?page=1'),
      ]);
      const movies = (np?.results || []).slice(0, 12).map(r => normalize(r, 'movie'));
      const tvShows = (ota?.results || []).slice(0, 12).map(r => normalize(r, 'tv'));

      const movieSet = new Set(seen.movies);
      const tvSet = new Set(seen.tv);

      // Kumpulkan beberapa series untuk cek episode baru (watchlist TV + 3 teratas on_the_air)
      const watchTvIds = (state.list || []).filter(x => x.media_type === 'tv').slice(0, 3).map(x => Number(x.id));
      const tvCheckIds = [...new Set([...watchTvIds, ...tvShows.slice(0, 3).map(x => Number(x.id))])].slice(0, 5);
      const epResults = await Promise.allSettled(tvCheckIds.map(id => tmdb(`/tv/${id}`)));

      const newItems = [];
      for (const m of movies) {
        if (!movieSet.has(m.id)) {
          movieSet.add(m.id);
          newItems.push(toEntry(m, 'movie'));
        }
      }
      for (const s of tvShows) {
        if (!tvSet.has(s.id)) {
          tvSet.add(s.id);
          newItems.push(toEntry(s, 'tv'));
        }
      }
      for (const res of epResults) {
        if (res.status !== 'fulfilled' || !res.value) continue;
        const d = res.value;
        const ep = d.last_episode_to_air;
        if (!ep || !ep.season_number || !ep.episode_number) continue;
        const code = `S${ep.season_number}E${ep.episode_number}`;
        const prev = seen.episodes[String(d.id)];
        seen.episodes[String(d.id)] = code;
        if (seen.seeded && prev && prev !== code) {
          newItems.push(toEntry(normalize(d, 'tv'), 'episode', code));
        }
      }

      const wasSeeded = seen.seeded;
      seen.movies = [...movieSet];
      seen.tv = [...tvSet];
      seen.seeded = true;
      saveSeen();

      if (!wasSeeded) {
        // Seed awal: isi dropdown lonceng dengan rilis terbaru tanpa spam popup OS
        const seedEntries = [...movies.slice(0, 4).map(m => toEntry(m, 'movie')), ...tvShows.slice(0, 3).map(s => toEntry(s, 'tv'))];
        pushInboxItems(seedEntries);
        return;
      }

      if (!newItems.length || !isEnabled()) return;

      pushInboxItems(newItems);

      // >3 item dalam satu sync -> gabung jadi 1 notifikasi ringkasan
      if (newItems.length > 3) {
        const sample = newItems.slice(0, 2).map(x => x.title).join(', ');
        emitNotification({
          id: `summary-${Math.floor(now / 60000)}`,
          tag: `sync-summary-${newItems.length}`,
          title: `${newItems.length} rilis baru di Reystream`,
          body: `${sample}, dan ${newItems.length - 2} judul lainnya.`,
          route: '#home',
        });
      } else {
        for (const item of newItems) emitNotification(item);
      }
    } catch {
      // Abaikan error jaringan sementara agar tidak spam console
    } finally {
      checking = false;
    }
  }

  function startPolling() {
    stopPolling();
    if (document.hidden || !isEnabled()) return;
    pollTimer = setInterval(() => {
      if (!document.hidden && isEnabled()) checkCatalogUpdates(false);
    }, CHECK_INTERVAL_MS);
  }

  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function onToggleChanged(nextEnabled) {
    if (!nextEnabled) {
      stopPolling();
      pendingEmit = null;
      if (cooldownTimer) { clearTimeout(cooldownTimer); cooldownTimer = null; }
      toast('Notifikasi dimatikan.');
      if (!panel.hidden) renderPanel();
      return;
    }
    // Toggle ON: minta izin Notification API di Web (hanya saat user mengaktifkan toggle!)
    if (!desktop?.isDesktop && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(res => {
        if (res === 'granted') toast('Notifikasi aktif.');
        else if (res === 'denied') toast('Izin browser ditolak. Memakai badge & toast Reystream.');
      }).catch(() => {
        toast('Notifikasi aktif memakai badge & toast Reystream.');
      });
    } else if (!desktop?.isDesktop && (!('Notification' in window) || Notification.permission === 'denied')) {
      toast('Notifikasi memakai badge & toast Reystream.');
    } else {
      toast('Notifikasi aktif.');
    }
    startPolling();
    checkCatalogUpdates(true);
    if (!panel.hidden) renderPanel();
  }

  // Interaksi UI lonceng & dropdown
  btn.addEventListener('click', e => {
    e.stopPropagation();
    notifPanel(panel.hidden);
  });

  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('nreadall' in d) {
      e.stopPropagation();
      inbox = inbox.map(x => ({ ...x, read: true }));
      saveInbox(); updateBadge(); renderPanel();
    } else if ('nclear' in d) {
      e.stopPropagation();
      inbox = [];
      saveInbox(); updateBadge(); renderPanel();
    } else if ('nsettings' in d) {
      notifPanel(false); go('settings');
    } else if (d.nid && d.ntag) {
      inbox = inbox.map(x => (x.id === d.nid && x.tag === d.ntag) ? { ...x, read: true } : x);
      saveInbox(); updateBadge(); notifPanel(false);
      openNotifRoute(d.nroute);
    }
  });

  document.addEventListener('click', e => {
    if (!panel.hidden && !e.target.closest('.notifwrap')) notifPanel(false);
  });

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) { notifPanel(false); btn.focus(); }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopPolling();
    } else if (isEnabled()) {
      startPolling();
      checkCatalogUpdates(false);
    }
  });

  addEventListener('focus', () => {
    if (!document.hidden && isEnabled()) checkCatalogUpdates(false);
  });

  // Guard browser: hanya daftarkan listener Electron bila berjalan di Desktop
  if (desktop?.isDesktop && typeof desktop.onNotificationClick === 'function') {
    desktop.onNotificationClick(data => {
      if (data?.route) openNotifRoute(data.route);
    });
  }

  // Expose helper minimal untuk Settings toggle & integrasi luar
  window.reystreamNotif = {
    close: () => notifPanel(false),
    onToggleChanged,
    checkNow: () => checkCatalogUpdates(true),
    isEnabled,
  };

  updateBadge();
  // Tunda cek awal agar tidak bersaing dengan load() katalog utama
  setTimeout(() => {
    if (!document.hidden && (isEnabled() || !seen.seeded)) {
      checkCatalogUpdates(true);
      startPolling();
    }
  }, 2200);
})();
