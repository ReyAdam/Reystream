/* ---------- Daftar & riwayat ---------- */
function updateSaveUI() {
  $('count').hidden = !state.list.length;
  $('count').textContent = state.list.length;
  window.paintBars?.();
  document.querySelectorAll('[data-save]').forEach(b => {
    const on = saved(state.items.get(b.dataset.save));
    b.innerHTML = saveLabel(on);
    b.setAttribute('aria-pressed', on);
  });
}
let pending = null;
function toggleSave(item) {
  if (!state.user) { pending = item; return openAuth('Masuk dulu untuk menyimpan ke Watchlist.'); }
  const had = saved(item);
  state.list = had ? state.list.filter(x => !same(x, item)) : [item, ...state.list];
  sync();
  saving.then(() => window.loadStats?.(item));
  if (had && state.collections?.some(c => c.items.some(x => same(x, item)))) saveCols(state.collections.map(c => ({ ...c, items: c.items.filter(x => !same(x, item)) })));
  updateSaveUI();
  if (state.tab === 'list') render();
  toast(had ? 'Dihapus dari Watchlist' : 'Ditambahkan ke Watchlist');
}
const isWatched = (item, s, e) => {
  const h = state.history.find(x => same(x.item, item));
  const historyDone = !!h && (!!h.watched?.[`${s}-${e}`] || (h.progress >= 100 && h.season === s && h.episode === e));
  // Status selesai juga dibaca dari penyimpanan lokal agar berlaku untuk pengguna tanpa login.
  try {
    const map = JSON.parse(localStorage.getItem('reystream_resume_sec') || '{}');
    const key = `${item.media_type}-${item.id}-S${s}E${e}`;
    return historyDone || map[key]?.completed === true;
  } catch { return historyDone; }
};
function remember(progress) {
  if (!state.user) return;
  const old = state.history.find(h => same(h.item, state.item) && h.season === state.s && h.episode === state.e);
  const prev = state.history.find(h => same(h.item, state.item)), key = `${state.s}-${state.e}`;
  const watched = { ...prev?.watched };
  if (prev?.progress >= 100) watched[`${prev.season}-${prev.episode}`] = 1;
  if (progress === 100) watched[key] = 1;
  else if (progress !== undefined) delete watched[key];
  state.history = [{ item: state.item, season: state.s, episode: state.e, watched, progress: progress ?? old?.progress ?? (watched[key] ? 100 : 0), timeSec: old?.timeSec ?? prev?.timeSec ?? 0, serverId: old?.serverId ?? prev?.serverId ?? null },
  ...state.history.filter(h => !same(h.item, state.item))].slice(0, 100);
  sync();
}

