import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  Copy,
  Database,
  Download,
  Film as FilmIcon,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { DISCOVERY_TOPICS } from '../services/archiveService';
import {
  COPYABLE_FIRESTORE_RULES,
  applyCustomFirebaseConfig,
  getFirebaseInfo,
  getSavedCustomFirebaseConfig,
} from '../services/firebaseService';
import {
  AppSettings,
  CloudSyncMeta,
  DiscoveryProgress,
  DiscoveryStatus,
  Film,
  LinkCheckProgress,
  StorageStatusMode,
} from '../types/cinema';
import { getLanguageExclusionReason } from '../utils/contentPolicy';
import { PWAInstallSettingsCard } from './PWAInstallButton';

interface SettingsPageViewProps {
  initialTab: 'taal' | 'controle' | 'firebase';
  settings: AppSettings;
  allFilms: Film[];
  platformsCount: number;
  storageMode: StorageStatusMode;
  cloudMeta: CloudSyncMeta | null;
  isSyncingCloud: boolean;
  pendingCloudSync: boolean;
  lastSyncNote: string | null;
  userEmail: string | null;
  isCuratorAdmin: boolean;
  checkProgress: LinkCheckProgress;
  discoveryProgress: DiscoveryProgress;
  discoveryStatus: DiscoveryStatus;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRunCheckStale: () => void;
  onRunCheckAll: () => void;
  onAbortCheck: () => void;
  onRunAutoDiscovery: (opts?: { topicId?: string; mode?: 'auto' | 'manual' }) => Promise<void>;
  onAbortDiscovery: () => void;
  onPurgeBlockedStudios: () => Promise<number>;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onSeedPlatformsToFirestore: () => Promise<void>;
  onFirebaseConfigChanged: () => Promise<void>;
  onExportJson: () => void;
  onImportJson: (file: File) => Promise<void>;
  onOpenFilmInfo: (film: Film) => void;
  onSearchAgain: (film: Film) => void;
  onRestoreFilm: (filmId: string) => void;
  onDeleteFilm: (filmId: string) => void;
}

function formatDutchTimestamp(epochMs?: number): string {
  if (!epochMs || epochMs <= 0) return 'Nog niet uitgevoerd';
  try {
    return new Intl.DateTimeFormat('nl-NL', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(epochMs));
  } catch {
    return 'Onbekend';
  }
}

