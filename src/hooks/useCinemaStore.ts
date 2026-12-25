import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { RETIRED_DEAD_FILM_IDS, SEED_FILMS } from '../data/seedFilms';
import { SEED_PLATFORMS } from '../data/seedPlatforms';
import {
  DISCOVERY_TOPICS,
  checkFilmAvailability,
  runAutoDiscoverFilms,
  runBatchAvailabilityCheck,
} from '../services/archiveService';
import {
  CATALOG_SCHEMA_VERSION,
  checkIsCuratorAdmin,
  deleteSingleFilmFromCloud,
  deleteSinglePlatformFromCloud,
  initFirebaseClient,
  loadCatalogFromCloud,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuth,
  syncAvailabilityBatchToCloud,
  syncFullCatalogDiffToCloud,
  syncSingleFilmToCloud,
  syncSinglePlatformToCloud,
} from '../services/firebaseService';
import {
  DEFAULT_DISCOVERY_STATUS,
  DEFAULT_SETTINGS,
  idbDeleteFilm,
  idbGetAllFilms,
  idbGetAllPlatforms,
  idbGetMeta,
  idbPutFilm,
  idbSaveFilms,
  idbSavePlatforms,
  idbSetMeta,
} from '../services/indexedDb';
import {
  AppSettings,
  CloudSyncMeta,
  DiscoveryProgress,
  DiscoveryStatus,
  Film,
  LinkCheckProgress,
  Platform,
  StorageStatusMode,
} from '../types/cinema';
import {
  isBlockedStudio,
  isFilmAllowedByLanguage,
  normalizeTags,
  sanitizeFilm,
  sanitizePlatform,
} from '../utils/contentPolicy';

const INITIAL_PROGRESS: LinkCheckProgress = {
  running: false,
  total: 0,
  checked: 0,
  active: 0,
  unavailable: 0,
  unknown: 0,
  currentTitle: '',
};

const INITIAL_DISCOVERY_PROGRESS: DiscoveryProgress = {
  running: false,
  topicLabel: '',
  scanned: 0,
  verified: 0,
  added: 0,
  skippedExisting: 0,
  skippedUnplayable: 0,
  skippedLanguage: 0,
  targetCount: 10,
  currentTitle: '',
};

const PERIODIC_CHECK_MS = 30 * 60 * 1000; // Every 30 minutes while app stays open
const PERIODIC_DISCOVER_POLL_MS = 15 * 60 * 1000; // Re-check auto-discover schedule every 15 minutes

export const PENDING_PLAY_KEY = 'vfh_pending_play_film';