/* ---------- Koleksi ---------- */
const MAX_COLS = 3;
const findCol = id => state.collections?.find(c => c.id === id);
const itemKey = i => `${i.media_type}-${Number(i.id)}`;
function saveCols(next) {
  state.collections = next;
  const user = state.user;
  saving = saving.then(async () => {
    const { data, error } = await db.from('user_data').update({ collections: next }).eq('user_id', user).select('user_id');
    if (error || !data.length) throw new Error('collections');
  }).catch(() => toast('Koleksi gagal disimpan ke server. Cek koneksi.'));
  if (state.tab === 'list') render();
}
const cover = (id, name, items) => {
  const art = items.map(i => i.poster_path).filter(Boolean);
  return `<button class="col" data-col="${esc(id)}">${art.slice(0, 4).map(u => `<img src="${esc(u)}" alt="" width="200" height="300" loading="lazy">`).join('')}<span>${esc(name)}<small>${items.length} judul</small></span></button>`;
};
function listView() {
  const cols = state.collections, open = state.col === 'all' ? { name: 'Semua', items: state.list } : findCol(state.col);
  if (open) return `<div class="cols-wrap"><div class="cols-head"><button class="link" data-colback>${ic('left')}Koleksi</button>${state.col === 'all' ? '' : `<span><button class="link" data-rename>${ic('edit')}Ganti nama</button> <button class="link" data-remove>${ic('trash')}Hapus</button></span>`}</div>
    <h2>${esc(open.name)}</h2>${open.items.length ? `<div class="grid">${open.items.map(i => `<div>${card(i)}<button class="link" data-lists="${itemKey(i)}">${ic('collect')}Pindah / keluarkan</button></div>`).join('')}</div>` : '<p class="state">Koleksi ini kosong. Buka film atau series, lalu tekan Add to List.</p>'}</div>`;
  return `<div class="cols-wrap"><h2>Watchlist</h2><div class="cols-head"><p>Hanya kamu yang bisa melihat koleksimu</p>${cols ? `<button class="link" data-newcol${cols.length >= MAX_COLS ? ' disabled' : ''}>${ic('plus')}Koleksi Baru<b>${cols.length}/${MAX_COLS}</b></button>` : ''}</div>
    <div class="cols-grid">${cover('all', 'Semua', state.list)}${(cols || []).map(c => cover(c.id, c.name, c.items)).join('')}</div>
    ${!cols ? '<p class="state" role="alert">Koleksi belum bisa dipakai: kolom database belum ada, atau gagal dibaca. Jalankan collections.sql lalu muat ulang.</p>' : cols.length ? '' : '<p class="state">Belum ada koleksi. Buat sampai 3 grup sesukamu.</p>'}</div>`;
}
function colDialog(title, body, rect) {
  $('col').innerHTML = `<div class="head"><h2 id="colTitle">${title}</h2><button type="button" class="x" data-cclose aria-label="Tutup">${ic('x')}</button></div>${body}`;
  if (!$('col').open) $('col').showModal();
  placeCol(rect);
}
let colRect = null;
// di samping tombol pemicu; di ponsel tetap panel bawah
function placeCol(rect) {
  const el = $('col'), at = !!rect && innerWidth > 560;
  el.classList.toggle('at', at);
  el.style.left = el.style.top = '';
  if (!at) return;
  const w = el.offsetWidth, h = el.offsetHeight, gap = 12;
  let x = rect.right + gap, y = rect.top + rect.height / 2 - h / 2;
  if (x + w > innerWidth - gap) x = rect.left - w - gap;
  if (x < gap) { x = rect.left; y = rect.bottom + gap + h > innerHeight ? rect.top - h - gap : rect.bottom + gap; }
  el.style.left = `${Math.max(gap, Math.min(x, innerWidth - w - gap))}px`;
  el.style.top = `${Math.max(gap, Math.min(y, innerHeight - h - gap))}px`;
}
const thumb = items => { const art = items.map(i => i.poster_path).filter(Boolean).slice(0, 4); return `<i class="thumb-s${art.length > 1 ? ' multi' : ''}">${art.map(u => `<img src="${esc(u)}" alt="" width="44" height="44">`).join('')}</i>`; };
function nameForm(id, name = '', add = '') {
  const items = findCol(id)?.items || (add ? [state.items.get(add)] : []), art = items.find(i => i.poster_path)?.poster_path;
  colDialog(id ? 'Ganti nama' : 'Koleksi baru', `<form data-id="${esc(id)}" data-add="${esc(add)}">
    <div class="preview">${art ? `<img src="${esc(art)}" alt="">` : ''}<span>${esc(name) || 'Nama koleksi'}</span></div>
    <label for="colName">Nama koleksi</label><input id="colName" name="n" required maxlength="40" autocomplete="off" value="${esc(name)}" placeholder="Contoh: Tonton akhir pekan">
    <small><output>${name.length}</output>/40${id ? '' : `. Koleksi ke-${state.collections.length + 1} dari ${MAX_COLS}.`}</small>
    <div class="pair"><button type="button" class="btn" data-cclose>Batal</button><button class="btn red">${id ? 'Simpan' : 'Buat koleksi'}</button></div></form>`);
  $('colName').focus();
}
function picker(key) {
  if (!state.user) return openAuth('Masuk dulu untuk memakai koleksi.');
  if (!state.collections) return toast('Koleksi belum aktif. Jalankan collections.sql lalu muat ulang.');
  const item = state.items.get(key);
  colDialog('Add to List', `<p class="sub">${esc(item.title)}</p>${state.collections.map(c => { const on = c.items.some(x => same(x, item)); return `<button type="button" class="pick" data-pick="${esc(c.id)}" data-item="${esc(key)}" aria-pressed="${on}">${thumb(c.items)}<span>${esc(c.name)}<small>${c.items.length} judul</small></span><i class="tick">${on ? ic('check') : ''}</i></button>`; }).join('') || '<p class="sub">Belum ada koleksi.</p>'}
    ${state.collections.length < MAX_COLS ? `<button type="button" class="btn wide-btn" data-newcol="${esc(key)}">${ic('plus')}Buat koleksi baru</button>` : ''}
    ${saved(item) ? `<button type="button" class="btn wide-btn danger" data-wipe="${esc(key)}">${ic('x')}<span>Hapus dari Semua</span></button>` : ''}`, colRect);
}
$('col').addEventListener('input', e => {
  if (e.target.id !== 'colName') return;
  $('col').querySelector('output').value = e.target.value.length;
  $('col').querySelector('.preview span').textContent = e.target.value || 'Nama koleksi';
});
function addToList(item) { if (!saved(item)) toggleSave(item); }
$('col').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, name = f.elements.n.value.trim(), { id, add } = f.dataset;
  if (!name) return;
  const item = add && state.items.get(add);
  if (id) saveCols(state.collections.map(c => c.id === id ? { ...c, name } : c));
  else if (state.collections.length < MAX_COLS) { if (item) addToList(item); saveCols([...state.collections, { id: crypto.randomUUID(), name, items: item ? [item] : [] }]); }
  $('col').close();
});
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, cur = findCol(state.col);
  if (d.col) { state.col = d.col; history.pushState({ tab: 'list', col: d.col }, '', '#list'); render(); scrollTo(0, 0); }
  else if ('colback' in d) history.back();
  else if (d.lists) { colRect = b.getBoundingClientRect(); picker(d.lists); }
  else if ('newcol' in d) nameForm('', '', d.newcol);
  else if ('rename' in d) nameForm(cur.id, cur.name);
  else if ('remove' in d) colDialog(`Hapus "${esc(cur.name)}"?`, `<p class="sub">Judulnya tetap ada di koleksi Semua.</p><div class="pair"><button type="button" class="btn" data-cclose>Batal</button><button type="button" class="btn red" data-yes="${esc(cur.id)}">Hapus koleksi</button></div>`);
  else if (d.yes) { $('col').close(); saveCols(state.collections.filter(c => c.id !== d.yes)); history.back(); }
  else if (d.pick) {
    const item = state.items.get(d.item), has = findCol(d.pick).items.some(x => same(x, item));
    if (!has) addToList(item);
    saveCols(state.collections.map(c => c.id !== d.pick ? c : { ...c, items: has ? c.items.filter(x => !same(x, item)) : [item, ...c.items] }));
    picker(d.item);
  }
  else if ('cclose' in d) $('col').close();
  else if (d.wipe) {
    // ketukan kedua baru menghapus: judul ikut keluar dari semua koleksi
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.querySelector('span').textContent = 'Ketuk lagi untuk menghapus'; return; }
    $('col').close();
    const item = state.items.get(d.wipe);
    if (saved(item)) toggleSave(item);
  }
});
