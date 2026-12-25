import { FirebaseApp, deleteApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import { RETIRED_DEAD_FILM_IDS } from '../data/seedFilms';
import { CloudSyncMeta, Film, Platform } from '../types/cinema';
import { isBlockedStudio, sanitizeFilm, sanitizePlatform } from '../utils/contentPolicy';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface CustomFirebaseConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

const CUSTOM_CONFIG_KEY = 'vfh_custom_firebase_config';
const BOOTSTRAPPED_ADMIN_EMAIL = 'petran.han@gmail.com';
export const COLLECTION_FILMS = 'vrijefilmhuis_films';
export const COLLECTION_PLATFORMS = 'vrijefilmhuis_platforms';
export const COLLECTION_META = 'vrijefilmhuis_meta';
export const META_DOC_ID = 'main';
export const CATALOG_SCHEMA_VERSION = 2;
const BATCH_CHUNK_SIZE = 320;

let activeApp: FirebaseApp | null = null;
let activeDb: Firestore | null = null;
let activeAuth: Auth | null = null;
let usingCustomConfig = false;
let activeProjectId = defaultFirebaseConfig.projectId || '';
let activeDatabaseId = defaultFirebaseConfig.firestoreDatabaseId || '(default)';

// In-memory tracking of known Firestore IDs & owners for diff-based background sync
let knownFilmOwners = new Map<string, string>();
let knownFilmsLoaded = false;
let knownPlatformOwners = new Map<string, string>();
let knownPlatformsLoaded = false;

function resetKnownRemoteTracking(): void {
  knownFilmOwners = new Map<string, string>();
  knownFilmsLoaded = false;
  knownPlatformOwners = new Map<string, string>();
  knownPlatformsLoaded = false;
}

export function seedKnownRemoteIdsFromCache(films: Film[], platforms: Platform[]): void {
  if (!knownFilmsLoaded && films.length > 0) {
    knownFilmOwners = new Map(films.map((f) => [f.id, f.ownerId || 'public']));
    knownFilmsLoaded = true;
  }
  if (!knownPlatformsLoaded && platforms.length > 0) {
    knownPlatformOwners = new Map(platforms.map((p) => [p.id, p.ownerId || 'public']));
    knownPlatformsLoaded = true;
  }
}

export function getSavedCustomFirebaseConfig(): CustomFirebaseConfig | null {
  try {
    const raw = localStorage.getItem(CUSTOM_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CustomFirebaseConfig;
    if (parsed && parsed.apiKey && parsed.projectId && parsed.appId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function initFirebaseClient(customCfg?: CustomFirebaseConfig | null): {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
  isCustom: boolean;
  projectId: string;
  databaseId: string;
} {
  const chosen = customCfg !== undefined ? customCfg : getSavedCustomFirebaseConfig();
  const cfg = chosen || defaultFirebaseConfig;

  if (activeApp && activeDb && activeAuth && customCfg === undefined) {
    return {
      app: activeApp,
      db: activeDb,
      auth: activeAuth,
      isCustom: usingCustomConfig,
      projectId: activeProjectId,
      databaseId: activeDatabaseId,
    };
  }

  const appName = chosen ? `vfh-custom-${Date.now()}` : 'vfh-default';
  const existingDefault = !chosen ? getApps().find((a) => a.name === appName) : undefined;
  const app = existingDefault || initializeApp(cfg, appName);

  // Explicitly pass firestoreDatabaseId from firebase-applet-config.json (or custom config)
  const databaseId =
    (cfg as CustomFirebaseConfig).firestoreDatabaseId ||
    (!chosen ? defaultFirebaseConfig.firestoreDatabaseId : undefined);
  const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  const auth = getAuth(app);

  activeApp = app;
  activeDb = db;
  activeAuth = auth;
  usingCustomConfig = Boolean(chosen);
  activeProjectId = cfg.projectId || '';
  activeDatabaseId = databaseId || '(default)';

  return {
    app,
    db,
    auth,
    isCustom: usingCustomConfig,
    projectId: activeProjectId,
    databaseId: activeDatabaseId,
  };
}

export async function applyCustomFirebaseConfig(rawJson: string | null): Promise<{
  ok: boolean;
  message: string;
  projectId?: string;
}> {
  const prevApp = activeApp;
  resetKnownRemoteTracking();

  if (!rawJson || !rawJson.trim()) {
    localStorage.removeItem(CUSTOM_CONFIG_KEY);
    activeApp = null;
    activeDb = null;
    activeAuth = null;
    if (prevApp) {
      try {
        await deleteApp(prevApp);
      } catch {
        // Ignore cleanup failure
      }
    }
    const res = initFirebaseClient(null);
    return {
      ok: true,
      message: `Standaard Firebase-configuratie hersteld (${res.projectId}).`,
      projectId: res.projectId,
    };
  }

  let parsed: CustomFirebaseConfig;
  try {
    parsed = JSON.parse(rawJson) as CustomFirebaseConfig;
  } catch {
    return { ok: false, message: 'Ongeldige JSON. Controleer aanhalingstekens en accolades.' };
  }

  if (!parsed.apiKey || !parsed.projectId || !parsed.appId) {
    return {
      ok: false,
      message: 'Vereiste velden ontbreken: apiKey, projectId en appId zijn verplicht.',
    };
  }

  try {
    localStorage.setItem(CUSTOM_CONFIG_KEY, JSON.stringify(parsed));
    activeApp = null;
    activeDb = null;
    activeAuth = null;
    if (prevApp) {
      try {
        await deleteApp(prevApp);
      } catch {
        // Ignore cleanup failure
      }
    }
    const res = initFirebaseClient(parsed);
    return {
      ok: true,
      message: `Eigen Firebase-project gekoppeld: ${res.projectId}.`,
      projectId: res.projectId,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Initialisatie mislukt: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function getFirebaseInfo(): {
  isCustom: boolean;
  projectId: string;
  databaseId: string;
} {
  if (!activeApp) initFirebaseClient();
  return {
    isCustom: usingCustomConfig,
    projectId: activeProjectId,
    databaseId: activeDatabaseId,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const user = activeAuth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  const { db } = initFirebaseClient();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline') || msg.includes('Failed to get document because')) {
      console.error('Please check your Firebase configuration.', msg);
      return false;
    }
    // Permission denied on default-deny test/connection confirms live server reachability
    return true;
  }
}

// Run startup connectivity check once on boot (mirrors cartoonbios firebase.ts)
void testFirestoreConnection();

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  const { auth } = initFirebaseClient();
  return onAuthStateChanged(auth, callback);
}

export async function checkIsCuratorAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return true;
  }
  const { db } = initFirebaseClient();
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch {
    return false;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const { auth } = initFirebaseClient();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  const { auth } = initFirebaseClient();
  await signOut(auth);
}

function timestampToIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && 'toDate' in (val as Record<string, unknown>)) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }
  return null;
}

function parseMetaDoc(data: Record<string, unknown>): CloudSyncMeta {
  return {
    schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : CATALOG_SCHEMA_VERSION,
    filmsLastUpdated: typeof data.filmsLastUpdated === 'number' ? data.filmsLastUpdated : 0,
    platformsLastUpdated: typeof data.platformsLastUpdated === 'number' ? data.platformsLastUpdated : 0,
    lastVerifiedAt: typeof data.lastVerifiedAt === 'number' ? data.lastVerifiedAt : 0,
    filmsCount: typeof data.filmsCount === 'number' ? data.filmsCount : 0,
    platformsCount: typeof data.platformsCount === 'number' ? data.platformsCount : 0,
    storageSource: 'firestore',
  };
}

function buildMetaPayload(meta: CloudSyncMeta, uid: string) {
  return {
    visibility: 'public' as const,
    schemaVersion: CATALOG_SCHEMA_VERSION,
    filmsLastUpdated: Math.max(0, Math.floor(meta.filmsLastUpdated)),
    platformsLastUpdated: Math.max(0, Math.floor(meta.platformsLastUpdated)),
    lastVerifiedAt: Math.max(0, Math.floor(meta.lastVerifiedAt)),
    filmsCount: Math.max(0, Math.min(5000, Math.floor(meta.filmsCount))),
    platformsCount: Math.max(0, Math.min(500, Math.floor(meta.platformsCount))),
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };
}

export async function fetchFilmsFromFirestore(): Promise<Film[]> {
  const { db } = initFirebaseClient();
  try {
    const q = query(
      collection(db, COLLECTION_FILMS),
      where('visibility', '==', 'public'),
      limit(500)
    );
    const snap = await getDocs(q);
    const films: Film[] = [];
    const owners = new Map<string, string>();
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const ownerId = String(data.ownerId || 'public');
      owners.set(docSnap.id, ownerId);
      const film = sanitizeFilm(
        {
          ...(data as Partial<Film>),
          id: docSnap.id,
          lastCheckedAt: timestampToIso(data.lastCheckedAt),
          updatedAt: timestampToIso(data.updatedAt) || new Date().toISOString(),
        },
        ownerId
      );
      if (!isBlockedStudio(film) && !RETIRED_DEAD_FILM_IDS.has(film.id)) {
        films.push(film);
      }
    });
    knownFilmOwners = owners;
    knownFilmsLoaded = true;
    return films;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_FILMS);
  }
}

