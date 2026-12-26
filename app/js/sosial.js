/* ---------- Aksi judul, cast, watch party, komentar ---------- */
const keyOf = item => `${item.media_type}-${Number(item.id)}`;
const stats = new Map();
const num = n => n === undefined ? '' : `<small>${Number(n)}</small>`;

function actionInner(item) {
  const s = stats.get(keyOf(item)), on = saved(item);
  const btn = (act, icon, label, extra = '') => `<button type="button" class="btn" data-act="${act}" data-for="${keyOf(item)}"${extra}>${ic(icon)}${label}</button>`;
  return btn('watch', 'bookmark', `<span>Watchlist</span>${num(s?.watchlist)}`, ` aria-pressed="${on}"`)
    + btn('fav', 'heart', `<span>Favourite</span>${num(s?.favourite)}`, ` aria-pressed="${!!s?.mine}"`)
    + btn('collect', 'collect', '<span><i>Add to </i>collection</span>')
    + btn('trailer', 'play-s', '<span>Trailer</span>')
    + btn('party', 'users', '<span><i>Start </i><i class="w">Watch </i>Party</span>')
    + btn('share', 'share', `<span>Share</span>${num(s?.share)}`);
}
function actionBar(item) {
  state.items.set(keyOf(item), item);
  return `<div class="tbar" data-bar="${keyOf(item)}">${actionInner(item)}</div>`;
}
function paintBars() {
  document.querySelectorAll('[data-bar]').forEach(bar => {
    const item = state.items.get(bar.dataset.bar), act = bar.contains(document.activeElement) && document.activeElement.dataset.act;
    bar.innerHTML = actionInner(item);
    if (act) bar.querySelector(`[data-act="${act}"]`).focus();
  });
}
// gagal (misalnya social.sql belum dijalankan) = angka disembunyikan, bukan dikarang
async function loadStats(item) {
  if (!db) return;
  const { data, error } = await db.rpc('title_stats', { p_type: item.media_type, p_id: item.id });
  stats.set(keyOf(item), error ? null : data);
  paintBars();
}

function showCast(box, cast) {
  const list = (cast || []).slice(0, 20);
  box.innerHTML = list.length ? row('Cast', list.map(p => `<figure class="person"><div class="face">${p.profile_path
    ? `<img src="https://image.tmdb.org/t/p/w185${esc(p.profile_path)}" alt="" width="185" height="278" loading="lazy">` : esc(p.name[0])}</div>
    <figcaption><strong>${esc(p.name)}</strong><span>${esc(p.character)}</span></figcaption></figure>`)) : '<p class="state">Data pemeran belum tersedia.</p>';
  box.querySelectorAll('.track').forEach(arrows);
}

