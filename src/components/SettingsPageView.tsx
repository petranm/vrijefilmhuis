import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Database,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  COPYABLE_FIRESTORE_RULES,
  applyCustomFirebaseConfig,
  getFirebaseInfo,
  getSavedCustomFirebaseConfig,
} from '../services/firebaseService';
import {
  AppSettings,
  Film,
  LinkCheckProgress,
  StorageStatusMode,
} from '../types/cinema';
import { getLanguageExclusionReason } from '../utils/contentPolicy';

interface SettingsPageViewProps {
  initialTab: 'taal' | 'controle' | 'firebase';
  settings: AppSettings;
  allFilms: Film[];
  storageMode: StorageStatusMode;
  userEmail: string | null;
  checkProgress: LinkCheckProgress;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRunCheckStale: () => void;
  onRunCheckAll: () => void;
  onAbortCheck: () => void;
  onPurgeBlockedStudios: () => Promise<number>;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onSyncAllFilmsToFirestore: () => Promise<void>;
  onSeedPlatformsToFirestore: () => Promise<void>;
  onReloadFromFirestore: () => Promise<void>;
  onFirebaseConfigChanged: () => Promise<void>;
  onExportJson: () => void;
  onImportJson: (file: File) => Promise<void>;
  onOpenFilmInfo: (film: Film) => void;
  onSearchAgain: (film: Film) => void;
  onRestoreFilm: (filmId: string) => void;
  onDeleteFilm: (filmId: string) => void;
}