export async function fetchPlatformsFromFirestore(): Promise<Platform[]> {
  const { db } = initFirebaseClient();
  try {
    const q = query(
      collection(db, COLLECTION_PLATFORMS),
      where('visibility', '==', 'public'),
      limit(150)
    );
    const snap = await getDocs(q);
    const platforms: Platform[] = [];
    const owners = new Map<string, string>();
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const ownerId = String(data.ownerId || 'public');
      owners.set(docSnap.id, ownerId);
      const plat = sanitizePlatform(
        {
          ...(data as Partial<Platform>),
          id: docSnap.id,
          lastCheckedAt: timestampToIso(data.lastCheckedAt),
          updatedAt: timestampToIso(data.updatedAt) || new Date().toISOString(),
        },
        ownerId
      );
      if (!isBlockedStudio(plat)) {
        platforms.push(plat);
      }
    });
    knownPlatformOwners = owners;
    knownPlatformsLoaded = true;
    return platforms;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_PLATFORMS);
  }
}

export interface CloudLoadResult {
  online: boolean;
  cacheHit: boolean;
  remoteMeta: CloudSyncMeta | null;
  films: Film[] | null;
  platforms: Platform[] | null;
  needsInitialSeed: boolean;
}

/**
 * Quota-efficient Firestore catalog loader (mirrors cartoonbios storageService.ts):
 * 1. Reads singleton /vrijefilmhuis_meta/main (1 Firestore read).
 * 2. If IndexedDB cache already matches remote timestamps & counts, returns immediately (0 extra reads!).
 * 3. Otherwise fetches only the updated public collection(s) and caches them locally.
 */
