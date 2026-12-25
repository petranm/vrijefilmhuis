import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { PageShell } from '../components/PageShell';
import { ProgrammaView } from '../components/ProgrammaView';
import {
  navigateToFilmzoeker,
  navigateToPlay,
  useCinemaStore,
} from '../hooks/useCinemaStore';

function ProgrammaPage() {
  const store = useCinemaStore();
  const initialParams = new URLSearchParams(window.location.search);

  const [activeCategory, setActiveCategory] = useState<string>(
    initialParams.get('categorie') || 'Alle'
  );
  const [activeTag, setActiveTag] = useState<string>(initialParams.get('tag') || '');
  const [showUnavailableOnly, setShowUnavailableOnly] = useState<boolean>(
    initialParams.get('unavailable') === '1'
  );

  const updateUrlParams = (cat: string, tag: string, unavail: boolean) => {
    const sp = new URLSearchParams();
    if (cat && cat !== 'Alle') sp.set('categorie', cat);
    if (tag) sp.set('tag', tag);
    if (unavail) sp.set('unavailable', '1');
    const qs = sp.toString();
    window.history.replaceState({}, '', qs ? `/programma.html?${qs}` : '/programma.html');
  };

  return (
    <PageShell activePage="programma" store={store}>
      <ProgrammaView
        title="Filmprogramma"
        subtitle="Gecureerde arthouse-klassiekers, stille cinema en live publieke archiefstreams"
        films={showUnavailableOnly ? store.films : store.eligibleFilms}
        currentFilmId={null}
        favorites={store.favorites}
        playlist={store.playlist}
        activeCategory={activeCategory}
        activeTag={activeTag}
        showUnavailableOnly={showUnavailableOnly}
        onCategoryChange={(cat) => {
          setActiveCategory(cat);
          updateUrlParams(cat, activeTag, showUnavailableOnly);
        }}
        onClearFilters={() => {
          setActiveCategory('Alle');
          setActiveTag('');
          setShowUnavailableOnly(false);
          updateUrlParams('Alle', '', false);
        }}
        onPlay={navigateToPlay}
        onInfo={(film) => store.setInfoFilmId(film.id)}
        onTogglePlaylist={store.togglePlaylist}
        onToggleFavorite={store.toggleFavorite}
        onTagClick={(tag) => {
          setActiveTag(tag);
          setActiveCategory('Alle');
          setShowUnavailableOnly(false);
          updateUrlParams('Alle', tag, false);
        }}
        onSearchAgain={(film) => navigateToFilmzoeker(film.title)}
        onRestoreFilm={store.restoreFilm}
        onDeleteFilm={store.deleteFilm}
        emptyActionLabel="Open Filmzoeker"
        onEmptyAction={() => {
          window.location.href = '/filmzoeker.html';
        }}
      />
    </PageShell>
  );
}

createRoot(document.getElementById('root')!).render(<ProgrammaPage />);
