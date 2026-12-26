/* Publishable key aman ada di browser; data dilindungi RLS. Jangan pernah taruh secret / service_role key di sini. */
const SUPABASE_URL = 'https://wucawmuioclbodverpbf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_j4XTRN34ukBTf-I_0Y_JvQ_ybYOHY9h';
// URL Web App dari kirim-keluhan.gs (berakhiran /exec). Kosong = laporan hanya tersimpan di Supabase.
const MAIL_URL = 'https://script.google.com/macros/s/AKfycbyUuU3PePVb8rVG35o0gCBlOIcWL74gagleQ9F2JC10pBdyZcAhz_fIpdpEFv1xltfVmg/exec';

const TMDB_KEY = '8265bd1679663a7ea12ac168da84d2e8';
const DEFAULT_TMDB_TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI1OGZhOTZiNTc4ZjEzOGU1ZjU5MjZiYWYyYThkYzNjOSIsIm5iZiI6MTc5NzYyMDk2OS4wMjksInN1YiI6IjZiMjU4NGU5NTQwZTVkNzJiOTA4Njk3NyIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.yoxA3p9Qmg2iDVLkUXAidMNUiQEW6vxUmublIguaIpQ';
const IMG_BASE = 'https://image.tmdb.org/t/p/w500';
const BACKDROP_BASE = 'https://image.tmdb.org/t/p/original';
const PUBLIC_WEB_URL = 'https://reystream.vercel.app/';
const STREAM_SERVERS = [
  { id: 'vidfast', name: 'Vidfast', tag: 'Fast', build: (it, s, e, sub) => it.media_type === 'tv' ? `https://vidfast.pro/tv/${it.id}/${s}/${e}?sub=${sub}` : `https://vidfast.pro/movie/${it.id}?sub=${sub}` },
  { id: 'vidsrc', name: 'VidSrc', tag: '', build: (it, s, e) => it.media_type === 'tv' ? `https://vidsrc.mov/embed/tv/${encodeURIComponent(it.id)}/${s}/${e}` : `https://vidsrc.mov/embed/movie/${encodeURIComponent(it.id)}` },
  { id: 'aether', name: 'Aether', tag: 'Multi Lang', build: (it, s, e, sub, audio) => it.media_type === 'tv' ? `https://player.videasy.net/tv/${it.id}/${s}/${e}?ds_lang=${sub}&audio=${audio}` : `https://player.videasy.net/movie/${it.id}?ds_lang=${sub}&audio=${audio}` },
  {
    id: 'vidrift',
    name: 'Vidrift',
    tag: 'Multi Lang, Anime ✓',
    build: (it, s, e) => {
      const q = `?title=${encodeURIComponent(it.title || '')}`;
      return it.media_type === 'tv'
        ? `https://embed.vidrift.net/embed/tv/${it.id}/${s}/${e}${q}`
        : `https://embed.vidrift.net/embed/movie/${it.id}${q}`;
    }
  },
  { id: 'vidnest', name: 'Vidnest', tag: 'Anime ✓', build: (it, s, e) => it.media_type === 'tv' ? `https://vidnest.fun/tv/${encodeURIComponent(it.id)}/${s}/${e}` : `https://vidnest.fun/movie/${encodeURIComponent(it.id)}` },
  { id: 'vidlove', name: 'Vidlove', tag: '', build: (it, s, e) => it.media_type === 'tv' ? `https://player.vidlove.cc/embed/tv/${encodeURIComponent(it.id)}/${s}/${e}` : `https://player.vidlove.cc/embed/movie/${encodeURIComponent(it.id)}` },
  { id: 'devideosrc', name: 'DeVideoSrc', tag: 'DE', build: (it, s, e) => it.media_type === 'tv' ? `https://player.autoembed.cc/embed/tv/${encodeURIComponent(it.id)}/${s}/${e}` : `https://player.autoembed.cc/embed/movie/${encodeURIComponent(it.id)}` },
  { id: 'frembed', name: 'Frembed', tag: 'FR', build: (it, s, e) => it.media_type === 'tv' ? `https://frembed.live/api/film.php?id=${it.id}&sa=${s}&epi=${e}` : `https://frembed.live/api/film.php?id=${it.id}` },
  { id: 'hianime', name: 'HiAnime', tag: 'ANIME', build: (it, s, e) => it.media_type === 'tv' ? `https://embed.su/embed/tv/${it.id}/${s}/${e}` : `https://embed.su/embed/movie/${it.id}` },
  {
    id: 'custom', name: 'Custom Server', tag: 'URL',
    build: (it, s, e, sub, audio) => {
      const tpl = (state.custom || '').trim();
      if (!tpl) return '';
      return tpl
        .replaceAll('{type}', it.media_type)
        .replaceAll('{id}', String(it.id))
        .replaceAll('{s}', String(s))
        .replaceAll('{e}', String(e))
        .replaceAll('{sub}', encodeURIComponent(sub))
        .replaceAll('{audio}', encodeURIComponent(audio));
    }
  },
  { id: 'trailer', name: 'Trailer Resmi', tag: 'YT', isTrailer: true }
];

const $ = id => document.getElementById(id);
const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
const readList = k => { try { const v = JSON.parse(read(k, '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const same = (a, b) => a.id === b.id && a.media_type === b.media_type;
const ic = k => `<svg aria-hidden="true"><use href="#i-${k}"/></svg>`;