export async function loadCatalogFromCloud(params: {
  localMeta: CloudSyncMeta | null;
  localFilms: Film[];
  localPlatforms: Platform[];
  forceRefresh?: boolean;
}): Promise<CloudLoadResult> {
  const { localMeta, localFilms, localPlatforms, forceRefresh = false } = params;
  const online = await testFirestoreConnection();
  if (!online) {
    return {
      online: false,
      cacheHit: false,
      remoteMeta: null,
      films: null,
      platforms: null,
      needsInitialSeed: false,
    };
  }

  const { db } = initFirebaseClient();
  try {
    const metaRef = doc(db, COLLECTION_META, META_DOC_ID);
    const metaSnap = await getDoc(metaRef);

    if (!metaSnap.exists()) {
      // First-time cloud setup (or legacy docs without meta): inspect collections once
      const [remoteFilms, remotePlatforms] = await Promise.all([
        fetchFilmsFromFirestore().catch(() => []),
        fetchPlatformsFromFirestore().catch(() => []),
      ]);
      return {
        online: true,
        cacheHit: false,
        remoteMeta: null,
        films: remoteFilms.length > 0 ? remoteFilms : null,
        platforms: remotePlatforms.length > 0 ? remotePlatforms : null,
        needsInitialSeed: true,
      };
    }

    const remoteMeta = parseMetaDoc(metaSnap.data() as Record<string, unknown>);
    const schemaOutdated = remoteMeta.schemaVersion < CATALOG_SCHEMA_VERSION;

    const filmsFresh =
      !forceRefresh &&
      !schemaOutdated &&
      remoteMeta.filmsLastUpdated > 0 &&
      localMeta?.storageSource === 'firestore' &&
      localMeta.filmsLastUpdated === remoteMeta.filmsLastUpdated &&
      localFilms.length > 0 &&
      remoteMeta.filmsCount === localFilms.length;

    const platformsFresh =
      !forceRefresh &&
      !schemaOutdated &&
      remoteMeta.platformsLastUpdated > 0 &&
      localMeta?.storageSource === 'firestore' &&
      localMeta.platformsLastUpdated === remoteMeta.platformsLastUpdated &&
      localPlatforms.length > 0 &&
      remoteMeta.platformsCount === localPlatforms.length;

    if (filmsFresh && platformsFresh) {
      seedKnownRemoteIdsFromCache(localFilms, localPlatforms);
      return {
        online: true,
        cacheHit: true,
        remoteMeta,
        films: null,
        platforms: null,
        needsInitialSeed: false,
      };
    }

    const [remoteFilms, remotePlatforms] = await Promise.all([
      filmsFresh ? Promise.resolve(null) : fetchFilmsFromFirestore().catch(() => null),
      platformsFresh ? Promise.resolve(null) : fetchPlatformsFromFirestore().catch(() => null),
    ]);

    if (filmsFresh) seedKnownRemoteIdsFromCache(localFilms, []);
    if (platformsFresh) seedKnownRemoteIdsFromCache([], localPlatforms);

    const needsInitialSeed =
      schemaOutdated ||
      (remoteMeta.filmsCount === 0 && localFilms.length > 0) ||
      (remoteMeta.platformsCount === 0 && localPlatforms.length > 0);

    return {
      online: true,
      cacheHit: false,
      remoteMeta,
      films: remoteFilms,
      platforms: remotePlatforms,
      needsInitialSeed,
    };
  } catch {
    return {
      online: true,
      cacheHit: false,
      remoteMeta: null,
      films: null,
      platforms: null,
      needsInitialSeed: false,
    };
  }
}

