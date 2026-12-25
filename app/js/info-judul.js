/* ---------- Info judul ---------- */
const view = { item: null, s: 1 };
const infoEpisodes = () => {
  const h = resume(view.item);
  return fillEpisodes($('iEps'), view.item, view.s, h && h.season === view.s ? h.episode : 0);
};
async function info(item, from) {
  const d = $('info'), tv = item.media_type === 'tv', h = resume(item);
  view.item = item; view.s = h?.season || 1;
  state.items.set(`${item.media_type}-${item.id}`, item);
  const key = `${item.media_type}-${Number(item.id)}`;
  d.innerHTML = `<div class="cover">${item.backdrop_path ? `<img src="${esc(item.backdrop_path)}" alt="" width="1280" height="720">` : ''}
    <div><h2 id="iTitle">${esc(item.title)}</h2><div class="actions">
      <button class="btn white" data-play="${key}"><svg class="fill" aria-hidden="true"><use href="#play"/></svg>${h ? (tv ? `Lanjutkan S${Number(h.season)} E${Number(h.episode)}` : 'Lanjutkan') : 'Putar'}</button>
    </div></div></div>
    <button class="icon close" data-close aria-label="Tutup info"><svg aria-hidden="true"><use href="#i-x"/></svg></button>
    <div class="body">${window.actionBar?.(item) || ''}<p class="meta">${[tv ? 'Series' : 'Film', item.year, item.vote_average && `★ ${item.vote_average}`].filter(Boolean).map(esc).join(' · ')}</p>
      <div class="cols"><p>${esc(item.overview)}</p><div id="iFacts" aria-live="polite"><p><span>Memuat detail…</span></p></div></div>
      <div id="iCast" class="strip"></div>
      ${tv ? '<div class="ephead"><h3>Episode</h3><div class="menuwrap dd"><select id="iSeason" aria-label="Season"></select></div></div><div id="iEps" class="episodes"></div>' : ''}
      <div id="iMore"></div></div>`;
  if (!d.open) { zoomFrom(d, from); d.showModal(); }
  d.scrollTop = 0;
  window.loadStats?.(item);
  let data;
  try { data = await tmdb(`/${item.media_type}/${item.id}?append_to_response=credits,recommendations`); }
  catch { if (view.item === item) { $('iFacts').innerHTML = '<p><span>Detail gagal dimuat. Tutup lalu buka lagi.</span></p>'; if (tv) $('iEps').innerHTML = ''; } return; }
  if (view.item !== item) return;
  const names = list => (list || []).map(x => esc(x.name)).join(', ');
  const fact = (label, value) => value ? `<p><span>${label}:</span> ${value}</p>` : '';
  window.showCast?.($('iCast'), data.credits?.cast);
  $('iFacts').innerHTML = fact('Genre', names(data.genres))
    + fact(tv ? 'Jumlah season' : 'Durasi', tv ? Number(data.number_of_seasons) || '' : data.runtime ? `${Math.floor(data.runtime / 60)} j ${data.runtime % 60} mnt` : '');
  const more = (data.recommendations?.results || []).slice(0, 12).map(r => normalize(r, item.media_type));
  $('iMore').innerHTML = more.length ? `<h3>Judul Serupa</h3><div class="similar">${more.map(i => card(i)).join('')}</div>` : '';
  if (tv) {
    await seasons(item, view.s, $('iSeason'), $('iEps'), data);
    if (view.item !== item) return;
    $('iSeason').onchange = () => { view.s = Number($('iSeason').value); infoEpisodes(); };
    infoEpisodes();
  }
}
