import React, { useEffect, useRef, useState } from 'react';
import { LogOut, Settings, ShieldCheck } from 'lucide-react';
import { PWAInstallTopBarButton } from './PWAInstallButton';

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
  userEmail?: string | null;
  userName?: string | null;
  userPhotoUrl?: string | null;
  isAdmin?: boolean;
  authBusy?: boolean;
  onGoogleLogin?: () => Promise<void> | void;
  onGoogleLogout?: () => Promise<void> | void;
}

const GoogleMark: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
    />
    <path
      fill="#34A853"
      d="M3.5 7.3l3.2 2.4C7.5 7.9 9.6 6.4 12 6.4c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4c-3.7 0-6.9 2.1-8.5 4.9z"
    />
    <path
      fill="#FBBC05"
      d="M12 21.6c2.5 0 4.6-.8 6.2-2.3l-2.9-2.4c-.8.5-1.8.9-3.3.9-2.5 0-4.6-1.7-5.4-4l-3.2 2.5c1.6 3.1 4.8 5.3 8.6 5.3z"
    />
    <path
      fill="#4285F4"
      d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.4-2.1 3.1l2.9 2.4c1.7-1.6 3-4 3-7.8z"
    />
  </svg>
);

export const TopBar: React.FC<TopBarProps> = ({
  activePage,
  onRandomClick,
  marathonMode,
  onToggleMarathon,
  playlistCount,
  favoritesCount,
  platformsCount,
  userEmail,
  userName,
  userPhotoUrl,
  isAdmin = false,
  authBusy = false,
  onGoogleLogin,
  onGoogleLogout,
}) => {
  const [accountOpen, setAccountOpen] = useState(false);
  const [isIOSStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ua = window.navigator.userAgent;
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    return isIOS && isStandalone;
  });
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accountOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountOpen]);

  const linkClass = (isActive: boolean) =>
    `px-2.5 py-1.5 text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 rounded-md transition-colors ${
      isActive
        ? 'text-[#e2b659] bg-[#e2b659]/12'
        : 'text-[#b5a795] hover:text-[#f5efe6] hover:bg-[#1e1713]'
    }`;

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

  const initials = (userName || userEmail || 'G').trim().charAt(0).toUpperCase();

  return (
    <header
      className={`sticky top-0 z-40 bg-[#090706]/95 backdrop-blur-md border-b border-[#332922] ${
        isIOSStandalone ? 'safe-header-ios-standalone' : 'safe-header'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between gap-3 min-h-[58px] py-1.5">
          {/* Left: Brand Icon + Wordmark linking back to Theater (index.html) */}
          <a
            href="/index.html"
            aria-current={activePage === 'theater' ? 'page' : undefined}
            className={`inline-flex items-center gap-2.5 font-serif-cinema text-base sm:text-lg lg:text-xl font-semibold tracking-tight transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'theater'
                ? 'text-[#e2b659]'
                : 'text-[#f5efe6] hover:text-[#e2b659]'
            }`}
          >
            <img
              src="/pwa-192x192.png"
              alt=""
              width={28}
              height={28}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-md border border-[#e2b659]/35 shadow-sm shrink-0"
            />
            <span>Het Vrije Filmhuis Theater</span>
          </a>

          {/* Center: Real multi-page links on desktop */}
          <nav
            aria-label="Hoofdnavigatie"
            className="hidden xl:flex items-center gap-1 overflow-x-auto"
          >
            {navItems}
          </nav>

          {/* Right: Optional Desktop/Mobile App Install + Google Login/Account + Settings Gear */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallTopBarButton />

            {userEmail ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setAccountOpen((prev) => !prev)}
                  aria-expanded={accountOpen}
                  aria-haspopup="menu"
                  title={isAdmin ? `Beheerder: ${userEmail}` : userEmail}
                  className="inline-flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-lg bg-[#16110e] border border-[#332922] hover:border-[#e2b659]/60 text-xs text-[#f5efe6] transition-colors cursor-pointer"
                >
                  {userPhotoUrl ? (
                    <img
                      src={userPhotoUrl}
                      alt=""
                      width={24}
                      height={24}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover border border-[#e2b659]/40 shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#e2b659]/20 border border-[#e2b659]/50 text-[#e2b659] font-semibold inline-flex items-center justify-center shrink-0">
                      {initials}
                    </span>
                  )}
                  <span className="hidden sm:inline max-w-[120px] truncate">
                    {isAdmin ? 'Beheerder' : userName || userEmail}
                  </span>
                </button>

                {accountOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 rounded-xl bg-[#16110e] border border-[#332922] shadow-2xl p-3 space-y-2.5 z-50"
                  >
                    <div className="pb-2 border-b border-[#332922] space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f5efe6]">
                        {isAdmin && (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#e2b659] shrink-0" />
                        )}
                        <span className="truncate">{userName || 'Google-account'}</span>
                      </div>
                      <div className="text-[11px] text-[#b5a795] truncate">{userEmail}</div>
                      {isAdmin && (
                        <div className="text-[11px] text-[#e2b659] pt-0.5">
                          Beheerder · Automatische cloud-sync actief
                        </div>
                      )}
                    </div>

                    <a
                      href="/instellingen.html?tab=controle"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#f5efe6] hover:bg-[#1e1713] transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#e2b659]" />
                      <span>Automatisch zoeken &amp; controle</span>
                    </a>

                    <a
                      href="/instellingen.html?tab=firebase"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#f5efe6] hover:bg-[#1e1713] transition-colors"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#b5a795]" />
                      <span>Firebase &amp; beheer</span>
                    </a>

                    {onGoogleLogout && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={authBusy}
                        onClick={() => {
                          setAccountOpen(false);
                          void onGoogleLogout();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-rose-300 hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Uitloggen</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              onGoogleLogin && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    void onGoogleLogin();
                  }}
                  title="Inloggen met Google"
                  className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg bg-[#16110e] border border-[#332922] hover:border-[#e2b659] text-xs font-medium text-[#f5efe6] hover:text-[#e2b659] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <GoogleMark className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{authBusy ? 'Bezig…' : 'Inloggen'}</span>
                </button>
              )
            )}

            <a
              href="/instellingen.html"
              aria-label="Instellingen"
              aria-current={activePage === 'instellingen' ? 'page' : undefined}
              title="Instellingen"
              className={`w-10 h-10 inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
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