function buildFilmFirestorePayload(
  film: Film,
  uid: string,
  existingOwnerId?: string,
  markCheckedNow = false
) {
  const clean = sanitizeFilm(film, uid);
  const ownerId =
    existingOwnerId && existingOwnerId !== 'local' && existingOwnerId !== 'public'
      ? existingOwnerId
      : clean.ownerId && clean.ownerId !== 'local' && clean.ownerId !== 'public'
      ? clean.ownerId
      : uid;
  return {
    id: clean.id,
    title: clean.title,
    year: clean.year,
    director: clean.director,
    category: clean.category,
    description: clean.description,
    tags: clean.tags,
    tagsLower: clean.tagsLower,
    poster: clean.poster,
    pageUrl: clean.pageUrl,
    directUrl: clean.directUrl,
    source: clean.source,
    platformId: clean.platformId,
    isCartoon: clean.isCartoon,
    language: clean.language,
    subtitleStatus: clean.subtitleStatus,
    manualLanguageOverride: Boolean(clean.manualLanguageOverride),
    status: clean.status,
    lastCheckedAt: markCheckedNow
      ? serverTimestamp()
      : clean.lastCheckedAt
      ? Timestamp.fromDate(new Date(clean.lastCheckedAt))
      : null,
    checkHttpStatus: clean.checkHttpStatus,
    updatedAt: serverTimestamp(),
    visibility: 'public' as const,
    ownerId,
  };
}

function buildPlatformFirestorePayload(platform: Platform, uid: string, existingOwnerId?: string) {
  const clean = sanitizePlatform(platform, uid);
  const ownerId =
    existingOwnerId && existingOwnerId !== 'local' && existingOwnerId !== 'public'
      ? existingOwnerId
      : clean.ownerId && clean.ownerId !== 'local' && clean.ownerId !== 'public'
      ? clean.ownerId
      : uid;
  return {
    id: clean.id,
    naam: clean.naam,
    domein: clean.domein,
    url: clean.url,
    categorie: clean.categorie,
    isCartoonPlatform: clean.isCartoonPlatform,
    opmerkingen: clean.opmerkingen,
    actief: clean.actief,
    lastCheckedAt: clean.lastCheckedAt ? Timestamp.fromDate(new Date(clean.lastCheckedAt)) : null,
    status: clean.status,
    updatedAt: serverTimestamp(),
    visibility: 'public' as const,
    ownerId,
  };
}

function filmsDiffer(a: Film, b: Film): boolean {
  return (
    a.title !== b.title ||
    a.year !== b.year ||
    a.director !== b.director ||
    a.category !== b.category ||
    a.description !== b.description ||
    a.tags.join('|') !== b.tags.join('|') ||
    a.poster !== b.poster ||
    a.pageUrl !== b.pageUrl ||
    a.directUrl !== b.directUrl ||
    a.source !== b.source ||
    a.platformId !== b.platformId ||
    a.isCartoon !== b.isCartoon ||
    a.language !== b.language ||
    a.subtitleStatus !== b.subtitleStatus ||
    Boolean(a.manualLanguageOverride) !== Boolean(b.manualLanguageOverride) ||
    a.status !== b.status ||
    a.checkHttpStatus !== b.checkHttpStatus ||
    a.lastCheckedAt !== b.lastCheckedAt
  );
}

function platformsDiffer(a: Platform, b: Platform): boolean {
  return (
    a.naam !== b.naam ||
    a.domein !== b.domein ||
    a.url !== b.url ||
    a.categorie !== b.categorie ||
    a.isCartoonPlatform !== b.isCartoonPlatform ||
    a.actief !== b.actief ||
    a.status !== b.status ||
    a.opmerkingen.ondertiteling !== b.opmerkingen.ondertiteling ||
    a.opmerkingen.accountvrij_kijken !== b.opmerkingen.accountvrij_kijken ||
    a.opmerkingen.regiobeperking !== b.opmerkingen.regiobeperking ||
    a.opmerkingen.algemeen !== b.opmerkingen.algemeen
  );
}

