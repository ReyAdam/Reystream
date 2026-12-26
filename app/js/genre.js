/* ---------- Genre, profil, statistik, pengaturan, kontak ---------- */
const extra = { genres: null, picked: new Set(), pages: {}, recs: '', recsFor: null };
const local = () => { try { return JSON.parse(read('reystream_settings', '{}')); } catch { return {}; } };
const prefs = () => ({ ...local(), ...state.profile?.settings });

// tanggal WIB. shortcut: daftar manual; tanggal Ramadan/Imlek perkiraan, perbarui tiap tahun
const wibNow = () => new Date(Date.now() + 7 * 3600e3);
const wibYear = () => wibNow().getUTCFullYear();
const today = () => wibNow().toISOString().slice(0, 10);
const natalRange = () => [`${wibYear()}-12-01`, `${wibYear()}-12-31`];
const EVENTS = [
  ['natal', 'Natal', '#e50914', `${wibYear()}-12-01`, `${wibYear()}-12-31`, 'assets/frames/natal.png', '140%'],
  ['imlek', 'Imlek', '#ffb300', '2027-02-01', '2027-02-07'],
  ['ramadan', 'Ramadan', '#19c37d', '2027-02-08', '2027-03-09'],
];
const BASIC = [
  ['none', 'Polos', 'transparent'],
  ['gold', 'Emas', '#d9a441'],
  ['blue', 'Biru', '#4c8dff'],
  ['white', 'Putih', '#fff'],
  ['neon-green', 'Neon Hijau', '#10b981', 'assets/frames/neon-green.png', '122%'],
  ['neon-blue', 'Neon Biru', '#0ea5e9', 'assets/frames/neon-blue.png', '122%'],
  ['neon-red', 'Neon Merah', '#ff4d4d', 'assets/frames/neon-red.png', '122%'],
];
const liveEvents = () => {
  const t = today();
  const [ns, ne] = natalRange();
  return EVENTS.map(e => e[0] === 'natal' ? [e[0], e[1], e[2], ns, ne, e[5], e[6]] : e)
    .filter(e => t >= e[3] && t <= e[4]);
};
const border = () => liveEvents().find(e => e[0] === state.profile?.event) || BASIC.find(b => b[0] === state.profile?.basic) || BASIC[0];
const isChristmasWIB = () => {
  const t = wibNow();
  return t.getUTCMonth() === 11 && t.getUTCDate() >= 1 && t.getUTCDate() <= 31;
};
window.reystreamChristmasWIB = isChristmasWIB;
function paintAvatars() {
  const frame = border(), [id, , color, , , imgUrl, scale] = frame;
  // EVENTS tuple has image at index 5, BASIC tuple has image at index 3
  const isEv = EVENTS.some(e => e[0] === id);
  const fImg = isEv ? imgUrl : frame[3];
  const fScale = isEv ? (scale || '140%') : (frame[4] || '122%');
  const photo = state.profile?.photo;
  const loggedIn = !!state.user;
  document.querySelectorAll('#userBtn, .avatar').forEach(el => {
    const isUserBtn = el.id === 'userBtn';
    if (isUserBtn) el.classList.toggle('has-user', loggedIn);
    const showFrame = loggedIn && id !== 'none';
    const hasImgFrame = showFrame && !!fImg;
    el.classList.toggle('has-frame', hasImgFrame);
    el.classList.toggle('event', loggedIn && isEv);
    if (hasImgFrame) el.dataset.frame = id;
    else delete el.dataset.frame;

    el.style.boxShadow = showFrame && !hasImgFrame ? `0 0 0 2px #08080a, 0 0 0 4.5px ${color}` : '';
    const ok = loggedIn && photo?.startsWith('data:image/');
    el.style.background = ok ? `center/cover no-repeat url("${photo}")` : '';
    el.style.color = ok ? 'transparent' : '';

    let overlay = el.querySelector(':scope > .avatar-frame');
    if (hasImgFrame) {
      if (!overlay) {
        overlay = document.createElement('img');
        overlay.className = 'avatar-frame';
        overlay.alt = '';
        overlay.setAttribute('aria-hidden', 'true');
        el.appendChild(overlay);
      }
      if (overlay.getAttribute('src') !== fImg) overlay.setAttribute('src', fImg);
      overlay.style.setProperty('--fs', fScale);
    } else if (overlay) {
      overlay.remove();
    }
  });
}
function applyPrefs() {
  const p = prefs(), lang = p.lang || 'id-ID';
  document.documentElement.style.setProperty('--accent', p.accent || '#e50914');
  $('view').style.zoom = p.size || 1; $('view').style.setProperty('--z', p.size || 1);
  document.documentElement.classList.toggle('calm', p.anim === 'off');
  document.documentElement.classList.toggle('notrailer', p.trailer === 'off');
  if (p.trailer === 'off') stopTrailer();
  if (lang !== state.lang) {
    const changed = !!state.lang || lang !== 'id-ID';
    state.lang = lang; extra.pages = {}; extra.home = {}; extra.recsFor = null; extra.genres = null;
    loadGenres(); if (changed) load();
  }
}
function saveProfile(patch) {
  const next = state.profile = { ...state.profile, ...patch }, user = state.user;
  paintAvatars();
  saving = saving.then(async () => {
    const { data, error } = await db.from('user_data').update({ profile: next }).eq('user_id', user).select('user_id');
    if (error || !data.length) throw new Error('profile');
  }).catch(() => toast('Gagal menyimpan ke server. Cek koneksi.'));
}

