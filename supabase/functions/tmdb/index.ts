// Cinegzer image API: proxies TMDB so the key stays secret. No images are stored anywhere:
// the app loads stills straight from TMDB's image CDN.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const IMG = 'https://image.tmdb.org/t/p/';

function json(body: unknown, status = 200, cache = 0) {
  const h: Record<string, string> = { ...CORS, 'Content-Type': 'application/json' };
  if (cache) h['Cache-Control'] = `public, max-age=${cache}`;
  return new Response(JSON.stringify(body), { status, headers: h });
}

async function tmdb(path: string, params: Record<string, string | number> = {}) {
  const key = Deno.env.get('TMDB_TOKEN') ?? '';
  if (!key) throw new Error('TMDB_TOKEN secret is not set');
  const url = new URL('https://api.themoviedb.org/3' + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { accept: 'application/json' };
  if (key.length > 40) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set('api_key', key);
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`TMDB ${r.status}`);
  return r.json();
}

// French (or any other) title -> TMDB id through Wikidata, since TMDB search only matches original/English titles
let wdErr = '';
const STOP = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'et', 'the', 'a', 'an', 'of', 'and', 'à', 'au', 'aux', 'en']);
async function wikidataIds(q: string): Promise<number[]> {
  try {
    const H = { 'User-Agent': 'Cinegzer/1.0 (film guessing game)' };
    const W = 'https://www.wikidata.org/w/api.php?format=json&';
    // 1) exact/prefix match on French titles  2) fuzzy full-text match on films that have a TMDB id
    const words = q.toLowerCase().split(/[\s'’:,.!?-]+/).filter((w) => w.length > 1 && !STOP.has(w));
    const fuzzy = words.length ? words.map((w) => w + '~').join(' ') + ' haswbstatement:P4947' : '';
    const [a, b] = await Promise.all([
      fetch(`${W}action=wbsearchentities&type=item&limit=7&language=fr&uselang=fr&search=${encodeURIComponent(q)}`, { headers: H }).then((r) => r.json()).catch(() => ({})),
      fuzzy ? fetch(`${W}action=query&list=search&srlimit=6&srnamespace=0&srsearch=${encodeURIComponent(fuzzy)}`, { headers: H }).then((r) => r.json()).catch(() => ({})) : Promise.resolve({}),
    ]);
    const ids = [...new Set([...(a.search ?? []).map((x: any) => x.id), ...(b.query?.search ?? []).map((x: any) => x.title)])].slice(0, 10);
    wdErr = 'ids:' + ids.join(',');
    if (!ids.length) return [];
    const e = await fetch(`${W}action=wbgetentities&props=claims&ids=${ids.join('|')}`, { headers: H }).then((r) => r.json());
    return ids.map((id: any) => e.entities?.[id]?.claims?.P4947?.[0]?.mainsnak?.datavalue?.value).filter(Boolean).map((v: string) => parseInt(v)).filter((n: number) => n > 0);
  } catch (e) { wdErr = String(e); return []; }
}

// title matching: accents, punctuation and leading articles don't count
const norm = (t?: string) => (t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ')
  .split(/\s+/).filter(Boolean).filter((w, i) => !(i === 0 && ['le', 'la', 'les', 'l', 'the', 'a', 'an', 'un', 'une'].includes(w))).join(' ');
function matchScore(q: string, titles: (string | undefined)[]) {
  const nq = norm(q); if (!nq) return 0;
  const qw = nq.split(' ');
  let best = 0;
  for (const t of titles) {
    const nt = norm(t); if (!nt) continue;
    if (nt === nq) best = Math.max(best, 5000);
    else if (nt.startsWith(nq + ' ') || nt.startsWith(nq)) best = Math.max(best, 3000 - Math.min(1500, (nt.length - nq.length) * 40));
    else if (qw.every((w) => nt.split(' ').some((x) => x.startsWith(w)))) best = Math.max(best, 800);
  }
  return best;
}

const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const year = (d?: string) => (d ? parseInt(d.slice(0, 4)) : null);

const PRESETS: Record<string, { params: Record<string, string | number>; pages: [number, number] }> = {
  easy: { params: { sort_by: 'vote_count.desc', 'vote_count.gte': 8000 }, pages: [1, 15] },
  normal: { params: { sort_by: 'vote_count.desc', 'vote_count.gte': 2500 }, pages: [1, 40] },
  hard: { params: { sort_by: 'vote_count.desc', 'vote_count.gte': 400, 'vote_count.lte': 3000 }, pages: [1, 80] },
  // ranked: harder as you climb (Bronze, Silver, Gold, Master, Cinephile)
  rank0: { params: { sort_by: 'vote_count.desc', 'vote_count.gte': 12000 }, pages: [1, 8] },
  rank1: { params: { sort_by: 'vote_count.desc', 'vote_count.gte': 6000 }, pages: [1, 20] },
  rank2: { params: { sort_by: 'vote_count.desc', 'vote_count.gte': 2500 }, pages: [1, 40] },
  rank3: { params: { sort_by: 'vote_count.desc', 'vote_count.gte': 900, 'vote_count.lte': 5000 }, pages: [1, 60] },
  rank4: { params: { sort_by: 'vote_count.desc', 'vote_count.gte': 300, 'vote_count.lte': 2500 }, pages: [1, 100] },
};
// at the top tiers, pick less obvious frames (further down TMDB's list of stills)
const DEEP: Record<string, number> = { hard: 3, rank3: 3, rank4: 5 };

// One call: details + clean frames + related films (for partial points)
function people(d: any) {
  return {
    directors: (d.credits?.crew ?? d.crew ?? []).filter((c: any) => c.job === 'Director').map((c: any) => c.id),
    cast: (d.credits?.cast ?? d.cast ?? []).slice(0, 6).map((c: any) => c.id),
  };
}
async function buildRound(f: any, deep = 0) {
  const d = await tmdb(`/movie/${f.id}`, { append_to_response: 'images,recommendations,similar,credits', include_image_language: 'null' });
  let list = (d.images?.backdrops ?? []).filter((b: any) => !b.iso_639_1 && b.width >= 1280);
  if (list.length < 2) return null;
  list = list.slice(Math.min(1 + deep, list.length - 1), 14 + deep);
  const still = list[rnd(0, list.length - 1)];
  let collection: number[] = [];
  if (d.belongs_to_collection?.id) {
    const c = await tmdb(`/collection/${d.belongs_to_collection.id}`).catch(() => null);
    collection = (c?.parts ?? []).map((p: any) => p.id).filter((id: number) => id !== f.id);
  }
  const related = [...(d.recommendations?.results ?? []), ...(d.similar?.results ?? [])].map((x: any) => x.id).slice(0, 40);
  return {
    id: f.id, title: d.title, year: year(d.release_date),
    image: IMG + 'w1280' + still.file_path,
    thumb: IMG + 'w300' + still.file_path,
    ratio: still.aspect_ratio,
    genres: (d.genres ?? []).map((g: any) => g.id),
    collection, related, ...people(d),
    popularity: Math.round(d.popularity ?? 0),
  };
}

async function rounds(difficulty: string, n: number) {
  const p = PRESETS[difficulty] ?? PRESETS.normal;
  const out: any[] = [];
  const seen = new Set<number>();
  let tries = 0;
  while (out.length < n && tries < n * 3) {
    tries++;
    const page = rnd(p.pages[0], p.pages[1]);
    const res = await tmdb('/discover/movie', { ...p.params, page, include_adult: 'false', include_video: 'false', 'with_runtime.gte': 60 });
    const films = (res.results ?? []).filter((f: any) => !seen.has(f.id) && f.release_date).sort(() => Math.random() - 0.5);
    for (const f of films.slice(0, 3)) {
      seen.add(f.id);
      const r = await buildRound(f, DEEP[difficulty] ?? 0).catch(() => null);
      if (r) { out.push(r); break; }
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const u = new URL(req.url);
  const a = u.searchParams.get('a');
  try {
    if (a === 'search') {
      // search English and French titles at once ("Le Monde de Ralph" finds Wreck-It Ralph)
      const q = (u.searchParams.get('q') ?? '').trim().slice(0, 80);
      if (q.length < 2) return json({ results: [] });
      const [en, fr, wd] = await Promise.all([
        tmdb('/search/movie', { query: q, include_adult: 'false', language: 'en-US' }),
        tmdb('/search/movie', { query: q, include_adult: 'false', language: 'fr-FR' }),
        q.length >= 4 ? wikidataIds(q) : Promise.resolve([] as number[]),
      ]);
      const byId = new Map<number, any>();
      for (const f of en.results ?? []) byId.set(f.id, { ...f, en_title: f.title });
      for (const f of fr.results ?? []) {
        const cur = byId.get(f.id);
        if (cur) cur.fr_title = f.title;
        else byId.set(f.id, { ...f, en_title: f.original_language === 'en' ? f.original_title : f.title, fr_title: f.title });
      }
      // films found through their French title on Wikidata
      const extra = wd.filter((id) => !byId.has(id)).slice(0, 5);
      const [enX, frX] = await Promise.all([
        Promise.all(extra.map((id) => tmdb(`/movie/${id}`, { language: 'en-US' }).catch(() => null))),
        Promise.all(extra.map((id) => tmdb(`/movie/${id}`, { language: 'fr-FR' }).catch(() => null))),
      ]);
      enX.forEach((f: any, i: number) => {
        if (!f) return;
        byId.set(f.id, { ...f, genre_ids: (f.genres ?? []).map((g: any) => g.id), en_title: f.title, fr_title: frX[i]?.title });
      });
      for (const f of byId.values()) f.rank = matchScore(q, [f.en_title, f.fr_title, f.original_title]) + Math.min(2000, (f.vote_count ?? 0) * 0.08) + (f.popularity ?? 0);
      const all = [...byId.values()];
      const results = all
        .filter((f: any) => f.release_date)
        .filter((f: any) => (f.vote_count ?? 0) >= 25 || all.filter((x: any) => (x.vote_count ?? 0) >= 25).length < 3)
        .sort((x: any, y: any) => y.rank - x.rank)
        .slice(0, 8)
        .map((f: any) => ({
          id: f.id, title: f.en_title, alt: f.fr_title && f.fr_title !== f.en_title ? f.fr_title : null,
          year: year(f.release_date), genres: f.genre_ids ?? [], poster: f.poster_path ? IMG + 'w92' + f.poster_path : null,
        }));
      if (u.searchParams.get('debug')) return json({ results, wd, wdErr });
      return json({ results }, 200, 3600);
    }
    if (a === 'credits') {
      const id = parseInt(u.searchParams.get('id') ?? '0');
      if (!id) return json({ directors: [], cast: [] });
      const c = await tmdb(`/movie/${id}/credits`);
      return json(people(c), 200, 86400);
    }
    if (a === 'banner') {
      // a handful of trending film stills for the home screen (no titles shown)
      const res = await tmdb('/trending/movie/week');
      const images = (res.results ?? []).filter((f: any) => f.backdrop_path).slice(0, 16).map((f: any) => IMG + 'w780' + f.backdrop_path);
      return json({ images }, 200, 21600);
    }
    if (a === 'rounds') {
      const d = u.searchParams.get('d') ?? 'normal';
      const n = Math.min(10, Math.max(1, parseInt(u.searchParams.get('n') ?? '5')));
      const out = await rounds(d, n);
      return json({ rounds: out });
    }
    return json({ ok: true, hint: 'use ?a=rounds&d=normal|hard|easy or ?a=search&q=' });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