/* Info di bawah pemutar */
let shownItem = null;
async function showPlayerInfo(item) {
  const box = $('pInfo'), tv = item.media_type === 'tv';
  shownItem = item;
  if (party && party.key !== keyOf(item)) leaveParty();
  box.innerHTML = '<p class="state">Memuat detail…</p>';
  loadStats(item);
  let data;
  try { data = await tmdb(`/${item.media_type}/${item.id}?append_to_response=credits,recommendations,images&include_image_language=id,en,null`); }
  catch {
    if (shownItem === item) box.innerHTML = `${actionBar(item)}<p class="state" role="alert">Detail gagal dimuat.<br><button type="button" class="btn" data-reinfo>Coba lagi</button></p>`;
    return;
  }
  if (shownItem !== item) return;
  const logo = data.images?.logos?.find(l => !l.file_path.endsWith('.svg'));
  const crew = tv ? data.created_by : data.credits?.crew?.filter(c => c.job === 'Director');
  const country = data.production_countries?.[0]?.iso_3166_1 || data.origin_country?.[0];
  const time = tv ? data.number_of_seasons && `${Number(data.number_of_seasons)} season` : data.runtime && `${Math.floor(data.runtime / 60)} j ${data.runtime % 60} mnt`;
  const meta = [item.year, time, item.vote_average && `★ ${item.vote_average}`,
  country && new Intl.DisplayNames(['id'], { type: 'region' }).of(country), data.original_language?.toUpperCase()].filter(Boolean);
  const more = (data.recommendations?.results || []).slice(0, 12).map(r => normalize(r, item.media_type));
  box.innerHTML = `${logo ? `<img class="logo" src="https://image.tmdb.org/t/p/w500${esc(logo.file_path)}" alt="${esc(item.title)}" width="500" height="${Math.round(500 / (logo.aspect_ratio || 3))}">` : `<h3 class="title">${esc(item.title)}</h3>`}
    <p class="genres">${(data.genres || []).map(g => esc(g.name)).join(' · ')}</p>
    ${actionBar(item)}
    <div class="chips">${meta.map(m => `<span class="chip">${esc(m)}</span>`).join('')}</div>
    ${crew?.length ? `<p class="meta">${tv ? 'Kreator' : 'Sutradara'}: ${crew.map(c => esc(c.name)).join(', ')}</p>` : ''}
    ${data.tagline ? `<p><em>${esc(data.tagline)}</em></p>` : ''}
    <p class="lead">${esc(item.overview)}</p>
    <div class="strip" data-cast></div>
    <div class="strip">${row('More Like This', more.map(i => card(i)))}</div>
    <div data-comments></div>`;
  showCast(box.querySelector('[data-cast]'), data.credits?.cast);
  box.querySelectorAll('.track').forEach(arrows);
  loadComments();
}