function mergeById<T extends { id: string }>(base: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of base) {
    if (!isBlockedStudio(item)) map.set(item.id, item);
  }
  for (const item of incoming) {
    if (!isBlockedStudio(item)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

export function navigateToPlay(film: Film): void {
  try {
    sessionStorage.setItem(PENDING_PLAY_KEY, JSON.stringify(film));
  } catch {
    // Fallback to query string ID only
  }
  window.location.href = `/index.html?play=${encodeURIComponent(film.id)}`;
}

export function navigateToProgramma(params: {
  tag?: string;
  categorie?: string;
  unavailable?: boolean;
}): void {
  const sp = new URLSearchParams();
  if (params.tag) sp.set('tag', params.tag);
  if (params.categorie) sp.set('categorie', params.categorie);
  if (params.unavailable) sp.set('unavailable', '1');
  const qs = sp.toString();
  window.location.href = qs ? `/programma.html?${qs}` : '/programma.html';
}

export function navigateToFilmzoeker(query: string): void {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  window.location.href = `/filmzoeker.html${qs}`;
}

export function useCinemaStore(options?: { enableBackgroundCheck?: boolean }) {
  const enableBackgroundCheck = options?.enableBackgroundCheck ?? false;

  const [films, setFilms] = useState<Film[]>(() => SEED_FILMS.filter((f) => !isBlockedStudio(f)));
  const [platforms, setPlatforms] = useState<Platform[]>(() =>
    SEED_PLATFORMS.filter((p) => !isBlockedStudio(p))
  );
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [playlist, setPlaylist] = useState<string[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [isCuratorAdmin, setIsCuratorAdmin] = useState<boolean>(false);
  const [firebaseOnline, setFirebaseOnline] = useState<boolean>(false);
  const [cloudMeta, setCloudMeta] = useState<CloudSyncMeta | null>(null);
  const [pendingCloudSync, setPendingCloudSync] = useState<boolean>(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [lastSyncNote, setLastSyncNote] = useState<string | null>(null);
  const [seedingPlatforms, setSeedingPlatforms] = useState<boolean>(false);
  const [hydrated, setHydrated] = useState<boolean>(false);

  const [infoFilmId, setInfoFilmId] = useState<string | null>(null);
  const [checkProgress, setCheckProgress] = useState<LinkCheckProgress>(INITIAL_PROGRESS);
  const [discoveryProgress, setDiscoveryProgress] = useState<DiscoveryProgress>(
    INITIAL_DISCOVERY_PROGRESS
  );
  const [discoveryStatus, setDiscoveryStatus] = useState<DiscoveryStatus>(
    DEFAULT_DISCOVERY_STATUS
  );

  const filmsRef = useRef<Film[]>(films);
  const platformsRef = useRef<Platform[]>(platforms);
  const cloudMetaRef = useRef<CloudSyncMeta | null>(cloudMeta);
  const discoveryStatusRef = useRef<DiscoveryStatus>(discoveryStatus);
  const discoveryRunningRef = useRef<boolean>(false);
  const abortDiscoverRef = useRef<boolean>(false);
  const isCuratorAdminRef = useRef<boolean>(false);
  const needsInitialSeedRef = useRef<boolean>(false);
  const needsDeletePruneRef = useRef<boolean>(false);
  const autoReconciledUidRef = useRef<string | null>(null);
  const abortCheckRef = useRef<boolean>(false);
  const autoCheckedOnceRef = useRef<boolean>(false);

  useEffect(() => {
    filmsRef.current = films;
  }, [films]);

  useEffect(() => {
    platformsRef.current = platforms;
  }, [platforms]);

  useEffect(() => {
    cloudMetaRef.current = cloudMeta;
  }, [cloudMeta]);

  useEffect(() => {
    discoveryStatusRef.current = discoveryStatus;
  }, [discoveryStatus]);

  useEffect(() => {
    isCuratorAdminRef.current = isCuratorAdmin;
  }, [isCuratorAdmin]);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const persistCloudMeta = useCallback((nextMeta: CloudSyncMeta | null) => {
    if (!nextMeta) return;
    setCloudMeta(nextMeta);
    cloudMetaRef.current = nextMeta;
    void idbSetMeta('cloudMeta', nextMeta);
  }, []);

  const markPendingSync = useCallback((pending: boolean) => {
    setPendingCloudSync(pending);
    void idbSetMeta('pendingCloudSync', pending);
  }, []);

  const storageMode: StorageStatusMode = useMemo(() => {
    if (!firebaseOnline) return 'local-only';
    if (user && user.emailVerified) return 'firebase-connected';
    return 'firebase-readonly';
  }, [firebaseOnline, user]);

  /**
   * Quota-efficient background cloud loader (1-read /vrijefilmhuis_meta/main fast path).
   */
  const loadFromFirestore = useCallback(
    async (opts?: { forceRefresh?: boolean }) => {
      setIsSyncingCloud(true);
      try {
        const res = await loadCatalogFromCloud({
          localMeta: cloudMetaRef.current,
          localFilms: filmsRef.current,
          localPlatforms: platformsRef.current,
          forceRefresh: opts?.forceRefresh ?? false,
        });

        setFirebaseOnline(res.online);
        if (!res.online) return;

        if (res.needsInitialSeed) {
          needsInitialSeedRef.current = true;
          if (res.remoteMeta && res.remoteMeta.schemaVersion < CATALOG_SCHEMA_VERSION) {
            needsDeletePruneRef.current = true;
          }
        }

        if (res.cacheHit && res.remoteMeta) {
          persistCloudMeta(res.remoteMeta);
          setLastSyncNote('Actueel via slimme cache');
          return;
        }

        if (res.films && res.films.length > 0) {
          setFilms((prev) => {
            const cleanRemote = res.films!.filter((f) => !RETIRED_DEAD_FILM_IDS.has(f.id));
            const merged = mergeById(prev, cleanRemote).filter(
              (f) => !RETIRED_DEAD_FILM_IDS.has(f.id)
            );
            filmsRef.current = merged;
            void idbSaveFilms(merged);
            return merged;
          });
        }
        if (res.platforms && res.platforms.length > 0) {
          setPlatforms((prev) => {
            const merged = mergeById(prev, res.platforms!);
            platformsRef.current = merged;
            void idbSavePlatforms(merged);
            return merged;
          });
        }
        if (res.remoteMeta) {
          persistCloudMeta(res.remoteMeta);
          setLastSyncNote('Catalogus bijgewerkt vanuit Firebase');
        }
      } catch {
        // Keep local IndexedDB cache intact
      } finally {
        setIsSyncingCloud(false);
      }
    },
    [persistCloudMeta]
  );

  // Silent background reconciliation: pushes verified catalog, removes retired/deleted films, flushes queued edits
  const runBackgroundReconcile = useCallback(
    async (opts?: { forceToast?: boolean; allowDeletes?: boolean }) => {
      if (!firebaseOnline || !user?.emailVerified) return;
      setIsSyncingCloud(true);
      try {
        const result = await syncFullCatalogDiffToCloud({
          films: filmsRef.current,
          platforms: platformsRef.current,
          prevMeta: cloudMetaRef.current,
          isCuratorAdmin: isCuratorAdminRef.current,
          allowDeletes: opts?.allowDeletes ?? needsDeletePruneRef.current,
        });
        if (result.synced && result.meta) {
          persistCloudMeta(result.meta);
          needsInitialSeedRef.current = false;
          needsDeletePruneRef.current = false;
          markPendingSync(false);
          const totalChanges =
            result.writtenFilms +
            result.deletedFilms +
            result.writtenPlatforms +
            result.deletedPlatforms;
          const summary =
            totalChanges > 0
              ? `Automatisch gesynchroniseerd (${result.writtenFilms} films bijgewerkt${
                  result.deletedFilms > 0 ? `, ${result.deletedFilms} verwijderd` : ''
                })`
              : 'Volledig synchroon met Firebase';
          setLastSyncNote(summary);
          if (opts?.forceToast) {
            showToast(summary);
          }
        }
      } catch {
        // Silent failure: local IndexedDB remains authoritative until next attempt
      } finally {
        setIsSyncingCloud(false);
      }
    },
    [firebaseOnline, user, persistCloudMeta, markPendingSync, showToast]
  );

  // Boot: hydrate from IndexedDB immediately, strip any retired dead film IDs, subscribe to auth, check Firestore meta
  useEffect(() => {
    let active = true;
    initFirebaseClient();
    const unsubAuth = subscribeAuth((u) => {
      if (!active) return;
      setUser(u);
      if (!u) {
        setIsCuratorAdmin(false);
        autoReconciledUidRef.current = null;
        return;
      }
      void checkIsCuratorAdmin(u).then((isAdmin) => {
        if (active) setIsCuratorAdmin(isAdmin);
      });
    });

    (async () => {
      const [
        savedFilms,
        savedPlatforms,
        savedSettings,
        savedFavs,
        savedPlaylist,
        savedCloudMeta,
        savedPendingSync,
        savedSeedVersion,
        savedDiscoveryStatus,
      ] = await Promise.all([
        idbGetAllFilms(),
        idbGetAllPlatforms(),
        idbGetMeta<AppSettings>('settings', DEFAULT_SETTINGS),
        idbGetMeta<string[]>('favorites', []),
        idbGetMeta<string[]>('playlist', []),
        idbGetMeta<CloudSyncMeta | null>('cloudMeta', null),
        idbGetMeta<boolean>('pendingCloudSync', false),
        idbGetMeta<number>('seedCatalogVersion', 1),
        idbGetMeta<DiscoveryStatus>('discoveryStatus', DEFAULT_DISCOVERY_STATUS),
      ]);

      if (!active) return;

      const cleanSeedFilms = SEED_FILMS.filter((f) => !isBlockedStudio(f));
      const hadDeadIds = savedFilms.some((f) => RETIRED_DEAD_FILM_IDS.has(f.id));
      const needsSeedMigration = savedSeedVersion < CATALOG_SCHEMA_VERSION || hadDeadIds;

      const survivingSaved = savedFilms.filter(
        (f) => !isBlockedStudio(f) && !RETIRED_DEAD_FILM_IDS.has(f.id)
      );

      const mergedFilms =
        savedFilms.length === 0
          ? cleanSeedFilms
          : needsSeedMigration
          ? mergeById(cleanSeedFilms, survivingSaved)
          : survivingSaved;

      const mergedPlatforms =
        savedPlatforms.length > 0
          ? savedPlatforms.filter((p) => !isBlockedStudio(p))
          : SEED_PLATFORMS.filter((p) => !isBlockedStudio(p));

      const cleanFavs = savedFavs.filter((id) => !RETIRED_DEAD_FILM_IDS.has(id));
      const cleanPlaylist = savedPlaylist.filter((id) => !RETIRED_DEAD_FILM_IDS.has(id));
      const hydratedDiscovery = { ...DEFAULT_DISCOVERY_STATUS, ...savedDiscoveryStatus };

      filmsRef.current = mergedFilms;
      platformsRef.current = mergedPlatforms;
      cloudMetaRef.current = savedCloudMeta;
      discoveryStatusRef.current = hydratedDiscovery;

      setFilms(mergedFilms);
      setPlatforms(mergedPlatforms);
      setSettings({ ...DEFAULT_SETTINGS, ...savedSettings });
      setFavorites(new Set(cleanFavs));
      setPlaylist(cleanPlaylist);
      setCloudMeta(savedCloudMeta);
      setDiscoveryStatus(hydratedDiscovery);

      if (savedFilms.length === 0 || needsSeedMigration) {
        void idbSaveFilms(mergedFilms);
        void idbSetMeta('seedCatalogVersion', CATALOG_SCHEMA_VERSION);
        if (cleanFavs.length !== savedFavs.length) void idbSetMeta('favorites', cleanFavs);
        if (cleanPlaylist.length !== savedPlaylist.length)
          void idbSetMeta('playlist', cleanPlaylist);
        if (needsSeedMigration) {
          needsInitialSeedRef.current = true;
          needsDeletePruneRef.current = true;
          setPendingCloudSync(true);
          void idbSetMeta('pendingCloudSync', true);
        }
      } else {
        setPendingCloudSync(Boolean(savedPendingSync));
      }

      if (savedPlatforms.length === 0) void idbSavePlatforms(mergedPlatforms);

      setHydrated(true);
      await loadFromFirestore();
    })();

    return () => {
      active = false;
      unsubAuth();
    };
  }, [loadFromFirestore]);

  // Automatic background cloud initialization / flush once verified user is online & hydrated
  useEffect(() => {
    if (!hydrated || !firebaseOnline || !user?.emailVerified) return;

    const shouldReconcile =
      needsInitialSeedRef.current ||
      pendingCloudSync ||
      !cloudMetaRef.current ||
      cloudMetaRef.current.schemaVersion < CATALOG_SCHEMA_VERSION ||
      (cloudMetaRef.current.filmsCount === 0 && filmsRef.current.length > 0) ||
      (cloudMetaRef.current.platformsCount === 0 && platformsRef.current.length > 0);

    if (!shouldReconcile) return;
    if (autoReconciledUidRef.current === user.uid && !pendingCloudSync) return;

    autoReconciledUidRef.current = user.uid;
    void runBackgroundReconcile();
  }, [hydrated, firebaseOnline, user, isCuratorAdmin, pendingCloudSync, runBackgroundReconcile]);

  const eligibleFilms = useMemo(
    () =>
      films.filter(
        (f) =>
          !isBlockedStudio(f) &&
          !RETIRED_DEAD_FILM_IDS.has(f.id) &&
          f.status !== 'unavailable' &&
          isFilmAllowedByLanguage(f, settings)
      ),
    [films, settings]
  );

  const excludedByLanguageCount = films.length - eligibleFilms.length;

  const cartoons = useMemo(
    () => eligibleFilms.filter((f) => f.isCartoon),
    [eligibleFilms]
  );

  const favoriteFilms = useMemo(
    () => films.filter((f) => favorites.has(f.id) && !isBlockedStudio(f)),
    [films, favorites]
  );

  const playlistFilms = useMemo(() => {
    const map = new Map(films.map((f) => [f.id, f]));
    return playlist.map((id) => map.get(id)).filter((f): f is Film => Boolean(f));
  }, [films, playlist]);

  const infoFilm = useMemo(
    () => films.find((f) => f.id === infoFilmId) || null,
    [films, infoFilmId]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void idbSetMeta('settings', next);
      return next;
    });
  }, []);

  const saveFilm = useCallback(
    async (rawFilm: Film, markCheckedNow = false) => {
      if (isBlockedStudio(rawFilm)) {
        showToast('Geblokkeerde studio (Mosfilm/Lenfilm/5tvrussia) geweigerd.');
        return;
      }
      const clean = sanitizeFilm(rawFilm, user?.uid || 'local');
      let nextCount = filmsRef.current.length;
      setFilms((prev) => {
        const idx = prev.findIndex((f) => f.id === clean.id);
        const next = idx >= 0 ? prev.map((f) => (f.id === clean.id ? clean : f)) : [clean, ...prev];
        filmsRef.current = next;
        nextCount = next.length;
        return next;
      });
      await idbPutFilm(clean);

      if (user?.emailVerified && firebaseOnline) {
        try {
          const nextMeta = await syncSingleFilmToCloud({
            film: clean,
            totalFilmsCount: nextCount,
            prevMeta: cloudMetaRef.current,
            platformsCount: platformsRef.current.length,
            isCuratorAdmin: isCuratorAdminRef.current,
            markCheckedNow,
          });
          if (nextMeta) persistCloudMeta(nextMeta);
        } catch {
          markPendingSync(true);
        }
      } else {
        markPendingSync(true);
      }
    },
    [user, firebaseOnline, showToast, persistCloudMeta, markPendingSync]
  );

  /**
   * Playability gate: checks that a film genuinely exists AND has a playable video
   * stream BEFORE admitting it into the database (IndexedDB + Firestore).
   */
  const addFilmWithVerification = useCallback(
    async (rawFilm: Film): Promise<boolean> => {
      if (isBlockedStudio(rawFilm)) {
        showToast('Geblokkeerde studio (Mosfilm/Lenfilm/5tvrussia) geweigerd.');
        return false;
      }
      showToast(`Afspeelbaarheid controleren van "${rawFilm.title}"…`);
      const check = await checkFilmAvailability(rawFilm);
      if (check.outcome === 'unavailable') {
        showToast(
          `"${rawFilm.title}" bestaat niet meer of is niet afspeelbaar en wordt niet in de database opgenomen.`
        );
        return false;
      }

      const nowIso = new Date().toISOString();
      await saveFilm(
        {
          ...rawFilm,
          status: 'active',
          lastCheckedAt: nowIso,
          checkHttpStatus: check.httpStatus,
          updatedAt: nowIso,
        },
        true
      );
      showToast(`"${rawFilm.title}" gecontroleerd en toegevoegd aan de database.`);
      return true;
    },
    [saveFilm, showToast]
  );

  const deleteFilm = useCallback(
    async (filmId: string, opts?: { silent?: boolean }) => {
      let nextCount = filmsRef.current.length;
      setFilms((prev) => {
        const next = prev.filter((f) => f.id !== filmId);
        filmsRef.current = next;
        nextCount = next.length;
        return next;
      });
      setPlaylist((prev) => {
        const next = prev.filter((id) => id !== filmId);
        void idbSetMeta('playlist', next);
        return next;
      });
      setFavorites((prev) => {
        if (!prev.has(filmId)) return prev;
        const next = new Set(prev);
        next.delete(filmId);
        void idbSetMeta('favorites', Array.from(next));
        return next;
      });
      await idbDeleteFilm(filmId);

      if (user?.emailVerified && firebaseOnline) {
        try {
          const nextMeta = await deleteSingleFilmFromCloud({
            filmId,
            totalFilmsCount: nextCount,
            prevMeta: cloudMetaRef.current,
            platformsCount: platformsRef.current.length,
            isCuratorAdmin: isCuratorAdminRef.current,
          });
          if (nextMeta) persistCloudMeta(nextMeta);
        } catch {
          needsDeletePruneRef.current = true;
          markPendingSync(true);
        }
      } else {
        needsDeletePruneRef.current = true;
        markPendingSync(true);
      }
      if (!opts?.silent) {
        showToast('Film verwijderd uit de database.');
      }
    },
    [user, firebaseOnline, showToast, persistCloudMeta, markPendingSync]
  );

  const removeUnplayableFilm = useCallback(
    async (film: Film) => {
      await deleteFilm(film.id, { silent: true });
      showToast(
        `"${film.title}" is niet meer afspeelbaar en is automatisch uit de database verwijderd.`
      );
    },
    [deleteFilm, showToast]
  );

  const restoreFilm = useCallback(
    async (filmId: string) => {
      const target = filmsRef.current.find((f) => f.id === filmId);
      if (!target) return;
      await saveFilm({
        ...target,
        status: 'active',
        updatedAt: new Date().toISOString(),
      });
      showToast(`"${target.title}" hersteld naar actief.`);
    },
    [saveFilm, showToast]
  );

  const addTagToFilm = useCallback(
    async (filmId: string, newTag: string) => {
      const target = filmsRef.current.find((f) => f.id === filmId);
      if (!target) return;
      const { tags, tagsLower } = normalizeTags([...target.tags, newTag]);
      await saveFilm({
        ...target,
        tags,
        tagsLower,
        updatedAt: new Date().toISOString(),
      });
      showToast(`Tag "${newTag}" toegevoegd.`);
    },
    [saveFilm, showToast]
  );

  const toggleFavorite = useCallback((filmId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(filmId)) next.delete(filmId);
      else next.add(filmId);
      void idbSetMeta('favorites', Array.from(next));
      return next;
    });
  }, []);

  const togglePlaylist = useCallback((filmId: string) => {
    setPlaylist((prev) => {
      const exists = prev.includes(filmId);
      const next = exists ? prev.filter((id) => id !== filmId) : [...prev, filmId];
      void idbSetMeta('playlist', next);
      return next;
    });
  }, []);

  const clearPlaylist = useCallback(() => {
    setPlaylist([]);
    void idbSetMeta('playlist', []);
  }, []);

  /**
   * Availability checker that AUTOMATICALLY REMOVES any film that no longer exists
   * or has no playable video stream (both locally and in Firebase Firestore).
   */
  const runAvailabilityCheck = useCallback(
    async (targetFilms: Film[], silent = false) => {
      if (checkProgress.running) return;
      if (targetFilms.length === 0) {
        if (!silent) showToast('Alle films zijn recent al gecontroleerd.');
        return;
      }

      abortCheckRef.current = false;
      const batchUpdates: Array<{
        film: Film;
        status: Film['status'];
        checkHttpStatus: number | null;
      }> = [];
      const deleteIds: string[] = [];

      const result = await runBatchAvailabilityCheck(
        targetFilms,
        settings.checkBatchSize,
        async (filmId, status, httpStatus) => {
          const nowIso = new Date().toISOString();

          if (status === 'unavailable') {
            // Auto-prune dead/unplayable film from state, IndexedDB, playlist & favorites
            deleteIds.push(filmId);
            setFilms((prev) => {
              const next = prev.filter((f) => f.id !== filmId);
              filmsRef.current = next;
              return next;
            });
            setPlaylist((prev) => {
              if (!prev.includes(filmId)) return prev;
              const next = prev.filter((id) => id !== filmId);
              void idbSetMeta('playlist', next);
              return next;
            });
            setFavorites((prev) => {
              if (!prev.has(filmId)) return prev;
              const next = new Set(prev);
              next.delete(filmId);
              void idbSetMeta('favorites', Array.from(next));
              return next;
            });
            await idbDeleteFilm(filmId);
            return;
          }

          let updatedFilm: Film | null = null;
          setFilms((prev) => {
            const next = prev.map((f) => {
              if (f.id !== filmId) return f;
              updatedFilm = {
                ...f,
                status,
                lastCheckedAt: nowIso,
                checkHttpStatus: httpStatus,
                updatedAt: nowIso,
              };
              return updatedFilm;
            });
            filmsRef.current = next;
            if (updatedFilm) void idbPutFilm(updatedFilm);
            return next;
          });
          if (updatedFilm) {
            batchUpdates.push({ film: updatedFilm, status, checkHttpStatus: httpStatus });
          }
        },
        (progress) => setCheckProgress(progress),
        () => abortCheckRef.current
      );

      // Commit all availability updates + deletions + meta timestamp in ONE atomic writeBatch
      if (batchUpdates.length > 0 || deleteIds.length > 0) {
        if (user?.emailVerified && firebaseOnline) {
          try {
            const nextMeta = await syncAvailabilityBatchToCloud({
              checkedUpdates: batchUpdates,
              deleteIds,
              totalFilmsCount: filmsRef.current.length,
              platformsCount: platformsRef.current.length,
              prevMeta: cloudMetaRef.current,
              isCuratorAdmin: isCuratorAdminRef.current,
            });
            if (nextMeta) persistCloudMeta(nextMeta);
          } catch {
            if (deleteIds.length > 0) needsDeletePruneRef.current = true;
            markPendingSync(true);
          }
        } else {
          if (deleteIds.length > 0) needsDeletePruneRef.current = true;
          markPendingSync(true);
        }
      }

      if (!silent) {
        showToast(
          `Controle voltooid: ${result.active} afspeelbaar${
            deleteIds.length > 0
              ? `, ${deleteIds.length} onafspeelbare film(s) automatisch verwijderd`
              : ''
          }${result.unknown > 0 ? `, ${result.unknown} onbekend` : ''}.`
        );
      } else if (deleteIds.length > 0) {
        showToast(
          `${deleteIds.length} onafspeelbare film(s) zijn automatisch uit de database verwijderd.`
        );
      }
    },
    [
      checkProgress.running,
      settings.checkBatchSize,
      user,
      firebaseOnline,
      showToast,
      persistCloudMeta,
      markPendingSync,
    ]
  );

  const getStaleFilms = useCallback(() => {
    const cutoffMs = Date.now() - settings.checkIntervalDays * 24 * 60 * 60 * 1000;
    return filmsRef.current.filter((f) => {
      if (!f.lastCheckedAt) return true;
      const t = new Date(f.lastCheckedAt).getTime();
      return Number.isNaN(t) || t < cutoffMs;
    });
  }, [settings.checkIntervalDays]);

  // Automatic startup stale check + recurring periodic check every 30 minutes
  useEffect(() => {
    if (!enableBackgroundCheck || !hydrated || !settings.autoCheckEnabled) {
      return;
    }

    let startupTimer: number | null = null;
    if (!autoCheckedOnceRef.current) {
      startupTimer = window.setTimeout(() => {
        autoCheckedOnceRef.current = true;
        const stale = getStaleFilms();
        if (stale.length > 0) {
          void runAvailabilityCheck(stale.slice(0, Math.min(settings.checkBatchSize, 8)), true);
        }
      }, 4500);
    }

    const intervalId = window.setInterval(() => {
      const stale = getStaleFilms();
      if (stale.length > 0) {
        void runAvailabilityCheck(stale.slice(0, Math.min(settings.checkBatchSize, 8)), true);
      }
    }, PERIODIC_CHECK_MS);

    return () => {
      if (startupTimer) window.clearTimeout(startupTimer);
      window.clearInterval(intervalId);
    };
  }, [
    enableBackgroundCheck,
    hydrated,
    settings.autoCheckEnabled,
    settings.checkBatchSize,
    getStaleFilms,
    runAvailabilityCheck,
  ]);

  /**
   * Automatic & on-demand film discovery (beheerder):
   * Searches Internet Archive for new public-domain films/cartoons, verifies real playability,
   * adds them to IndexedDB and syncs them atomically to Firebase Firestore.
   */
  const runAutoDiscovery = useCallback(
    async (opts?: { topicId?: string; mode?: 'auto' | 'manual' }) => {
      if (discoveryRunningRef.current) return;
      const mode = opts?.mode || 'manual';

      if (mode === 'manual' && (!user?.emailVerified || !isCuratorAdminRef.current)) {
        showToast('Log eerst in met Google als beheerder om de database actief te vullen.');
        return;
      }

      discoveryRunningRef.current = true;
      abortDiscoverRef.current = false;

      const currentStatus = discoveryStatusRef.current;
      const explicitTopic =
        opts?.topicId && opts.topicId !== 'auto'
          ? DISCOVERY_TOPICS.find((t) => t.id === opts.topicId)
          : undefined;
      const topicIdx = currentStatus.nextTopicIndex % DISCOVERY_TOPICS.length;
      const chosenTopic = explicitTopic || DISCOVERY_TOPICS[topicIdx];
      const startPage = currentStatus.topicPages?.[chosenTopic.id] || 1;

      try {
        const result = await runAutoDiscoverFilms({
          topic: chosenTopic,
          startPage,
          targetCount: settings.autoDiscoverBatchLimit,
          existingIds: new Set(filmsRef.current.map((f) => f.id)),
          retiredIds: RETIRED_DEAD_FILM_IDS,
          settings,
          onProgress: (p) => setDiscoveryProgress(p),
          shouldAbort: () => abortDiscoverRef.current,
        });

        const ownerUid = user?.uid || 'local';
        const sanitizedNew = result.addedFilms.map((f) => sanitizeFilm(f, ownerUid));
        const prevFilms = filmsRef.current;

        if (sanitizedNew.length > 0) {
          const nextFilms = mergeById(sanitizedNew, prevFilms);
          filmsRef.current = nextFilms;
          setFilms(nextFilms);
          await idbSaveFilms(nextFilms);

          if (user?.emailVerified && firebaseOnline) {
            try {
              const syncRes = await syncFullCatalogDiffToCloud({
                films: nextFilms,
                platforms: platformsRef.current,
                previousFilms: prevFilms,
                previousPlatforms: platformsRef.current,
                prevMeta: cloudMetaRef.current,
                isCuratorAdmin: isCuratorAdminRef.current,
                markVerifiedNow: true,
              });
              if (syncRes.synced && syncRes.meta) {
                persistCloudMeta(syncRes.meta);
                markPendingSync(false);
              }
            } catch {
              markPendingSync(true);
            }
          } else {
            markPendingSync(true);
          }
        }

        const nextStatus: DiscoveryStatus = {
          lastRunAt: Date.now(),
          lastRunMode: mode,
          lastTopicLabel: result.topicLabel,
          nextTopicIndex: explicitTopic
            ? currentStatus.nextTopicIndex
            : (topicIdx + 1) % DISCOVERY_TOPICS.length,
          topicPages: {
            ...(currentStatus.topicPages || {}),
            [result.topicId]: result.nextPageForTopic,
          },
          lastScanned: result.scanned,
          lastAdded: sanitizedNew.length,
          lastSkippedExisting: result.skippedExisting,
          lastSkippedUnplayable: result.skippedUnplayable,
          lastSkippedLanguage: result.skippedLanguage,
          lastAddedFilms: sanitizedNew.slice(0, 15).map((f) => ({
            id: f.id,
            title: f.title,
            year: f.year,
          })),
          totalRuns: (currentStatus.totalRuns || 0) + 1,
          totalAddedAllTime: (currentStatus.totalAddedAllTime || 0) + sanitizedNew.length,
          lastError: null,
        };

        discoveryStatusRef.current = nextStatus;
        setDiscoveryStatus(nextStatus);
        await idbSetMeta('discoveryStatus', nextStatus);

        if (mode === 'manual' || sanitizedNew.length > 0) {
          showToast(
            sanitizedNew.length > 0
              ? `${sanitizedNew.length} nieuwe afspeelbare film(s) gevonden in "${result.topicLabel}" en opgeslagen.`
              : `Zoekronde "${result.topicLabel}" klaar: geen nieuwe afspeelbare films gevonden (${result.skippedUnplayable} onafspeelbaar overgeslagen).`
          );
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Onbekende fout tijdens zoeken';
        const failStatus: DiscoveryStatus = {
          ...discoveryStatusRef.current,
          lastRunAt: Date.now(),
          lastRunMode: mode,
          lastTopicLabel: chosenTopic.label,
          lastError: errMsg,
        };
        discoveryStatusRef.current = failStatus;
        setDiscoveryStatus(failStatus);
        void idbSetMeta('discoveryStatus', failStatus);
        setDiscoveryProgress(INITIAL_DISCOVERY_PROGRESS);
        if (mode === 'manual') {
          showToast(`Automatisch zoeken mislukt: ${errMsg}`);
        }
      } finally {
        discoveryRunningRef.current = false;
      }
    },
    [user, firebaseOnline, settings, persistCloudMeta, markPendingSync, showToast]
  );

  // Automatic scheduled discovery when signed in as beheerder (startup after 10s + 15-min poll)
  useEffect(() => {
    if (
      !enableBackgroundCheck ||
      !hydrated ||
      !settings.autoDiscoverEnabled ||
      !user?.emailVerified ||
      !isCuratorAdmin
    ) {
      return;
    }

    const intervalMs = Math.max(1, settings.autoDiscoverIntervalHours || 24) * 60 * 60 * 1000;

    const triggerIfDue = () => {
      if (discoveryRunningRef.current) return;
      const lastRunAt = discoveryStatusRef.current.lastRunAt;
      if (!lastRunAt || Date.now() - lastRunAt >= intervalMs) {
        void runAutoDiscovery({ mode: 'auto' });
      }
    };

    const startupTimer = window.setTimeout(triggerIfDue, 10_000);
    const pollId = window.setInterval(triggerIfDue, PERIODIC_DISCOVER_POLL_MS);

    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(pollId);
    };
  }, [
    enableBackgroundCheck,
    hydrated,
    settings.autoDiscoverEnabled,
    settings.autoDiscoverIntervalHours,
    user,
    isCuratorAdmin,
    runAutoDiscovery,
  ]);

  const checkSingleFilm = useCallback(
    async (film: Film) => {
      const res = await checkFilmAvailability(film);
      if (res.outcome === 'unavailable') {
        await deleteFilm(film.id, { silent: true });
        showToast(
          `"${film.title}" bestaat niet meer of is niet afspeelbaar en is uit de database verwijderd.`
        );
        return;
      }
      const nowIso = new Date().toISOString();
      await saveFilm(
        {
          ...film,
          status: res.status,
          lastCheckedAt: nowIso,
          checkHttpStatus: res.httpStatus,
          updatedAt: nowIso,
        },
        true
      );
      showToast(
        res.outcome === 'active'
          ? `"${film.title}" bestaat en is afspeelbaar.`
          : `Status van "${film.title}" kon tijdelijk niet worden bevestigd.`
      );
    },
    [deleteFilm, saveFilm, showToast]
  );

  const savePlatform = useCallback(
    async (rawPlat: Platform) => {
      if (isBlockedStudio(rawPlat)) {
        showToast('Geblokkeerde studio geweigerd.');
        return;
      }
      const clean = sanitizePlatform(rawPlat, user?.uid || 'local');
      let nextCount = platformsRef.current.length;
      setPlatforms((prev) => {
        const exists = prev.some((p) => p.id === clean.id);
        const next = exists ? prev.map((p) => (p.id === clean.id ? clean : p)) : [clean, ...prev];
        platformsRef.current = next;
        nextCount = next.length;
        void idbSavePlatforms(next);
        return next;
      });

      if (user?.emailVerified && firebaseOnline) {
        try {
          const nextMeta = await syncSinglePlatformToCloud({
            platform: clean,
            totalPlatformsCount: nextCount,
            filmsCount: filmsRef.current.length,
            prevMeta: cloudMetaRef.current,
            isCuratorAdmin: isCuratorAdminRef.current,
          });
          if (nextMeta) persistCloudMeta(nextMeta);
          showToast(`Platform "${clean.naam}" opgeslagen.`);
          return;
        } catch {
          markPendingSync(true);
        }
      } else {
        markPendingSync(true);
      }
      showToast(`Platform "${clean.naam}" opgeslagen.`);
    },
    [user, firebaseOnline, showToast, persistCloudMeta, markPendingSync]
  );

  const deletePlatform = useCallback(
    async (platformId: string) => {
      let nextCount = platformsRef.current.length;
      setPlatforms((prev) => {
        const next = prev.filter((p) => p.id !== platformId);
        platformsRef.current = next;
        nextCount = next.length;
        void idbSavePlatforms(next);
        return next;
      });
      if (user?.emailVerified && firebaseOnline) {
        try {
          const nextMeta = await deleteSinglePlatformFromCloud({
            platformId,
            totalPlatformsCount: nextCount,
            filmsCount: filmsRef.current.length,
            prevMeta: cloudMetaRef.current,
            isCuratorAdmin: isCuratorAdminRef.current,
          });
          if (nextMeta) persistCloudMeta(nextMeta);
        } catch {
          needsDeletePruneRef.current = true;
          markPendingSync(true);
        }
      } else {
        needsDeletePruneRef.current = true;
        markPendingSync(true);
      }
      showToast('Platform verwijderd.');
    },
    [user, firebaseOnline, showToast, persistCloudMeta, markPendingSync]
  );

  const seedPlatforms = useCallback(async () => {
    setSeedingPlatforms(true);
    try {
      const cleanSeed = SEED_PLATFORMS.filter((p) => !isBlockedStudio(p));
      const merged = mergeById(platformsRef.current, cleanSeed);
      platformsRef.current = merged;
      setPlatforms(merged);
      await idbSavePlatforms(merged);

      if (user?.emailVerified && firebaseOnline) {
        const res = await syncFullCatalogDiffToCloud({
          films: filmsRef.current,
          platforms: merged,
          prevMeta: cloudMetaRef.current,
          isCuratorAdmin: isCuratorAdminRef.current,
        });
        if (res.synced && res.meta) {
          persistCloudMeta(res.meta);
          markPendingSync(false);
        }
        showToast(`${cleanSeed.length} gratis platforms bijgewerkt.`);
      } else {
        markPendingSync(true);
        showToast(`${cleanSeed.length} gratis platforms hersteld in lokale cache.`);
      }
    } catch {
      markPendingSync(true);
      showToast('Platforms lokaal hersteld.');
    } finally {
      setSeedingPlatforms(false);
    }
  }, [user, firebaseOnline, showToast, persistCloudMeta, markPendingSync]);

  const syncAllToFirestore = useCallback(async () => {
    if (!firebaseOnline) {
      await loadFromFirestore({ forceRefresh: true });
      return;
    }
    if (!user?.emailVerified) {
      await loadFromFirestore({ forceRefresh: true });
      showToast('Catalogus ververst uit Firebase.');
      return;
    }
    await runBackgroundReconcile({ forceToast: true, allowDeletes: true });
  }, [firebaseOnline, user, loadFromFirestore, runBackgroundReconcile, showToast]);

  const purgeBlockedStudios = useCallback(async (): Promise<number> => {
    let removed = 0;
    const prevFilms = filmsRef.current;
    const prevPlatforms = platformsRef.current;
    const cleanFilms = prevFilms.filter((f) => {
      if (isBlockedStudio(f)) {
        removed += 1;
        return false;
      }
      return true;
    });
    const cleanPlatforms = prevPlatforms.filter((p) => {
      if (isBlockedStudio(p)) {
        removed += 1;
        return false;
      }
      return true;
    });
    if (removed > 0) {
      filmsRef.current = cleanFilms;
      platformsRef.current = cleanPlatforms;
      setFilms(cleanFilms);
      setPlatforms(cleanPlatforms);
      await Promise.all([idbSaveFilms(cleanFilms), idbSavePlatforms(cleanPlatforms)]);

      if (user?.emailVerified && firebaseOnline) {
        try {
          const res = await syncFullCatalogDiffToCloud({
            films: cleanFilms,
            platforms: cleanPlatforms,
            previousFilms: prevFilms,
            previousPlatforms: prevPlatforms,
            prevMeta: cloudMetaRef.current,
            isCuratorAdmin: isCuratorAdminRef.current,
            allowDeletes: true,
          });
          if (res.synced && res.meta) persistCloudMeta(res.meta);
        } catch {
          needsDeletePruneRef.current = true;
          markPendingSync(true);
        }
      } else {
        needsDeletePruneRef.current = true;
        markPendingSync(true);
      }
    }
    return removed;
  }, [user, firebaseOnline, persistCloudMeta, markPendingSync]);

  const exportJson = useCallback(() => {
    const payload = {
      app: 'Het Vrije Filmhuis Theater',
      exportedAt: new Date().toISOString(),
      films: filmsRef.current,
      platforms: platformsRef.current,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `het-vrije-filmhuis-index-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(
      `JSON-export gedownload (${filmsRef.current.length} films, ${platformsRef.current.length} platforms).`
    );
  }, [showToast]);

  const importJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as
          | Film[]
          | { films?: Partial<Film>[]; platforms?: Partial<Platform>[] };

        const rawFilms = Array.isArray(parsed) ? parsed : parsed.films || [];
        const rawPlatforms = Array.isArray(parsed) ? [] : parsed.platforms || [];

        let blockedCount = 0;
        let unplayableCount = 0;
        const candidateFilms: Film[] = [];
        for (const item of rawFilms) {
          if (isBlockedStudio(item)) {
            blockedCount += 1;
            continue;
          }
          candidateFilms.push(sanitizeFilm(item, user?.uid || 'local'));
        }

        // Verify playability before admitting imported films into the database
        const acceptedFilms: Film[] = [];
        for (let i = 0; i < candidateFilms.length; i += 6) {
          const chunk = candidateFilms.slice(i, i + 6);
          const checks = await Promise.all(
            chunk.map(async (f) => ({ film: f, check: await checkFilmAvailability(f) }))
          );
          const nowIso = new Date().toISOString();
          for (const { film, check } of checks) {
            if (check.outcome === 'unavailable') {
              unplayableCount += 1;
            } else {
              acceptedFilms.push({
                ...film,
                status: 'active',
                lastCheckedAt: nowIso,
                checkHttpStatus: check.httpStatus,
              });
            }
          }
        }

        const acceptedPlatforms: Platform[] = [];
        for (const item of rawPlatforms) {
          if (isBlockedStudio(item)) {
            blockedCount += 1;
            continue;
          }
          acceptedPlatforms.push(sanitizePlatform(item, user?.uid || 'local'));
        }

        const prevFilms = filmsRef.current;
        const prevPlatforms = platformsRef.current;
        let nextFilms = prevFilms;
        let nextPlatforms = prevPlatforms;

        if (acceptedFilms.length > 0) {
          nextFilms = mergeById(prevFilms, acceptedFilms);
          filmsRef.current = nextFilms;
          setFilms(nextFilms);
          await idbSaveFilms(nextFilms);
        }
        if (acceptedPlatforms.length > 0) {
          nextPlatforms = mergeById(prevPlatforms, acceptedPlatforms);
          platformsRef.current = nextPlatforms;
          setPlatforms(nextPlatforms);
          await idbSavePlatforms(nextPlatforms);
        }

        if (acceptedFilms.length > 0 || acceptedPlatforms.length > 0) {
          if (user?.emailVerified && firebaseOnline) {
            try {
              const res = await syncFullCatalogDiffToCloud({
                films: nextFilms,
                platforms: nextPlatforms,
                previousFilms: prevFilms,
                previousPlatforms: prevPlatforms,
                prevMeta: cloudMetaRef.current,
                isCuratorAdmin: isCuratorAdminRef.current,
              });
              if (res.synced && res.meta) persistCloudMeta(res.meta);
            } catch {
              markPendingSync(true);
            }
          } else {
            markPendingSync(true);
          }
        }

        showToast(
          `Geïmporteerd: ${acceptedFilms.length} afspeelbare films${
            acceptedPlatforms.length > 0 ? `, ${acceptedPlatforms.length} platforms` : ''
          }${unplayableCount > 0 ? ` (${unplayableCount} onafspeelbaar geweigerd)` : ''}${
            blockedCount > 0 ? ` (${blockedCount} geblokkeerde studio’s geweerd)` : ''
          }.`
        );
      } catch {
        showToast('JSON-import mislukt: ongeldig bestandsformaat.');
      }
    },
    [user, firebaseOnline, showToast, persistCloudMeta, markPendingSync]
  );

  const googleLogin = useCallback(async () => {
    setAuthBusy(true);
    try {
      const signedInUser = await signInWithGoogle();
      setUser(signedInUser);
      const isAdmin = await checkIsCuratorAdmin(signedInUser);
      setIsCuratorAdmin(isAdmin);
      isCuratorAdminRef.current = isAdmin;
      autoReconciledUidRef.current = null;
      showToast(
        isAdmin
          ? `Ingelogd als beheerder (${signedInUser.email}). Synchronisatie loopt op de achtergrond.`
          : `Ingelogd als ${signedInUser.email || signedInUser.displayName}.`
      );
      await loadFromFirestore();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-blocked') {
        showToast(
          'Pop-up geblokkeerd door je browser. Sta pop-ups toe voor deze site om met Google in te loggen.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast('Inlogvenster van Google is gesloten.');
      } else if (code === 'auth/unauthorized-domain') {
        showToast(
          'Dit domein staat nog niet op de geautoriseerde lijst in Firebase Authentication.'
        );
      } else if (code === 'auth/network-request-failed') {
        showToast('Geen netwerkverbinding met Google. Probeer het opnieuw.');
      } else {
        showToast('Inloggen met Google is mislukt. Probeer het opnieuw.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, [loadFromFirestore, showToast]);

  const googleLogout = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutGoogle();
      setUser(null);
      setIsCuratorAdmin(false);
      autoReconciledUidRef.current = null;
      showToast('Uitgelogd bij Google.');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  return {
    films,
    setFilms,
    platforms,
    settings,
    favorites,
    playlist,
    eligibleFilms,
    excludedByLanguageCount,
    cartoons,
    favoriteFilms,
    playlistFilms,
    user,
    authBusy,
    isCuratorAdmin,
    storageMode,
    cloudMeta,
    isSyncingCloud,
    pendingCloudSync,
    lastSyncNote,
    hydrated,
    seedingPlatforms,
    infoFilm,
    setInfoFilmId,
    checkProgress,
    abortCheck: () => {
      abortCheckRef.current = true;
    },
    discoveryProgress,
    discoveryStatus,
    runAutoDiscovery,
    abortDiscovery: () => {
      abortDiscoverRef.current = true;
    },
    toast,
    showToast,
    loadFromFirestore,
    updateSettings,
    saveFilm,
    addFilmWithVerification,
    deleteFilm,
    removeUnplayableFilm,
    restoreFilm,
    addTagToFilm,
    toggleFavorite,
    togglePlaylist,
    clearPlaylist,
    runCheckStale: () => void runAvailabilityCheck(getStaleFilms(), false),
    runCheckAll: () => void runAvailabilityCheck(filmsRef.current, false),
    checkSingleFilm,
    savePlatform,
    deletePlatform,
    seedPlatforms,
    syncAllToFirestore,
    purgeBlockedStudios,
    exportJson,
    importJson,
    googleLogin,
    googleLogout,
  };
}
