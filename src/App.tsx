import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageShell } from './components/PageShell';
import { TheaterStage } from './components/TheaterStage';
import { PENDING_PLAY_KEY, useCinemaStore } from './hooks/useCinemaStore';
import { Film } from './types/cinema';
import { isBlockedStudio } from './utils/contentPolicy';

function pickRandomFrom(list: Film[], excludeId?: string | null): Film | null {
  if (list.length === 0) return null;
  const candidates = excludeId ? list.filter((f) => f.id !== excludeId) : list;
  const pool = candidates.length > 0 ? candidates : list;
  return pool[Math.floor(Math.random() * pool.length)] || null;
}

export default function App() {
  const store = useCinemaStore({ enableBackgroundCheck: true });

  const [currentFilmId, setCurrentFilmId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const handledUrlParamRef = useRef<boolean>(false);

  const playFilmOnStage = useCallback(
    (film: Film) => {
      if (isBlockedStudio(film)) return;
      store.setFilms((prev) => (prev.some((f) => f.id === film.id) ? prev : [film, ...prev]));
      setCurrentFilmId(film.id);
      setIsPlaying(true);
      const url = new URL(window.location.href);
      url.searchParams.set('play', film.id);
      url.searchParams.delete('random');
      window.history.replaceState({}, '', url.toString());
    },
    [store]
  );

  const handleRandomFilm = useCallback(() => {
    const pool = store.eligibleFilms.filter((f) => f.status !== 'unavailable');
    const chosen = pickRandomFrom(pool.length > 0 ? pool : store.eligibleFilms, currentFilmId);
    if (chosen) playFilmOnStage(chosen);
  }, [store.eligibleFilms, currentFilmId, playFilmOnStage]);

  const handlePickRandomStandby = useCallback(() => {
    const pool = store.eligibleFilms.filter((f) => f.status !== 'unavailable');
    const chosen = pickRandomFrom(pool.length > 0 ? pool : store.eligibleFilms, currentFilmId);
    if (chosen) {
      setCurrentFilmId(chosen.id);
      setIsPlaying(false);
    }
  }, [store.eligibleFilms, currentFilmId]);

  useEffect(() => {
    if (!store.hydrated || handledUrlParamRef.current) return;
    handledUrlParamRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const playId = params.get('play');
    const isRandom = params.get('random') === '1';

    if (playId) {
      let target = store.films.find((f) => f.id === playId) || null;
      if (!target) {
        try {
          const pendingRaw = sessionStorage.getItem(PENDING_PLAY_KEY);
          if (pendingRaw) {
            const parsed = JSON.parse(pendingRaw) as Film;
            if (parsed && parsed.id === playId && !isBlockedStudio(parsed)) {
              target = parsed;
              store.setFilms((prev) =>
                prev.some((f) => f.id === parsed.id) ? prev : [parsed, ...prev]
              );
            }
          }
        } catch {
          // Ignore sessionStorage parse failures
        }
      }
      if (target) {
        setCurrentFilmId(target.id);
        setIsPlaying(true);
        return;
      }
    }

    if (isRandom) {
      handleRandomFilm();
      return;
    }

    // Startpagina: kies automatisch een willekeurige afspeelbare film bij elk bezoek
    const randomStart = pickRandomFrom(store.eligibleFilms);
    if (randomStart) {
      setCurrentFilmId(randomStart.id);
    }
  }, [store.hydrated, store.films, store.eligibleFilms, store.setFilms, handleRandomFilm]);

  const currentFilm = useMemo(() => {
    const exact = store.films.find((f) => f.id === currentFilmId);
    if (exact) return exact;
    return store.eligibleFilms[0] || null;
  }, [store.films, store.eligibleFilms, currentFilmId]);

  const handleNextFilm = useCallback(() => {
    if (store.playlistFilms.length > 0) {
      const idx = store.playlistFilms.findIndex((f) => f.id === currentFilm?.id);
      const next = store.playlistFilms[(idx + 1) % store.playlistFilms.length];
      playFilmOnStage(next);
      return;
    }
    const pool = store.eligibleFilms.filter((f) => f.status !== 'unavailable');
    const chosen = pickRandomFrom(pool.length > 0 ? pool : store.eligibleFilms, currentFilm?.id);
    if (chosen) playFilmOnStage(chosen);
  }, [store.playlistFilms, store.eligibleFilms, currentFilm?.id, playFilmOnStage]);

  const handleFilmUnplayable = useCallback(
    async (brokenFilm: Film) => {
      await store.removeUnplayableFilm(brokenFilm);
      const remaining = store.eligibleFilms.filter((f) => f.id !== brokenFilm.id);
      const nextFilm = pickRandomFrom(remaining);
      if (nextFilm) {
        playFilmOnStage(nextFilm);
      } else {
        setIsPlaying(false);
        setCurrentFilmId(null);
      }
    },
    [store, playFilmOnStage]
  );

  return (
    <PageShell
      activePage="theater"
      store={store}
      onRandomClick={handleRandomFilm}
      onPlayFromModal={playFilmOnStage}
      fullBleedTop={
        <TheaterStage
          film={currentFilm}
          isPlaying={isPlaying}
          isFavorite={Boolean(currentFilm && store.favorites.has(currentFilm.id))}
          isInPlaylist={Boolean(currentFilm && store.playlist.includes(currentFilm.id))}
          marathonMode={store.settings.marathonMode}
          onStartStandby={() => {
            if (currentFilm) setIsPlaying(true);
            else handleRandomFilm();
          }}
          onPickRandom={handlePickRandomStandby}
          onStop={() => setIsPlaying(false)}
          onNext={handleNextFilm}
          onToggleFavorite={store.toggleFavorite}
          onTogglePlaylist={store.togglePlaylist}
          onOpenInfo={(film) => store.setInfoFilmId(film.id)}
          onFilmUnplayable={handleFilmUnplayable}
        />
      }
    />
  );
}
