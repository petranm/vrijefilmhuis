import {
  AppSettings,
  BLUEPRINT_LIMITS,
  Film,
  FilmLanguage,
  FilmSource,
  FilmStatus,
  Platform,
  PlatformStatus,
  SubtitleStatus,
} from '../types/cinema';

/**
 * Central studio blocklist filter.
 * Blocks Mosfilm, Lenfilm, Cyrillic equivalents, and 5tvrussia across all records,
 * search results, JSON imports, platform lists, and cleanup passes.
 */
const BLOCKED_STUDIO_PATTERNS: RegExp[] = [
  /mosfilm/i,
  /lenfilm/i,
  /мосфильм/i,
  /ленфильм/i,
  /5tvrussia/i,
  /5tv[\s_-]?russia/i,
  /mos[\s_-]?film/i,
  /len[\s_-]?film/i,
];

export function isBlockedStudio(item: unknown): boolean {
  if (!item) return false;
  if (typeof item === 'string') {
    return BLOCKED_STUDIO_PATTERNS.some((re) => re.test(item));
  }
  if (typeof item === 'object') {
    const rec = item as Record<string, unknown>;
    const fieldsToInspect: string[] = [];
    const candidateKeys = [
      'id',
      'title',
      'director',
      'description',
      'pageUrl',
      'directUrl',
      'poster',
      'platformId',
      'naam',
      'domein',
      'url',
      'categorie',
      'studio',
      'creator',
      'publisher',
      'collection',
    ];
    for (const key of candidateKeys) {
      const val = rec[key];
      if (typeof val === 'string') {
        fieldsToInspect.push(val);
      } else if (Array.isArray(val)) {
        for (const el of val) {
          if (typeof el === 'string') fieldsToInspect.push(el);
        }
      }
    }
    if (Array.isArray(rec.tags)) {
      for (const t of rec.tags) {
        if (typeof t === 'string') fieldsToInspect.push(t);
      }
    }
    if (rec.opmerkingen && typeof rec.opmerkingen === 'object') {
      const opm = rec.opmerkingen as Record<string, unknown>;
      for (const v of Object.values(opm)) {
        if (typeof v === 'string') fieldsToInspect.push(v);
      }
    }
    const combined = fieldsToInspect.join(' ');
    return BLOCKED_STUDIO_PATTERNS.some((re) => re.test(combined));
  }
  return false;
}

/**
 * Language & subtitle policy evaluation:
 * - English ('en'): always allowed without subtitles.
 * - Dutch ('nl'): toggled via settings.allowDutch.
 * - Silent ('silent'): toggled via settings.allowSilent.
 * - Other ('overig'): allowed ONLY if subtitleStatus is 'en' or 'nl', or manualLanguageOverride === true.
 */
export function isFilmAllowedByLanguage(film: Film, settings: AppSettings): boolean {
  if (film.manualLanguageOverride) return true;
  switch (film.language) {
    case 'en':
      return true;
    case 'nl':
      return settings.allowDutch;
    case 'silent':
      return settings.allowSilent;
    case 'overig':
      return film.subtitleStatus === 'en' || film.subtitleStatus === 'nl';
    default:
      return false;
  }
}

export function getLanguageExclusionReason(film: Film, settings: AppSettings): string | null {
  if (isFilmAllowedByLanguage(film, settings)) return null;
  if (film.language === 'nl' && !settings.allowDutch) {
    return 'Nederlandstalige films zijn uitgeschakeld in Instellingen.';
  }
  if (film.language === 'silent' && !settings.allowSilent) {
    return 'Stille films zijn uitgeschakeld in Instellingen.';
  }
  if (film.language === 'overig') {
    return 'Andere taal zonder vastgestelde Engelse of Nederlandse ondertiteling.';
  }
  return 'Uitgesloten door taalbeleid.';
}

/**
 * Automatic regex extraction of director names from descriptions
 * (e.g. "Directed by Fritz Lang", "regie: Joris Ivens", "A film by ...").
 */