async function loadGenres() {
  try {
    const [m, t] = await Promise.all([tmdb('/genre/movie/list'), tmdb('/genre/tv/list')]);
    extra.genres = { movie: m.genres, tv: t.genres };
  } catch { extra.genres = null; }
  paintGenres();
}
function paintGenres() {
  const all = (extra.genres?.[state.tab === 'tv' ? 'tv' : 'movie'] || []).map(g => g.name).sort();
  $('gList').innerHTML = all.map(n => `<label><input type="checkbox" value="${esc(n)}"${extra.picked.has(n) ? ' checked' : ''}>${esc(n)}</label>`).join('') || '<p>Genre gagal dimuat.</p>';
  const n = extra.picked.size;
  $('gBtn').innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg><span>Genre</span>${n ? `<b>${n}</b>` : ''}${ic('chev')}`;
  if ($('gChips')) $('gChips').innerHTML = [...extra.picked].map(g => `<button data-unpick="${esc(g)}" aria-label="Hapus filter ${esc(g)}">${esc(g)}${ic('x')}</button>`).join('');
}
async function browse(more) {
  const type = state.tab, ids = (extra.genres?.[type] || []).filter(g => extra.picked.has(g.name)).map(g => g.id);
  const none = extra.picked.size && !ids.length, cc = extra.country || '', k = `${type}:${ids}:${cc}`;
  const c = extra.pages[k] ||= { items: [], page: 0, total: 1, count: 0 };
  const draw = () => {
    if (state.query || state.tab !== type || cc !== (extra.country || '')) return;
    $('view').innerHTML = `<div class="cols-wrap">${none ? '<p class="state">Genre ini tidak ada untuk kategori ini.</p>'
      : `<div class="grid">${c.items.map(i => card(i)).join('')}</div><p class="state">${c.busy ? 'Memuat…' : c.error ? 'Katalog gagal dimuat.' : `${c.items.length} dari ${c.count} judul di TMDB`}<br>${!c.busy && c.page < c.total ? '<button class="btn" data-more>Tampilkan lebih</button>' : ''}</p>`}</div>`;
  };
  if (!none && !c.busy && (more || !c.page)) {
    c.busy = true; c.error = false; draw();
    try {
      // pilih genre/negara: terbaru dulu, tanpa judul yang belum rilis atau hampir tanpa penilaian
      const date = type === 'movie' ? 'primary_release_date' : 'first_air_date';
      const order = extra.picked.size || cc ? `sort_by=${date}.desc&${date}.lte=${new Date().toLocaleDateString('en-CA')}&vote_count.gte=5` : 'sort_by=popularity.desc';
      const d = await tmdb(`/discover/${type}?${order}&include_adult=false&page=${c.page + 1}&with_genres=${ids.join('|')}${cc ? `&with_origin_country=${cc}` : ''}`);
      const seen = new Set(c.items.map(i => i.id));
      c.items.push(...d.results.map(r => normalize(r, type)).filter(i => !seen.has(i.id)));
      c.page++; c.total = Math.min(d.total_pages, 500); c.count = d.total_results;
    } catch { c.error = true; }
    c.busy = false;
  }
  draw();
}

const shelfState = type => (extra.home ||= {})[type] ||= { items: [...state.catalog[type]], page: 1, shown: 12, total: 500 };
function shelf(type) {
  const h = shelfState(type), label = type === 'tv' ? 'Series' : 'Film';
  return `<section class="shelf" data-shelf="${type}"><h2>${label} Populer</h2><div class="grid">${h.items.slice(0, h.shown).map(i => card(i)).join('')}</div>
    ${h.shown < h.items.length || h.page < h.total ? `<button class="btn wide-btn" data-shelfmore="${type}"${h.busy ? ' disabled' : ''}>${h.busy ? 'Memuat…' : `Tampilkan lebih ${label.toLowerCase()}`}</button>` : ''}</section>`;
}
const drawShelf = type => { const el = document.querySelector(`[data-shelf="${type}"]`); if (el) el.outerHTML = shelf(type); };
async function shelfMore(type) {
  const h = shelfState(type);
  if (h.busy) return;
  if (h.shown + 12 > h.items.length && h.page < h.total) {
    h.busy = true; drawShelf(type);
    try {
      const d = await tmdb(`/${type}/popular?page=${h.page + 1}`), seen = new Set(h.items.map(i => i.id));
      h.items.push(...d.results.map(r => normalize(r, type)).filter(i => !seen.has(i.id)));
      h.page++; h.total = Math.min(d.total_pages, 500);
    } catch { toast('Gagal memuat. Cek koneksi lalu coba lagi.'); h.busy = false; return drawShelf(type); }
    h.busy = false;
  }
  h.shown = Math.min(h.shown + 12, h.items.length);
  drawShelf(type);
}

const topGenres = () => {
  const n = {};
  state.history.forEach(h => (h.item.genre_ids || []).forEach(id => { const k = `${h.item.media_type}:${id}`; n[k] = (n[k] || 0) + 1; }));
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, count]) => { const [type, id] = k.split(':'); return { type, id: Number(id), count, name: extra.genres?.[type].find(g => g.id === Number(id))?.name }; });
};
async function recommend() {
  const top = topGenres()[0];
  if (!top || state.tab !== 'home' || state.query) return;
  const k = `${top.type}:${top.id}:${state.history.length}`;
  if (extra.recsFor !== k) {
    extra.recsFor = k; extra.recs = '';
    try {
      const d = await tmdb(`/discover/${top.type}?sort_by=popularity.desc&include_adult=false&with_genres=${top.id}`);
      const seen = new Set(state.history.map(h => `${h.item.media_type}-${h.item.id}`));
      extra.recs = row('Recommended For You', d.results.map(r => normalize(r, top.type)).filter(i => !seen.has(`${i.media_type}-${i.id}`)).map(i => card(i)));
    } catch { extra.recsFor = null; }
  }
  if (state.tab === 'home' && !state.query && extra.recs && !document.querySelector('.recs')) document.querySelector('.hero')?.insertAdjacentHTML('afterend', `<div class="recs">${extra.recs}</div>`);
}