export interface BackgroundSyncResult {
  synced: boolean;
  meta: CloudSyncMeta | null;
  writtenFilms: number;
  deletedFilms: number;
  writtenPlatforms: number;
  deletedPlatforms: number;
}

/**
 * Atomic single-film write + /vrijefilmhuis_meta/main stamp in one batch (2 ops max).
 */
export async function syncSingleFilmToCloud(params: {
  film: Film;
  totalFilmsCount: number;
  prevMeta: CloudSyncMeta | null;
  platformsCount: number;
  isCuratorAdmin: boolean;
  markCheckedNow?: boolean;
}): Promise<CloudSyncMeta | null> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return null;
  if (isBlockedStudio(params.film)) return null;

  const now = Date.now();
  const existingOwner = knownFilmOwners.get(params.film.id);
  const canFullWrite = !existingOwner || params.isCuratorAdmin || existingOwner === uid;

  const nextMeta: CloudSyncMeta = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    filmsLastUpdated: now,
    platformsLastUpdated: params.prevMeta?.platformsLastUpdated || now,
    lastVerifiedAt: params.markCheckedNow ? now : params.prevMeta?.lastVerifiedAt || 0,
    filmsCount: params.totalFilmsCount,
    platformsCount: params.platformsCount,
    storageSource: 'firestore',
  };

  try {
    const batch = writeBatch(db);
    const filmRef = doc(db, COLLECTION_FILMS, params.film.id);
    if (canFullWrite) {
      const payload = buildFilmFirestorePayload(
        params.film,
        uid,
        existingOwner,
        params.markCheckedNow
      );
      batch.set(filmRef, payload);
      knownFilmOwners.set(params.film.id, payload.ownerId);
    } else {
      // Non-owner verified user: restrict to permitted partial fields
      batch.update(filmRef, {
        tags: params.film.tags,
        tagsLower: params.film.tagsLower,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, COLLECTION_META, META_DOC_ID), buildMetaPayload(nextMeta, uid));
    await batch.commit();
    return nextMeta;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COLLECTION_FILMS}/${params.film.id}`);
  }
}

export async function deleteSingleFilmFromCloud(params: {
  filmId: string;
  totalFilmsCount: number;
  prevMeta: CloudSyncMeta | null;
  platformsCount: number;
  isCuratorAdmin: boolean;
}): Promise<CloudSyncMeta | null> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return null;

  const existingOwner = knownFilmOwners.get(params.filmId);
  if (existingOwner && !params.isCuratorAdmin && existingOwner !== uid) {
    return null;
  }

  const now = Date.now();
  const nextMeta: CloudSyncMeta = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    filmsLastUpdated: now,
    platformsLastUpdated: params.prevMeta?.platformsLastUpdated || now,
    lastVerifiedAt: params.prevMeta?.lastVerifiedAt || 0,
    filmsCount: params.totalFilmsCount,
    platformsCount: params.platformsCount,
    storageSource: 'firestore',
  };

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, COLLECTION_FILMS, params.filmId));
    batch.set(doc(db, COLLECTION_META, META_DOC_ID), buildMetaPayload(nextMeta, uid));
    await batch.commit();
    knownFilmOwners.delete(params.filmId);
    return nextMeta;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_FILMS}/${params.filmId}`);
  }
}

