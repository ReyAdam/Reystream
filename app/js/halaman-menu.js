const tgl = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const dur = s => s >= 3600 ? `${Math.floor(s / 3600)}\u00a0j ${Math.floor(s / 60) % 60}\u00a0m` : `${Math.floor(s / 60)}\u00a0mnt`;
const page = (title, body) => { $('view').innerHTML = `<div class="panel ${state.tab}"><div class="winbar"><button data-win="close" aria-label="Tutup semua halaman"><i><svg aria-hidden="true" viewBox="0 0 12 12"><path d="M3.5 3.5l5 5M8.5 3.5l-5 5"/></svg></i><span aria-hidden="true">Tutup semua</span></button><button data-win="min" aria-label="Kembali satu halaman"><i><svg aria-hidden="true" viewBox="0 0 12 12"><path d="M2.8 6h6.4"/></svg></i><span aria-hidden="true">Mundur satu</span></button><button data-win="all" aria-label="Lihat semua halaman"><i><svg aria-hidden="true" viewBox="0 0 12 12"><path d="M2 2h3v3H2zM7 2h3v3H7zM2 7h3v3H2zM7 7h3v3H7z"/></svg></i><span aria-hidden="true">Semua halaman</span></button></div><header class="ph"><button class="ph-back" data-goback aria-label="Kembali">${ic('left')}</button><h1>${title}</h1></header>${state.user ? body : '<p class="state">Masuk untuk membuka halaman ini.<br><button class="btn red" data-login>Masuk</button></p>'}</div>`; };
const section = (title, body, note = '') => `<section class="sec"><div><h2>${title}</h2>${note && `<p class="note">${note}</p>`}</div><div>${body}</div></section>`;
const choice = (key, value, label, cur) => `<button data-set="${key}" data-v="${value}" aria-pressed="${value === cur}">${label}</button>`;
let favRun = 0;
const PAGES = {
  async favorites() {
    const run = ++favRun, draw = body => page('Favorit', body);
    if (!state.user) return draw('');
    // grid lama dibiarkan selama memuat ulang supaya tidak berkedip
    if (!document.querySelector('.favgrid')) draw('<p class="state">Memuat favorit…</p>');
    const stale = () => run !== favRun || state.tab !== 'favorites' || state.query;
    try {
      const { data, error } = await db.from('title_marks').select('media_type,tmdb_id').eq('user_id', state.user).eq('kind', 'favourite');
      if (error) throw error;
      // shortcut: 60 judul pertama; tambah halaman kalau favorit sudah lebih banyak
      const found = await Promise.allSettled(data.slice(0, 60).map(async r => state.items.get(`${r.media_type}-${r.tmdb_id}`) || normalize(await tmdb(`/${r.media_type}/${r.tmdb_id}`), r.media_type)));
      if (stale()) return;
      const items = found.filter(f => f.status === 'fulfilled').map(f => f.value);
      if (data.length && !items.length) throw new Error('tmdb');
      draw(items.length ? `<div class="grid favgrid">${items.map(i => card(i)).join('')}</div>`
        : '<p class="state">Belum ada favorit. Buka film atau series, lalu tekan Favourite.</p>');
    } catch {
      if (!stale()) draw('<p class="state" role="alert">Favorit gagal dimuat. Cek koneksi.<br><button class="btn" data-retry>Coba lagi</button></p>');
    }
  },
  async profile() {
    const user = state.user ? (await db.auth.getSession()).data.session?.user : null;
    if (state.tab !== 'profile') return;
    const name = user?.user_metadata?.name || '', p = state.profile, initial = esc((name[0] || '?').toUpperCase());
    const photo = p?.photo?.startsWith('data:image/') ? `<img src="${esc(p.photo)}" alt="">` : initial;
    const ring = (attr, id, label, color, on, imgUrl, scale) => {
      const hasImg = !!imgUrl;
      const cls = `ring${hasImg ? ' has-frame' : ''}`;
      const style = hasImg ? '--c:transparent' : `--c:${color}`;
      const overlay = hasImg ? `<img class="avatar-frame" src="${esc(imgUrl)}" alt="" aria-hidden="true" style="--fs:${esc(scale || '122%')}">` : '';
      return `<button class="${cls}" data-${attr}="${id}" aria-pressed="${on}"><span class="ring-circle" style="${style}"><span class="ring-inner">${photo}</span>${overlay}</span>${label}</button>`;
    };
    const active = border()[0];
    page('Profil', !p ? '<p class="state">Jalankan upgrade.sql lalu muat ulang.</p>' : `<div class="pgrid"><div class="side"><div class="who"><div class="avatar">${initial}</div><div><strong>${esc(name) || 'Tanpa nama'}</strong>
        <p>${state.history.length} judul ditonton · ${state.list.length} disimpan · ${state.collections?.length || 0} koleksi</p>
        <label class="file">Ganti foto<input type="file" id="pPhoto" accept="image/*"></label></div></div>
      <div class="menu-list">${[['favorites', 'Favorit', 'heart'], ['stats', 'Statistik', 'chart'], ['settings', 'Pengaturan', 'gear'], ['contact', 'Kontak dan keluhan', 'mail']].map(([t, l, i]) => `<button data-tab="${t}"><span>${ic(i)}${l}</span>${ic('chev')}</button>`).join('')}</div></div><div class="main">
      ${section('Nama akun', `<form id="pForm" class="inline"><input name="n" aria-label="Nama akun" maxlength="40" required value="${esc(name)}"><button class="btn red">Simpan</button></form>`)}
      ${section('Bingkai tetap', `<div class="rings">${BASIC.map(b => ring('basic', b[0], b[1], b[2], active === b[0], b[3], b[4])).join('')}</div>`)}
      ${section('Bingkai event', liveEvents().length ? `<div class="rings">${liveEvents().map(e => ring('event', e[0], e[1], e[2], active === e[0], e[5], e[6])).join('')}</div>` : '<p class="note">Belum ada event aktif.</p>', liveEvents().map(e => `${e[1]} berakhir ${tgl(e[4])} (WIB).`).join(' '))}</div></div>`);
    paintAvatars();
  },
  stats() {
    const secs = state.profile?.seconds || 0, days = state.profile?.days || {};
    const week = [...Array(7)].map((_, i) => { const d = new Date(Date.now() + 7 * 3600e3 - (6 - i) * 864e5).toISOString().slice(0, 10); return { d, s: days[d] || 0 }; });
    const max = Math.max(...week.map(x => x.s), 1), weekSum = week.reduce((n, x) => n + x.s, 0);
    const byName = {};
    topGenres().forEach(g => { if (g.name) byName[g.name] = (byName[g.name] || 0) + g.count; });
    const genres = Object.entries(byName).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 5), top = genres[0]?.count || 1;
    const total = state.history.length, films = state.history.filter(h => h.item.media_type === 'movie').length, pct = total ? Math.round(films / total * 100) : 0;
    page('Statistik', `<div class="hero-num"><p>Total waktu pemutar terbuka</p>
      <strong>${secs >= 3600 ? `<span>${Math.floor(secs / 3600)}<small>jam</small></span>` : ''}<span>${Math.floor(secs / 60) % 60}<small>menit</small></span></strong>
      <dl><div><dt>Minggu ini</dt><dd>${dur(weekSum)}</dd></div><div><dt>Judul di riwayat</dt><dd>${total}</dd></div><div><dt>Genre teratas</dt><dd>${genres[0] ? esc(genres[0].name) : 'Belum ada'}</dd></div></dl></div>
      ${section('7 hari terakhir', `<ol class="bars">${week.map(x => `<li><small>${x.s ? dur(x.s) : ''}</small><i style="height:${x.s / max * 100}%"></i><span>${new Date(`${x.d}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', timeZone: 'UTC' })}</span></li>`).join('')}</ol>`, weekSum ? `${dur(weekSum)} minggu ini.` : 'Grafik terisi mulai tontonan berikutnya.')}
      ${section('Genre', genres.length ? `<ul class="hbars">${genres.map(g => `<li><span>${esc(g.name)}</span><i><b style="width:${g.count / top * 100}%"></b></i><em>${g.count}</em></li>`).join('')}</ul>` : '<p class="note">Tonton sebuah judul untuk mengisi grafik ini.</p>', 'Jumlah judul per genre.')}
      ${section('Film dan series', total ? `<div class="split"><div class="donut" style="--p:${pct}%" role="img" aria-label="${pct}% film, ${100 - pct}% series"><strong>${total}</strong></div><ul><li><i></i>Film <b>${films}</b></li><li><i></i>Series <b>${total - films}</b></li></ul></div>` : '<p class="note">Belum ada data.</p>')}
      ${total ? `<section class="hist-sec"><h2>Terakhir ditonton</h2><div class="grid">${state.history.slice(0, 12).map(h => card(h.item, h)).join('')}</div></section>` : ''}`);
  },
  settings() {
    const p = prefs();
    const opts = (key, list, cur) => `<div class="opts">${list.map(([v, l]) => choice(key, v, l, cur)).join('')}</div>`;
    const line = (title, note, control) => `<div class="srow"><div><h3>${title}</h3><p class="note">${note}</p></div>${control}</div>`;
    const flip = (key, label) => `<button class="switch" role="switch" aria-label="${label}" aria-checked="${p[key] !== 'off'}" data-set="${key}" data-v="${p[key] === 'off' ? 'on' : 'off'}"></button>`;
    const group = (icon, title, rows) => `<section class="sgroup"><h2>${ic(icon)}${title}</h2>${rows}</section>`;
    const servers = available().map(i => STREAM_SERVERS[i]).filter(s => !s.isTrailer);
    const server = servers.some(s => s.id === p.server) ? p.server : servers[0].id;
    page('Pengaturan', group('gear', 'Tampilan',
      line('Ukuran tampilan', 'Mengatur isi halaman, bukan navigasi.', opts('size', [[0.9, 'Kecil'], [1, 'Normal'], [1.15, 'Besar']], p.size || 1))
      + line('Warna aksen', 'Warna tombol dan sorotan.', `<div class="dots">${[['#e50914', 'Merah'], ['#2563eb', 'Biru'], ['#7c3aed', 'Ungu'], ['#0f8a5f', 'Hijau'], ['#c2410c', 'Oranye']].map(([v, l]) => choice('accent', v, `<i style="background:${v}"></i>${l}`, p.accent || '#e50914')).join('')}</div>`)
      + line('Bahasa katalog', 'Untuk judul dan sinopsis.', opts('lang', [['id-ID', 'Indonesia'], ['en-US', 'English']], state.lang))
      + line('Animasi', 'Matikan kalau perangkat terasa berat.', flip('anim', 'Animasi')))
      + group('bookmark', 'Pemutar',
        line('Server utama', 'Dipakai setiap kali membuka judul.', `<div class="chips">${servers.map(s => choice('server', s.id, s.name, server)).join('')}</div>`)
        + line('Bahasa subtitle', 'Berlaku di Vidfast, VidSrc, dan Aether kalau subtitlenya tersedia.', opts('sub', [['id', 'Indonesia'], ['en', 'English']], p.sub || 'id'))
        + line('Trailer otomatis', 'Putar trailer di banner Beranda.', flip('trailer', 'Trailer otomatis')))
      + group('shield', 'Data dan lanjutan',
        line('Notifikasi katalog', 'Info film, series, dan episode terbaru.', `<button class="switch" role="switch" aria-label="Notifikasi katalog" aria-checked="${typeof p.notificationsEnabled === 'boolean' ? p.notificationsEnabled : true}" data-set="notificationsEnabled" data-v="${(typeof p.notificationsEnabled === 'boolean' ? p.notificationsEnabled : true) ? 'false' : 'true'}"></button>`)
        + line('Riwayat tontonan', `${state.history.length} judul tersimpan.`, `<button class="btn danger" data-clearhist${state.history.length ? '' : ' disabled'}>Hapus riwayat</button>`)
        + line('Riwayat pencarian', 'Hanya tersimpan di perangkat ini.', '<button class="btn" data-clearsearch>Hapus pencarian</button>')
        + line('Cadangan data', 'Watchlist, koleksi, dan riwayat dalam satu file JSON.', '<button class="btn" data-export>Unduh data</button>')
        + line('Token dan server', 'Token TMDB serta server buatan sendiri.', '<button class="btn" data-adv>Atur</button>')
        + (window.reystreamDesktop?.isDesktop ? line('Pembaruan aplikasi', `<span data-app-version>${esc(window.getReystreamVersionLabel?.() || 'Aplikasi Desktop Windows')}</span>`, '<button class="btn" data-checkupdate>Cek Update</button>') : '')));
  },
  contact() {
    page('Kontak dan keluhan', `<form id="fForm">${section('Jenis laporan', `<div class="opts">${[['bug', 'Bug'], ['complaint', 'Keluhan'], ['feedback', 'Masukan']].map(([v, l], i) => `<label><input type="radio" name="category" value="${v}"${i ? '' : ' checked'}>${l}</label>`).join('')}</div>`)}
      ${section('Ceritakan', `<label>Judul<input name="title" required maxlength="120" placeholder="Contoh: subtitle tidak muncul"></label><label>Deskripsi<textarea name="description" required maxlength="2000" rows="6" placeholder="Judul film, perangkat, dan apa yang terjadi" aria-describedby="words"></textarea></label><p id="words" class="words" aria-live="polite">0/100 kata</p><button class="btn red">Kirim laporan</button>`)}</form>`);
  },
};
TABS.push(...Object.keys(PAGES));
const baseRender = render;
render = () => {
  if (state.query) return;
  if (PAGES[state.tab]) { userMenu(false); PAGES[state.tab](); }
  else if (!state.loading && (state.tab === 'movie' || state.tab === 'tv')) browse();
  else { baseRender(); if (state.tab === 'home' && !state.loading && state.catalog) $('view').insertAdjacentHTML('beforeend', shelf('movie') + shelf('tv')); recommend(); }
};

document.querySelector('.searchwrap').insertAdjacentHTML('afterend', '<div class="genre"><button id="gBtn" class="btn glass" aria-expanded="false">Genre</button><div id="gPanel" hidden><input id="gFind" type="search" aria-label="Cari genre" placeholder="Cari genre"><div id="gList"></div><button class="link" id="gReset">Reset</button></div></div>');
const genrePanel = open => { $('gPanel').hidden = !open; $('gBtn').setAttribute('aria-expanded', open); };
const filter = () => { paintGenres(); if (state.tab !== 'movie' && state.tab !== 'tv') go('movie'); else { state.query = ''; $('q').value = ''; state.search++; render(); } };
$('gBtn').onclick = () => genrePanel($('gPanel').hidden);
$('gReset').onclick = () => { extra.picked.clear(); filter(); };
$('gList').onchange = e => { e.target.checked ? extra.picked.add(e.target.value) : extra.picked.delete(e.target.value); filter(); };
$('gFind').oninput = e => $('gList').querySelectorAll('label').forEach(l => l.hidden = !l.textContent.toLowerCase().includes(e.target.value.toLowerCase()));
addEventListener('keydown', e => { if (e.key === 'Escape') genrePanel(false); });
$('userMenu').insertAdjacentHTML('afterbegin', [['profile', 'Profil', 'user'], ['favorites', 'Favorit', 'heart'], ['stats', 'Statistik', 'chart'], ['settings', 'Pengaturan', 'gear'], ['contact', 'Kontak', 'mail']].map(([t, l, i]) => `<button data-tab="${t}">${ic(i)}${l}</button>`).join(''));
const advanced = $('openSettings').onclick; $('openSettings').hidden = true;

document.addEventListener('click', e => {
  if (!e.target.closest('.genre')) genrePanel(false);
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.shelfmore) shelfMore(d.shelfmore);
  else if ('more' in d) browse(true);
  else if ('goback' in d) history.length > 1 ? history.back() : go('home');
  else if ('adv' in d) advanced();
  else if (d.basic) { saveProfile({ basic: d.basic, event: '' }); render(); }
  else if (d.event) { saveProfile({ event: d.event }); render(); }
  else if (d.set) {
    const val = d.set === 'size' ? Number(d.v) : d.set === 'notificationsEnabled' ? d.v === 'true' : d.v;
    const settings = { ...prefs(), [d.set]: val };
    write('reystream_settings', JSON.stringify(settings));
    if (state.profile) saveProfile({ settings });
    if (d.set === 'notificationsEnabled') window.reystreamNotif?.onToggleChanged?.(val);
    applyPrefs(); render();
    $('view').querySelector(`[role=switch][data-set="${d.set}"], [data-set="${d.set}"][data-v="${d.v}"]`)?.focus({ preventScroll: true });
  }
  else if ('clearhist' in d) {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Ketuk lagi untuk menghapus'; return; }
    state.history = []; sync(); render(); toast('Riwayat tontonan dihapus');
  }
  else if ('clearsearch' in d) { write(`reystream_search:${state.user || 'tamu'}`, '[]'); toast('Riwayat pencarian dihapus'); }
  else if ('export' in d) {
    const data = { watchlist: state.list, koleksi: state.collections || [], riwayat: state.history };
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: 'reystream-data.json' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  else if ('checkupdate' in d) window.checkReystreamUpdate?.(b);
});
const wordCount = text => (text.match(/\S+/g) || []).length;
$('view').addEventListener('input', e => {
  const box = e.target;
  if (box.name !== 'description') return;
  if (wordCount(box.value) > 100) box.value = box.value.match(/^\s*(?:\S+\s+){99}\S+/)[0];
  const n = wordCount(box.value);
  $('words').textContent = `${n}/100 kata`;
  $('words').classList.toggle('full', n === 100);
});
$('view').addEventListener('reset', () => { if ($('words')) { $('words').textContent = '0/100 kata'; $('words').classList.remove('full'); } });
$('view').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button'), v = Object.fromEntries(new FormData(f));
  btn.disabled = true;
  if (f.id === 'pForm') {
    const { error } = await db.auth.updateUser({ data: { name: v.n.trim() } });
    if (!error) account(v.n.trim());
    paintAvatars(); toast(error ? 'Nama gagal disimpan.' : 'Nama disimpan');
  } else {
    const { error } = await db.from('feedback').insert({ user_id: state.user, ...v });
    const mailed = MAIL_URL && await fetch(MAIL_URL, { method: 'POST', body: new URLSearchParams(v), signal: AbortSignal.timeout(15000) })
      .then(async r => (await r.text()) === 'ok').catch(() => false);
    if (!error || mailed) f.reset();
    toast(error && !mailed ? 'Laporan gagal dikirim. Coba lagi.' : MAIL_URL && !mailed ? 'Laporan tersimpan, email belum terkirim.' : 'Laporan terkirim');
  }
  btn.disabled = false;
});
$('view').addEventListener('change', async e => {
  const file = e.target.id === 'pPhoto' && e.target.files[0];
  if (!file) return;
  try {
    const img = await createImageBitmap(file), c = document.createElement('canvas'), side = Math.min(img.width, img.height);
    c.width = c.height = 128;
    c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
    saveProfile({ photo: c.toDataURL('image/jpeg', .8) });
  } catch { toast('File itu tidak bisa dibaca sebagai gambar.'); }
});
let watchStart = 0;
new MutationObserver(() => {
  if ($('player').open) watchStart ||= Date.now();
  else if (watchStart) {
    if (state.profile) {
      const sec = Math.round((Date.now() - watchStart) / 1000), days = { ...state.profile.days };
      days[today()] = (days[today()] || 0) + sec;
      saveProfile({ seconds: (state.profile.seconds || 0) + sec, days: Object.fromEntries(Object.entries(days).sort().slice(-30)) });
    } watchStart = 0;
  }
}).observe($('player'), { attributeFilter: ['open'] });
setInterval(paintAvatars, 60000); // event habis saat halaman masih terbuka
const hash = location.hash.slice(1);
if (PAGES[hash]) { state.tab = hash; history.replaceState({ tab: hash }, ''); }
applyPrefs();