export const SettingsPageView: React.FC<SettingsPageViewProps> = ({
  initialTab,
  settings,
  allFilms,
  storageMode,
  userEmail,
  checkProgress,
  onUpdateSettings,
  onRunCheckStale,
  onRunCheckAll,
  onAbortCheck,
  onPurgeBlockedStudios,
  onGoogleLogin,
  onGoogleLogout,
  onSyncAllFilmsToFirestore,
  onSeedPlatformsToFirestore,
  onReloadFromFirestore,
  onFirebaseConfigChanged,
  onExportJson,
  onImportJson,
  onOpenFilmInfo,
  onSearchAgain,
  onRestoreFilm,
  onDeleteFilm,
}) => {
  const [tab, setTab] = useState<'taal' | 'controle' | 'firebase'>(initialTab);
  const [configText, setConfigText] = useState<string>(() => {
    const saved = getSavedCustomFirebaseConfig();
    return saved ? JSON.stringify(saved, null, 2) : '';
  });
  const [configStatus, setConfigStatus] = useState<string | null>(null);
  const [copiedRules, setCopiedRules] = useState(false);
  const [purgeMsg, setPurgeMsg] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fbInfo = getFirebaseInfo();
  const excludedFilms = allFilms.filter((f) => Boolean(getLanguageExclusionReason(f, settings)));
  const unavailableFilms = allFilms.filter((f) => f.status === 'unavailable');

  const progressPct =
    checkProgress.total > 0 ? Math.round((checkProgress.checked / checkProgress.total) * 100) : 0;

  const handleApplyConfig = async () => {
    const res = await applyCustomFirebaseConfig(configText);
    setConfigStatus(res.message);
    if (res.ok) {
      await onFirebaseConfigChanged();
    }
  };

  const handleResetConfig = async () => {
    setConfigText('');
    const res = await applyCustomFirebaseConfig(null);
    setConfigStatus(res.message);
    await onFirebaseConfigChanged();
  };

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(COPYABLE_FIRESTORE_RULES);
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 2000);
    } catch {
      setCopiedRules(false);
    }
  };

  const switchTab = (next: 'taal' | 'controle' | 'firebase') => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState({}, '', url.toString());
  };

  return (
    <section className="max-w-4xl mx-auto space-y-6">
      <div className="border-b border-[#332922] pb-4">
        <h1 className="font-serif-cinema text-2xl sm:text-3xl text-[#f5efe6]">Instellingen</h1>
        <p className="text-sm text-[#b5a795] mt-1">
          Beheer taal- en ondertitelingsregels, periodieke beschikbaarheidscontrole en Firebase
          Firestore-koppeling.
        </p>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 border-b border-[#332922] overflow-x-auto">
        {(
          [
            ['taal', 'Taal & ondertiteling'],
            ['controle', 'Controle & Index'],
            ['firebase', 'Firebase & Index'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => switchTab(id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === id
                ? 'border-[#e2b659] text-[#e2b659]'
                : 'border-transparent text-[#b5a795] hover:text-[#f5efe6]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: TAAL & ONDERTITELING */}
      {tab === 'taal' && (
        <div className="space-y-6">
          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-4">
            <h2 className="font-serif-cinema text-xl text-[#f5efe6]">
              Taal- &amp; ondertitelingsbeleid
            </h2>
            <p className="text-sm text-[#b5a795] leading-relaxed">
              Engelstalige films (<span className="font-mono-cinema">en</span>) zijn altijd
              toegestaan zonder ondertiteling. Alle overige talen (
              <span className="font-mono-cinema">overig</span>) worden uitsluitend toegelaten als
              Engelse of Nederlandse ondertiteling is vastgesteld, of via een handmatige override in
              de Info-modal.
            </p>

            <div className="pt-2 space-y-3">
              <label className="flex items-center gap-3 text-sm text-[#f5efe6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowDutch}
                  onChange={(e) => onUpdateSettings({ allowDutch: e.target.checked })}
                />
                <span>Nederlandstalige films (nl) toestaan in het programma</span>
              </label>

              <label className="flex items-center gap-3 text-sm text-[#f5efe6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowSilent}
                  onChange={(e) => onUpdateSettings({ allowSilent: e.target.checked })}
                />
                <span>Stille films (silent / tussentitels) toestaan in het programma</span>
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-serif-cinema text-lg text-[#f5efe6]">
              Uitgesloten op taal ({excludedFilms.length})
            </h3>
            {excludedFilms.length === 0 ? (
              <p className="text-sm text-[#b5a795]">
                Momenteel worden er geen films verborgen door het taalbeleid.
              </p>
            ) : (
              <div className="divide-y divide-[#332922] bg-[#16110e] border border-[#332922] rounded-xl px-4">
                {excludedFilms.map((film) => (
                  <div
                    key={film.id}
                    className="py-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div>
                      <div className="text-[#f5efe6] font-medium">{film.title}</div>
                      <div className="text-xs text-[#b5a795]">
                        {getLanguageExclusionReason(film, settings)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenFilmInfo(film)}
                      className="px-3 py-1.5 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#e2b659] hover:border-[#e2b659] whitespace-nowrap cursor-pointer"
                    >
                      Override / Info
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CONTROLE & INDEX */}
      {tab === 'controle' && (
        <div className="space-y-6">
          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="font-serif-cinema text-xl text-[#f5efe6]">
                Periodieke Beschikbaarheidscontrole
              </h2>
              <p className="text-sm text-[#b5a795] mt-1 leading-relaxed">
                Controleert in rustige batches of geïndexeerde Internet Archive-, Wikimedia- en
                directe videolinks nog bestaan en afspeelbaar zijn.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <label className="flex items-center gap-2.5 text-sm text-[#f5efe6] cursor-pointer sm:col-span-3">
                <input
                  type="checkbox"
                  checked={settings.autoCheckEnabled}
                  onChange={(e) => onUpdateSettings({ autoCheckEnabled: e.target.checked })}
                />
                <span>Automatisch op de achtergrond controleren bij verlopen films</span>
              </label>

              <label className="space-y-1 text-xs text-[#b5a795]">
                <span>Opnieuw controleren na (dagen)</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={settings.checkIntervalDays}
                  onChange={(e) =>
                    onUpdateSettings({
                      checkIntervalDays: Math.max(1, Math.min(90, Number(e.target.value) || 7)),
                    })
                  }
                  className="w-full px-3 py-2 text-sm tabular-nums"
                />
              </label>

              <label className="space-y-1 text-xs text-[#b5a795]">
                <span>Batchgrootte (5–10 films)</span>
                <input
                  type="number"
                  min={5}
                  max={10}
                  value={settings.checkBatchSize}
                  onChange={(e) =>
                    onUpdateSettings({
                      checkBatchSize: Math.max(5, Math.min(10, Number(e.target.value) || 6)),
                    })
                  }
                  className="w-full px-3 py-2 text-sm tabular-nums"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                {!checkProgress.running ? (
                  <>
                    <button
                      type="button"
                      onClick={onRunCheckStale}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Controleer nu</span>
                    </button>
                    <button
                      type="button"
                      onClick={onRunCheckAll}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                    >
                      <span>Alles ({allFilms.length})</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onAbortCheck}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-900/60 border border-rose-500/50 text-xs text-rose-100 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop controle</span>
                  </button>
                )}
              </div>
            </div>

            {(checkProgress.running || checkProgress.total > 0) && (
              <div className="pt-2 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#b5a795]">
                  <span className="truncate">
                    {checkProgress.running
                      ? `Bezig met controleren: ${checkProgress.currentTitle}`
                      : 'Laatste controleronde afgerond'}
                  </span>
                  <span className="font-mono-cinema text-[#e2b659] tabular-nums">
                    {checkProgress.checked}/{checkProgress.total} ({progressPct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#1e1713] overflow-hidden">
                  <div
                    className="h-full bg-[#e2b659] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1 tabular-nums">
                  <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3 py-2">
                    <span className="text-[#b5a795] block">Gecontroleerd</span>
                    <span className="text-[#f5efe6] font-semibold">{checkProgress.checked}</span>
                  </div>
                  <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3 py-2">
                    <span className="text-[#b5a795] block">Actief</span>
                    <span className="text-emerald-400 font-semibold">{checkProgress.active}</span>
                  </div>
                  <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3 py-2">
                    <span className="text-[#b5a795] block">Niet beschikbaar</span>
                    <span className="text-amber-400 font-semibold">
                      {checkProgress.unavailable}
                    </span>
                  </div>
                  <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3 py-2">
                    <span className="text-[#b5a795] block">Onbekend / CORS</span>
                    <span className="text-[#b5a795] font-semibold">{checkProgress.unknown}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[#f5efe6]">
                <ShieldAlert className="w-4 h-4 text-[#e2b659]" />
                <span>Blokkeerlijst: Mosfilm, Lenfilm &amp; 5tvrussia</span>
              </div>
              <p className="text-xs text-[#b5a795]">
                Actief op Filmzoeker, JSON-import, platformlijst en opschoning (
                <span className="font-mono-cinema">isBlockedStudio</span>).
              </p>
              {purgeMsg && <p className="text-xs text-emerald-400">{purgeMsg}</p>}
            </div>
            <button
              type="button"
              onClick={async () => {
                const removed = await onPurgeBlockedStudios();
                setPurgeMsg(
                  removed > 0
                    ? `${removed} geblokkeerde item(s) verwijderd.`
                    : 'Index en platforms zijn volledig schoon.'
                );
              }}
              className="px-4 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] whitespace-nowrap cursor-pointer"
            >
              Opschonen nu
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-base font-serif-cinema text-amber-300">
              <AlertTriangle className="w-4 h-4" />
              <span>Niet meer beschikbare films ({unavailableFilms.length})</span>
            </div>
            {unavailableFilms.length === 0 ? (
              <p className="text-sm text-[#b5a795]">
                Geen kapotte of verwijderde filmlinks aangetroffen.
              </p>
            ) : (
              <div className="divide-y divide-[#332922] bg-[#16110e] border border-[#332922] rounded-xl px-4">
                {unavailableFilms.map((film) => (
                  <div
                    key={film.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div>
                      <div className="text-[#f5efe6] font-medium">{film.title}</div>
                      <div className="text-xs text-[#b5a795]">
                        {film.year ?? 'Onbekend'} · {film.director}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSearchAgain(film)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                      >
                        <Search className="w-3 h-3" />
                        <span>Opnieuw zoeken</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRestoreFilm(film.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Herstellen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFilm(film.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#120d0a] border border-[#332922] text-xs text-rose-300 hover:border-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Verwijderen</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: FIREBASE & INDEX */}
      {tab === 'firebase' && (
        <div className="space-y-6">
          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif-cinema text-xl text-[#f5efe6]">
                  Firebase Firestore &amp; Synchronisatie
                </h2>
                <p className="text-xs sm:text-sm text-[#b5a795] mt-0.5">
                  Project:{' '}
                  <span className="font-mono-cinema text-[#f5efe6]">{fbInfo.projectId}</span> (
                  {fbInfo.isCustom ? 'Eigen configuratie' : 'Gekoppeld project'}) · Status:{' '}
                  <span className="text-[#e2b659]">
                    {storageMode === 'firebase-connected'
                      ? 'Verbonden (lezen & schrijven)'
                      : storageMode === 'firebase-readonly'
                      ? 'Alleen-lezen (log in voor opslag in cloud)'
                      : 'Offline / Lokaal (IndexedDB)'}
                  </span>
                </p>
              </div>

              {userEmail ? (
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Uitloggen ({userEmail})</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGoogleLogin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Log in met Google</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-3 border-t border-[#332922]">
              <button
                type="button"
                disabled={syncBusy || !userEmail}
                onClick={async () => {
                  setSyncBusy(true);
                  try {
                    await onSyncAllFilmsToFirestore();
                  } finally {
                    setSyncBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] disabled:opacity-40 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-[#e2b659]" />
                <span>Synchroniseer films naar Firestore</span>
              </button>

              <button
                type="button"
                disabled={syncBusy || !userEmail}
                onClick={async () => {
                  setSyncBusy(true);
                  try {
                    await onSeedPlatformsToFirestore();
                  } finally {
                    setSyncBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] disabled:opacity-40 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-[#e2b659]" />
                <span>Seed 29 platforms naar Firestore</span>
              </button>

              <button
                type="button"
                disabled={syncBusy}
                onClick={async () => {
                  setSyncBusy(true);
                  try {
                    await onReloadFromFirestore();
                  } finally {
                    setSyncBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                <span>Herlaad uit Firestore</span>
              </button>

              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportJson(file);
                    e.target.value = '';
                  }
                }}
              />
            </div>
          </div>

          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-3">
            <h3 className="font-serif-cinema text-lg text-[#f5efe6]">
              Eigen firebaseConfig (JSON) plakken (optioneel)
            </h3>
            <p className="text-xs sm:text-sm text-[#b5a795]">
              Standaard gebruikt het theater de geprovisionde Firestore-database. Plak hier een eigen{' '}
              <span className="font-mono-cinema">firebaseConfig</span> JSON-object als je wilt
              koppelen met een ander Firebase-project.
            </p>
            <textarea
              rows={6}
              value={configText}
              onChange={(e) => setConfigText(e.target.value)}
              placeholder='{"apiKey": "...", "authDomain": "...", "projectId": "...", "appId": "..."}'
              className="w-full p-3 text-xs font-mono-cinema"
            />
            {configStatus && <p className="text-xs text-[#e2b659]">{configStatus}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleApplyConfig}
                className="px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
              >
                Configuratie toepassen
              </button>
              <button
                type="button"
                onClick={handleResetConfig}
                className="px-4 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#b5a795] hover:text-[#f5efe6] cursor-pointer"
              >
                Herstel standaardconfiguratie
              </button>
            </div>
          </div>

          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif-cinema text-lg text-[#f5efe6]">
                Firestore Security Rules (vrijefilmhuis_films &amp; vrijefilmhuis_platforms)
              </h3>
              <button
                type="button"
                onClick={handleCopyRules}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#e2b659] hover:border-[#e2b659] cursor-pointer"
              >
                {copiedRules ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Gekopieerd</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Kopieer regels</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 rounded-lg bg-[#090706] border border-[#332922] text-[11px] font-mono-cinema text-[#b5a795] overflow-x-auto max-h-72 leading-relaxed">
              {COPYABLE_FIRESTORE_RULES}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
};