/* Trailer */
async function showTrailer(item) {
  try {
    const data = await tmdb(`/${item.media_type}/${item.id}/videos?include_video_language=id,en,null`);
    const all = data.results.filter(v => v.site === 'YouTube');
    const v = all.find(v => v.type === 'Trailer' && v.official) || all.find(v => v.type === 'Trailer' || v.type === 'Teaser');
    if (!v) return toast('Trailer belum tersedia untuk judul ini.');
    const originParam = /^https?:/.test(location.origin) ? `&origin=${encodeURIComponent(location.origin)}` : '';
    $('trailer').innerHTML = `<button type="button" class="icon close" data-tclose aria-label="Tutup trailer">${ic('x')}</button>
      <iframe title="Trailer ${esc(item.title)}" src="https://www.youtube.com/embed/${encodeURIComponent(v.key)}?autoplay=1&rel=0${originParam}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    if ($('player').open) $('frame').contentWindow?.postMessage('{"event":"command","func":"pauseVideo","args":[]}', '*');
    $('trailer').showModal();
  } catch { toast('Trailer gagal dimuat. Cek koneksi.'); }
}
$('trailer').addEventListener('click', e => { if (e.target === $('trailer')) $('trailer').close(); });
$('trailer').addEventListener('close', () => $('trailer').innerHTML = '');
addEventListener('popstate', () => { if ($('trailer').open) $('trailer').close(); });

/* Bagikan */
const isLocalHost = host => ['localhost', '127.0.0.1', '::1', '[::1]'].includes(String(host || '').toLowerCase());
const isLocalUrl = raw => {
  try {
    const parsed = new URL(raw);
    return !/^https?:$/.test(parsed.protocol) || isLocalHost(parsed.hostname);
  } catch { return true; }
};
const shareBaseUrl = () => {
  if (window.reystreamDesktop?.isDesktop || isLocalUrl(location.href)) return PUBLIC_WEB_URL;
  return location.href.split('#')[0];
};
const linkTo = path => `${shareBaseUrl().replace(/\/?$/, '/')}#${path}`;
let sharing = null;
const BRAND = { WhatsApp: '#25d366', Telegram: '#26a5e4', Facebook: '#0866ff', X: '#000', Instagram: 'linear-gradient(45deg,#f58529,#dd2a7b 50%,#8134af 75%,#515bd4)' };
const appLink = (name, href, attr) => `<a class="app" ${attr} href="${href}" target="_blank" rel="noopener"><i style="--b:${BRAND[name]}"><svg aria-hidden="true"><use href="#b-${name.toLowerCase()}"/></svg></i>${name}</a>`;
function openShare(heading, text, url, item) {
  const u = encodeURIComponent(url), t = encodeURIComponent(text);
  const apps = [['WhatsApp', `https://wa.me/?text=${t}%20${u}`], ['Telegram', `https://t.me/share/url?url=${u}&text=${t}`],
  ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`], ['X', `https://x.com/intent/post?text=${t}&url=${u}`]];
  const local = isLocalUrl(url);
  sharing = { text, url, item, counted: false };
  $('share').innerHTML = `<div class="head"><h2 id="shareTitle">${esc(heading)}</h2><button type="button" class="icon" data-sclose aria-label="Tutup">${ic('x')}</button></div>
    <p class="sub">${esc(text)}</p>
    <div class="linkrow"><input id="shareUrl" readonly value="${esc(url)}" aria-label="Link"><button type="button" class="btn red" data-copy>Salin</button></div>
    <div class="apps">${apps.map(([name, href]) => appLink(name, href, 'data-app')).join('')}
      ${appLink('Instagram', 'https://www.instagram.com/direct/inbox/', 'data-ig')}
      ${navigator.share ? `<button type="button" class="app" data-native><i>${ic('more')}</i>Lainnya</button>` : ''}</div>
    <p class="note">Instagram: link disalin, lalu tempel di DM.</p>
    ${local ? '<p class="sub warn">Link ini masih alamat di perangkatmu. Teman baru bisa membukanya setelah web di-hosting.</p>' : ''}`;
  $('share').showModal();
}
async function copyLink() {
  try { await navigator.clipboard.writeText(sharing.url); }
  catch {
    $('shareUrl').select();
    if (!document.execCommand('copy')) return toast('Salin manual dari kotak link.');
  }
  toast('Link disalin');
  countShare();
}
async function countShare() {
  const { item } = sharing;
  if (!item || sharing.counted || !state.user || !db) return;
  sharing.counted = true;
  await db.from('title_marks').upsert({ media_type: item.media_type, tmdb_id: item.id, kind: 'share' }, { onConflict: 'user_id,media_type,tmdb_id,kind', ignoreDuplicates: true });
  loadStats(item);
}
const shareTitle = item => openShare('Bagikan', item.title, linkTo(`title/${item.media_type}/${item.id}`), item);
$('share').addEventListener('click', e => {
  if (e.target === $('share') || e.target.closest('[data-sclose]')) return $('share').close();
  if (e.target.closest('[data-copy]')) copyLink();
  else if (e.target.closest('[data-ig]')) copyLink();
  else if (e.target.closest('[data-app]')) countShare();
  else if (e.target.closest('[data-native]')) navigator.share({ title: sharing.text, url: sharing.url }).then(countShare, () => { });
});
addEventListener('popstate', () => { if ($('share').open) $('share').close(); });
async function toggleFav(item) {
  if (!state.user) return openAuth('Masuk dulu untuk menandai favorit.');
  const s = stats.get(keyOf(item));
  if (!s) return toast('Favorit belum aktif. Jalankan social.sql di Supabase.');
  const match = { media_type: item.media_type, tmdb_id: item.id, kind: 'favourite' };
  const { error } = s.mine ? await db.from('title_marks').delete().match({ ...match, user_id: state.user }) : await db.from('title_marks').insert(match);
  if (error) toast('Gagal menyimpan favorit. Cek koneksi.');
  await loadStats(item);
  if (state.tab === 'favorites') render();
}

/* Watch party: chat, daftar peserta, dan aba-aba mulai lewat Supabase Realtime.
   Video ada di iframe pihak ketiga, jadi posisi putar tidak bisa disinkronkan dari sini. */
let party = null;
const roomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('');
const partySend = (event, payload) => party.channel.send({ type: 'broadcast', event, payload });
const partyState = () => ({ s: state.s, e: state.e, server: STREAM_SERVERS[state.server].id });
function partyLog(text, who = '', mine = false) {
  const p = document.createElement('p');
  p.textContent = text;
  p.className = who ? `bubble${mine ? ' me' : ''}` : 'note';
  if (who) p.dataset.who = who;
  const log = $('party').querySelector('.log');
  log.append(p); log.scrollTop = log.scrollHeight;
}
function countdown() {
  const out = $('party').querySelector('output');
  let n = 3;
  clearInterval(party.timer);
  out.textContent = n;
  party.timer = setInterval(() => {
    out.textContent = --n || 'Tekan play sekarang';
    if (n <= 0) clearInterval(party.timer);
  }, 1000);
}
function applyHost({ s, e, server }) {
  const i = STREAM_SERVERS.findIndex(x => x.id === server);
  if (!Number.isInteger(s) || !Number.isInteger(e) || s < 1 || e < 1 || !available().includes(i)) return;
  if (state.s === s && state.e === e && state.server === i) return;
  Object.assign(state, { s, e, server: i });
  title(); play();
  if (state.item.media_type === 'tv') { $('season').value = s; paintSelect($('season')); episodes(); }
  partyLog('Pilihan host diterapkan.');
}
function joinParty(item, room, host) {
  if (!db) return toast('Watch Party butuh koneksi Supabase.');
  leaveParty();
  const id = roomCode(), name = (state.name || `Tamu ${id.slice(0, 4)}`).slice(0, 40);
  const box = $('party');
  box.hidden = false;
  box.innerHTML = `<h2 id="partyTitle">${ic('users')}Watch Party</h2><div class="chips" data-people role="status">Menghubungkan…</div>
    <div class="tbar"><button type="button" class="btn" data-pinvite>${ic('share')}Undang teman</button>
      ${host ? `<button type="button" class="btn" data-pgo disabled>${ic('play-s')}Aba-aba mulai</button>` : ''}
      <button type="button" class="btn" data-pleave>${ic('x')}Keluar party</button></div>
    <output class="count-down" aria-live="assertive"></output>
    <p class="meta">${host ? 'Server dan episode yang kamu pilih ikut ke semua peserta.' : 'Server dan episode mengikuti host.'} Tombol play tetap ditekan masing-masing.</p>
    <div class="log" role="log" aria-label="Obrolan party"></div>
    <form><label class="sr" for="pMsg">Pesan</label><input id="pMsg" maxlength="300" autocomplete="off" placeholder="Tulis pesan"><button class="btn red" disabled>Kirim</button></form>`;
  const channel = db.channel(`party:${room}`, { config: { presence: { key: id } } });
  party = { channel, room, host, name, key: keyOf(item), item, sent: '' };
  const current = party;
  channel.on('presence', { event: 'sync' }, () => {
    if (party !== current) return;
    const people = Object.values(channel.presenceState()).map(p => String(p[0].name).slice(0, 40));
    box.querySelector('[data-people]').innerHTML = `<b>${people.length} orang</b>${people.map(n => `<span class="chip">${esc(n)}</span>`).join('')}`;
  }).on('presence', { event: 'join' }, ({ key }) => { if (party === current && host && key !== id) partySend('sync', partyState()); })
    .on('broadcast', { event: 'sync' }, ({ payload }) => { if (party === current && !host) applyHost(payload); })
    .on('broadcast', { event: 'go' }, () => { if (party === current) countdown(); })
    .on('broadcast', { event: 'chat' }, ({ payload }) => { if (party === current) partyLog(String(payload.text).slice(0, 300), String(payload.name).slice(0, 40)); })
    .subscribe(async status => {
      if (party !== current) return;
      if (status === 'SUBSCRIBED') {
        await channel.track({ name });
        box.querySelectorAll('button[disabled]').forEach(b => b.disabled = false);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') box.querySelector('[data-people]').textContent = 'Party gagal tersambung. Keluar lalu buka link lagi.';
    });
  // host mengirim ulang setiap server atau episodenya berubah
  if (host) current.watch = setInterval(() => {
    const now = JSON.stringify(partyState());
    if (now !== current.sent) { current.sent = now; partySend('sync', partyState()); }
  }, 1000);
}
function leaveParty() {
  if (!party) return;
  clearInterval(party.timer); clearInterval(party.watch);
  db.removeChannel(party.channel);
  party = null;
  $('party').hidden = true; $('party').innerHTML = '';
}
$('party').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('pMsg'), text = input.value.trim();
  if (!text || !party) return;
  partySend('chat', { name: party.name, text });
  partyLog(text, party.name, true);
  input.value = '';
});
function startParty(item, from) {
  if (!$('player').open || keyOf(state.item) !== keyOf(item)) { const h = resume(item); open(item, h?.season || 1, h?.episode || 1, from); }
  if (!party) joinParty(item, roomCode(), true);
  $('party').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'nearest' });
}