export function extractDirectorFromText(description: string, fallback = ''): string {
  const cleanedFallback = fallback.trim();
  if (
    cleanedFallback &&
    cleanedFallback.toLowerCase() !== 'onbekend' &&
    cleanedFallback.toLowerCase() !== 'unknown'
  ) {
    return cleanedFallback.slice(0, BLUEPRINT_LIMITS.DIRECTOR_MAX);
  }

  if (!description) return 'Onbekend';

  const patterns: RegExp[] = [
    /(?:directed\s+by|dir\.?\s*:?|geregisseerd\s+door|regie\s*:?)\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ.'\-]+(?:\s+[A-ZÀ-Ýa-zà-ÿ.'\-]+){0,3})/i,
    /(?:a\s+film\s+by|een\s+film\s+van)\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ.'\-]+(?:\s+[A-ZÀ-Ýa-zà-ÿ.'\-]+){0,3})/i,
  ];

  for (const regex of patterns) {
    const match = description.match(regex);
    if (match?.[1]) {
      const candidate = match[1]
        .replace(/\b(?:and|with|starring|in|from|released|featuring|met|en|uit)\b.*$/i, '')
        .replace(/[,.;:]+$/, '')
        .trim();
      if (candidate.length >= 3 && candidate.length <= 80) {
        return candidate.slice(0, BLUEPRINT_LIMITS.DIRECTOR_MAX);
      }
    }
  }

  return 'Onbekend';
}

export function sanitizeId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, BLUEPRINT_LIMITS.ID_MAX);
  return cleaned || `item_${Date.now()}`;
}

export function normalizeTags(tags: string[]): { tags: string[]; tagsLower: string[] } {
  const seen = new Set<string>();
  const cleanTags: string[] = [];
  const cleanLower: string[] = [];

  for (const raw of tags) {
    const trimmed = String(raw || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, BLUEPRINT_LIMITS.TAG_ITEM_MAX);
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    cleanTags.push(trimmed);
    cleanLower.push(lower);
    if (cleanTags.length >= BLUEPRINT_LIMITS.TAGS_MAX_COUNT) break;
  }

  return { tags: cleanTags, tagsLower: cleanLower };
}

export function sanitizeFilm(input: Partial<Film>, fallbackOwnerId = 'local'): Film {
  const id = sanitizeId(input.id || input.title || `film_${Date.now()}`);
  const description = String(input.description || '')
    .trim()
    .slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX);
  const director = extractDirectorFromText(description, String(input.director || ''));
  const rawYear = typeof input.year === 'number' ? Math.round(input.year) : Number(input.year);
  const year =
    Number.isFinite(rawYear) &&
    rawYear >= BLUEPRINT_LIMITS.YEAR_MIN &&
    rawYear <= BLUEPRINT_LIMITS.YEAR_MAX
      ? rawYear
      : null;

  const { tags, tagsLower } = normalizeTags(Array.isArray(input.tags) ? input.tags : []);
  const validSources: FilmSource[] = ['ia', 'wm', 'curated', 'custom'];
  const source: FilmSource = validSources.includes(input.source as FilmSource)
    ? (input.source as FilmSource)
    : 'custom';

  const validLanguages: FilmLanguage[] = ['en', 'nl', 'silent', 'overig'];
  const language: FilmLanguage = validLanguages.includes(input.language as FilmLanguage)
    ? (input.language as FilmLanguage)
    : 'en';

  const validSubtitles: SubtitleStatus[] = ['not_needed', 'en', 'nl', 'intertitles', 'unknown'];
  const subtitleStatus: SubtitleStatus = validSubtitles.includes(
    input.subtitleStatus as SubtitleStatus
  )
    ? (input.subtitleStatus as SubtitleStatus)
    : language === 'en'
    ? 'not_needed'
    : language === 'silent'
    ? 'intertitles'
    : 'unknown';

  const validStatuses: FilmStatus[] = ['active', 'unavailable', 'needs_review'];
  const status: FilmStatus = validStatuses.includes(input.status as FilmStatus)
    ? (input.status as FilmStatus)
    : 'active';

  const nowIso = new Date().toISOString();

  return {
    id,
    title: String(input.title || 'Naamloze film')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
    year,
    director: director.slice(0, BLUEPRINT_LIMITS.DIRECTOR_MAX),
    category: String(input.category || (input.isCartoon ? 'Cartoons & Animatie' : 'Arthouse & Drama'))
      .trim()
      .slice(0, BLUEPRINT_LIMITS.CATEGORY_MAX),
    description,
    tags,
    tagsLower,
    poster: String(input.poster || '').trim().slice(0, BLUEPRINT_LIMITS.URL_MAX),
    pageUrl: String(input.pageUrl || '').trim().slice(0, BLUEPRINT_LIMITS.URL_MAX),
    directUrl: String(input.directUrl || '').trim().slice(0, BLUEPRINT_LIMITS.URL_MAX),
    source,
    platformId: String(input.platformId || (source === 'ia' ? 'internet-archive' : source === 'wm' ? 'wikimedia-commons' : 'eigen-archief'))
      .trim()
      .slice(0, BLUEPRINT_LIMITS.ID_MAX),
    isCartoon: Boolean(input.isCartoon),
    language,
    subtitleStatus,
    manualLanguageOverride: Boolean(input.manualLanguageOverride),
    status,
    lastCheckedAt: input.lastCheckedAt || null,
    checkHttpStatus:
      typeof input.checkHttpStatus === 'number' &&
      input.checkHttpStatus >= 0 &&
      input.checkHttpStatus <= 999
        ? Math.round(input.checkHttpStatus)
        : null,
    updatedAt: input.updatedAt || nowIso,
    visibility: 'public',
    ownerId: String(input.ownerId || fallbackOwnerId).slice(0, BLUEPRINT_LIMITS.ID_MAX),
  };
}

