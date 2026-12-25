import React, { useState } from 'react';
import { CheckCircle2, Download, MonitorSmartphone, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

/**
 * Compact install button for the TopBar.
 * Automatically hides when already installed as a standalone app.
 */
export const PWAInstallTopBarButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isMacSafari, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS && !isMacSafari) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await promptInstall();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Installeer Het Vrije Filmhuis Theater als app op bureaublad of beginscherm"
        className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg bg-[#16110e] border border-[#e2b659]/45 text-xs font-medium text-[#e2b659] hover:bg-[#e2b659] hover:text-[#090706] transition-colors shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Zet als app</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="App installeren instructies"
        >
          <div className="w-full max-w-md bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/apple-touch-icon.png"
                  alt="Het Vrije Filmhuis Theater icoon"
                  width={52}
                  height={52}
                  referrerPolicy="no-referrer"
                  className="w-13 h-13 rounded-xl border border-[#332922] shadow-md shrink-0"
                />
                <div>
                  <h3 className="font-serif-cinema text-lg text-[#f5efe6]">
                    Zet als app op je scherm
                  </h3>
                  <p className="text-xs text-[#b5a795]">Het Vrije Filmhuis Theater</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Sluiten"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#120d0a] border border-[#332922] text-[#b5a795] hover:text-[#f5efe6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-[#f5efe6]/90 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Tik onderaan of bovenaan in Safari op de knop{' '}
                  <span className="inline-flex items-center gap-1 text-[#e2b659] font-medium">
                    <Share className="w-3.5 h-3.5 inline" /> Deel
                  </span>
                  .
                </li>
                <li>
                  Kies <strong className="text-[#f5efe6]">Zet op beginscherm</strong>.
                </li>
                <li>
                  Tik op <strong className="text-[#f5efe6]">Voeg toe</strong> — het theater-icoon
                  verschijnt direct op je scherm.
                </li>
              </ol>
            ) : (
              <ol className="text-sm text-[#f5efe6]/90 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Klik in Safari bovenaan op{' '}
                  <strong className="text-[#f5efe6]">Archief → Zet in Dock</strong> (of op de
                  Deel-knop).
                </li>
                <li>
                  Klik op <strong className="text-[#f5efe6]">Voeg toe</strong> — het gouden
                  bioscoop-icoon verschijnt in je Dock en Launchpad.
                </li>
              </ol>
            )}

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
              >
                Begrepen
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

/**
 * Full app-icon preview & desktop/home-screen installation card for the Settings page.
 */
export const PWAInstallSettingsCard: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isMacSafari, promptInstall } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  return (
    <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <img
            src="/apple-touch-icon.png"
            alt="App-icoon Het Vrije Filmhuis Theater"
            width={68}
            height={68}
            referrerPolicy="no-referrer"
            className="w-[68px] h-[68px] rounded-[16px] border border-[#e2b659]/35 shadow-lg bg-[#090706]"
          />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif-cinema text-lg text-[#f5efe6]">
              App-icoon voor bureaublad &amp; beginscherm
            </h2>
            {isInstalled && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Geïnstalleerd</span>
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#b5a795] leading-relaxed">
            Zet Het Vrije Filmhuis Theater als losse app op je bureaublad, Dock of iPad met dit
            bioscoop-icoon.
          </p>
          {showInstructions && (
            <div className="pt-2 text-xs text-[#f5efe6]/90 space-y-1">
              {isIOS ? (
                <p>
                  <strong className="text-[#e2b659]">iPad / iPhone (Safari):</strong> tik op{' '}
                  <strong>Deel</strong> → <strong>Zet op beginscherm</strong> →{' '}
                  <strong>Voeg toe</strong>.
                </p>
              ) : isMacSafari ? (
                <p>
                  <strong className="text-[#e2b659]">macOS Safari:</strong> kies in de menubalk{' '}
                  <strong>Archief → Zet in Dock…</strong> en klik op <strong>Voeg toe</strong>.
                </p>
              ) : (
                <p>
                  <strong className="text-[#e2b659]">Chrome / Edge op bureaublad:</strong> klik op
                  het installatie-icoon rechts in de adresbalk of kies{' '}
                  <strong>Menu → Casten, opslaan en delen → Pagina installeren als app</strong>.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isInstallable ? (
          <button
            type="button"
            onClick={() => {
              void promptInstall();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Installeer op bureaublad</span>
          </button>
        ) : !isInstalled ? (
          <button
            type="button"
            onClick={() => setShowInstructions((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#e2b659] hover:border-[#e2b659] whitespace-nowrap cursor-pointer"
          >
            <MonitorSmartphone className="w-3.5 h-3.5" />
            <span>{showInstructions ? 'Verberg uitleg' : 'Hoe zet ik dit op bureaublad?'}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
};
