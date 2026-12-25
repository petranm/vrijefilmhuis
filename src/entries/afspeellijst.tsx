import React from 'react';
import { createRoot } from 'react-dom/client';
import { Play, Trash2 } from 'lucide-react';
import '../index.css';
import { PageShell } from '../components/PageShell';
import { ProgrammaView } from '../components/ProgrammaView';
import {
  navigateToFilmzoeker,
  navigateToPlay,
  navigateToProgramma,
  useCinemaStore,
} from '../hooks/useCinemaStore';

function AfspeellijstPage() {
  const store = useCinemaStore();

  return (
    <PageShell activePage="afspeellijst" store={store}>
      <div className="space-y-6">
        {store.playlistFilms.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#16110e] border border-[#332922] rounded-xl px-4 py-3">
            <p className="text-sm text-[#f5efe6]">
              Je afspeellijst bevat{' '}
              <span className="tabular-nums font-semibold">{store.playlistFilms.length}</span>{' '}
              {store.playlistFilms.length === 1 ? 'film' : 'films'}.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateToPlay(store.playlistFilms[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Speel vanaf begin in theater</span>
              </button>
              <button
                type="button"
                onClick={store.clearPlaylist}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-rose-300 hover:border-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Lijst legen</span>
              </button>
            </div>
          </div>
        )}

        <ProgrammaView
          title="Afspeellijst"
          subtitle="Jouw samengestelde avondprogramma voor het theater"
          films={store.playlistFilms}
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
          emptyActionLabel="Blader door het Programma"
          onEmptyAction={() => {
            window.location.href = '/programma.html';
          }}
        />
      </div>
    </PageShell>
  );
}

createRoot(document.getElementById('root')!).render(<AfspeellijstPage />);