export function sanitizePlatform(input: Partial<Platform>, fallbackOwnerId = 'local'): Platform {
  const id = sanitizeId(input.id || input.naam || `platform_${Date.now()}`);
  const validStatuses: PlatformStatus[] = ['online', 'unreachable', 'unknown'];
  const status: PlatformStatus = validStatuses.includes(input.status as PlatformStatus)
    ? (input.status as PlatformStatus)
    : 'unknown';

  let domein = String(input.domein || '').trim();
  const url = String(input.url || '').trim().slice(0, BLUEPRINT_LIMITS.URL_MAX);
  if (!domein && url) {
    try {
      domein = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      domein = '';
    }
  }

  return {
    id,
    naam: String(input.naam || 'Onbekend platform')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.PLATFORM_NAAM_MAX),
    domein: domein.slice(0, BLUEPRINT_LIMITS.PLATFORM_DOMEIN_MAX),
    url: url || 'https://archive.org',
    categorie: String(input.categorie || 'Archief & Klassiekers')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.CATEGORY_MAX),
    isCartoonPlatform: Boolean(input.isCartoonPlatform),
    opmerkingen: {
      ondertiteling: String(input.opmerkingen?.ondertiteling || '')
        .trim()
        .slice(0, BLUEPRINT_LIMITS.OPMERKING_MAX),
      accountvrij_kijken: String(input.opmerkingen?.accountvrij_kijken || '')
        .trim()
        .slice(0, BLUEPRINT_LIMITS.OPMERKING_MAX),
      regiobeperking: String(input.opmerkingen?.regiobeperking || '')
        .trim()
        .slice(0, BLUEPRINT_LIMITS.OPMERKING_MAX),
      algemeen: String(input.opmerkingen?.algemeen || '')
        .trim()
        .slice(0, BLUEPRINT_LIMITS.OPMERKING_MAX),
    },
    actief: input.actief !== undefined ? Boolean(input.actief) : true,
    lastCheckedAt: input.lastCheckedAt || null,
    status,
    updatedAt: input.updatedAt || new Date().toISOString(),
    visibility: 'public',
    ownerId: String(input.ownerId || fallbackOwnerId).slice(0, BLUEPRINT_LIMITS.ID_MAX),
  };
}

/**
 * Converts SRT subtitle text into browser-compatible WebVTT.
 */
export function convertSrtToVtt(srtText: string): string {
  const normalized = srtText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (normalized.startsWith('WEBVTT')) return normalized;

  const converted = normalized
    // Convert 00:00:12,345 --> 00:00:15,678 to 00:00:12.345 --> 00:00:15.678
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
    .replace(/(\d{2}:\d{2}),(\d{3})/g, '$1.$2');

  return `WEBVTT\n\n${converted}\n`;
}

export function formatDutchDate(iso: string | null | undefined): string {
  if (!iso) return 'Nog niet gecontroleerd';
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Onbekend';
    return new Intl.DateTimeFormat('nl-NL', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return 'Onbekend';
  }
}

export function languageLabel(lang: FilmLanguage): string {
  switch (lang) {
    case 'en':
      return 'Engels';
    case 'nl':
      return 'Nederlands';
    case 'silent':
      return 'Stille film';
    case 'overig':
      return 'Overige taal';
  }
}

export function subtitleLabel(sub: SubtitleStatus): string {
  switch (sub) {
    case 'not_needed':
      return 'Niet nodig (Engels)';
    case 'en':
      return 'Engelse ondertiteling';
    case 'nl':
      return 'Nederlandse ondertiteling';
    case 'intertitles':
      return 'Tussentitels (stille film)';
    case 'unknown':
      return 'Onbekend';
  }
}