export async function syncSinglePlatformToCloud(params: {
  platform: Platform;
  totalPlatformsCount: number;
  filmsCount: number;
  prevMeta: CloudSyncMeta | null;
  isCuratorAdmin: boolean;
}): Promise<CloudSyncMeta | null> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return null;
  if (isBlockedStudio(params.platform)) return null;

  const existingOwner = knownPlatformOwners.get(params.platform.id);
  if (existingOwner && !params.isCuratorAdmin && existingOwner !== uid) {
    return null;
  }

  const now = Date.now();
  const nextMeta: CloudSyncMeta = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    filmsLastUpdated: params.prevMeta?.filmsLastUpdated || now,
    platformsLastUpdated: now,
    lastVerifiedAt: params.prevMeta?.lastVerifiedAt || 0,
    filmsCount: params.filmsCount,
    platformsCount: params.totalPlatformsCount,
    storageSource: 'firestore',
  };

  try {
    const batch = writeBatch(db);
    const payload = buildPlatformFirestorePayload(params.platform, uid, existingOwner);
    batch.set(doc(db, COLLECTION_PLATFORMS, params.platform.id), payload);
    batch.set(doc(db, COLLECTION_META, META_DOC_ID), buildMetaPayload(nextMeta, uid));
    await batch.commit();
    knownPlatformOwners.set(params.platform.id, payload.ownerId);
    return nextMeta;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COLLECTION_PLATFORMS}/${params.platform.id}`
    );
  }
}

export async function deleteSinglePlatformFromCloud(params: {
  platformId: string;
  totalPlatformsCount: number;
  filmsCount: number;
  prevMeta: CloudSyncMeta | null;
  isCuratorAdmin: boolean;
}): Promise<CloudSyncMeta | null> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return null;

  const existingOwner = knownPlatformOwners.get(params.platformId);
  if (existingOwner && !params.isCuratorAdmin && existingOwner !== uid) {
    return null;
  }

  const now = Date.now();
  const nextMeta: CloudSyncMeta = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    filmsLastUpdated: params.prevMeta?.filmsLastUpdated || now,
    platformsLastUpdated: now,
    lastVerifiedAt: params.prevMeta?.lastVerifiedAt || 0,
    filmsCount: params.filmsCount,
    platformsCount: params.totalPlatformsCount,
    storageSource: 'firestore',
  };

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, COLLECTION_PLATFORMS, params.platformId));
    batch.set(doc(db, COLLECTION_META, META_DOC_ID), buildMetaPayload(nextMeta, uid));
    await batch.commit();
    knownPlatformOwners.delete(params.platformId);
    return nextMeta;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${COLLECTION_PLATFORMS}/${params.platformId}`
    );
  }
}

/**
 * Quota-efficient batched availability sync: commits all link-checked films,
 * deletes any unplayable/missing film IDs, and updates /vrijefilmhuis_meta/main atomically.
 */
export async function syncAvailabilityBatchToCloud(params: {
  checkedUpdates: Array<{
    film: Film;
    status: Film['status'];
    checkHttpStatus: number | null;
  }>;
  deleteIds?: string[];
  totalFilmsCount: number;
  platformsCount: number;
  prevMeta: CloudSyncMeta | null;
  isCuratorAdmin?: boolean;
}): Promise<CloudSyncMeta | null> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  const deleteIds = params.deleteIds || [];
  if (
    !uid ||
    !auth.currentUser?.emailVerified ||
    (params.checkedUpdates.length === 0 && deleteIds.length === 0)
  ) {
    return null;
  }

  const now = Date.now();
  const nextMeta: CloudSyncMeta = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    filmsLastUpdated: now,
    platformsLastUpdated: params.prevMeta?.platformsLastUpdated || now,
    lastVerifiedAt: now,
    filmsCount: params.totalFilmsCount,
    platformsCount: params.platformsCount,
    storageSource: 'firestore',
  };

  try {
    type AvailOp =
      | { kind: 'update'; film: Film; status: Film['status']; checkHttpStatus: number | null }
      | { kind: 'delete'; id: string };

    const ops: AvailOp[] = [];
    for (const item of params.checkedUpdates) {
      if (!isBlockedStudio(item.film)) {
        ops.push({
          kind: 'update',
          film: item.film,
          status: item.status,
          checkHttpStatus: item.checkHttpStatus,
        });
      }
    }
    for (const id of deleteIds) {
      const owner = knownFilmOwners.get(id);
      if (!owner || params.isCuratorAdmin || owner === uid) {
        ops.push({ kind: 'delete', id });
      }
    }

    if (ops.length === 0) return null;

    for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
      const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.kind === 'delete') {
          batch.delete(doc(db, COLLECTION_FILMS, op.id));
          knownFilmOwners.delete(op.id);
        } else {
          const ref = doc(db, COLLECTION_FILMS, op.film.id);
          if (knownFilmOwners.has(op.film.id)) {
            batch.update(ref, {
              status: op.status,
              lastCheckedAt: serverTimestamp(),
              checkHttpStatus: op.checkHttpStatus,
              updatedAt: serverTimestamp(),
            });
          } else {
            const payload = buildFilmFirestorePayload(
              { ...op.film, status: op.status, checkHttpStatus: op.checkHttpStatus },
              uid,
              undefined,
              true
            );
            batch.set(ref, payload);
            knownFilmOwners.set(op.film.id, payload.ownerId);
          }
        }
      }
      if (i + BATCH_CHUNK_SIZE >= ops.length) {
        batch.set(doc(db, COLLECTION_META, META_DOC_ID), buildMetaPayload(nextMeta, uid));
      }
      await batch.commit();
    }
    return nextMeta;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, COLLECTION_FILMS);
  }
}

