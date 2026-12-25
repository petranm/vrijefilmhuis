import React from 'react';
import {
  navigateToFilmzoeker,
  navigateToPlay,
  useCinemaStore,
} from '../hooks/useCinemaStore';
import { Film } from '../types/cinema';
import { ErrorBoundary } from './ErrorBoundary';
import { FilmInfoModal } from './FilmInfoModal';
import { ActivePageKey, TopBar } from './TopBar';

interface PageShellProps {
  activePage: ActivePageKey;
  store: ReturnType<typeof useCinemaStore>;
  onRandomClick?: () => void;
  onPlayFromModal?: (film: Film) => void;
  fullBleedTop?: React.ReactNode;
  children?: React.ReactNode;
}

export const PageShell: React.FC<PageShellProps> = ({
  activePage,
  store,
  onRandomClick,
  onPlayFromModal,
  fullBleedTop,
  children,
}) => {
  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#090706] text-[#f5efe6] flex flex-col">
        <TopBar
          activePage={activePage}
          onRandomClick={onRandomClick}
          marathonMode={store.settings.marathonMode}
          onToggleMarathon={() =>
            store.updateSettings({ marathonMode: !store.settings.marathonMode })
          }
          playlistCount={store.playlistFilms.length}
          favoritesCount={store.favoriteFilms.length}
          platformsCount={store.platforms.filter((p) => p.actief).length}
          userEmail={store.user?.email ?? null}
          userName={store.user?.displayName ?? null}
          userPhotoUrl={store.user?.photoURL ?? null}
          isAdmin={store.isCuratorAdmin}
          authBusy={store.authBusy}
          onGoogleLogin={store.googleLogin}
          onGoogleLogout={store.googleLogout}
        />

        {fullBleedTop}

        {children && (
          <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-8">
            {children}
          </main>
        )}

        <footer className="border-t border-[#332922] bg-[#0d0907] py-6 px-4 sm:px-6 text-xs text-[#b5a795]">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <a
              href="/index.html"
              className="font-serif-cinema text-sm text-[#f5efe6] hover:text-[#e2b659] transition-colors"
            >
              Het Vrije Filmhuis Theater
            </a>
            <span>
              Publiek domein &amp; open filmarchieven · Firestore + IndexedDB (vrijefilmhuis_db)
            </span>
          </div>
        </footer>

        <FilmInfoModal
          key={store.infoFilm?.id || 'closed'}
          film={store.infoFilm}
          onClose={() => store.setInfoFilmId(null)}
          onPlay={(film) => {
            if (onPlayFromModal) onPlayFromModal(film);
            else navigateToPlay(film);
          }}
          onSaveFilm={async (updated) => {
            await store.saveFilm(updated);
            store.showToast(`Instellingen voor "${updated.title}" opgeslagen.`);
          }}
          onAddTag={store.addTagToFilm}
          onTagClick={(tag) => {
            window.location.href = `/programma.html?tag=${encodeURIComponent(tag)}`;
          }}
          onCheckSingleFilm={store.checkSingleFilm}
          onSearchAgain={(film) => navigateToFilmzoeker(film.title)}
          onDeleteFilm={store.deleteFilm}
        />

        {store.toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-4 right-4 z-50 max-w-sm bg-[#16110e] border border-[#e2b659]/60 text-[#f5efe6] text-xs sm:text-sm px-4 py-3 rounded-xl shadow-2xl"
          >
            {store.toast}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
};
