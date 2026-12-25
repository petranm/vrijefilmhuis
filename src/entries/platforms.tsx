import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { PageShell } from '../components/PageShell';
import { PlatformsView } from '../components/PlatformsView';
import { useCinemaStore } from '../hooks/useCinemaStore';

function PlatformsPage() {
  const store = useCinemaStore();

  return (
    <PageShell activePage="platforms" store={store}>
      <PlatformsView
        platforms={store.platforms}
        onSavePlatform={store.savePlatform}
        onDeletePlatform={store.deletePlatform}
        onSeedPlatforms={store.seedPlatforms}
        seeding={store.seedingPlatforms}
      />
    </PageShell>
  );
}

createRoot(document.getElementById('root')!).render(<PlatformsPage />);
