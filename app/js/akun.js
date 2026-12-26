/* ---------- Akun (lokal, per browser) ---------- */
let signup = false;
function authMode(isSignup) {
  signup = isSignup;
  $('authTitle').textContent = $('authGo').textContent = signup ? 'Daftar' : 'Masuk';
  $('authSwitch').textContent = signup ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar';
  $('nameField').hidden = !signup;
  $('name').required = signup;
  $('pass').autocomplete = signup ? 'new-password' : 'current-password';
  $('authErr').textContent = '';
}
function openAuth(message = '') {
  $('authForm').reset(); authMode(false);
  $('authErr').textContent = db ? message : 'Login belum aktif. Isi SUPABASE_URL dan SUPABASE_KEY di file ini.';
  $('authGo').disabled = !db;
  if (!$('auth').open) $('auth').showModal();
}
function account(name) {
  state.name = name || '';
  window.refreshSocial?.();
  $('userBtn').textContent = name ? name[0].toUpperCase() : 'Masuk';
  $('userBtn').setAttribute('aria-label', name ? 'Menu akun' : 'Masuk');
  window.paintAvatars?.();
  $('progress').hidden = !name;
  updateSaveUI();
}
function guest() {
  state.user = null; state.list = []; state.history = []; state.collections = null; state.col = null; state.profile = null; paintAvatars(); entering = null; pending = null;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  menu(false); userMenu(false);
  account(null); go('home');
}

// daftar/riwayat dari versi sebelum Supabase, diunggah sekali saat akun belum punya data
function oldData(kind, email) {
  const mine = readList(`reystream_${kind}:${email}`);
  if (mine.length) return mine;
  if (read('reystream_migrated', '')) return [];
  return readList(`reystream_${kind}`);
}

let entering = null;
async function enter(user) {
  if (state.user === user.id || entering === user.id) return;
  entering = user.id;
  const { data, error } = await db.from('user_data').select('watchlist, history').eq('user_id', user.id).maybeSingle();
  const cols = await db.from('user_data').select('collections').eq('user_id', user.id).maybeSingle();
  const prof = await db.from('user_data').select('profile').eq('user_id', user.id).maybeSingle();
  if (entering !== user.id) return;
  entering = null;
  // jangan lanjut kalau gagal baca: menyimpan daftar kosong akan menimpa data di server
  if (error) return openAuth('Data akun gagal dimuat. Muat ulang halaman, dan pastikan supabase.sql sudah dijalankan.');
  state.user = user.id;
  state.list = data ? data.watchlist : oldData('watchlist', user.email);
  state.history = data ? data.history : oldData('history', user.email);
  state.collections = cols.error ? null : cols.data?.collections || [];
  state.profile = prof.error ? null : prof.data?.profile || {};
  if (!data) { write('reystream_migrated', '1'); sync(); }
  if ($('auth').open) $('auth').close();
  account(user.user_metadata?.name || user.email);
  window.applyPrefs?.(); window.paintAvatars?.(); // bisa jalan sebelum script kedua terbaca
  if (pending && !saved(pending)) toggleSave(pending);
  pending = null;
  if ($('player').open) remember();
  if (!state.query) render();
}

const AUTH_ERRORS = {
  invalid_credentials: 'Email atau password salah.',
  email_not_confirmed: 'Email belum dikonfirmasi. Buka link di email kamu dulu.',
  user_already_exists: 'Email ini sudah terdaftar. Pilih Masuk.',
  weak_password: 'Password terlalu lemah. Buat yang lebih panjang.',
  over_email_send_rate_limit: 'Terlalu banyak email terkirim. Coba lagi nanti.',
};
$('authForm').onsubmit = async ev => {
  ev.preventDefault();
  if (!db) return;
  const email = $('email').value.trim().toLowerCase(), password = $('pass').value;
  $('authGo').disabled = true; $('authErr').textContent = '';
  const { data, error } = signup
    ? await db.auth.signUp({ email, password, options: { data: { name: $('name').value.trim() } } })
    : await db.auth.signInWithPassword({ email, password });
  $('authGo').disabled = false;
  if (error) return $('authErr').textContent = AUTH_ERRORS[error.code] || `Gagal: ${error.message}`;
  if (!data.session) { authMode(false); return $('authErr').textContent = 'Cek email kamu untuk konfirmasi, lalu masuk di sini.'; }
  enter(data.session.user);
};
$('authSwitch').onclick = () => authMode(!signup);
$('logout').onclick = async () => { await saving; await db.auth.signOut({ scope: 'local' }); };

const menu = open => { $('srvMenu').hidden = !open; $('srvBtn').setAttribute('aria-expanded', open); };
const userMenu = open => { $('userMenu').hidden = !open; $('userBtn').setAttribute('aria-expanded', open); if (open) window.reystreamNotif?.close?.(); };
// tombol layar penuh milik server: Android ikut diputar mendatar
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, () => {
  if (document.fullscreenElement || document.webkitFullscreenElement) screen.orientation?.lock?.('landscape').catch(() => { });
  else screen.orientation?.unlock?.();
});
