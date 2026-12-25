import { AppSettings, DiscoveryStatus, Film, Platform } from '../types/cinema';

const DB_NAME = 'vrijefilmhuis_db';
const DB_VERSION = 1;
const STORE_FILMS = 'films';
const STORE_PLATFORMS = 'platforms';
const STORE_META = 'meta';

export const DEFAULT_SETTINGS: AppSettings = {
  allowDutch: true,
  allowSilent: true,
  autoCheckEnabled: true,
  checkIntervalDays: 7,
  checkBatchSize: 6,
  marathonMode: false,
  autoDiscoverEnabled: true,
  autoDiscoverIntervalHours: 24,
  autoDiscoverBatchLimit: 10,
};

export const DEFAULT_DISCOVERY_STATUS: DiscoveryStatus = {
  lastRunAt: null,
  lastRunMode: null,
  lastTopicLabel: '',
  nextTopicIndex: 0,
  topicPages: {},
  lastScanned: 0,
  lastAdded: 0,
  lastSkippedExisting: 0,
  lastSkippedUnplayable: 0,
  lastSkippedLanguage: 0,
  lastAddedFilms: [],
  totalRuns: 0,
  totalAddedAllTime: 0,
  lastError: null,
};

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_FILMS)) {
          db.createObjectStore(STORE_FILMS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PLATFORMS)) {
          db.createObjectStore(STORE_PLATFORMS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function lsGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`vfh_${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function lsSet<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`vfh_${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export async function idbGetAllFilms(): Promise<Film[]> {
  const db = await openDb();
  if (!db) return lsGet<Film[]>('films', []);
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_FILMS, 'readonly');
    const store = tx.objectStore(STORE_FILMS);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as Film[]) || []);
    req.onerror = () => resolve(lsGet<Film[]>('films', []));
  });
}

export async function idbSaveFilms(films: Film[]): Promise<void> {
  lsSet('films', films);
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_FILMS, 'readwrite');
    const store = tx.objectStore(STORE_FILMS);
    store.clear();
    for (const film of films) {
      store.put(film);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function idbPutFilm(film: Film): Promise<void> {
  const db = await openDb();
  if (!db) {
    const all = lsGet<Film[]>('films', []);
    const idx = all.findIndex((f) => f.id === film.id);
    if (idx >= 0) all[idx] = film;
    else all.unshift(film);
    lsSet('films', all);
    return;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_FILMS, 'readwrite');
    tx.objectStore(STORE_FILMS).put(film);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function idbDeleteFilm(filmId: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    const all = lsGet<Film[]>('films', []).filter((f) => f.id !== filmId);
    lsSet('films', all);
    return;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_FILMS, 'readwrite');
    tx.objectStore(STORE_FILMS).delete(filmId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function idbGetAllPlatforms(): Promise<Platform[]> {
  const db = await openDb();
  if (!db) return lsGet<Platform[]>('platforms', []);
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_PLATFORMS, 'readonly');
    const req = tx.objectStore(STORE_PLATFORMS).getAll();
    req.onsuccess = () => resolve((req.result as Platform[]) || []);
    req.onerror = () => resolve(lsGet<Platform[]>('platforms', []));
  });
}

export async function idbSavePlatforms(platforms: Platform[]): Promise<void> {
  lsSet('platforms', platforms);
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_PLATFORMS, 'readwrite');
    const store = tx.objectStore(STORE_PLATFORMS);
    store.clear();
    for (const p of platforms) {
      store.put(p);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function idbGetMeta<T>(key: string, fallback: T): Promise<T> {
  const db = await openDb();
  if (!db) return lsGet<T>(key, fallback);
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => {
      const rec = req.result as { key: string; value: T } | undefined;
      resolve(rec ? rec.value : lsGet<T>(key, fallback));
    };
    req.onerror = () => resolve(lsGet<T>(key, fallback));
  });
}

export async function idbSetMeta<T>(key: string, value: T): Promise<void> {
  lsSet(key, value);
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
