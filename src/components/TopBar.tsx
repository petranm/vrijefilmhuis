import React from 'react';
import { Settings } from 'lucide-react';
import { StorageStatusMode } from '../types/cinema';

export type ActivePageKey =
  | 'theater'
  | 'programma'
  | 'cartoons'
  | 'tags'
  | 'afspeellijst'
  | 'favorieten'
  | 'platforms'
  | 'filmzoeker'
  | 'instellingen';

interface TopBarProps {
  activePage: ActivePageKey;
  onRandomClick?: () => void;
  marathonMode: boolean;
  onToggleMarathon: () => void;
  playlistCount: number;
  favoritesCount: number;
  platformsCount: number;
  storageMode: StorageStatusMode;
  userEmail: string | null;
  isSyncingCloud?: boolean;
  isCuratorAdmin?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activePage,
  onRandomClick,
  marathonMode,
  onToggleMarathon,
  playlistCount,
  favoritesCount,
  platformsCount,
  storageMode,
  userEmail,
  isSyncingCloud = false,
  isCuratorAdmin = false,
}) => {
  const linkClass = (isActive: boolean) =>
    `px-2.5 py-1.5 text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 rounded-md transition-colors ${
      isActive
        ? 'text-[#e2b659] bg-[#e2b659]/12'
        : 'text-[#b5a795] hover:text-[#f5efe6] hover:bg-[#1e1713]'
    }`;

  const statusText = isSyncingCloud
    ? 'Synchroniseren…'
    : storageMode === 'firebase-connected'
    ? isCuratorAdmin
      ? 'Firebase · Curator'
      : 'Firebase actief'
    : storageMode === 'firebase-readonly'
    ? 'Firebase (lezen)'
    : 'Lokaal (IDB)';

  const statusDotClass = isSyncingCloud
    ? 'bg-[#e2b659] animate-pulse'
    : storageMode === 'firebase-connected'
    ? 'bg-emerald-400'
    : storageMode === 'firebase-readonly'
    ? 'bg-[#e2b659]'
    : 'bg-[#b5a795]';

  const navItems = (
    <>
      <a
        href="/programma.html"
        aria-current={activePage === 'programma' ? 'page' : undefined}
        className={linkClass(activePage === 'programma')}
      >
        Programma
      </a>
      <a
        href="/cartoons.html"
        aria-current={activePage === 'cartoons' ? 'page' : undefined}
        className={linkClass(activePage === 'cartoons')}
      >
        Cartoons
      </a>
      <a
        href="/tags.html"
        aria-current={activePage === 'tags' ? 'page' : undefined}
        className={linkClass(activePage === 'tags')}
      >
        Tags
      </a>
      <a
        href="/afspeellijst.html"
        aria-current={activePage === 'afspeellijst' ? 'page' : undefined}
        className={linkClass(activePage === 'afspeellijst')}
      >
        Afspeellijst ({playlistCount})
      </a>
      {onRandomClick ? (
        <button
          type="button"
          onClick={onRandomClick}
          className="px-2.5 py-1.5 text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 rounded-md text-[#b5a795] hover:text-[#e2b659] hover:bg-[#1e1713] transition-colors cursor-pointer"
        >
          Willekeurig
        </button>
      ) : (
        <a
          href="/index.html?random=1"
          className="px-2.5 py-1.5 text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 rounded-md text-[#b5a795] hover:text-[#e2b659] hover:bg-[#1e1713] transition-colors"
        >
          Willekeurig
        </a>
      )}
      <button
        type="button"
        onClick={onToggleMarathon}
        className={`px-2.5 py-1.5 text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 rounded-md transition-colors cursor-pointer ${
          marathonMode
            ? 'text-[#090706] bg-[#e2b659] hover:bg-[#ecd088]'
            : 'text-[#b5a795] hover:text-[#f5efe6] hover:bg-[#1e1713]'
        }`}
      >
        Marathon: {marathonMode ? 'Aan' : 'Uit'}
      </button>
      <a
        href="/favorieten.html"
        aria-current={activePage === 'favorieten' ? 'page' : undefined}
        className={linkClass(activePage === 'favorieten')}
      >
        ♡ Favorieten ({favoritesCount})
      </a>
      <a
        href="/platforms.html"
        aria-current={activePage === 'platforms' ? 'page' : undefined}
        className={linkClass(activePage === 'platforms')}
      >
        Platforms ({platformsCount})
      </a>
      <a
        href="/filmzoeker.html"
        aria-current={activePage === 'filmzoeker' ? 'page' : undefined}
        className={linkClass(activePage === 'filmzoeker')}
      >
        Filmzoeker
      </a>
    </>
  );

  return (
    <header className="sticky top-0 z-40 bg-[#090706]/95 backdrop-blur-md border-b border-[#332922]">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between gap-3 h-14">
          {/* Left: Brand Wordmark linking back to Theater (index.html) */}
          <a
            href="/index.html"
            aria-current={activePage === 'theater' ? 'page' : undefined}
            className={`font-serif-cinema text-base sm:text-lg lg:text-xl font-semibold tracking-tight transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'theater'
                ? 'text-[#e2b659]'
                : 'text-[#f5efe6] hover:text-[#e2b659]'
            }`}
          >
            Het Vrije Filmhuis Theater
          </a>

          {/* Center: Real multi-page links on desktop */}
          <nav
            aria-label="Hoofdnavigatie"
            className="hidden xl:flex items-center gap-1 overflow-x-auto"
          >
            {navItems}
          </nav>

          {/* Right: Live Firebase/Local Status Pill + Settings Page Link */}
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/instellingen.html?tab=firebase"
              title={
                userEmail
                  ? `Ingelogd als ${userEmail} — Klik voor Firebase & Index`
                  : 'Klik om Firebase-verbinding of Google-login te beheren'
              }
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#16110e] border border-[#332922] hover:border-[#e2b659]/60 text-xs text-[#f5efe6] whitespace-nowrap shrink-0 transition-colors"
            >
              <span className={`w-2 h-2 rounded-full ${statusDotClass}`} aria-hidden="true" />
              <span>{statusText}</span>
            </a>

            <a
              href="/instellingen.html"
              aria-label="Instellingen"
              aria-current={activePage === 'instellingen' ? 'page' : undefined}
              title="Instellingen"
              className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
                activePage === 'instellingen'
                  ? 'bg-[#e2b659]/15 border-[#e2b659] text-[#e2b659]'
                  : 'bg-[#16110e] border-[#332922] text-[#b5a795] hover:text-[#e2b659] hover:border-[#e2b659]/50'
              }`}
            >
              <Settings className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Tablet & Mobile compact horizontal nav bar */}
        <nav
          aria-label="Mobiele navigatie"
          className="xl:hidden flex items-center gap-1 pb-2 pt-0.5 overflow-x-auto"
        >
          {navItems}
        </nav>
      </div>
    </header>
  );
};
