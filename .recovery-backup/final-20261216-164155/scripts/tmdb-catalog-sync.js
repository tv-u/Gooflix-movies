import fs from 'node:fs';

const source = fs.readFileSync('src/services/tmdb.ts', 'utf8');
const block = source.match(/const TMDB_API_KEYS\s*=\s*\[([\s\S]*?)\];/);
const keys = block ? [...block[1].matchAll(/['"]([a-f0-9]{32})['"]/gi)].map(x => x[1]) : [];
if (process.env.TMDB_API_KEY) keys.unshift(process.env.TMDB_API_KEY);
const unique = [...new Set(keys)];
if (!unique.length) throw new Error('TMDB API key unavailable');

const file = 'data/tmdb-catalog.json';
const catalog = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const seen = new Map();

for (const item of Object.values(catalog)) {
  if (item?.id && ['movie','tv'].includes(item.media_type))
    seen.set(`${item.media_type}:${item.id}`, item);
}

let keyIndex = 0;
async function get(endpoint, page) {
  let error;
  for (let i=0; i<unique.length; i++) {
    const key = unique[keyIndex++ % unique.length];
    const url = new URL('https://api.themoviedb.org/3' + endpoint);
    url.searchParams.set('api_key', key);
    url.searchParams.set('page', String(page));
    url.searchParams.set('language', 'en-US');
    try {
      const r = await fetch(url, {headers:{Accept:'application/json'}});
      if (r.status === 429) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        error = new Error('TMDB rate limit');
        continue;
      }
      if (!r.ok) throw new Error(`TMDB ${r.status}: ${endpoint}`);
      return await r.json();
    } catch(e) { error=e; }
  }
  throw error || new Error('TMDB request failed');
}

const initial = !fs.existsSync(file);
const maxPages = initial ? 500 : 10;
const endpoints = [
  ['/discover/movie?sort_by=popularity.desc','movie'],
  ['/discover/tv?sort_by=popularity.desc','tv'],
  ['/trending/movie/week','movie'],
  ['/trending/tv/week','tv'],
  ['/movie/top_rated','movie'],
  ['/tv/top_rated','tv']
];

for (const [endpoint, type] of endpoints) {
  const count = endpoint.startsWith('/discover/') ? maxPages : Math.min(maxPages, 10);
  for (let page=1; page<=count; page++) {
    const data = await get(endpoint, page);
    for (const raw of data.results || []) {
      if (!raw.id) continue;
      const item = {...raw, media_type:type};
      const id = `${type}:${item.id}`;
      const old = seen.get(id);
      if (!old || (!old.poster_path && item.poster_path) ||
          (item.overview && !old.overview)) seen.set(id, {...old,...item});
    }
    if (page % 25 === 0) console.log(type, endpoint, page, '/', count);
    await new Promise(resolve => setTimeout(resolve, 120));
  }
}

const result = Object.fromEntries([...seen.entries()]);
fs.writeFileSync(file, JSON.stringify(result));
console.log('Persistent TMDB catalog:', Object.keys(result).length);