/* Komentar (Supabase) dan ulasan (TMDB) */
const talk = { tab: 'comments', sort: 'best', list: [], likes: [], open: new Set() };
const ago = date => {
  const sec = (new Date(date) - Date.now()) / 1000, f = new Intl.RelativeTimeFormat('id', { numeric: 'auto' });
  for (const [unit, size] of [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]])
    if (Math.abs(sec) >= size) return f.format(Math.round(sec / size), unit);
  return 'baru saja';
};
const commentBox = () => $('pInfo').querySelector('[data-comments]');
const likeCount = id => talk.likes.filter(l => l.comment_id === id).length;
function commentHtml(c) {
  const replies = talk.list.filter(r => r.parent_id === c.id).reverse(), all = talk.open.has(c.id);
  const liked = talk.likes.some(l => l.comment_id === c.id && l.user_id === state.user);
  return `<article class="citem"><div class="who" aria-hidden="true">${esc(c.name[0].toUpperCase())}</div><div>
    <strong>${esc(c.name)}</strong><small>${ago(c.created_at)}</small>${c.rating ? `<small>★ ${Number(c.rating)}/10</small>` : ''}
    <p>${esc(c.body)}</p><div class="acts">
      <button type="button" data-like="${c.id}" aria-pressed="${liked}" aria-label="Suka, ${likeCount(c.id)}">${ic('heart')}${likeCount(c.id)}</button>
      ${c.parent_id ? '' : `<button type="button" data-reply="${c.id}">Balas</button>`}
      ${c.user_id === state.user ? `<button type="button" data-cdel="${c.id}">Hapus</button>` : ''}</div></div></article>
    ${replies.length ? `<div class="replies">${replies.slice(0, all ? replies.length : 2).map(commentHtml).join('')}
      ${!all && replies.length > 2 ? `<button type="button" class="more-btn" data-expand="${c.id}">Lihat ${replies.length - 2} balasan lagi</button>` : ''}</div>` : ''}`;
}
function paintComments() {
  const box = commentBox();
  if (!box) return;
  const latest = new Map();
  [...talk.list].reverse().forEach(c => { if (c.rating) latest.set(c.user_id, c.rating); });
  const average = latest.size ? `★ ${([...latest.values()].reduce((a, b) => a + b, 0) / latest.size).toFixed(1)}/10 (${latest.size})` : '';
  const top = talk.list.filter(c => !c.parent_id);
  if (talk.sort === 'best') top.sort((a, b) => likeCount(b.id) - likeCount(a.id));
  const tabs = `<div class="seg" role="group" aria-label="Jenis">${[['comments', 'Comments'], ['reviews', 'Reviews']].map(([v, l]) => `<button type="button" data-ctab="${v}" aria-pressed="${talk.tab === v}">${l}</button>`).join('')}</div>`;
  const head = `<div class="chead"><h3>${talk.tab === 'comments' ? `Comments<small>${talk.list.length} ${average}</small>` : 'Reviews<small>dari TMDB</small>'}</h3>${tabs}
    ${talk.tab === 'comments' ? `<button type="button" class="more-btn" data-csort>Urut: ${talk.sort === 'best' ? 'Terbaik' : 'Terbaru'}</button>` : ''}</div>`;
  let body;
  if (talk.loading) body = '<p class="state">Memuat…</p>';
  else if (talk.error) body = `<p class="state" role="alert">${talk.error}<br><button type="button" class="btn" data-creload>Coba lagi</button></p>`;
  else if (talk.tab === 'reviews') body = talk.reviews.map(r => `<article class="citem"><div class="who" aria-hidden="true">${esc(r.author[0]?.toUpperCase())}</div><div><strong>${esc(r.author)}</strong><small>${ago(r.created_at)}</small>${r.author_details?.rating ? `<small>★ ${Number(r.author_details.rating)}/10</small>` : ''}<p>${esc(r.content.length > 700 ? `${r.content.slice(0, 700)}…` : r.content)}</p></div></article>`).join('') || '<p class="state">Belum ada ulasan di TMDB untuk judul ini.</p>';
  else body = `${state.user ? `<form class="cbox" data-parent=""><label class="sr" for="cText">Tulis komentar</label><textarea id="cText" name="body" rows="3" maxlength="1000" required placeholder="Tulis komentar"></textarea>
      <div><label><span class="sr">Rating</span><select name="rating"><option value="">★ Beri rating</option>${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(n => `<option value="${n}">★ ${n}/10</option>`).join('')}</select></label><button class="btn red">Kirim komentar</button></div></form>`
    : '<p class="state"><button type="button" class="btn" data-login>Masuk untuk berkomentar</button></p>'}
    ${top.map(commentHtml).join('') || '<p class="state">Belum ada komentar. Jadi yang pertama.</p>'}`;
  box.innerHTML = head + body;
}
async function loadComments() {
  const item = shownItem, tab = talk.tab;
  Object.assign(talk, { loading: true, error: '', list: [], likes: [], reviews: [], open: new Set() });
  paintComments();
  const stale = () => shownItem !== item || talk.tab !== tab;
  try {
    if (tab === 'reviews') {
      const data = await tmdb(`/${item.media_type}/${item.id}/reviews`, 'en-US');
      if (stale()) return;
      talk.reviews = data.results.slice(0, 10);
    } else {
      if (!db) throw new Error('db');
      const { data, error } = await db.from('title_comments').select('*').eq('media_type', item.media_type).eq('tmdb_id', item.id).order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      const likes = data.length ? await db.from('comment_likes').select('comment_id, user_id').in('comment_id', data.map(c => c.id)) : { data: [] };
      if (likes.error) throw likes.error;
      if (stale()) return;
      talk.list = data; talk.likes = likes.data;
    }
  } catch {
    if (stale()) return;
    talk.error = tab === 'reviews' ? 'Ulasan gagal dimuat.' : 'Komentar gagal dimuat. Pastikan social.sql sudah dijalankan.';
  }
  talk.loading = false;
  paintComments();
}
$('pInfo').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, button = f.querySelector('button.red'), item = shownItem;
  const body = f.elements.body.value.trim();
  if (!body || !state.user) return;
  button.disabled = true;
  const { data, error } = await db.from('title_comments').insert({
    media_type: item.media_type, tmdb_id: item.id, body,
    name: (state.name || 'Pengguna').split('@')[0].slice(0, 40), parent_id: Number(f.dataset.parent) || null,
    rating: Number(f.elements.rating?.value) || null
  }).select().single();
  button.disabled = false;
  if (error) return toast('Komentar gagal dikirim. Teksmu masih ada di kotak.');
  if (shownItem !== item) return;
  talk.list.unshift(data);
  if (data.parent_id) talk.open.add(data.parent_id); else talk.sort = 'new';
  paintComments();
});
async function toggleLike(id) {
  if (!state.user) return openAuth('Masuk dulu untuk menyukai komentar.');
  const at = talk.likes.findIndex(l => l.comment_id === id && l.user_id === state.user);
  const { error } = at < 0 ? await db.from('comment_likes').insert({ comment_id: id })
    : await db.from('comment_likes').delete().match({ comment_id: id, user_id: state.user });
  if (error) return toast('Gagal menyimpan. Cek koneksi.');
  if (at < 0) talk.likes.push({ comment_id: id, user_id: state.user }); else talk.likes.splice(at, 1);
  paintComments();
}
function replyForm(button, id) {
  if (!state.user) return openAuth('Masuk dulu untuk membalas.');
  const host = button.closest('.citem').lastElementChild;
  if (!host.querySelector('form')) host.insertAdjacentHTML('beforeend', `<form data-parent="${id}"><textarea name="body" rows="2" maxlength="1000" required aria-label="Balasan" placeholder="Tulis balasan"></textarea><button class="btn red">Kirim balasan</button></form>`);
  host.querySelector('textarea').focus();
}
async function deleteComment(id) {
  if (!confirm('Hapus komentar ini beserta balasannya?')) return;
  const { error } = await db.from('title_comments').delete().eq('id', id);
  if (error) return toast('Komentar gagal dihapus.');
  talk.list = talk.list.filter(c => c.id !== id && c.parent_id !== id);
  paintComments();
}
function refreshSocial() {
  stats.clear();
  document.querySelectorAll('[data-bar]').forEach(b => loadStats(state.items.get(b.dataset.bar)));
  if ($('player').open) paintComments();
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.act) {
    const item = state.items.get(d.for);
    if (d.act === 'watch') toggleSave(item);
    else if (d.act === 'fav') toggleFav(item);
    else if (d.act === 'collect') { colRect = b.getBoundingClientRect(); picker(d.for); }
    else if (d.act === 'trailer') showTrailer(item);
    else if (d.act === 'party') startParty(item, b);
    else if (d.act === 'share') shareTitle(item);
  }
  else if ('tclose' in d) $('trailer').close();
  else if ('reinfo' in d) showPlayerInfo(shownItem);
  else if (d.ctab) { talk.tab = d.ctab; loadComments(); }
  else if ('csort' in d) { talk.sort = talk.sort === 'best' ? 'new' : 'best'; paintComments(); }
  else if ('creload' in d) loadComments();
  else if (d.like) toggleLike(Number(d.like));
  else if (d.reply) replyForm(b, Number(d.reply));
  else if (d.cdel) deleteComment(Number(d.cdel));
  else if (d.expand) { talk.open.add(Number(d.expand)); paintComments(); }
  else if ('pinvite' in d && party) openShare('Undang teman', `Nonton bareng ${party.item.title}`, linkTo(`party/${party.item.media_type}/${party.item.id}/${party.room}`));
  else if ('pgo' in d && party) { partySend('go', {}); countdown(); }
  else if ('pleave' in d) leaveParty();
});
$('player').addEventListener('close', () => { leaveParty(); shownItem = null; $('pInfo').innerHTML = ''; });

/* Link bagikan: #title/movie/771 dan #party/movie/771/kode */
async function openLink() {
  const m = location.hash.match(/^#(title|party)\/(movie|tv)\/(\d+)(?:\/([a-z0-9]{12}))?$/);
  if (!m) return;
  const [, kind, type, id, room] = m;
  history.replaceState({ tab: state.tab }, '', '#home');
  try {
    const item = normalize(await tmdb(`/${type}/${id}`), type);
    state.items.set(keyOf(item), item);
    if (kind === 'party' && room) { open(item, 1, 1, document.body); joinParty(item, room, false); }
    else info(item, document.body);
  } catch { toast('Judul dari link ini gagal dimuat.'); }
}
addEventListener('hashchange', openLink);
openLink();
