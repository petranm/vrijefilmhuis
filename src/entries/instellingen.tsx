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
        platformsCount={store.platforms.length}
        storageMode={store.storageMode}
        cloudMeta={store.cloudMeta}
        isSyncingCloud={store.isSyncingCloud}
        pendingCloudSync={store.pendingCloudSync}
        lastSyncNote={store.lastSyncNote}
        userEmail={store.user?.email || null}
        isCuratorAdmin={store.isCuratorAdmin}
        checkProgress={store.checkProgress}
        discoveryProgress={store.discoveryProgress}
        discoveryStatus={store.discoveryStatus}
        onUpdateSettings={store.updateSettings}
        onRunCheckStale={store.runCheckStale}
        onRunCheckAll={store.runCheckAll}
        onAbortCheck={store.abortCheck}
        onRunAutoDiscovery={store.runAutoDiscovery}
        onAbortDiscovery={store.abortDiscovery}
        onPurgeBlockedStudios={store.purgeBlockedStudios}
        onGoogleLogin={store.googleLogin}
        onGoogleLogout={store.googleLogout}
        onSyncNow={store.syncAllToFirestore}
        onSeedPlatformsToFirestore={store.seedPlatforms}
        onFirebaseConfigChanged={() => store.loadFromFirestore({ forceRefresh: true })}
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
