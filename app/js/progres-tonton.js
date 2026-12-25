(() => {
  // Resume metadata lokal: durasi hanya bisa ditangkap jika embed mengirim postMessage.
  const RESUME_KEY = 'reystream_resume_sec';
  const readMap = () => {
    try { return JSON.parse(localStorage.getItem(RESUME_KEY) || '{}'); }
    catch { return {}; }
  };
  const writeMap = map => {
    try { localStorage.setItem(RESUME_KEY, JSON.stringify(map)); } catch { }
  };
  const epKey = (item = state.item, s = state.s, e = state.e) =>
    item ? `${item.media_type}-${item.id}-S${s}E${e}` : '';
  const serverById = id => STREAM_SERVERS.findIndex(server => server.id === id);
  let syncTimer = 0;
  let lastSyncAt = 0;
  let lastDuration = 0;

  function currentRecord(item = state.item) {
    return state.history.find(h => same(h.item, item));
  }

  function saveResume(sec, duration) {
    if (!state.item || !Number.isFinite(sec) || sec < 0) return;
    const cleanSec = Math.floor(sec);
    const key = epKey();
    const map = readMap();
    const pct = Number.isFinite(duration) && duration > 0
      ? Math.min(100, Math.max(0, cleanSec / duration * 100)) : 0;
    const wasCompleted = map[key]?.completed === true;
    const completed = wasCompleted || (pct >= 90);
    map[key] = {
      ...map[key],
      sec: completed && duration > 0 ? Math.floor(duration) : cleanSec,
      serverId: STREAM_SERVERS[state.server]?.id || null,
      season: state.s,
      episode: state.e,
      completed,
      progress: completed ? 100 : Math.floor(pct),
      updatedAt: Date.now()
    };
    writeMap(map);

    const record = currentRecord();
    if (record) {
      record.timeSec = completed && duration > 0 ? Math.floor(duration) : cleanSec;
      record.serverId = STREAM_SERVERS[state.server]?.id || record.serverId || null;
      record.season = state.s;
      record.episode = state.e;
      if (Number.isFinite(duration) && duration > 0 && pct >= 5) record.progress = completed ? 100 : Math.floor(pct);
      queueSync();
    }

    // Otomatis tandai episode selesai ketika mencapai minimal 90% durasi.
    if (completed && !wasCompleted) {
      if (state.user && typeof remember === 'function') remember(100);
      if (state.item.media_type === 'tv') episodes();
      toast('Episode ditandai selesai ✓');
    }
  }

  function saveServer() {
    if (!state.item) return;
    const key = epKey();
    const map = readMap();
    const previous = map[key] || {};
    map[key] = {
      ...previous,
      serverId: STREAM_SERVERS[state.server]?.id || null,
      season: state.s,
      episode: state.e,
      updatedAt: Date.now()
    };
    writeMap(map);
    const record = currentRecord();
    if (record) {
      record.serverId = STREAM_SERVERS[state.server]?.id || null;
      record.season = state.s;
      record.episode = state.e;
      queueSync();
    }
  }

  function queueSync() {
    if (!state.user || typeof sync !== 'function') return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      lastSyncAt = Date.now();
      try { sync(); } catch { }
    }, 1200);
  }

  function getResume(item, s, e) {
    const map = readMap();
    const local = map[epKey(item, s, e)] || {};
    const record = currentRecord(item);
    const historyMatches = record && Number(record.season || 1) === Number(s) && Number(record.episode || 1) === Number(e);
    const sec = historyMatches && Number(record.timeSec) > Number(local.sec || 0)
      ? Number(record.timeSec) : Number(local.sec || 0);
    const serverId = (historyMatches && record.serverId) || local.serverId || null;
    return { sec: Number.isFinite(sec) ? sec : 0, serverId };
  }

  // Provider pihak ketiga harus mendukung parameter start agar seek otomatis berfungsi.
  // Untuk provider yang tidak mendukungnya, waktu tetap disimpan tetapi seek tidak dapat dipaksakan dari iframe lintas-domain.
  function addResumeParam(rawUrl, sec, serverId) {
    if (!rawUrl || sec < 5) return rawUrl;
    try {
      const url = new URL(rawUrl);
      if (/youtube\.com$/i.test(url.hostname) || /youtube-nocookie\.com$/i.test(url.hostname)) {
        url.searchParams.set('start', String(Math.floor(sec)));
      } else if (['vidfast', 'vidsrc', 'aether', 'vidrift', 'vidnest', 'vidlove', 'devideosrc', 'frembed', 'hianime', 'embed su', 'custom'].includes(serverId)) {
        // Parameter start bersifat best-effort; server boleh mengabaikannya.
        if (!url.searchParams.has('start')) url.searchParams.set('start', String(Math.floor(sec)));
      }
      return url.toString();
    } catch { return rawUrl; }
  }

  // Simpan server pilihan sebelum iframe dimuat, termasuk saat pengguna berpindah server.
  const originalPlay = play;
  play = async function resumeAwarePlay() {
    saveServer();
    const { sec } = getResume(state.item, state.s, state.e);
    await originalPlay();
    const server = STREAM_SERVERS[state.server];
    if (!server || server.isTrailer || sec < 5) return;
    const frame = $('frame');
    const currentUrl = frame.src;
    const resumedUrl = addResumeParam(currentUrl, sec, server.id);
    if (resumedUrl !== currentUrl) frame.src = resumedUrl;
  };

  // Ketika user memilih Lanjutkan Menonton, pulihkan episode dan server terakhir.
  const originalOpen = open;
  open = function resumeAwareOpen(item, season, episode, from) {
    const saved = getResume(item, season, episode);
    originalOpen(item, season, episode, from);
    const savedIndex = saved.serverId ? serverById(saved.serverId) : -1;
    if (savedIndex >= 0 && available().includes(savedIndex) && state.server !== savedIndex) {
      state.server = savedIndex;
      play();
    }
  };

  // Normalisasi event progres dari berbagai variasi VidFast/provider.
  // VidFast PLAYER_EVENT dapat mengirim currentTime/duration atau
  // player_progress/player_duration di dalam data.
  addEventListener('message', event => {
    const frame = $('frame');
    if (!$('player')?.open || event.source !== frame?.contentWindow) return;

    const root = parseMessageValue(event.data);
    if (!root || typeof root !== 'object') return;
    const payload = parseMessageValue(root.data) || root;
    if (!payload || typeof payload !== 'object') return;

    const info = parseMessageValue(
      payload.player_info ?? payload.playerInfo ??
      payload.media_info ?? payload.mediaInfo
    ) || {};

    // Jika player menyertakan identitas episode, sinkronkan dahulu agar
    // progres dan status selesai ditulis ke key episode yang benar.
    const mediaType = String(info.mediaType ?? info.media_type ??
      payload.mediaType ?? payload.media_type ?? '').toLowerCase();
    const eventSeason = info.season ?? info.seasonNumber ??
      payload.season ?? payload.seasonNumber;
    const eventEpisode = info.episode ?? info.episodeNumber ??
      payload.episode ?? payload.episodeNumber;
    if ((mediaType === 'tv' || state.item?.media_type === 'tv') &&
        eventEpisode != null && Number.isInteger(Number(eventEpisode))) {
      syncActiveEpisode({
        season: eventSeason == null ? state.s : Number(eventSeason),
        episode: Number(eventEpisode)
      });
    }

    const secValue =
      payload.currentTime ?? payload.current_time ?? payload.time ??
      payload.player_progress ?? payload.progress?.watched ??
      payload.info?.currentTime ?? root.currentTime ?? root.player_progress;
    const durationValue =
      payload.duration ?? payload.player_duration ?? payload.totalDuration ??
      payload.total_duration ?? payload.progress?.duration ??
      payload.info?.duration ?? root.duration ?? root.player_duration;

    const sec = Number(secValue);
    const duration = Number(durationValue);
    if (Number.isFinite(duration) && duration > 0) lastDuration = duration;

    const status = String(
      payload.event ?? payload.player_status ?? payload.status ??
      root.event ?? root.player_status ?? root.status ?? ''
    ).toLowerCase();

    if (status === 'completed' || status === 'ended' || status === 'finish' ||
        status === 'finished') {
      const finalSec = Number.isFinite(sec) && sec > 0 ? sec : lastDuration;
      if (finalSec > 0) saveResume(finalSec, finalSec);
      return;
    }

    if (Number.isFinite(sec) && sec >= 0) {
      saveResume(sec, Number.isFinite(duration) && duration > 0
        ? duration : lastDuration);
    }
  });

  // Simpan server terakhir saat tab ditutup/disembunyikan. Tidak mengarang durasi tontonan.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      saveServer();
      if (state.user) { clearTimeout(syncTimer); try { sync(); } catch { } }
    }
  });
  addEventListener('pagehide', () => {
    saveServer();
    if (state.user) { clearTimeout(syncTimer); try { sync(); } catch { } }
  });
  $('player')?.addEventListener('close', () => {
    saveServer();
    clearTimeout(syncTimer);
    if (state.user) { try { sync(); } catch { } }
  });

  // Sinkronisasi episode bersifat global: berlaku untuk SEMUA server pada iframe
  // aktif, bukan hanya Vidrift. Provider harus mengirim event melalui postMessage.
  function parseMessageValue(value) {
    if (typeof value !== 'string') return value;
    const text = value.trim();
    if (!text) return value;
    try { return JSON.parse(text); } catch { return value; }
  }

  function findEpisodeChange(value, depth = 0, inheritedEvent = false) {
    if (depth > 6 || value == null) return null;
    value = parseMessageValue(value);
    if (Array.isArray(value)) {
      for (const entry of value) {
        const found = findEpisodeChange(entry, depth + 1, inheritedEvent);
        if (found) return found;
      }
      return null;
    }
    if (typeof value !== 'object') return null;

    const eventName = String(
      value.type ?? value.event ?? value.action ?? value.name ??
      value.eventName ?? value.event_type ?? value.command ?? value.method ?? ''
    ).toLowerCase();
    const isEpisodeEvent = inheritedEvent ||
      /(episode|next|media.?change|content.?change|play.?next|switch.?episode)/i.test(eventName);

    // Beberapa player invocano i dati in forme diverse: currentEpisode,
    // nextEpisode, detail, payload, data, result oppure oggetti annidati.
    const seasonRaw = value.season ?? value.seasonNumber ?? value.season_number ??
      value.season_number ?? value.s ?? value.seasonIndex;
    const episodeRaw = value.episode ?? value.episodeNumber ?? value.episode_number ??
      value.ep ?? value.e ?? value.episodeIndex;
    const season = seasonRaw === undefined || seasonRaw === null || seasonRaw === ''
      ? null : Number(seasonRaw);
    const episode = episodeRaw === undefined || episodeRaw === null || episodeRaw === ''
      ? null : Number(episodeRaw);

    if (Number.isInteger(episode) && episode > 0 &&
        (season === null || (Number.isInteger(season) && season >= 0)) &&
        (isEpisodeEvent || ['currentEpisode','nextEpisode','episodeData','episode'].some(k =>
          value[k] && typeof value[k] === 'object'))) {
      return { season: season === null ? state.s : season, episode };
    }

    // Sebagian provider hanya mengirim URL episode baru di dalam event.
    if (isEpisodeEvent) {
      const candidateUrl = value.url ?? value.src ?? value.embedUrl ?? value.iframeUrl ?? value.href;
      if (typeof candidateUrl === 'string') {
        try {
          const parsed = new URL(candidateUrl, location.href);
          const parts = parsed.pathname.split('/').filter(Boolean);
          const tvIndex = parts.findIndex(part => /^(tv|series|show)$/i.test(part));
          if (tvIndex >= 0 && parts.length > tvIndex + 3) {
            const urlSeason = Number(parts[tvIndex + 2]);
            const urlEpisode = Number(parts[tvIndex + 3]);
            if (Number.isInteger(urlSeason) && urlSeason >= 0 &&
                Number.isInteger(urlEpisode) && urlEpisode > 0) {
              return { season: urlSeason, episode: urlEpisode };
            }
          }
        } catch { /* URL provider tidak valid; lanjutkan pemeriksaan payload. */ }
      }
    }

    const nestedKeys = [
      'data', 'detail', 'payload', 'result', 'nextEpisode', 'currentEpisode',
      'episodeData', 'episode', 'media', 'item', 'metadata', 'params', 'args'
    ];
    for (const key of nestedKeys) {
      const child = value[key];
      if (child && typeof child === 'object' || typeof child === 'string') {
        const found = findEpisodeChange(child, depth + 1, isEpisodeEvent ||
          ['nextEpisode', 'currentEpisode', 'episodeData'].includes(key));
        if (found) return found;
      }
    }
    return null;
  }

  function syncActiveEpisode(next) {
    if (!state.item || state.item.media_type !== 'tv' || !next) return;
    const season = Number(next.season ?? state.s);
    const episode = Number(next.episode);
    if (!Number.isInteger(season) || season < 0 ||
        !Number.isInteger(episode) || episode < 1) return;
    if (season === state.s && episode === state.e) return;

    // Update UI dan metadata untuk semua server tanpa reload iframe:
    // player embed sudah menangani perpindahan episode itu sendiri.
    state.s = season;
    state.e = episode;
    const seasonSelect = $('season');
    if (seasonSelect) {
      seasonSelect.value = String(season);
      paintSelect(seasonSelect);
    }
    title();
    remember();
    saveServer();
    episodes();
  }

  // VidFast mengirim envelope PLAYER_EVENT dengan metadata episode di
  // data.player_info (mediaType, season, episode). Parser generik di atas
  // tidak mengenali player_info, jadi tangani format VidFast secara eksplisit.
  function findVidFastEpisode(raw) {
    const message = parseMessageValue(raw);
    if (!message || typeof message !== 'object') return null;

    const payload = parseMessageValue(message.data);
    const candidates = [
      payload?.player_info,
      payload?.playerInfo,
      payload?.media_info,
      payload?.mediaInfo,
      payload?.episode_info,
      payload?.episodeInfo,
      payload
    ].filter(value => value && typeof value === 'object');

    for (const info of candidates) {
      const mediaType = String(
        info.mediaType ?? info.media_type ?? info.type ?? payload?.mediaType ?? ''
      ).toLowerCase();

      const seasonRaw = info.season ?? info.seasonNumber ??
        info.season_number ?? info.s;
      const episodeRaw = info.episode ?? info.episodeNumber ??
        info.episode_number ?? info.ep ?? info.e;

      const season = seasonRaw == null || seasonRaw === ''
        ? Number(state.s) : Number(seasonRaw);
      const episode = Number(episodeRaw);

      if (
        (mediaType === 'tv' || mediaType === 'series' ||
          state.item?.media_type === 'tv') &&
        Number.isInteger(season) && season >= 0 &&
        Number.isInteger(episode) && episode > 0
      ) {
        return { season, episode };
      }
    }
    return null;
  }

  // Satu listener global untuk semua provider. VidFast diproses memakai
  // format PLAYER_EVENT resminya; provider lain tetap memakai parser umum.
  addEventListener('message', event => {
    const frame = $('frame');
    if (!$('player')?.open || event.source !== frame?.contentWindow) return;

    const vidFastEpisode = findVidFastEpisode(event.data);
    if (vidFastEpisode) {
      syncActiveEpisode(vidFastEpisode);
      return;
    }

    const next = findEpisodeChange(event.data);
    if (next) syncActiveEpisode(next);
  });
})();
