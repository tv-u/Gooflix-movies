import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://gooflix-movies.pages.dev';
const IMG = 'https://image.tmdb.org/t/p/w500';

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  throw new Error('Vite build missing');
}

const catalogFile = path.join(ROOT, 'data', 'tmdb-catalog.json');
if (!fs.existsSync(catalogFile)) {
  throw new Error('Catalog missing; run catalog sync');
}

const catalog = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const esc = (s) =>
  String(s ?? '').replace(/[<>&'"]/g, (c) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;',
  }[c]));
const slug = (s) =>
  String(s || 'title')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'title';

const today = new Date().toISOString().slice(0, 10);
const records = { movie: [], tv: [] };

for (const item of Object.values(catalog)) {
  const type = item.media_type;
  if (!['movie', 'tv'].includes(type) || !item.id) continue;
  const title = item.title || item.name || item.original_title || item.original_name;
  if (!title) continue;

  const folder = path.join(DIST, type, `${slug(title)}-${item.id}`);
  const url = `${SITE}/${type}/${slug(title)}-${item.id}/`;
  const poster = item.poster_path ? IMG + item.poster_path : '';
  fs.mkdirSync(folder, { recursive: true });

  const description = String(item.overview || `${title} details and information.`).slice(0, 300);
  const schema = {
    '@context': 'https://schema.org',
    '@type': type === 'tv' ? 'TVSeries' : 'Movie',
    name: title,
    description,
    url,
    ...(poster ? { image: poster } : {}),
  };

  const html = template.replace(
    '</head>',
    `
<base href="/">
<title>${esc(title)} | GOOFLIX</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)} | GOOFLIX">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
${poster ? `<meta property="og:image" content="${esc(poster)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>`
  );

  fs.writeFileSync(path.join(folder, 'index.html'), html);
  records[type].push({ url, title, poster });
}

const staticUrls = [{ url: `${SITE}/`, title: 'GOOFLIX', priority: '1.0' }];
const groups = [
  ['sitemap-pages.xml', staticUrls],
  ...['movie', 'tv'].flatMap((type) => {
    const chunks = [];
    for (let i = 0; i < records[type].length; i += 45000) {
      chunks.push([`sitemap-${type}-${Math.floor(i / 45000) + 1}.xml`, records[type].slice(i, i + 45000)]);
    }
    return chunks;
  }),
];

const xml = (s) =>
  String(s ?? '').replace(/[<>&'"]/g, (c) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;',
  }[c]));

const index = [];
if (fs.existsSync(path.join(ROOT, 'public', 'sitemap-legacy.xml'))) {
  fs.copyFileSync(path.join(ROOT, 'public', 'sitemap-legacy.xml'), path.join(DIST, 'sitemap-legacy.xml'));
}

for (const [name, items] of groups) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${items
  .map(
    (x) =>
      `<url><loc>${xml(x.url)}</loc><lastmod>${today}</lastmod>${
        x.priority ? `<priority>${x.priority}</priority>` : '<changefreq>weekly</changefreq><priority>0.7</priority>'
      }${
        x.poster
          ? `<image:image><image:loc>${xml(x.poster)}</image:loc><image:title>${xml(x.title)}</image:title></image:image>`
          : ''
      }</url>`
  )
  .join('\n')}
</urlset>`;
  fs.writeFileSync(path.join(DIST, name), body);
  index.push(name);
}

if (fs.existsSync(path.join(DIST, 'sitemap-legacy.xml'))) {
  index.unshift('sitemap-legacy.xml');
}

const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index.map((n) => `<sitemap><loc>${SITE}/${n}</loc><lastmod>${today}</lastmod></sitemap>`).join('\n')}
</sitemapindex>`;

for (const f of [
  path.join(DIST, 'sitemap.xml'),
  path.join(ROOT, 'sitemap.xml'),
  path.join(ROOT, 'public', 'sitemap.xml'),
]) {
  fs.writeFileSync(f, sitemapIndex);
}

const robots = `User-agent: *
Allow: /
Sitemap: ${SITE}/sitemap.xml
`;

for (const f of [
  path.join(DIST, 'robots.txt'),
  path.join(ROOT, 'robots.txt'),
  path.join(ROOT, 'public', 'robots.txt'),
]) {
  fs.writeFileSync(f, robots);
}

console.log('Movies:', records.movie.length, 'TV:', records.tv.length, 'Sitemaps:', index.length);
