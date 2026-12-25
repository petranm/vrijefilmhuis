import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { PageShell } from '../components/PageShell';
import { ProgrammaView } from '../components/ProgrammaView';
import {
  navigateToFilmzoeker,
  navigateToPlay,
  navigateToProgramma,
  useCinemaStore,
} from '../hooks/useCinemaStore';

function FavorietenPage() {
  const store = useCinemaStore();

  return (
    <PageShell activePage="favorieten" store={store}>
      <ProgrammaView
        title="Favorieten"
        subtitle="Jouw bewaarde arthouse-klassiekers en tekenfilms"
        films={store.favoriteFilms}
        currentFilmId={null}
        favorites={store.favorites}
        playlist={store.playlist}
        activeCategory="Alle"
        activeTag=""
        showUnavailableOnly={false}
        onCategoryChange={() => {}}
        onClearFilters={() => {}}
        onPlay={navigateToPlay}
        onInfo={(film) => store.setInfoFilmId(film.id)}
        onTogglePlaylist={store.togglePlaylist}
        onToggleFavorite={store.toggleFavorite}
        onTagClick={(tag) => navigateToProgramma({ tag })}
        onSearchAgain={(film) => navigateToFilmzoeker(film.title)}
        onRestoreFilm={store.restoreFilm}
        onDeleteFilm={store.deleteFilm}
        emptyActionLabel="Ontdek het Programma"
        onEmptyAction={() => {
          window.location.href = '/programma.html';
        }}
      />
    </PageShell>
  );
}

createRoot(document.getElementById('root')!).render(<FavorietenPage />);
