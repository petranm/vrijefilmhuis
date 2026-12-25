import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageShell } from './components/PageShell';
import { TheaterStage } from './components/TheaterStage';
import { PENDING_PLAY_KEY, useCinemaStore } from './hooks/useCinemaStore';
import { Film } from './types/cinema';
import { isBlockedStudio } from './utils/contentPolicy';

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
    const candidates = pool.length > 0 ? pool : store.eligibleFilms;
    if (candidates.length === 0) return;
    const other = candidates.filter((f) => f.id !== currentFilmId);
    const list = other.length > 0 ? other : candidates;
    const chosen = list[Math.floor(Math.random() * list.length)];
    playFilmOnStage(chosen);
  }, [store.eligibleFilms, currentFilmId, playFilmOnStage]);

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

    if (store.eligibleFilms.length > 0) {
      setCurrentFilmId(store.eligibleFilms[0].id);
    }
  }, [store.hydrated, store.films, store.eligibleFilms, store.setFilms, handleRandomFilm]);

  const currentFilm = useMemo(
    () => store.films.find((f) => f.id === currentFilmId) || store.eligibleFilms[0] || null,
    [store.films, store.eligibleFilms, currentFilmId]
  );

  const handleNextFilm = useCallback(() => {
    if (store.playlistFilms.length > 0) {
      const idx = store.playlistFilms.findIndex((f) => f.id === currentFilm?.id);
      const next = store.playlistFilms[(idx + 1) % store.playlistFilms.length];
      playFilmOnStage(next);
      return;
    }
    const pool = store.eligibleFilms.filter((f) => f.status !== 'unavailable');
    const list = pool.length > 0 ? pool : store.eligibleFilms;
    if (list.length === 0) return;
    const idx = list.findIndex((f) => f.id === currentFilm?.id);
    const next = list[(idx + 1) % list.length];
    playFilmOnStage(next);
  }, [store.playlistFilms, store.eligibleFilms, currentFilm?.id, playFilmOnStage]);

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
          onStop={() => setIsPlaying(false)}
          onNext={handleNextFilm}
          onToggleFavorite={store.toggleFavorite}
          onTogglePlaylist={store.togglePlaylist}
          onOpenInfo={(film) => store.setInfoFilmId(film.id)}
        />
      }
    />
  );
}
