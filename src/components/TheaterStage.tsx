import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Heart,
  Info,
  Maximize2,
  Play,
  Plus,
  Shuffle,
  SkipForward,
  Square,
  Subtitles,
} from 'lucide-react';
import { STAGE_STANDBY_IMAGE } from '../data/seedFilms';
import { resolveFilmStream } from '../services/archiveService';
import { Film, ResolvedStream } from '../types/cinema';
import { FilmPoster } from './FilmPoster';

interface TheaterStageProps {
  film: Film | null;
  isPlaying: boolean;
  isFavorite: boolean;
  isInPlaylist: boolean;
  marathonMode: boolean;
  onStartStandby: () => void;
  onPickRandom: () => void;
  onStop: () => void;
  onNext: () => void;
  onToggleFavorite: (filmId: string) => void;
  onTogglePlaylist: (filmId: string) => void;
  onOpenInfo: (film: Film) => void;
  onFilmUnplayable?: (film: Film) => void;
}

export const TheaterStage: React.FC<TheaterStageProps> = ({
  film,
  isPlaying,
  isFavorite,
  isInPlaylist,
  marathonMode,
  onStartStandby,
  onPickRandom,
  onStop,
  onNext,
  onToggleFavorite,
  onTogglePlaylist,
  onOpenInfo,
  onFilmUnplayable,
}) => {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reportedBrokenIdRef = useRef<string | null>(null);

  const [stream, setStream] = useState<ResolvedStream | null>(null);
  const [loadingStream, setLoadingStream] = useState(false);
  const [fallbackIframe, setFallbackIframe] = useState(false);
  const [ccEnabled, setCcEnabled] = useState(true);
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);

  // Revoke object URLs created for converted SRT->WebVTT tracks on film change/unmount
  useEffect(() => {
    return () => {
      if (stream?.tracks) {
        for (const t of stream.tracks) {
          if (t.isObjectUrl) URL.revokeObjectURL(t.url);
        }
      }
    };
  }, [stream]);

  // Resolve fast-play stream whenever a new film starts playing
  useEffect(() => {
    let cancelled = false;
    if (!film || !isPlaying) {
      setStream(null);
      setFallbackIframe(false);
      setLoadingStream(false);
      return;
    }

    setLoadingStream(true);
    setFallbackIframe(false);
    setActiveTrackIndex(0);

    resolveFilmStream(film).then((resolved) => {
      if (cancelled) {
        for (const t of resolved.tracks) {
          if (t.isObjectUrl) URL.revokeObjectURL(t.url);
        }
        return;
      }
      setStream(resolved);
      setLoadingStream(false);
      setCcEnabled(resolved.tracks.length > 0);

      // If the film no longer exists or has no playable stream, auto-remove it and move on
      if (
        resolved.mode === 'none' &&
        onFilmUnplayable &&
        reportedBrokenIdRef.current !== film.id
      ) {
        reportedBrokenIdRef.current = film.id;
        onFilmUnplayable(film);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [film?.id, isPlaying]);

  // Synchronize HTML5 <video> textTracks mode with ccEnabled / activeTrackIndex
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !videoEl.textTracks) return;
    for (let i = 0; i < videoEl.textTracks.length; i++) {
      videoEl.textTracks[i].mode = ccEnabled && i === activeTrackIndex ? 'showing' : 'disabled';
    }
  }, [ccEnabled, activeTrackIndex, stream]);

  const handleToggleFullscreen = useCallback(() => {
    const videoEl = videoRef.current as (HTMLVideoElement & {
      webkitEnterFullscreen?: () => void;
    }) | null;
    const container = stageContainerRef.current;

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }

    if (container && container.requestFullscreen) {
      container.requestFullscreen().catch(() => {
        if (videoEl?.webkitEnterFullscreen) videoEl.webkitEnterFullscreen();
      });
    } else if (videoEl?.webkitEnterFullscreen) {
      // iPad / iOS Safari native fullscreen fallback
      videoEl.webkitEnterFullscreen();
    }
  }, []);

  // Keyboard shortcut 'F' for fullscreen when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      handleToggleFullscreen();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleFullscreen]);

  const handleToggleCC = () => {
    const count = stream?.tracks.length || 0;
    if (count === 0) return;
    if (!ccEnabled) {
      setCcEnabled(true);
      setActiveTrackIndex(0);
    } else if (activeTrackIndex + 1 < count) {
      setActiveTrackIndex(activeTrackIndex + 1);
    } else {
      setCcEnabled(false);
    }
  };

  const curtainsOpen = Boolean(film && isPlaying);
  const usingVideoElement = Boolean(
    curtainsOpen && stream && stream.mode === 'video' && stream.videoUrl && !fallbackIframe
  );
  const usingIframeElement = Boolean(
    curtainsOpen && stream && (stream.mode === 'iframe' || fallbackIframe) && stream.embedUrl
  );

  return (
    <section id="theater-stage" aria-label="Theaterpodium" className="w-full flex-1 flex items-center">
      {/* Proscenium Stage Frame */}
      <div className="w-full py-4 sm:py-6">
        <div className="max-w-[1260px] mx-auto px-3 sm:px-6">
          {/* Top Burgundy Velvet Valance */}
          <div className="velvet-valance h-7 sm:h-9 rounded-t-xl relative z-20 flex items-center justify-center">
            <span className="font-serif-cinema text-[11px] sm:text-xs tracking-[0.22em] text-[#e2b659]/90 uppercase select-none">
              {curtainsOpen && film ? film.title : 'Het Vrije Filmhuis'}
            </span>
          </div>

          {/* Screen Viewport + Animated Left/Right Velvet Curtains */}
          <div
            ref={stageContainerRef}
            className="relative aspect-video w-full bg-black overflow-hidden border-x border-[#332922] shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
          >
            {/* Standby Cinema Projection Backdrop */}
            {!curtainsOpen && (
              <div className="absolute inset-0">
                <img
                  src={STAGE_STANDBY_IMAGE}
                  alt="Het Vrije Filmhuis Theater bioscoopzaal"
                  className="w-full h-full object-cover opacity-55"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090706]/90 via-[#090706]/45 to-[#090706]/60" />
              </div>
            )}

            {/* Active Stream Player */}
            {curtainsOpen && (
              <div className="absolute inset-0 flex items-center justify-center bg-black px-[7%] sm:px-[6%]">
                {loadingStream && (
                  <div className="text-center space-y-3 z-10">
                    <div className="w-9 h-9 mx-auto rounded-full border-2 border-[#e2b659]/30 border-t-[#e2b659] animate-spin" />
                    <p className="text-sm text-[#f5efe6] font-medium">
                      Snelste H.264-stream en ondertiteling ophalen…
                    </p>
                    <p className="text-xs text-[#b5a795]">{film?.title}</p>
                  </div>
                )}

                {!loadingStream && usingVideoElement && stream?.videoUrl && (
                  <video
                    key={stream.videoUrl}
                    ref={videoRef}
                    src={stream.videoUrl}
                    controls
                    playsInline
                    autoPlay
                    crossOrigin="anonymous"
                    onError={() => {
                      if (stream.embedUrl) {
                        setFallbackIframe(true);
                      } else if (
                        film &&
                        onFilmUnplayable &&
                        reportedBrokenIdRef.current !== film.id
                      ) {
                        reportedBrokenIdRef.current = film.id;
                        onFilmUnplayable(film);
                      }
                    }}
                    onEnded={() => {
                      if (marathonMode) {
                        onNext();
                      }
                    }}
                    className="w-full h-full object-contain bg-black"
                  >
                    {stream.tracks.map((track, idx) => (
                      <track
                        key={track.originalName}
                        kind="subtitles"
                        src={track.url}
                        srcLang={track.srclang}
                        label={track.label}
                        default={idx === 0 && ccEnabled}
                      />
                    ))}
                  </video>
                )}

                {!loadingStream && usingIframeElement && stream?.embedUrl && (
                  <iframe
                    key={stream.embedUrl}
                    src={stream.embedUrl}
                    title={film?.title || 'Filmspeler'}
                    allowFullScreen
                    allow="autoplay; fullscreen"
                    className="w-full h-full border-0 bg-black"
                  />
                )}

                {!loadingStream && !usingVideoElement && !usingIframeElement && film && (
                  <div className="text-center max-w-md space-y-4 px-4">
                    <p className="font-serif-cinema text-xl text-[#f5efe6]">{film.title}</p>
                    <p className="text-sm text-[#b5a795]">
                      Deze film is niet meer afspeelbaar en wordt automatisch overgeslagen.
                    </p>
                    {film.pageUrl && (
                      <a
                        href={film.pageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] font-medium text-sm hover:bg-[#ecd088] transition-colors"
                      >
                        <span>Open bronpagina</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Left Burgundy Velvet Curtain */}
            <div
              aria-hidden="true"
              className={`velvet-curtain-left pointer-events-none absolute inset-y-0 left-0 w-1/2 z-10 ${
                curtainsOpen ? 'curtain-left-open' : 'curtain-closed'
              }`}
            />

            {/* Right Burgundy Velvet Curtain */}
            <div
              aria-hidden="true"
              className={`velvet-curtain-right pointer-events-none absolute inset-y-0 right-0 w-1/2 z-10 ${
                curtainsOpen ? 'curtain-right-open' : 'curtain-closed'
              }`}
            />

            {/* Standby Random-Film Showcase Overlay (above closed curtains) */}
            {!curtainsOpen && (
              <div className="absolute inset-0 z-20 flex items-center justify-center px-4 sm:px-8 bg-radial from-black/30 via-black/45 to-black/75">
                <div className="max-w-3xl w-full flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-7 text-center sm:text-left">
                  {film && (
                    <div className="hidden sm:block w-36 md:w-44 shrink-0 rounded-lg overflow-hidden border border-[#e2b659]/40 shadow-[0_14px_34px_rgba(0,0,0,0.75)]">
                      <FilmPoster
                        src={film.poster}
                        alt={film.title}
                        isCartoon={film.isCartoon}
                        aspectClass="aspect-[3/4]"
                      />
                    </div>
                  )}

                  <div className="flex flex-col items-center sm:items-start max-w-xl">
                    <p className="text-[11px] sm:text-xs tracking-[0.22em] uppercase text-[#e2b659] mb-2">
                      Willekeurige voorstelling
                    </p>
                    <h1 className="font-serif-cinema text-2xl sm:text-3xl md:text-4xl font-semibold text-[#f5efe6] leading-tight [text-wrap:balance]">
                      {film ? film.title : 'De zaal is gereed voor de voorstelling'}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#e2b659]/90 mt-2">
                      {film
                        ? `${film.year || 'Jaar onbekend'} · ${film.director} · ${film.category}`
                        : 'Open het doek voor een directe voorstelling uit het archief.'}
                    </p>
                    {film?.description && (
                      <p className="hidden md:line-clamp-2 text-xs sm:text-sm text-[#f5efe6]/80 mt-2.5 leading-relaxed">
                        {film.description}
                      </p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                      <button
                        type="button"
                        onClick={onStartStandby}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#e2b659] text-[#090706] font-semibold text-sm hover:bg-[#ecd088] transition-colors shadow-lg cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Open doek &amp; speel af</span>
                      </button>

                      <button
                        type="button"
                        onClick={onPickRandom}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#16110e]/90 border border-[#e2b659]/45 text-[#f5efe6] hover:border-[#e2b659] hover:text-[#e2b659] text-sm font-medium transition-colors shadow-md cursor-pointer"
                      >
                        <Shuffle className="w-4 h-4" />
                        <span>Andere willekeurige film</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Cinema Seat Silhouettes Row */}
          <div
            aria-hidden="true"
            className="w-full overflow-hidden bg-[#090706] border-x border-[#332922] px-2 pt-2"
          >
            <svg
              viewBox="0 0 1200 44"
              className="w-full h-7 sm:h-9 block text-[#1d1512]"
              preserveAspectRatio="xMidYMax slice"
            >
              {Array.from({ length: 24 }).map((_, i) => {
                const x = i * 50 + 6;
                return (
                  <g key={i} transform={`translate(${x}, 4)`}>
                    <rect x="4" y="4" width="30" height="24" rx="7" fill="currentColor" />
                    <rect x="0" y="18" width="6" height="16" rx="2" fill="#140e0c" />
                    <rect x="32" y="18" width="6" height="16" rx="2" fill="#140e0c" />
                    <rect x="7" y="26" width="24" height="14" rx="3" fill="#140e0c" />
                    <path
                      d="M9 7 C14 5, 24 5, 29 7"
                      stroke="#332922"
                      strokeWidth="1.2"
                      fill="none"
                      opacity="0.65"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Control Bar Under Screen */}
          <div className="bg-[#16110e] border border-[#332922] rounded-b-xl px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onNext}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e1713] border border-[#332922] text-xs sm:text-sm text-[#f5efe6] hover:border-[#e2b659]/60 hover:text-[#e2b659] transition-colors whitespace-nowrap cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Volgende</span>
              </button>

              <button
                type="button"
                onClick={onStop}
                disabled={!curtainsOpen}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e1713] border border-[#332922] text-xs sm:text-sm text-[#f5efe6] hover:border-[#e2b659]/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop</span>
              </button>

              <button
                type="button"
                onClick={() => film && onTogglePlaylist(film.id)}
                disabled={!film}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs sm:text-sm transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                  isInPlaylist
                    ? 'bg-[#e2b659]/15 border-[#e2b659]/50 text-[#e2b659]'
                    : 'bg-[#1e1713] border-[#332922] text-[#f5efe6] hover:border-[#e2b659]/60'
                }`}
              >
                {isInPlaylist ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{isInPlaylist ? 'In lijst' : '+ Lijst'}</span>
              </button>

              <button
                type="button"
                onClick={() => film && onToggleFavorite(film.id)}
                disabled={!film}
                aria-label="Favoriet"
                title="Toevoegen aan favorieten"
                className={`inline-flex items-center justify-center px-3 py-1.5 rounded-lg border text-xs sm:text-sm transition-colors disabled:opacity-40 cursor-pointer ${
                  isFavorite
                    ? 'bg-[#6e0c18]/40 border-[#e2b659]/60 text-[#e2b659]'
                    : 'bg-[#1e1713] border-[#332922] text-[#f5efe6] hover:border-[#e2b659]/60'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => film && onOpenInfo(film)}
                disabled={!film}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e1713] border border-[#332922] text-xs sm:text-sm text-[#f5efe6] hover:border-[#e2b659]/60 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
                <span>Info</span>
              </button>

              <button
                type="button"
                onClick={handleToggleCC}
                disabled={!stream || stream.tracks.length === 0 || !usingVideoElement}
                title={
                  stream && stream.tracks.length > 0
                    ? `Ondertiteling schakelen (${stream.tracks.length} spoor/sporen gevonden)`
                    : 'Geen live .vtt/.srt ondertitelingsbestand beschikbaar voor deze stream'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs sm:text-sm transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                  ccEnabled && stream && stream.tracks.length > 0
                    ? 'bg-[#e2b659] border-[#e2b659] text-[#090706] font-semibold'
                    : 'bg-[#1e1713] border-[#332922] text-[#f5efe6] hover:border-[#e2b659]/60'
                }`}
              >
                <Subtitles className="w-3.5 h-3.5" />
                <span>
                  CC
                  {stream && stream.tracks.length > 0 && ccEnabled
                    ? ` (${stream.tracks[activeTrackIndex]?.srclang.toUpperCase()})`
                    : ''}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-3 ml-auto">
              {curtainsOpen && stream && (
                <span className="hidden md:inline text-xs text-[#b5a795]">
                  {fallbackIframe ? 'Internet Archive Embed (automatische fallback)' : stream.resolutionLabel}
                </span>
              )}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e1713] border border-[#332922] text-xs sm:text-sm text-[#f5efe6] hover:border-[#e2b659]/60 hover:text-[#e2b659] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Levensgroot (F)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