/**
 * Diff-based background synchronization to Firestore (mirrors cartoonbios syncCatalogToFirestore):
 * Computes exact creates, updates, and optional deletes across both vrijefilmhuis_films
 * and vrijefilmhuis_platforms, commits in atomic writeBatches (<= 320 ops/batch),
 * and stamps /vrijefilmhuis_meta/main so all visitors/pages get instant 1-read freshness.
 */
export async function syncFullCatalogDiffToCloud(params: {
  films: Film[];
  platforms: Platform[];
  previousFilms?: Film[];
  previousPlatforms?: Platform[];
  prevMeta: CloudSyncMeta | null;
  isCuratorAdmin: boolean;
  allowDeletes?: boolean;
  markVerifiedNow?: boolean;
}): Promise<BackgroundSyncResult> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) {
    return {
      synced: false,
      meta: null,
      writtenFilms: 0,
      deletedFilms: 0,
      writtenPlatforms: 0,
      deletedPlatforms: 0,
    };
  }

  const allowedFilms = params.films.filter((f) => !isBlockedStudio(f));
  const allowedPlatforms = params.platforms.filter((p) => !isBlockedStudio(p));

  try {
    // Load live remote IDs once if not already known so create vs update is exact
    if (!knownFilmsLoaded) {
      await fetchFilmsFromFirestore().catch(() => []);
    }
    if (!knownPlatformsLoaded) {
      await fetchPlatformsFromFirestore().catch(() => []);
    }

    const prevFilmMap = new Map((params.previousFilms || []).map((f) => [f.id, f]));
    const prevPlatMap = new Map((params.previousPlatforms || []).map((p) => [p.id, p]));
    const nextFilmIds = new Set(allowedFilms.map((f) => f.id));
    const nextPlatIds = new Set(allowedPlatforms.map((p) => p.id));

    type Op =
      | { kind: 'setFilm'; film: Film; ownerId?: string }
      | { kind: 'delFilm'; id: string }
      | { kind: 'setPlatform'; platform: Platform; ownerId?: string }
      | { kind: 'delPlatform'; id: string };

    const ops: Op[] = [];
    let writtenFilms = 0;
    let deletedFilms = 0;
    let writtenPlatforms = 0;
    let deletedPlatforms = 0;

    for (const film of allowedFilms) {
      const remoteOwner = knownFilmOwners.get(film.id);
      if (!remoteOwner) {
        ops.push({ kind: 'setFilm', film });
        writtenFilms += 1;
      } else {
        const prev = prevFilmMap.get(film.id);
        const canWrite = params.isCuratorAdmin || remoteOwner === uid;
        if (canWrite && prev && filmsDiffer(prev, film)) {
          ops.push({ kind: 'setFilm', film, ownerId: remoteOwner });
          writtenFilms += 1;
        }
      }
    }

    if (params.allowDeletes) {
      for (const [remoteId, remoteOwner] of knownFilmOwners.entries()) {
        if (!nextFilmIds.has(remoteId) && (params.isCuratorAdmin || remoteOwner === uid)) {
          ops.push({ kind: 'delFilm', id: remoteId });
          deletedFilms += 1;
        }
      }
    }

    for (const plat of allowedPlatforms) {
      const remoteOwner = knownPlatformOwners.get(plat.id);
      if (!remoteOwner) {
        ops.push({ kind: 'setPlatform', platform: plat });
        writtenPlatforms += 1;
      } else {
        const prev = prevPlatMap.get(plat.id);
        const canWrite = params.isCuratorAdmin || remoteOwner === uid;
        if (canWrite && prev && platformsDiffer(prev, plat)) {
          ops.push({ kind: 'setPlatform', platform: plat, ownerId: remoteOwner });
          writtenPlatforms += 1;
        }
      }
    }

    if (params.allowDeletes) {
      for (const [remoteId, remoteOwner] of knownPlatformOwners.entries()) {
        if (!nextPlatIds.has(remoteId) && (params.isCuratorAdmin || remoteOwner === uid)) {
          ops.push({ kind: 'delPlatform', id: remoteId });
          deletedPlatforms += 1;
        }
      }
    }

    const now = Date.now();
    const filmsChanged = writtenFilms > 0 || deletedFilms > 0 || !params.prevMeta;
    const platformsChanged = writtenPlatforms > 0 || deletedPlatforms > 0 || !params.prevMeta;

    const nextMeta: CloudSyncMeta = {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      filmsLastUpdated: filmsChanged ? now : params.prevMeta?.filmsLastUpdated || now,
      platformsLastUpdated: platformsChanged ? now : params.prevMeta?.platformsLastUpdated || now,
      lastVerifiedAt: params.markVerifiedNow ? now : params.prevMeta?.lastVerifiedAt || 0,
      filmsCount: allowedFilms.length,
      platformsCount: allowedPlatforms.length,
      storageSource: 'firestore',
    };

    if (ops.length === 0 && params.prevMeta) {
      return {
        synced: true,
        meta: params.prevMeta,
        writtenFilms: 0,
        deletedFilms: 0,
        writtenPlatforms: 0,
        deletedPlatforms: 0,
      };
    }

    if (ops.length === 0) {
      // Only meta doc needs creating/stamping
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTION_META, META_DOC_ID), buildMetaPayload(nextMeta, uid));
      await batch.commit();
      return {
        synced: true,
        meta: nextMeta,
        writtenFilms: 0,
        deletedFilms: 0,
        writtenPlatforms: 0,
        deletedPlatforms: 0,
      };
    }

    for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
      const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.kind === 'setFilm') {
          const payload = buildFilmFirestorePayload(op.film, uid, op.ownerId);
          batch.set(doc(db, COLLECTION_FILMS, op.film.id), payload);
          knownFilmOwners.set(op.film.id, payload.ownerId);
        } else if (op.kind === 'delFilm') {
          batch.delete(doc(db, COLLECTION_FILMS, op.id));
          knownFilmOwners.delete(op.id);
        } else if (op.kind === 'setPlatform') {
          const payload = buildPlatformFirestorePayload(op.platform, uid, op.ownerId);
          batch.set(doc(db, COLLECTION_PLATFORMS, op.platform.id), payload);
          knownPlatformOwners.set(op.platform.id, payload.ownerId);
        } else if (op.kind === 'delPlatform') {
          batch.delete(doc(db, COLLECTION_PLATFORMS, op.id));
          knownPlatformOwners.delete(op.id);
        }
      }
      if (i + BATCH_CHUNK_SIZE >= ops.length) {
        batch.set(doc(db, COLLECTION_META, META_DOC_ID), buildMetaPayload(nextMeta, uid));
      }
      await batch.commit();
    }

    return {
      synced: true,
      meta: nextMeta,
      writtenFilms,
      deletedFilms,
      writtenPlatforms,
      deletedPlatforms,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLLECTION_META);
  }
}

