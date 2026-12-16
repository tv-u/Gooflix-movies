import { MovieOrShow } from '../types';

export interface PlayerServerDef {
  id: string;
  name: string;
  providerHost: string;
  speed: string;
  isRecommended?: boolean;
  getMovie: (id: number) => string;
  getTv: (id: number, season: number, episode: number) => string;
}

// Distinct external embed providers only (no duplicate aliases or unverified audio/quality claims)
export const STREAM_SERVERS: PlayerServerDef[] = [
  {
    id: 'multiembed',
    name: 'MultiEmbed',
    providerHost: 'multiembed.mov',
    speed: 'Fast',
    isRecommended: true,
    getMovie: (id) => `https://multiembed.mov/?video_id=${id}&tmdb=1`,
    getTv: (id, s, e) => `https://multiembed.mov/?video_id=${id}&tmdb=1&s=${s}&e=${e}`,
  },
  {
    id: 'autoembed',
    name: 'AutoEmbed',
    providerHost: 'player.autoembed.cc',
    speed: 'Fast',
    isRecommended: true,
    getMovie: (id) => `https://player.autoembed.cc/embed/movie/${id}`,
    getTv: (id, s, e) => `https://player.autoembed.cc/embed/tv/${id}/${s}/${e}`,
  },
  {
    id: 'embedsu',
    name: 'Embed.su',
    providerHost: 'embed.su',
    speed: 'Standard',
    isRecommended: true,
    getMovie: (id) => `https://embed.su/embed/movie/${id}`,
    getTv: (id, s, e) => `https://embed.su/embed/tv/${id}/${s}/${e}`,
  },
  {
    id: 'vidsrcnet',
    name: 'VidSrc Net',
    providerHost: 'vidsrc.net',
    speed: 'Standard',
    getMovie: (id) => `https://vidsrc.net/embed/movie/${id}`,
    getTv: (id, s, e) => `https://vidsrc.net/embed/tv/${id}/${s}/${e}`,
  },
  {
    id: 'smashystream',
    name: 'SmashyStream',
    providerHost: 'player.smashystream.com',
    speed: 'Standard',
    getMovie: (id) => `https://player.smashystream.com/awesomee.php?tmdb=${id}`,
    getTv: (id, s, e) => `https://player.smashystream.com/awesomee.php?tmdb=${id}&season=${s}&episode=${e}`,
  },
  {
    id: '2embed',
    name: '2Embed',
    providerHost: 'www.2embed.cc',
    speed: 'Standard',
    getMovie: (id) => `https://www.2embed.cc/embed/${id}`,
    getTv: (id, s, e) => `https://www.2embed.cc/embedtv/${id}&s=${s}&e=${e}`,
  },
  {
    id: 'vidsrcxyz',
    name: 'VidSrc XYZ',
    providerHost: 'vidsrc.xyz',
    speed: 'Standard',
    getMovie: (id) => `https://vidsrc.xyz/embed/movie?tmdb=${id}`,
    getTv: (id, s, e) => `https://vidsrc.xyz/embed/tv?tmdb=${id}&season=${s}&episode=${e}`,
  },
  {
    id: 'moviesapi',
    name: 'MoviesAPI',
    providerHost: 'moviesapi.club',
    speed: 'Standard',
    getMovie: (id) => `https://moviesapi.club/movie/${id}`,
    getTv: (id, s, e) => `https://moviesapi.club/tv/${id}-${s}-${e}`,
  },
  {
    id: 'rivestream',
    name: 'RiveStream',
    providerHost: 'rivestream.live',
    speed: 'Standard',
    getMovie: (id) => `https://rivestream.live/embed?type=movie&id=${id}`,
    getTv: (id, s, e) => `https://rivestream.live/embed?type=tv&id=${id}&season=${s}&episode=${e}`,
  },
  {
    id: 'vidfast',
    name: 'VidFast',
    providerHost: 'vidfast.pro',
    speed: 'Standard',
    getMovie: (id) => `https://vidfast.pro/movie/${id}`,
    getTv: (id, s, e) => `https://vidfast.pro/tv/${id}/${s}/${e}`,
  },
  {
    id: 'vidsrcpm',
    name: 'VidSrc PM',
    providerHost: 'vidsrc.pm',
    speed: 'Standard',
    getMovie: (id) => `https://vidsrc.pm/embed/movie/${id}`,
    getTv: (id, s, e) => `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`,
  },
  {
    id: 'vidlink',
    name: 'VidLink',
    providerHost: 'vidlink.pro',
    speed: 'Standard',
    getMovie: (id) => `https://vidlink.pro/movie/${id}`,
    getTv: (id, s, e) => `https://vidlink.pro/tv/${id}/${s}/${e}`,
  },
];

// Backward-compatible export name for existing imports
export const SERVERS_20 = STREAM_SERVERS;

export interface EmbedReferenceLinks {
  primaryEmbed: string;
  secondaryEmbed: string;
  tertiaryEmbed: string;
}

export function getEmbedReferenceLinks(media: MovieOrShow): EmbedReferenceLinks {
  const isTv = media.media_type === 'tv' || (!media.title && !!media.name);
  const id = media.id;
  return {
    primaryEmbed: isTv
      ? `https://multiembed.mov/?video_id=${id}&tmdb=1&s=1&e=1`
      : `https://multiembed.mov/?video_id=${id}&tmdb=1`,
    secondaryEmbed: isTv
      ? `https://player.autoembed.cc/embed/tv/${id}/1/1`
      : `https://player.autoembed.cc/embed/movie/${id}`,
    tertiaryEmbed: isTv
      ? `https://embed.su/embed/tv/${id}/1/1`
      : `https://embed.su/embed/movie/${id}`,
  };
}

export interface StandaloneDownloadLinks {
  link4k: string;
  link1080p: string;
  link720p: string;
  link480p: string;
}

export function getDownloadLinks(media: MovieOrShow): StandaloneDownloadLinks {
  const isTv = media.media_type === 'tv' || (!media.title && !!media.name);
  const id = media.id;
  const primary = isTv
    ? `https://multiembed.mov/?video_id=${id}&tmdb=1&s=1&e=1`
    : `https://multiembed.mov/?video_id=${id}&tmdb=1`;
  const secondary = isTv
    ? `https://player.autoembed.cc/embed/tv/${id}/1/1`
    : `https://player.autoembed.cc/embed/movie/${id}`;
  const tertiary = isTv
    ? `https://embed.su/embed/tv/${id}/1/1`
    : `https://embed.su/embed/movie/${id}`;

  return {
    link4k: primary,
    link1080p: secondary,
    link720p: tertiary,
    link480p: primary,
  };
}
