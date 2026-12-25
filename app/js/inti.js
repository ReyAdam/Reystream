const saveLabel = on => on ? `${ic('check')}Tersimpan` : `${ic('plus')}Watchlist`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');

const state = {
  tab: 'home', query: '', catalog: null, loading: true, items: new Map(),
  item: null, s: 1, e: 1, server: 0, run: 0, search: 0,
  token: read('reystream_tmdb_token', DEFAULT_TMDB_TOKEN),
  custom: read('reystream_custom_server', ''),
  user: null, list: [], history: [], collections: null, col: null,
  noShield: new Set(read('reystream_noshield', 'vidfast').split(',')),
};
const db = SUPABASE_URL && SUPABASE_KEY && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
let saving = Promise.resolve();
// shortcut: seluruh daftar ditimpa (yang terakhir menang); pecah jadi baris per judul kalau dipakai bersamaan di banyak perangkat
function sync() {
  const row = { user_id: state.user, watchlist: state.list, history: state.history, updated_at: new Date().toISOString() };
  saving = saving.then(async () => {
    const { error } = await db.from('user_data').upsert(row);
    if (error) throw error;
  }).catch(() => toast('Gagal menyimpan ke server. Cek koneksi.'));
}

async function tmdb(path, lang = state.lang || 'id-ID') {
  const url = `https://api.themoviedb.org/3${path}${path.includes('?') ? '&' : '?'}language=${lang}`;
  const get = (u, headers) => fetch(u, { headers, signal: AbortSignal.timeout(8000) });
  let res = state.token ? await get(url, { Authorization: `Bearer ${state.token}` }) : null;
  if (!res || res.status === 401) res = await get(`${url}&api_key=${TMDB_KEY}`);
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}

const normalize = (r, type) => ({
  id: r.id,
  media_type: r.media_type || type,
  title: r.title || r.name || 'Tanpa judul',
  overview: r.overview || 'Sinopsis belum tersedia.',
  poster_path: r.poster_path ? IMG_BASE + r.poster_path : '',
  backdrop_path: r.backdrop_path ? BACKDROP_BASE + r.backdrop_path : '',
  vote_average: r.vote_average ? Number(r.vote_average).toFixed(1) : '',
  year: (r.release_date || r.first_air_date || '').slice(0, 4),
  genre_ids: r.genre_ids || (r.genres || []).map(g => g.id),
});
const playable = list => (list || []).filter(r => r.media_type === 'movie' || r.media_type === 'tv').map(r => normalize(r));

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.hidePopover?.(), 2500);
}
