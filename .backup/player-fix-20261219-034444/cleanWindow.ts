import { MovieOrShow } from '../types';
import { STREAM_SERVERS } from './playerServers';
import { ADSTERRA_DIRECT_LINKS } from './adsterra';

export function openCleanPlayWindow(
  media: MovieOrShow,
  season: number = 1,
  episode: number = 1
): Window | null {
  const isTv = media.media_type === 'tv' || (!media.title && !!media.name);
  const title = (media.title || media.name || 'Title').replace(/"/g, '&quot;');
  const id = media.id;

  const serverUrlsJson = JSON.stringify(
    STREAM_SERVERS.map((s) => ({
      id: s.id,
      name: s.name,
      providerHost: s.providerHost,
      speed: s.speed,
      url: isTv ? s.getTv(id, season, episode) : s.getMovie(id),
    }))
  );

  const screenWidth = typeof window !== 'undefined' ? window.screen.width : 1280;
  const screenHeight = typeof window !== 'undefined' ? window.screen.height : 720;
  const width = Math.min(Math.floor(screenWidth * 0.94), 1400);
  const height = Math.min(Math.floor(screenHeight * 0.90), 840);
  const left = Math.floor((screenWidth - width) / 2);
  const top = Math.floor((screenHeight - height) / 2);

  const windowFeatures = `width=${width},height=${height},top=${top},left=${left},status=no,menubar=no,toolbar=no,location=no,resizable=yes,scrollbars=no`;

  const cleanPlayerHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} - Popup Player | GOOFLIX</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #080911;
      color: #fff;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      overflow: hidden;
      height: 100vh;
      display: flex;
      flex-direction: column;
      user-select: none;
    }
    .header-bar {
      background: #10121d;
      border-bottom: 1px solid rgba(255,255,255,0.08);
      padding: 8px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .media-title {
      font-size: 14px;
      font-weight: 900;
      color: #fff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .servers-bar {
      background: #131625;
      border-bottom: 1px solid rgba(255,255,255,0.1);
      padding: 6px 12px;
      display: flex;
      align-items: center;
      gap: 6px;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .servers-bar::-webkit-scrollbar { display: none; }
    .srv-btn {
      background: rgba(255,255,255,0.06);
      color: #d1d5db;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px;
      padding: 5px 10px;
      font-size: 11px;
      font-weight: 800;
      white-space: nowrap;
      cursor: pointer;
    }
    .srv-btn.active {
      background: linear-gradient(135deg, #f97316, #eab308);
      color: #000;
      border-color: #fde047;
    }
    .btn-next {
      background: linear-gradient(135deg, #dc2626, #ea580c);
      color: #fff;
      font-size: 11px;
      font-weight: 900;
      text-transform: uppercase;
      padding: 7px 14px;
      border-radius: 10px;
      border: 0;
      cursor: pointer;
    }
    .player-wrap {
      flex: 1;
      position: relative;
      background: #000;
      width: 100%;
      height: 100%;
    }
    iframe {
      width: 100%;
      height: 100%;
      border: 0;
      position: absolute;
      inset: 0;
      transition: filter 0.05s ease-out;
    }
    .bottom-bar {
      background: rgba(10,12,18,0.98);
      border-top: 1px solid rgba(255,255,255,0.08);
      padding: 8px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .btn {
      background: rgba(255,255,255,0.08);
      color: #fff;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
    }
    .slider-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 10px;
      color: #9ca3af;
      background: rgba(255,255,255,0.05);
      padding: 4px 8px;
      border-radius: 8px;
    }
    input[type=range] {
      width: 70px;
      height: 4px;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="header-bar">
    <div class="media-title">${title} ${isTv ? `[S${season}:E${episode}]` : ''}</div>
    <span style="font-size:11px; color:#fb923c; font-weight:800;" id="serverLabel"></span>
    <button class="btn-next" onclick="nextServerManual()">Next Provider</button>
  </div>

  <div class="servers-bar" id="serversBar"></div>

  <div class="player-wrap">
    <iframe
      id="videoIframe"
      src=""
      allowfullscreen
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      sandbox="allow-scripts allow-same-origin allow-forms allow-presentation allow-fullscreen"
    ></iframe>
  </div>

  <div class="bottom-bar">
    <div style="display:flex; align-items:center; gap:8px;">
      <div class="slider-wrap">
        <span>Brightness</span>
        <input type="range" id="brightRange" min="20" max="150" value="100" oninput="setBrightness(this.value)">
        <span id="brightVal">100%</span>
      </div>
      <div class="slider-wrap">
        <span>HUD</span>
        <input type="range" id="volRange" min="0" max="100" value="100" oninput="setHudVolume(this.value)">
        <span id="volVal">100%</span>
      </div>
    </div>

    <div style="display:flex; align-items:center; gap:8px;">
      <button class="btn" onclick="toggleFullscreen()">Fullscreen</button>
    </div>
  </div>

  <script>
    const servers = ${serverUrlsJson};
    const adLinks = ${JSON.stringify(ADSTERRA_DIRECT_LINKS)};
    let adIndex = 0;
    let currentIdx = 0;

    const iframe = document.getElementById('videoIframe');
    const serverLabel = document.getElementById('serverLabel');
    const serversBar = document.getElementById('serversBar');

    function triggerAdsterraAd() {
      try {
        if (!Array.isArray(adLinks) || adLinks.length === 0) return;
        const adUrl = adLinks[adIndex % adLinks.length];
        adIndex++;
        window.open(adUrl, '_blank', 'noopener,noreferrer');
      } catch (e) {}
    }

    function renderServerButtons() {
      serversBar.innerHTML = '';
      servers.forEach((srv, idx) => {
        const btn = document.createElement('button');
        btn.className = 'srv-btn' + (idx === currentIdx ? ' active' : '');
        btn.textContent = srv.name;
        btn.onclick = () => {
          triggerAdsterraAd();
          loadServer(idx);
        };
        serversBar.appendChild(btn);
      });
    }

    function loadServer(idx) {
      currentIdx = idx % servers.length;
      serverLabel.textContent = servers[currentIdx].name + ' (' + servers[currentIdx].providerHost + ')';
      iframe.src = servers[currentIdx].url;
      renderServerButtons();
    }

    function nextServerManual() {
      triggerAdsterraAd();
      currentIdx = (currentIdx + 1) % servers.length;
      loadServer(currentIdx);
    }

    function setBrightness(val) {
      document.getElementById('brightVal').textContent = val + '%';
      iframe.style.filter = 'brightness(' + val + '%)';
    }

    function setHudVolume(val) {
      document.getElementById('volVal').textContent = val + '%';
    }

    function toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    }

    renderServerButtons();
    loadServer(0);
  </script>
</body>
</html>`;

  const newWindow = window.open('about:blank', '_blank', windowFeatures);
  if (newWindow) {
    newWindow.document.open();
    newWindow.document.write(cleanPlayerHtml);
    newWindow.document.close();
    return newWindow;
  }
  return null;
}

export function openCleanPlayerWindow(
  media: MovieOrShow,
  season: number = 1,
  episode: number = 1
): Window | null {
  return openCleanPlayWindow(media, season, episode);
}

export function openCleanDownloadWindow(
  media: MovieOrShow
): Window | null {
  const isTv = media.media_type === 'tv' || (!media.title && !!media.name);
  const title = (media.title || media.name || 'Title').replace(/"/g, '&quot;');
  const id = media.id;

  const externalLinks = [
    {
      label: 'Primary Embed Source',
      url: isTv
        ? `https://multiembed.mov/?video_id=${id}&tmdb=1&s=1&e=1`
        : `https://multiembed.mov/?video_id=${id}&tmdb=1`,
    },
    {
      label: 'Secondary Embed Source',
      url: isTv
        ? `https://player.autoembed.cc/embed/tv/${id}/1/1`
        : `https://player.autoembed.cc/embed/movie/${id}`,
    },
    ...(ADSTERRA_DIRECT_LINKS[0]
      ? [{ label: 'Sponsor Link', url: ADSTERRA_DIRECT_LINKS[0] }]
      : []),
  ];

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>External Sources - ${title}</title>
  <style>
    body { background: #0b0d17; color: #fff; font-family: system-ui, sans-serif; padding: 24px; text-align: center; }
    .card { background: #141724; border: 1px solid #2a2e43; border-radius: 16px; padding: 24px; max-width: 600px; margin: 0 auto; }
    h1 { font-size: 18px; font-weight: 900; margin-bottom: 8px; color: #facc15; }
    p { font-size: 12px; color: #9ca3af; margin-bottom: 18px; }
    .btn { display: block; background: #1f2937; color: #fff; text-decoration: none; font-weight: 800; font-size: 13px; padding: 12px; border-radius: 10px; margin: 10px 0; border: 1px solid rgba(255,255,255,0.12); }
  </style>
</head>
<body>
  <div class="card">
    <h1>External Links: ${title}</h1>
    <p>Direct downloadable files are not hosted by this app; external source links open in a new tab.</p>
    ${externalLinks
      .map((l) => `<a href="${l.url}" target="_blank" rel="noopener noreferrer" class="btn">${l.label}</a>`)
      .join('')}
  </div>
</body>
</html>`;

  const newWindow = window.open('about:blank', '_blank', 'width=700,height=500');
  if (newWindow) {
    newWindow.document.open();
    newWindow.document.write(html);
    newWindow.document.close();
    return newWindow;
  }
  return null;
}
