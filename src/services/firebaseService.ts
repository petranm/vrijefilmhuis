import { FirebaseApp, deleteApp, initializeApp } from 'firebase/app';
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
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import { Film, Platform } from '../types/cinema';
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
export const COLLECTION_FILMS = 'vrijefilmhuis_films';
export const COLLECTION_PLATFORMS = 'vrijefilmhuis_platforms';

let activeApp: FirebaseApp | null = null;
let activeDb: Firestore | null = null;
let activeAuth: Auth | null = null;
let usingCustomConfig = false;
let activeProjectId = defaultFirebaseConfig.projectId || '';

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
} {
  const chosen = customCfg !== undefined ? customCfg : getSavedCustomFirebaseConfig();
  const cfg = chosen || defaultFirebaseConfig;
  const appName = chosen ? `vfh-custom-${Date.now()}` : 'vfh-default';

  if (activeApp && activeDb && activeAuth && customCfg === undefined) {
    return {
      app: activeApp,
      db: activeDb,
      auth: activeAuth,
      isCustom: usingCustomConfig,
      projectId: activeProjectId,
    };
  }

  const app = initializeApp(cfg, appName);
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

  return { app, db, auth, isCustom: usingCustomConfig, projectId: activeProjectId };
}

export async function applyCustomFirebaseConfig(rawJson: string | null): Promise<{
  ok: boolean;
  message: string;
  projectId?: string;
}> {
  const prevApp = activeApp;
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

export function getFirebaseInfo(): { isCustom: boolean; projectId: string } {
  if (!activeApp) initFirebaseClient();
  return { isCustom: usingCustomConfig, projectId: activeProjectId };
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
    // Permission denied on default-deny test/connection still confirms live server reachability
    return true;
  }
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  const { auth } = initFirebaseClient();
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const { auth } = initFirebaseClient();
  const provider = new GoogleAuthProvider();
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
      return ((val as { toDate: () => Date }).toDate()).toISOString();
    } catch {
      return null;
    }
  }
  return null;
}

export async function fetchFilmsFromFirestore(): Promise<Film[]> {
  const { db } = initFirebaseClient();
  try {
    const q = query(
      collection(db, COLLECTION_FILMS),
      where('visibility', '==', 'public'),
      limit(300)
    );
    const snap = await getDocs(q);
    const films: Film[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const film = sanitizeFilm(
        {
          ...(data as Partial<Film>),
          id: docSnap.id,
          lastCheckedAt: timestampToIso(data.lastCheckedAt),
          updatedAt: timestampToIso(data.updatedAt) || new Date().toISOString(),
        },
        String(data.ownerId || 'public')
      );
      if (!isBlockedStudio(film)) {
        films.push(film);
      }
    });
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
      limit(100)
    );
    const snap = await getDocs(q);
    const platforms: Platform[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const plat = sanitizePlatform(
        {
          ...(data as Partial<Platform>),
          id: docSnap.id,
          lastCheckedAt: timestampToIso(data.lastCheckedAt),
          updatedAt: timestampToIso(data.updatedAt) || new Date().toISOString(),
        },
        String(data.ownerId || 'public')
      );
      if (!isBlockedStudio(plat)) {
        platforms.push(plat);
      }
    });
    return platforms;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_PLATFORMS);
  }
}

function buildFilmFirestorePayload(film: Film, uid: string, markCheckedNow = false) {
  const clean = sanitizeFilm(film, uid);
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
    ownerId: clean.ownerId && clean.ownerId !== 'local' ? clean.ownerId : uid,
  };
}

function buildPlatformFirestorePayload(platform: Platform, uid: string) {
  const clean = sanitizePlatform(platform, uid);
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
    ownerId: clean.ownerId && clean.ownerId !== 'local' ? clean.ownerId : uid,
  };
}

export async function saveFilmToFirestore(film: Film, markCheckedNow = false): Promise<boolean> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return false;
  if (isBlockedStudio(film)) return false;

  const path = `${COLLECTION_FILMS}/${film.id}`;
  try {
    const payload = buildFilmFirestorePayload(film, uid, markCheckedNow);
    await setDoc(doc(db, COLLECTION_FILMS, film.id), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateFilmAvailabilityInFirestore(
  filmId: string,
  status: Film['status'],
  checkHttpStatus: number | null
): Promise<boolean> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return false;
  const path = `${COLLECTION_FILMS}/${filmId}`;
  try {
    await updateDoc(doc(db, COLLECTION_FILMS, filmId), {
      status,
      lastCheckedAt: serverTimestamp(),
      checkHttpStatus,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    // If document doesn't exist in Firestore yet, ignore silently so caller can upsert if needed
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('No document to update') || msg.includes('not-found')) {
      return false;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFilmFromFirestore(filmId: string): Promise<boolean> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return false;
  const path = `${COLLECTION_FILMS}/${filmId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_FILMS, filmId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePlatformToFirestore(platform: Platform): Promise<boolean> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return false;
  if (isBlockedStudio(platform)) return false;
  const path = `${COLLECTION_PLATFORMS}/${platform.id}`;
  try {
    const payload = buildPlatformFirestorePayload(platform, uid);
    await setDoc(doc(db, COLLECTION_PLATFORMS, platform.id), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePlatformFromFirestore(platformId: string): Promise<boolean> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return false;
  const path = `${COLLECTION_PLATFORMS}/${platformId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_PLATFORMS, platformId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedPlatformsBatchToFirestore(platforms: Platform[]): Promise<number> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return 0;

  const allowed = platforms.filter((p) => !isBlockedStudio(p));
  try {
    const batch = writeBatch(db);
    for (const p of allowed) {
      const ref = doc(db, COLLECTION_PLATFORMS, p.id);
      batch.set(ref, buildPlatformFirestorePayload(p, uid));
    }
    await batch.commit();
    return allowed.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLLECTION_PLATFORMS);
  }
}

export async function seedFilmsBatchToFirestore(films: Film[]): Promise<number> {
  const { db, auth } = initFirebaseClient();
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return 0;

  const allowed = films.filter((f) => !isBlockedStudio(f));
  try {
    const batch = writeBatch(db);
    for (const f of allowed) {
      const ref = doc(db, COLLECTION_FILMS, f.id);
      batch.set(ref, buildFilmFirestorePayload(f, uid));
    }
    await batch.commit();
    return allowed.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLLECTION_FILMS);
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
      allow get: if isValidId(filmId) && resource.data.visibility == 'public';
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
      allow get: if isValidId(platformId) && resource.data.visibility == 'public';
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
  }
}`;
