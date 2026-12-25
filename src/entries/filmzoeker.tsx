import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { FilmzoekerView } from '../components/FilmzoekerView';
import { PageShell } from '../components/PageShell';
import { navigateToPlay, useCinemaStore } from '../hooks/useCinemaStore';

function FilmzoekerPage() {
  const store = useCinemaStore();
  const initialQuery = new URLSearchParams(window.location.search).get('q') || '';

  return (
    <PageShell activePage="filmzoeker" store={store}>
      <FilmzoekerView
        initialQuery={initialQuery}
        indexedFilms={store.films}
        platforms={store.platforms}
        onPlayFilm={navigateToPlay}
        onAddFilmToIndex={async (film) => {
          await store.saveFilm(film);
          store.showToast(`"${film.title}" toegevoegd aan de filmindex.`);
        }}
      />
    </PageShell>
  );
}

createRoot(document.getElementById('root')!).render(<FilmzoekerPage />);
