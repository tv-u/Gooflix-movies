import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MovieOrShow } from '../types';
import { STREAM_SERVERS } from '../services/playerServers';
import { openCleanPlayerWindow } from '../services/cleanWindow';
import { triggerAdsterraSmartAd, getAdsterraUrlByIndex } from '../services/adsterra';
import {
  X,
  Maximize2,
  Minimize2,
  Zap,
  ExternalLink,
  Sun,
  Volume2,
  Sparkles,
  Server,
} from 'lucide-react';

interface PlayerModalProps {
  item: MovieOrShow | null;
  onClose: () => void;
  onOpenDownload: (item: MovieOrShow) => void;
}

export const PlayerModal: React.FC<PlayerModalProps> = ({
  item,
  onClose,
}) => {
  if (!item) return null;

  const [currentServerIndex, setCurrentServerIndex] = useState<number>(0);
  const [currentSeason, setCurrentSeason] = useState<number>(1);
  const [currentEpisode, setCurrentEpisode] = useState<number>(1);

  // Page-level visual brightness filter (does not reload iframe)
  const [brightness, setBrightness] = useState<number>(100);
  // Local HUD indicator value (does not alter cross-origin iframe audio)
  const [hudVolumeLevel, setHudVolumeLevel] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [hudType, setHudType] = useState<'brightness' | 'volume' | null>(null);
  const [hudValue, setHudValue] = useState<string | number>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const playerContainerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const hudTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const gestureSideRef = useRef<'left' | 'right' | null>(null);
  const initialGestureValRef = useRef<number>(100);

  const isTv = item.media_type === 'tv' || (!item.title && !!item.name);
  const totalSeasons = item.seasons_count || 1;
  const totalEpisodes = item.episodes_count || 12;

  const currentServer = STREAM_SERVERS[currentServerIndex] || STREAM_SERVERS[0];
  const streamUrl = isTv
    ? currentServer.getTv(item.id, currentSeason, currentEpisode)
    : currentServer.getMovie(item.id);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  }, []);

  const triggerHud = useCallback((type: 'brightness' | 'volume', val: string | number) => {
    setHudType(type);
    setHudValue(val);
    if (hudTimeoutRef.current) clearTimeout(hudTimeoutRef.current);
    hudTimeoutRef.current = setTimeout(() => {
      setHudType(null);
    }, 1500);
  }, []);

  const selectServer = useCallback((idx: number) => {
    setCurrentServerIndex(idx);
    triggerAdsterraSmartAd();
    showToast(`Switched to ${STREAM_SERVERS[idx].name} (${STREAM_SERVERS[idx].providerHost})`);
  }, [showToast]);

  const cycleNextServer = useCallback(() => {
    const nextIdx = (currentServerIndex + 1) % STREAM_SERVERS.length;
    selectServer(nextIdx);
  }, [currentServerIndex, selectServer]);

  const adjustVolume = useCallback((delta: number) => {
    setHudVolumeLevel((prev) => {
      const next = Math.max(0, Math.min(100, prev + delta));
      triggerHud('volume', `${next}%`);
      return next;
    });
  }, [triggerHud]);

  const adjustBrightness = useCallback((delta: number) => {
    setBrightness((prev) => {
      const next = Math.max(20, Math.min(150, prev + delta));
      triggerHud('brightness', `${next}%`);
      return next;
    });
  }, [triggerHud]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      playerContainerRef.current?.requestFullscreen().catch((err) => {
        console.warn('Fullscreen request failed:', err);
      });
    } else {
      document.exitFullscreen().catch((err) => console.warn(err));
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch((err) => console.warn(err));
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullscreen) {
          exitFullscreen();
        } else {
          onClose();
        }
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        adjustVolume(10);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        adjustVolume(-10);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, onClose, exitFullscreen, toggleFullscreen, adjustVolume]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    const x = touch.clientX - rect.left;
    const isLeftSide = x < rect.width / 2;

    gestureSideRef.current = isLeftSide ? 'left' : 'right';
    touchStartYRef.current = touch.clientY;
    initialGestureValRef.current = isLeftSide ? brightness : hudVolumeLevel;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartYRef.current || !gestureSideRef.current) return;
    const touch = e.touches[0];
    const deltaY = touchStartYRef.current - touch.clientY;
    const deltaVal = Math.round(deltaY / 2);

    if (gestureSideRef.current === 'left') {
      const next = Math.max(20, Math.min(150, initialGestureValRef.current + deltaVal));
      setBrightness(next);
      triggerHud('brightness', `${next}%`);
    } else {
      const next = Math.max(0, Math.min(100, initialGestureValRef.current + deltaVal));
      setHudVolumeLevel(next);
      triggerHud('volume', `${next}%`);
    }
  };

  const handleTouchEnd = () => {
    touchStartYRef.current = null;
    gestureSideRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const isLeftSide = x < rect.width / 2;
    const delta = e.deltaY < 0 ? 5 : -5;

    if (isLeftSide) {
      adjustBrightness(delta);
    } else {
      adjustVolume(delta);
    }
  };

  const popoutCleanWindow = () => {
    triggerAdsterraSmartAd();
    openCleanPlayerWindow(item, currentSeason, currentEpisode);
    showToast('Opened clean popup window');
  };

  const title = item.title || item.name || 'Untitled';
  const year = (item.release_date || item.first_air_date || '').slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/95 backdrop-blur-2xl flex items-center justify-center p-0 sm:p-2 md:p-4">
      <div className="relative w-full max-w-6xl bg-[#0b0d16] border border-white/10 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col my-auto max-h-[96vh]">

        {/* Top Bar */}
        <div className="bg-[#0e101a] px-3 sm:px-4 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-white truncate max-w-xs sm:max-w-md">
              {title} {year ? `(${year})` : ''}
            </h2>
            <span className="text-[10px] text-gray-400 font-mono hidden sm:inline">
              {currentServer.providerHost}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {isTv && (
              <div className="flex items-center gap-1 text-xs">
                <select
                  value={currentSeason}
                  onChange={(e) => {
                    setCurrentSeason(Number(e.target.value));
                    setCurrentEpisode(1);
                  }}
                  className="bg-white/10 text-white rounded px-2 py-1 text-xs"
                  aria-label="Season"
                >
                  {Array.from({ length: totalSeasons }, (_, i) => i + 1).map((s) => (
                    <option key={s} value={s} className="bg-[#10121d]">S{s}</option>
                  ))}
                </select>
                <select
                  value={currentEpisode}
                  onChange={(e) => setCurrentEpisode(Number(e.target.value))}
                  className="bg-white/10 text-white rounded px-2 py-1 text-xs"
                  aria-label="Episode"
                >
                  {Array.from({ length: totalEpisodes }, (_, i) => i + 1).map((ep) => (
                    <option key={ep} value={ep} className="bg-[#10121d]">E{ep}</option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={popoutCleanWindow}
              className="px-2.5 py-1 rounded-xl bg-amber-400/20 hover:bg-amber-400 text-amber-300 hover:text-black font-extrabold text-[11px] flex items-center gap-1 border border-amber-400/40 transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clean Window</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/5 hover:bg-red-600 text-gray-300 hover:text-white transition cursor-pointer"
              aria-label="Close Player"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Provider Tabs (Only reloads iframe when server, season, or episode changes) */}
        <div className="bg-[#121422] border-b border-white/10 px-3 py-2 flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0">
          <div className="flex items-center gap-1 text-[11px] font-black text-amber-400 uppercase tracking-wider shrink-0 mr-1">
            <Server className="w-3.5 h-3.5" />
            <span>PROVIDERS ({STREAM_SERVERS.length}):</span>
          </div>

          {STREAM_SERVERS.map((srv, idx) => {
            const isActive = currentServerIndex === idx;
            return (
              <button
                key={srv.id}
                onClick={() => selectServer(idx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 border ${
                  isActive
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white border-orange-400 shadow-lg'
                    : 'bg-white/5 hover:bg-white/10 text-gray-300 border-white/10 hover:text-white'
                }`}
              >
                <span>{srv.name}</span>
              </button>
            );
          })}
        </div>

        {/* Active Server & Next Provider Bar */}
        <div className="bg-[#17192b] border-b border-white/10 px-3 sm:px-4 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-gray-300 font-bold">
              Active: <strong className="text-white">{currentServer.name}</strong> ({currentServer.providerHost})
            </span>
            <span className="text-[11px] text-gray-400 hidden md:inline">
              • Audio, quality, and subtitles are controlled inside the embedded player when supported.
            </span>
          </div>

          <button
            onClick={cycleNextServer}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 via-orange-500 to-amber-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
          >
            <Zap className="w-4 h-4" />
            <span>Next Provider ({((currentServerIndex + 1) % STREAM_SERVERS.length) + 1}/{STREAM_SERVERS.length})</span>
          </button>
        </div>

        {/* Player Container */}
        <div
          ref={playerContainerRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onWheel={handleWheel}
          className="relative w-full bg-black overflow-hidden select-none aspect-video"
        >
          <div
            className="w-full h-full relative"
            style={{
              filter: `brightness(${brightness}%)`,
              transition: 'filter 0.05s ease-out',
            }}
          >
            <iframe
              ref={iframeRef}
              key={`${currentServerIndex}-${currentSeason}-${currentEpisode}`}
              src={streamUrl}
              title={title}
              className="w-full h-full border-0 absolute inset-0 z-10"
              allowFullScreen
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; screen-wake-lock"
              sandbox="allow-scripts allow-same-origin allow-forms allow-presentation allow-fullscreen"
            />
          </div>

          {hudType && (
            <div className="absolute top-1/2 left-1/2 -translate-y-1/2 -translate-x-1/2 z-40 pointer-events-none flex flex-col items-center justify-center px-6 py-4 rounded-2xl bg-black/85 text-white border border-white/20 backdrop-blur-xl">
              {hudType === 'brightness' && <Sun className="w-8 h-8 text-amber-400 mb-1" />}
              {hudType === 'volume' && <Volume2 className="w-8 h-8 text-sky-400 mb-1" />}
              <span className="text-2xl font-black">{hudValue}</span>
              <span className="text-[10px] text-gray-400 uppercase tracking-wider mt-0.5">
                {hudType === 'brightness' ? 'Page Brightness' : 'HUD Level Indicator'}
              </span>
            </div>
          )}

          {toastMessage && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 bg-black/90 text-white border border-white/20 px-4 py-2 rounded-xl text-xs font-bold shadow-2xl flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="bg-[#0f111c] border-t border-white/10 p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 bg-white/5 px-2.5 py-1 rounded-xl border border-white/10">
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-[10px] text-gray-400">Brightness</span>
              <input
                type="range"
                min="20"
                max="150"
                value={brightness}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBrightness(val);
                  triggerHud('brightness', `${val}%`);
                }}
                className="w-16 h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-amber-400"
              />
              <span className="text-[10px] text-gray-300 font-bold">{brightness}%</span>
            </div>

            <div className="flex items-center gap-1.5 bg-white/5 px-2.5 py-1 rounded-xl border border-white/10">
              <Volume2 className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-[10px] text-gray-400">HUD</span>
              <input
                type="range"
                min="0"
                max="100"
                value={hudVolumeLevel}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setHudVolumeLevel(val);
                  triggerHud('volume', `${val}%`);
                }}
                className="w-16 h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-sky-400"
              />
              <span className="text-[10px] text-gray-300 font-bold">{hudVolumeLevel}%</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleFullscreen}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white border border-white/10 flex items-center gap-1 font-bold cursor-pointer transition"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Fullscreen</span>
            </button>
          </div>
        </div>

        {/* Sponsor Link Bar */}
        <div className="px-3 sm:px-4 py-2 bg-[#090b12] border-t border-white/5 flex items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-400 text-black">
              SPONSORED
            </span>
            <span className="text-gray-300 truncate text-[11px]">
              External Sponsor Link
            </span>
          </div>
          <a
            href={getAdsterraUrlByIndex(1)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => triggerAdsterraSmartAd(getAdsterraUrlByIndex(1))}
            className="px-3 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-black text-[11px] flex items-center gap-1 shrink-0"
          >
            <span>Open Link</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
};
