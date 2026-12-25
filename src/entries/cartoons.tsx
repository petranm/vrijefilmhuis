import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { CartoonsView } from '../components/CartoonsView';
import { PageShell } from '../components/PageShell';
import {
  navigateToFilmzoeker,
  navigateToPlay,
  navigateToProgramma,
  useCinemaStore,
} from '../hooks/useCinemaStore';

function CartoonsPage() {
  const store = useCinemaStore();

  return (
    <PageShell activePage="cartoons" store={store}>
      <CartoonsView
        cartoons={store.cartoons}
        currentFilmId={null}
        favorites={store.favorites}
        playlist={store.playlist}
        onPlay={navigateToPlay}
        onInfo={(film) => store.setInfoFilmId(film.id)}
        onTogglePlaylist={store.togglePlaylist}
        onToggleFavorite={store.toggleFavorite}
        onTagClick={(tag) => navigateToProgramma({ tag })}
        onSearchInFilmzoeker={(q) => navigateToFilmzoeker(q)}
        onSearchAgain={(film) => navigateToFilmzoeker(film.title)}
        onRestoreFilm={store.restoreFilm}
        onDeleteFilm={store.deleteFilm}
      />
    </PageShell>
  );
}

createRoot(document.getElementById('root')!).render(<CartoonsPage />);
