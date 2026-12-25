import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { PageShell } from '../components/PageShell';
import { TagsCategoriesView } from '../components/TagsCategoriesView';
import {
  navigateToFilmzoeker,
  navigateToProgramma,
  useCinemaStore,
} from '../hooks/useCinemaStore';

function TagsPage() {
  const store = useCinemaStore();

  return (
    <PageShell activePage="tags" store={store}>
      <TagsCategoriesView
        allFilms={store.films}
        excludedByLanguageCount={store.excludedByLanguageCount}
        storageMode={store.storageMode}
        onSelectCategory={(categorie) => navigateToProgramma({ categorie })}
        onSelectTag={(tag) => navigateToProgramma({ tag })}
        onShowUnavailable={() => navigateToProgramma({ unavailable: true })}
        onExportJson={store.exportJson}
        onImportJson={store.importJson}
        onSearchAgain={(film) => navigateToFilmzoeker(film.title)}
        onRestoreFilm={store.restoreFilm}
        onDeleteFilm={store.deleteFilm}
      />
    </PageShell>
  );
}

createRoot(document.getElementById('root')!).render(<TagsPage />);