export const COPYABLE_FIRESTORE_RULES = `rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }

    function isValidId(id) {
      return id is string && id.size() >= 1 && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$');
    }

    function isVerifiedUser() {
      return request.auth != null && request.auth.token.email_verified == true;
    }

    match /vrijefilmhuis_films/{filmId} {
      allow get: if isValidId(filmId) && (resource == null || resource.data.visibility == 'public');
      allow list: if resource.data.visibility == 'public';
      allow create: if isVerifiedUser() && isValidId(filmId)
        && request.resource.data.id == filmId
        && request.resource.data.ownerId == request.auth.uid
        && request.resource.data.visibility == 'public'
        && request.resource.data.updatedAt == request.time;
      allow update: if isVerifiedUser() && isValidId(filmId)
        && request.resource.data.id == resource.data.id
        && request.resource.data.ownerId == resource.data.ownerId
        && request.resource.data.updatedAt == request.time;
      allow delete: if isVerifiedUser() && isValidId(filmId)
        && resource.data.ownerId == request.auth.uid;
    }

    match /vrijefilmhuis_platforms/{platformId} {
      allow get: if isValidId(platformId) && (resource == null || resource.data.visibility == 'public');
      allow list: if resource.data.visibility == 'public';
      allow create: if isVerifiedUser() && isValidId(platformId)
        && request.resource.data.id == platformId
        && request.resource.data.ownerId == request.auth.uid
        && request.resource.data.visibility == 'public'
        && request.resource.data.updatedAt == request.time;
      allow update: if isVerifiedUser() && isValidId(platformId)
        && request.resource.data.id == resource.data.id
        && request.resource.data.ownerId == resource.data.ownerId
        && request.resource.data.updatedAt == request.time;
      allow delete: if isVerifiedUser() && isValidId(platformId)
        && resource.data.ownerId == request.auth.uid;
    }

    match /vrijefilmhuis_meta/{metaId} {
      allow get: if metaId == 'main' && (resource == null || resource.data.visibility == 'public');
      allow list: if false;
      allow create, update: if isVerifiedUser() && metaId == 'main'
        && request.resource.data.visibility == 'public'
        && request.resource.data.updatedByUid == request.auth.uid
        && request.resource.data.updatedAt == request.time;
      allow delete: if false;
    }
  }
}`;
