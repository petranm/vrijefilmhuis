export type FilmSource = 'ia' | 'wm' | 'curated' | 'custom';
export type FilmLanguage = 'en' | 'nl' | 'silent' | 'overig';
export type SubtitleStatus = 'not_needed' | 'en' | 'nl' | 'intertitles' | 'unknown';
export type FilmStatus = 'active' | 'unavailable' | 'needs_review';
export type PlatformStatus = 'online' | 'unreachable' | 'unknown';

export type NavTab =
  | 'programma'
  | 'cartoons'
  | 'tags'
  | 'afspeellijst'
  | 'favorieten'
  | 'platforms'
  | 'filmzoeker';

export const FILM_CATEGORIES = [
  'Arthouse & Drama',
  'Film Noir & Thriller',
  'Komedie & Slapstick',
  'Horror & Mysterie',
  'Sciencefiction & Fantasie',
  'Documentaire',
  'Stille Film & Klassiekers',
  'Korte Film & Experimenteel',
  'Cartoons & Animatie',
] as const;

export type FilmCategory = (typeof FILM_CATEGORIES)[number];

export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  TITLE_MAX: 300,
  DIRECTOR_MAX: 200,
  CATEGORY_MAX: 100,
  DESCRIPTION_MAX: 4000,
  TAGS_MAX_COUNT: 30,
  TAG_ITEM_MAX: 60,
  URL_MAX: 1000,
  PLATFORM_NAAM_MAX: 200,
  PLATFORM_DOMEIN_MAX: 200,
  OPMERKING_MAX: 500,
  YEAR_MIN: 1880,
  YEAR_MAX: 2035,
} as const;

export interface Film {
  id: string;
  title: string;
  year: number | null;
  director: string;
  category: string;
  description: string;
  tags: string[];
  tagsLower: string[];
  poster: string;
  pageUrl: string;
  directUrl: string;
  source: FilmSource;
  platformId: string;
  isCartoon: boolean;
  language: FilmLanguage;
  subtitleStatus: SubtitleStatus;
  manualLanguageOverride?: boolean;
  status: FilmStatus;
  lastCheckedAt: string | null;
  checkHttpStatus: number | null;
  updatedAt: string;
  visibility?: 'public';
  ownerId?: string;
}

export interface PlatformOpmerkingen {
  ondertiteling: string;
  accountvrij_kijken: string;
  regiobeperking: string;
  algemeen: string;
}

export interface Platform {
  id: string;
  naam: string;
  domein: string;
  url: string;
  categorie: string;
  isCartoonPlatform: boolean;
  opmerkingen: PlatformOpmerkingen;
  actief: boolean;
  lastCheckedAt: string | null;
  status: PlatformStatus;
  updatedAt: string;
  visibility?: 'public';
  ownerId?: string;
}

export interface CartoonChronoEntry {
  year: number;
  title: string;
  studio: string;
  director: string;
  filmId?: string;
  notes: string;
}

export interface AppSettings {
  allowDutch: boolean;
  allowSilent: boolean;
  autoCheckEnabled: boolean;
  checkIntervalDays: number;
  checkBatchSize: number;
  marathonMode: boolean;
  autoDiscoverEnabled: boolean;
  autoDiscoverIntervalHours: number;
  autoDiscoverBatchLimit: number;
}

export interface LinkCheckProgress {
  running: boolean;
  total: number;
  checked: number;
  active: number;
  unavailable: number;
  unknown: number;
  currentTitle: string;
}

export interface DiscoveryProgress {
  running: boolean;
  topicLabel: string;
  scanned: number;
  verified: number;
  added: number;
  skippedExisting: number;
  skippedUnplayable: number;
  skippedLanguage: number;
  targetCount: number;
  currentTitle: string;
}

export interface DiscoveryStatus {
  lastRunAt: number | null;
  lastRunMode: 'auto' | 'manual' | null;
  lastTopicLabel: string;
  nextTopicIndex: number;
  topicPages: Record<string, number>;
  lastScanned: number;
  lastAdded: number;
  lastSkippedExisting: number;
  lastSkippedUnplayable: number;
  lastSkippedLanguage: number;
  lastAddedFilms: Array<{ id: string; title: string; year: number | null }>;
  totalRuns: number;
  totalAddedAllTime: number;
  lastError: string | null;
}

export interface SubtitleTrack {
  label: string;
  srclang: string;
  url: string;
  isObjectUrl: boolean;
  originalName: string;
}

export interface ResolvedStream {
  mode: 'video' | 'iframe' | 'none';
  videoUrl: string | null;
  embedUrl: string | null;
  tracks: SubtitleTrack[];
  resolutionLabel: string;
}

export interface WikiResult {
  title: string;
  snippet: string;
  url: string;
  lang: 'nl' | 'en';
}

export type StorageStatusMode = 'firebase-connected' | 'firebase-readonly' | 'local-only';

export interface CloudSyncMeta {
  schemaVersion: number;
  filmsLastUpdated: number;
  platformsLastUpdated: number;
  lastVerifiedAt: number;
  filmsCount: number;
  platformsCount: number;
  storageSource: 'firestore' | 'local';
}

