import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://gooflix-movies.pages.dev';
const TMDB = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/w500';

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  throw new Error('Vite dist/index.html missing. Run the Vite build first.');
}

const tmdbSource = fs.readFileSync(path.join(ROOT, 'src/services/tmdb.ts'), 'utf8');
const keyBlock = tmdbSource.match(/const TMDB_API_KEYS\s*=\s*\[([\s\S]*?)\];/);
const keys = keyBlock ? [...keyBlock[1].matchAll(/['"]([a-f0-9]{32})['"]/gi)].map(x => x[1]) : [];
if (process.env.TMDB_API_KEY) keys.unshift(process.env.TMDB_API_KEY);
const uniqueKeys = [...new Set(keys)];

if (!uniqueKeys.length) throw new Error('No TMDB API key found.');

const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const today = new Date().toISOString().slice(0, 10);
const records = new Map();
let keyIndex = 0;

const xml = value => String(value ?? '').replace(/[<>&'"]/g, c => ({
  '<':'&lt;', '>':'&gt;', '&':'&amp;', "'":'&apos;', '"':'&quot;'
}[c]));

const html = value => String(value ?? '').replace(/[<>&"]/g, c => ({
  '<':'&lt;', '>':'&gt;', '&':'&amp;', '"':'&quot;'
}[c]));

function slugify(value) {
  return String(value || 'title').normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'title';
}

async function request(endpoint, page) {
  let lastError;
  for (let attempt = 0; attempt < uniqueKeys.length; attempt++) {
    const key = uniqueKeys[keyIndex % uniqueKeys.length];
    keyIndex++;
    const url = new URL(TMDB + endpoint);
    url.searchParams.set('api_key', key);
    url.searchParams.set('page', String(page));
    url.searchParams.set('language', 'en-US');

    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) {
        lastError = new Error('TMDB HTTP ' + response.status);
        continue;
      }
      return await response.json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('TMDB request failed');
}

const jobs = [];
for (let page = 1; page <= 10; page++) {
  jobs.push({ endpoint: '/trending/all/week', page });
  jobs.push({ endpoint: '/movie/popular', page });
  jobs.push({ endpoint: '/tv/popular', page });
  jobs.push({ endpoint: '/movie/top_rated', page });
  jobs.push({ endpoint: '/tv/top_rated', page });
}

let cursor = 0;
const workers = Array.from({ length: 4 }, async () => {
  while (cursor < jobs.length) {
    const job = jobs[cursor++];
    try {
      const data = await request(job.endpoint, job.page);
      for (const item of data.results || []) {
        const type = item.media_type ||
          (job.endpoint.includes('/tv/') ? 'tv' : 'movie');
        if (!['movie', 'tv'].includes(type) || !item.id) continue;
        const key = type + ':' + item.id;
        const previous = records.get(key);
        if (!previous || (!previous.poster_path && item.poster_path)) {
          records.set(key, { ...item, media_type: type });
        }
      }
      console.log('TMDB:', job.endpoint, 'page', job.page);
    } catch (error) {
      console.warn('Skipped failed catalog page:', job.endpoint, job.page, error.message);
    }
  }
});

await Promise.all(workers);

if (!records.size) {
  throw new Error('TMDB returned no usable titles. Existing deployment was not pushed.');
}

const urls = [];
const pageDir = type => path.join(DIST, type);

for (const type of ['movie', 'tv']) {
  fs.mkdirSync(pageDir(type), { recursive: true });
}

for (const item of records.values()) {
  const type = item.media_type;
  const title = item.title || item.name || 'Untitled';
  const date = item.release_date || item.first_air_date || '';
  const slug = `${slugify(title)}-${item.id}`;
  const route = `/${type}/${slug}/`;
  const canonical = SITE + route;
  const description = String(item.overview || `${title} details and information.`).slice(0, 300);
  const poster = item.poster_path ? IMG + item.poster_path : '';
  const folder = path.join(DIST, type, slug);
  fs.mkdirSync(folder, { recursive: true });

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': type === 'movie' ? 'Movie' : 'TVSeries',
    name: title,
    description,
    url: canonical,
    datePublished: date || undefined,
    image: poster || undefined,
    aggregateRating: item.vote_average > 0 ? {
      '@type': 'AggregateRating',
      ratingValue: item.vote_average,
      bestRating: 10,
      ratingCount: item.vote_count || undefined
    } : undefined
  };

  let pageHtml = template;
  pageHtml = pageHtml.replace('</head>',
    `<base href="/">
<title>${html(title)} | GOOFLIX</title>
<meta name="description" content="${html(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:title" content="${html(title)} | GOOFLIX">
<meta property="og:description" content="${html(description)}">
<meta property="og:url" content="${canonical}">
${poster ? `<meta property="og:image" content="${html(poster)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>`);

  fs.writeFileSync(path.join(folder, 'index.html'), pageHtml);
  urls.push({
    loc: canonical,
    title,
    poster,
    priority: type === 'movie' ? '0.8' : '0.7'
  });
}

const staticUrls = [
  { loc: SITE + '/', priority: '1.0', changefreq: 'daily' }
];

const sitemapItems = [...staticUrls, ...urls];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
 xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${sitemapItems.map(item => `  <url>
    <loc>${xml(item.loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${item.changefreq || 'weekly'}</changefreq>
    <priority>${item.priority}</priority>
    ${item.poster ? `<image:image>
      <image:loc>${xml(item.poster)}</image:loc>
      <image:title>${xml(item.title)}</image:title>
    </image:image>` : ''}
  </url>`).join('\n')}
</urlset>`;

for (const target of [
  path.join(DIST, 'sitemap.xml'),
  path.join(ROOT, 'sitemap.xml'),
  path.join(ROOT, 'public/sitemap.xml')
]) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, sitemap);
}

const robots = `User-agent: *
Allow: /
Sitemap: ${SITE}/sitemap.xml
`;
for (const target of [
  path.join(DIST, 'robots.txt'),
  path.join(ROOT, 'robots.txt'),
  path.join(ROOT, 'public/robots.txt')
]) {
  fs.writeFileSync(target, robots);
}

console.log('SEO pages generated:', urls.length);
console.log('Sitemap URLs:', sitemapItems.length);
console.log('Movie pages:', urls.filter(x => x.loc.includes('/movie/')).length);
console.log('TV pages:', urls.filter(x => x.loc.includes('/tv/')).length);
