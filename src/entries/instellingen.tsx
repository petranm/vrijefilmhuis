import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { PageShell } from '../components/PageShell';
import { SettingsPageView } from '../components/SettingsPageView';
import { navigateToFilmzoeker, useCinemaStore } from '../hooks/useCinemaStore';

function InstellingenPage() {
  const store = useCinemaStore();
  const rawTab = new URLSearchParams(window.location.search).get('tab');
  const initialTab: 'taal' | 'controle' | 'firebase' =
    rawTab === 'controle' || rawTab === 'firebase' ? rawTab : 'taal';

  return (
    <PageShell activePage="instellingen" store={store}>
      <SettingsPageView
        initialTab={initialTab}
        settings={store.settings}
        allFilms={store.films}
        storageMode={store.storageMode}
        userEmail={store.user?.email || null}
        checkProgress={store.checkProgress}
        onUpdateSettings={store.updateSettings}
        onRunCheckStale={store.runCheckStale}
        onRunCheckAll={store.runCheckAll}
        onAbortCheck={store.abortCheck}
        onPurgeBlockedStudios={store.purgeBlockedStudios}
        onGoogleLogin={store.googleLogin}
        onGoogleLogout={store.googleLogout}
        onSyncAllFilmsToFirestore={store.syncAllFilmsToFirestore}
        onSeedPlatformsToFirestore={store.seedPlatforms}
        onReloadFromFirestore={async () => {
          await store.loadFromFirestore();
          store.showToast('Gegevens herladen uit Firebase Firestore.');
        }}
        onFirebaseConfigChanged={store.loadFromFirestore}
        onExportJson={store.exportJson}
        onImportJson={store.importJson}
        onOpenFilmInfo={(film) => store.setInfoFilmId(film.id)}
        onSearchAgain={(film) => navigateToFilmzoeker(film.title)}
        onRestoreFilm={store.restoreFilm}
        onDeleteFilm={store.deleteFilm}
      />
    </PageShell>
  );
}

createRoot(document.getElementById('root')!).render(<InstellingenPage />);