export const SettingsPageView: React.FC<SettingsPageViewProps> = ({
  initialTab,
  settings,
  allFilms,
  platformsCount,
  storageMode,
  cloudMeta,
  isSyncingCloud,
  pendingCloudSync,
  lastSyncNote,
  userEmail,
  isCuratorAdmin,
  checkProgress,
  discoveryProgress,
  discoveryStatus,
  onUpdateSettings,
  onRunCheckStale,
  onRunCheckAll,
  onAbortCheck,
  onRunAutoDiscovery,
  onAbortDiscovery,
  onPurgeBlockedStudios,
  onGoogleLogin,
  onGoogleLogout,
  onSyncNow,
  onSeedPlatformsToFirestore,
  onFirebaseConfigChanged,
  onExportJson,
  onImportJson,
  onOpenFilmInfo,
  onSearchAgain,
  onRestoreFilm,
  onDeleteFilm,
}) => {
  const [tab, setTab] = useState<'taal' | 'controle' | 'firebase'>(initialTab);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('auto');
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
  const cartoonCount = allFilms.filter((f) => f.isCartoon).length;

  const progressPct =
    checkProgress.total > 0 ? Math.round((checkProgress.checked / checkProgress.total) * 100) : 0;

  const discoveryPct =
    discoveryProgress.targetCount > 0
      ? Math.min(100, Math.round((discoveryProgress.added / discoveryProgress.targetCount) * 100))
      : 0;

  const nextRotationTopic =
    DISCOVERY_TOPICS[(discoveryStatus.nextTopicIndex || 0) % DISCOVERY_TOPICS.length];

  const intervalHours = Math.max(1, settings.autoDiscoverIntervalHours || 24);
  const nextScheduledLabel = (() => {
    if (!settings.autoDiscoverEnabled) return 'Uitgeschakeld';
    if (!isCuratorAdmin) return 'Zodra beheerder is ingelogd';
    if (!discoveryStatus.lastRunAt) return 'Direct bij openen (nog niet gedraaid)';
    const nextMs = discoveryStatus.lastRunAt + intervalHours * 60 * 60 * 1000;
    if (nextMs <= Date.now()) return 'Direct bij openen (achterstallig)';
    return formatDutchTimestamp(nextMs);
  })();

  const latestSyncEpoch = Math.max(
    cloudMeta?.filmsLastUpdated || 0,
    cloudMeta?.platformsLastUpdated || 0
  );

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
          Beheer taal- en ondertitelingsregels, periodieke beschikbaarheidscontrole, bureaublad-app
          en Firebase Firestore-koppeling.
        </p>
      </div>

      {/* App-icoon & bureaublad-installatie */}
      <PWAInstallSettingsCard />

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
          {/* AUTOMATISCH FILMS ZOEKEN & DATABASE VULLEN (BEHEERDER) */}
          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2">
                  <FilmIcon className="w-5 h-5 text-[#e2b659]" />
                  <h2 className="font-serif-cinema text-xl text-[#f5efe6]">
                    Automatisch films zoeken &amp; database vullen
                  </h2>
                </div>
                <p className="text-sm text-[#b5a795] leading-relaxed">
                  Zoekt automatisch in publieke domein-archieven naar nieuwe films en cartoons,
                  controleert eerst live of elke film echt afspeelbaar is en slaat goedgekeurde
                  films direct op in Firebase. Loopt automatisch zodra je als beheerder bent
                  ingelogd en het gekozen interval verstreken is, of direct op verzoek.
                </p>
              </div>
              {!isCuratorAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    void onGoogleLogin();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] whitespace-nowrap cursor-pointer self-start"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Inloggen als beheerder</span>
                </button>
              )}
            </div>

            {/* Laatste stand van zaken */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
                <span className="text-[#b5a795] block">Stand database</span>
                <span className="text-[#f5efe6] font-semibold mt-0.5 block">
                  {allFilms.length} films ({cartoonCount} cartoons)
                </span>
              </div>

              <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
                <span className="text-[#b5a795] block">Laatste zoekronde</span>
                <span className="text-[#f5efe6] font-semibold mt-0.5 block">
                  {discoveryStatus.lastRunAt
                    ? formatDutchTimestamp(discoveryStatus.lastRunAt)
                    : 'Nog niet uitgevoerd'}
                </span>
                {discoveryStatus.lastRunMode && (
                  <span className="text-[11px] text-[#b5a795] block mt-0.5">
                    {discoveryStatus.lastRunMode === 'auto' ? 'Automatisch' : 'Handmatig'} ·{' '}
                    {discoveryStatus.lastTopicLabel}
                  </span>
                )}
              </div>

              <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
                <span className="text-[#b5a795] inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#e2b659]" />
                  <span>Volgende gepland</span>
                </span>
                <span className="text-[#e2b659] font-semibold mt-0.5 block">
                  {nextScheduledLabel}
                </span>
                <span className="text-[11px] text-[#b5a795] block mt-0.5">
                  Volgende genre: {nextRotationTopic.label}
                </span>
              </div>

              <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
                <span className="text-[#b5a795] block">Laatste resultaat</span>
                <span className="text-emerald-400 font-semibold mt-0.5 block">
                  +{discoveryStatus.lastAdded} toegevoegd ({discoveryStatus.lastScanned} gescand)
                </span>
                <span className="text-[11px] text-[#b5a795] block mt-0.5">
                  Totaal {discoveryStatus.totalRuns} rondes · +{discoveryStatus.totalAddedAllTime}{' '}
                  gevonden
                </span>
              </div>
            </div>

            {/* Planning & Beheerder-bediening */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end pt-1">
              <label className="flex items-center gap-2.5 text-sm text-[#f5efe6] cursor-pointer sm:col-span-3">
                <input
                  type="checkbox"
                  checked={settings.autoDiscoverEnabled}
                  onChange={(e) => onUpdateSettings({ autoDiscoverEnabled: e.target.checked })}
                />
                <span>
                  Automatisch zoeken &amp; vullen inschakelen (draait op de achtergrond wanneer de
                  beheerder is ingelogd)
                </span>
              </label>

              <label className="space-y-1 text-xs text-[#b5a795]">
                <span>Zoekfrequentie (schema)</span>
                <select
                  value={settings.autoDiscoverIntervalHours}
                  onChange={(e) =>
                    onUpdateSettings({
                      autoDiscoverIntervalHours: Number(e.target.value) || 24,
                    })
                  }
                  className="w-full px-3 py-2 text-sm"
                >
                  <option value={6}>Elke 6 uur</option>
                  <option value={12}>Elke 12 uur</option>
                  <option value={24}>Elke 24 uur (1x per dag)</option>
                  <option value={72}>Elke 3 dagen</option>
                  <option value={168}>Elke 7 dagen (wekelijks)</option>
                </select>
              </label>

              <label className="space-y-1 text-xs text-[#b5a795]">
                <span>Genre voor directe zoekronde</span>
                <select
                  value={selectedTopicId}
                  onChange={(e) => setSelectedTopicId(e.target.value)}
                  className="w-full px-3 py-2 text-sm"
                >
                  <option value="auto">
                    Automatische rotatie ({nextRotationTopic.label})
                  </option>
                  {DISCOVERY_TOPICS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs text-[#b5a795]">
                <span>Nieuwe films per ronde</span>
                <select
                  value={settings.autoDiscoverBatchLimit}
                  onChange={(e) =>
                    onUpdateSettings({
                      autoDiscoverBatchLimit: Number(e.target.value) || 10,
                    })
                  }
                  className="w-full px-3 py-2 text-sm"
                >
                  <option value={5}>5 nieuwe films</option>
                  <option value={10}>10 nieuwe films</option>
                  <option value={15}>15 nieuwe films</option>
                  <option value={20}>20 nieuwe films</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {!discoveryProgress.running ? (
                  <button
                    type="button"
                    disabled={!isCuratorAdmin}
                    onClick={() => {
                      void onRunAutoDiscovery({ topicId: selectedTopicId, mode: 'manual' });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Nu zoeken &amp; database vullen</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onAbortDiscovery}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-900/60 border border-rose-500/50 text-xs text-rose-100 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop zoeken</span>
                  </button>
                )}
              </div>

              {!isCuratorAdmin && (
                <span className="text-xs text-[#b5a795]">
                  Alleen de ingelogde beheerder (<span className="text-[#f5efe6]">petran.han@gmail.com</span>) kan actief de database vullen.
                </span>
              )}
            </div>

            {/* Live voortgang tijdens zoeken */}
            {discoveryProgress.running && (
              <div className="pt-2 space-y-2.5 border-t border-[#332922]">
                <div className="flex items-center justify-between text-xs text-[#b5a795]">
                  <span className="truncate">
                    Zoeken in <strong className="text-[#f5efe6]">{discoveryProgress.topicLabel}</strong>
                    {discoveryProgress.currentTitle ? ` · controleren: ${discoveryProgress.currentTitle}` : ''}
                  </span>
                  <span className="font-mono-cinema text-[#e2b659] tabular-nums shrink-0">
                    +{discoveryProgress.added}/{discoveryProgress.targetCount} ({discoveryPct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#1e1713] overflow-hidden">
                  <div
                    className="h-full bg-[#e2b659] transition-all duration-300"
                    style={{ width: `${Math.max(6, discoveryPct)}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                  <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3 py-2">
                    <span className="text-[#b5a795] block">Gescand</span>
                    <span className="text-[#f5efe6] font-semibold">{discoveryProgress.scanned}</span>
                  </div>
                  <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3 py-2">
                    <span className="text-[#b5a795] block">Goedgekeurd</span>
                    <span className="text-emerald-400 font-semibold">{discoveryProgress.added}</span>
                  </div>
                  <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3 py-2">
                    <span className="text-[#b5a795] block">Onafspeelbaar overgeslagen</span>
                    <span className="text-amber-400 font-semibold">
                      {discoveryProgress.skippedUnplayable}
                    </span>
                  </div>
                  <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3 py-2">
                    <span className="text-[#b5a795] block">Al aanwezig / taal</span>
                    <span className="text-[#b5a795] font-semibold">
                      {discoveryProgress.skippedExisting + discoveryProgress.skippedLanguage}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Laatst gevonden & toegevoegde films */}
            {discoveryStatus.lastError && (
              <div className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
                Laatste foutmelding: {discoveryStatus.lastError}
              </div>
            )}

            {discoveryStatus.lastAddedFilms.length > 0 && (
              <div className="pt-3 border-t border-[#332922] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#b5a795]">
                  <span className="text-[#f5efe6] font-medium">
                    Laatst toegevoegd ({discoveryStatus.lastAddedFilms.length}):
                  </span>
                  <span>
                    Overgeslagen: {discoveryStatus.lastSkippedExisting} al aanwezig ·{' '}
                    {discoveryStatus.lastSkippedUnplayable} onafspeelbaar ·{' '}
                    {discoveryStatus.lastSkippedLanguage} taalfilter
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {discoveryStatus.lastAddedFilms.map((item) => {
                    const full = allFilms.find((f) => f.id === item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (full) onOpenFilmInfo(full);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] hover:text-[#e2b659] transition-colors cursor-pointer"
                      >
                        {item.title}
                        {item.year ? ` (${item.year})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="font-serif-cinema text-xl text-[#f5efe6]">
                Periodieke Beschikbaarheidscontrole
              </h2>
              <p className="text-sm text-[#b5a795] mt-1 leading-relaxed">
                Controleert automatisch en regelmatig of films in de database nog bestaan en echt
                afspeelbaar zijn. Werkt een film niet meer? Dan wordt die direct automatisch uit de
                database verwijderd.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <label className="flex items-center gap-2.5 text-sm text-[#f5efe6] cursor-pointer sm:col-span-3">
                <input
                  type="checkbox"
                  checked={settings.autoCheckEnabled}
                  onChange={(e) => onUpdateSettings({ autoCheckEnabled: e.target.checked })}
                />
                <span>
                  Automatisch en periodiek controleren op de achtergrond (onafspeelbare films
                  worden direct verwijderd)
                </span>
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
          {/* Automatische Cloud-opslag & Curator-beheer (zoals cartoonbios) */}
          <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2">
                  <Cloud className="w-5 h-5 text-[#e2b659]" />
                  <h2 className="font-serif-cinema text-xl text-[#f5efe6]">
                    Automatische Firebase-opslag
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-[#b5a795] leading-relaxed max-w-xl">
                  Alle films, platforms, tags en beschikbaarheidscontroles worden automatisch op de
                  achtergrond gesynchroniseerd met Firebase Firestore, met een snelle lokale cache
                  (IndexedDB) voor directe weergave.
                </p>
              </div>

              {userEmail ? (
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] whitespace-nowrap cursor-pointer self-start"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Uitloggen</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGoogleLogin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] whitespace-nowrap cursor-pointer self-start"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Inloggen als beheerder (Google)</span>
                </button>
              )}
            </div>

            {/* Statusoverzicht */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
                <span className="text-[#b5a795] block">Status</span>
                <span
                  className={`font-medium mt-0.5 block ${
                    storageMode === 'firebase-connected'
                      ? 'text-emerald-400'
                      : storageMode === 'firebase-readonly'
                      ? 'text-[#e2b659]'
                      : 'text-[#b5a795]'
                  }`}
                >
                  {isSyncingCloud
                    ? 'Synchroniseren…'
                    : storageMode === 'firebase-connected'
                    ? 'Automatisch actief'
                    : storageMode === 'firebase-readonly'
                    ? 'Alleen kijken'
                    : 'Lokaal (offline)'}
                </span>
              </div>

              <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
                <span className="text-[#b5a795] block">Index</span>
                <span className="text-[#f5efe6] font-medium mt-0.5 block">
                  {allFilms.length} films · {platformsCount} platforms
                </span>
              </div>

              <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
                <span className="text-[#b5a795] block">Laatste synchronisatie</span>
                <span className="text-[#f5efe6] font-medium mt-0.5 block">
                  {formatDutchTimestamp(latestSyncEpoch)}
                </span>
              </div>

              <div className="bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
                <span className="text-[#b5a795] block">Laatste controle</span>
                <span className="text-[#f5efe6] font-medium mt-0.5 block">
                  {formatDutchTimestamp(cloudMeta?.lastVerifiedAt)}
                </span>
              </div>
            </div>

            {/* Beheerder-account statusregel */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#b5a795] bg-[#120d0a] border border-[#332922] rounded-lg px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                {userEmail ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      Ingelogd als <strong className="text-[#f5efe6]">{userEmail}</strong>
                      {isCuratorAdmin ? ' · Beheerder-toegang actief' : ''}
                    </span>
                  </>
                ) : (
                  <span>
                    Iedereen kan zonder inloggen films kijken. Log in met Google als beheerder (
                    <strong className="text-[#f5efe6]">petran.han@gmail.com</strong> — geen apart
                    wachtwoord nodig) om wijzigingen en automatische opschoning blijvend in Firebase
                    op te slaan.
                  </span>
                )}
              </div>
              {(lastSyncNote || pendingCloudSync) && (
                <span className="text-[#e2b659] shrink-0">
                  {pendingCloudSync
                    ? 'Lokale wijzigingen wachten op cloud-sync'
                    : lastSyncNote}
                </span>
              )}
            </div>

            {/* Eenvoudige acties: Nu verversen/sync + Backup JSON */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#332922]">
              <button
                type="button"
                disabled={syncBusy || isSyncingCloud}
                onClick={async () => {
                  setSyncBusy(true);
                  try {
                    await onSyncNow();
                  } finally {
                    setSyncBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#e2b659] ${
                    syncBusy || isSyncingCloud ? 'animate-spin' : ''
                  }`}
                />
                <span>{userEmail ? 'Nu synchroniseren' : 'Ververs uit cloud'}</span>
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

          {/* Geavanceerd (ingeklapt zodat normale gebruikers niets hoeven in te stellen) */}
          <details className="bg-[#16110e] border border-[#332922] rounded-xl group">
            <summary className="px-5 py-4 flex items-center justify-between cursor-pointer list-none select-none">
              <div>
                <span className="font-serif-cinema text-base text-[#f5efe6] block">
                  Geavanceerd: gekoppeld Firebase-project, eigen configuratie &amp; Security Rules
                </span>
                <span className="text-xs text-[#b5a795]">
                  Project: <span className="font-mono-cinema">{fbInfo.projectId}</span> (
                  {fbInfo.isCustom ? 'Eigen project' : 'Automatisch geconfigureerd'})
                </span>
              </div>
              <ChevronDown className="w-4 h-4 text-[#b5a795] transition-transform group-open:rotate-180 shrink-0" />
            </summary>

            <div className="px-5 pb-5 pt-2 border-t border-[#332922] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#120d0a] border border-[#332922] rounded-lg px-4 py-3">
                <div className="text-xs text-[#b5a795]">
                  <span className="text-[#f5efe6] font-medium block">
                    Standaardplatforms opnieuw vullen
                  </span>
                  <span>
                    Voegt ontbrekende platforms uit de 29 gratis streamingdiensten toe en
                    synchroniseert direct op de achtergrond.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={async () => {
                    setSyncBusy(true);
                    try {
                      await onSeedPlatformsToFirestore();
                    } finally {
                      setSyncBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16110e] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5 text-[#e2b659]" />
                  <span>Herstel 29 platforms</span>
                </button>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-serif-cinema text-base text-[#f5efe6]">
                  Eigen firebaseConfig (JSON) plakken (optioneel)
                </h3>
                <p className="text-xs text-[#b5a795]">
                  Standaard is alles al op de achtergrond gekoppeld. Gebruik dit alleen als je een
                  eigen Firebase-project wilt koppelen.
                </p>
                <textarea
                  rows={5}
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

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif-cinema text-base text-[#f5efe6]">
                    Firestore Security Rules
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
                <pre className="p-3.5 rounded-lg bg-[#090706] border border-[#332922] text-[11px] font-mono-cinema text-[#b5a795] overflow-x-auto max-h-64 leading-relaxed">
                  {COPYABLE_FIRESTORE_RULES}
                </pre>
              </div>
            </div>
          </details>
        </div>
      )}
    </section>
  );
};
