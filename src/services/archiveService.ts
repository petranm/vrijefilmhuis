import {
  AppSettings,
  DiscoveryProgress,
  Film,
  FilmLanguage,
  FilmStatus,
  LinkCheckProgress,
  ResolvedStream,
  SubtitleTrack,
  WikiResult,
} from '../types/cinema';
import {
  convertSrtToVtt,
  extractDirectorFromText,
  isBlockedStudio,
  isFilmAllowedByLanguage,
  sanitizeFilm,
  sanitizeId,
} from '../utils/contentPolicy';

interface IAFileEntry {
  name?: string;
  format?: string;
  size?: string | number;
  length?: string;
  source?: string;
}

interface IAMetadataResponse {
  is_dark?: boolean;
  metadata?: {
    identifier?: string;
    title?: string;
    is_dark?: boolean;
    creator?: string | string[];
    description?: string | string[];
  };
  files?: IAFileEntry[];
}

export function extractIAIdentifier(film: Film): string | null {
  if (film.source === 'ia' && film.id) {
    return film.id;
  }
  if (film.pageUrl && film.pageUrl.includes('archive.org/details/')) {
    const match = film.pageUrl.match(/archive\.org\/details\/([^/?#]+)/i);
    if (match?.[1]) return match[1];
  }
  return null;
}

function guessSubtitleLang(filename: string): { label: string; srclang: string } {
  const lower = filename.toLowerCase();
  if (/(?:^|[._\-])(nl|dut|nld|dutch)(?:[._\-]|$)/.test(lower)) {
    return { label: 'Nederlands', srclang: 'nl' };
  }
  if (/(?:^|[._\-])(en|eng|english)(?:[._\-]|$)/.test(lower)) {
    return { label: 'Engels', srclang: 'en' };
  }
  if (/(?:^|[._\-])(fr|fre|fra)(?:[._\-]|$)/.test(lower)) {
    return { label: 'Frans', srclang: 'fr' };
  }
  if (/(?:^|[._\-])(de|ger|deu)(?:[._\-]|$)/.test(lower)) {
    return { label: 'Duits', srclang: 'de' };
  }
  return { label: 'Ondertiteling (CC)', srclang: 'en' };
}

/**
 * Resolves the fastest / smallest playable H.264 .mp4 from Internet Archive metadata
 * plus live WebVTT / converted-SRT subtitle tracks, with automatic fallback to archive.org/embed/{id}.
 */
export async function resolveFilmStream(film: Film): Promise<ResolvedStream> {
  const iaId = extractIAIdentifier(film);

  // 1. Wikimedia Commons or direct video URL
  if (film.source === 'wm' || (film.directUrl && /\.(mp4|webm|ogv|ogg|m4v)(\?.*)?$/i.test(film.directUrl))) {
    if (film.directUrl) {
      return {
        mode: 'video',
        videoUrl: film.directUrl,
        embedUrl: film.pageUrl || null,
        tracks: [],
        resolutionLabel: film.source === 'wm' ? 'Wikimedia Commons direct' : 'Directe HTML5-stream',
      };
    }
  }

  // 2. Internet Archive fast-play lookup via metadata API
  if (iaId) {
    const embedUrl = `https://archive.org/embed/${encodeURIComponent(iaId)}`;
    try {
      const resp = await fetch(`https://archive.org/metadata/${encodeURIComponent(iaId)}`);
      if (!resp.ok) {
        if (resp.status === 404 || resp.status === 410) {
          return {
            mode: 'none',
            videoUrl: null,
            embedUrl: null,
            tracks: [],
            resolutionLabel: 'Niet gevonden in archief',
          };
        }
        return {
          mode: 'iframe',
          videoUrl: null,
          embedUrl,
          tracks: [],
          resolutionLabel: 'Archive Embed (fallback)',
        };
      }
      const meta = (await resp.json()) as IAMetadataResponse;
      const isEmpty = !meta || Object.keys(meta).length === 0;
      const isDark = Boolean(meta?.is_dark || meta?.metadata?.is_dark);
      if (isEmpty || isDark || !Array.isArray(meta.files) || meta.files.length === 0) {
        return {
          mode: 'none',
          videoUrl: null,
          embedUrl: null,
          tracks: [],
          resolutionLabel: 'Item bestaat niet meer of is niet beschikbaar',
        };
      }

      // Filter playable H.264 / MPEG4 .mp4 (and fallback .webm/.ogv) files
      const playableCandidates = meta.files
        .filter((f) => {
          const name = (f.name || '').toLowerCase();
          if (!/\.(mp4|m4v|webm|ogv)$/.test(name)) return false;
          if (name.includes('preview') || name.includes('sample') || name.includes('_thumbs')) {
            return false;
          }
          const sizeBytes = Number(f.size || 0);
          if (sizeBytes > 0 && sizeBytes < 120_000) return false;
          return true;
        })
        .map((f) => {
          const name = f.name || '';
          const lower = name.toLowerCase();
          const fmt = (f.format || '').toLowerCase();
          return {
            name,
            format: f.format || 'MP4',
            size: Number(f.size || Number.MAX_SAFE_INTEGER),
            isMp4: lower.endsWith('.mp4') || lower.endsWith('.m4v'),
            isH264:
              lower.endsWith('.mp4') &&
              (fmt.includes('h.264') || fmt.includes('512kb') || fmt.includes('mpeg4')),
          };
        })
        // Prefer H.264 MP4, then any MP4, then smallest size for fast start on desktop + iPad
        .sort((a, b) => {
          if (a.isH264 !== b.isH264) return a.isH264 ? -1 : 1;
          if (a.isMp4 !== b.isMp4) return a.isMp4 ? -1 : 1;
          return a.size - b.size;
        });

      // Resolve subtitle files (.vtt / .srt)
      const subFiles = meta.files.filter((f) => {
        const name = (f.name || '').toLowerCase();
        return name.endsWith('.vtt') || name.endsWith('.srt');
      });

      const tracks: SubtitleTrack[] = [];
      for (const sub of subFiles.slice(0, 4)) {
        if (!sub.name) continue;
        const rawUrl = `https://archive.org/download/${encodeURIComponent(iaId)}/${encodeURIComponent(
          sub.name
        ).replace(/%2F/g, '/')}`;
        const langInfo = guessSubtitleLang(sub.name);
        try {
          const subResp = await fetch(rawUrl);
          if (subResp.ok) {
            const text = await subResp.text();
            const vttContent = sub.name.toLowerCase().endsWith('.srt')
              ? convertSrtToVtt(text)
              : text.trim().startsWith('WEBVTT')
              ? text
              : `WEBVTT\n\n${text}`;
            const blob = new Blob([vttContent], { type: 'text/vtt;charset=utf-8' });
            const objectUrl = URL.createObjectURL(blob);
            tracks.push({
              label: langInfo.label,
              srclang: langInfo.srclang,
              url: objectUrl,
              isObjectUrl: true,
              originalName: sub.name,
            });
          }
        } catch {
          // If CORS prevents reading SRT, attach VTT directly if already VTT
          if (sub.name.toLowerCase().endsWith('.vtt')) {
            tracks.push({
              label: langInfo.label,
              srclang: langInfo.srclang,
              url: rawUrl,
              isObjectUrl: false,
              originalName: sub.name,
            });
          }
        }
      }

      if (playableCandidates.length > 0) {
        const chosen = playableCandidates[0];
        const videoUrl = `https://archive.org/download/${encodeURIComponent(iaId)}/${encodeURIComponent(
          chosen.name
        ).replace(/%2F/g, '/')}`;
        const mb =
          chosen.size < Number.MAX_SAFE_INTEGER
            ? ` (${Math.max(1, Math.round(chosen.size / (1024 * 1024)))} MB)`
            : '';
        return {
          mode: 'video',
          videoUrl,
          embedUrl,
          tracks,
          resolutionLabel: `Snelle H.264 MP4${mb}`,
        };
      }

      // No browser-playable video file exists in this Internet Archive item
      return {
        mode: 'none',
        videoUrl: null,
        embedUrl: null,
        tracks: [],
        resolutionLabel: 'Geen afspeelbaar videobestand gevonden',
      };
    } catch {
      return {
        mode: 'iframe',
        videoUrl: null,
        embedUrl,
        tracks: [],
        resolutionLabel: 'Internet Archive Embed (fallback)',
      };
    }
  }

  // 3. Fallback for direct URL or iframe
  if (film.directUrl) {
    return {
      mode: 'video',
      videoUrl: film.directUrl,
      embedUrl: film.pageUrl || null,
      tracks: [],
      resolutionLabel: 'Directe stream',
    };
  }

  return {
    mode: 'none',
    videoUrl: null,
    embedUrl: film.pageUrl || null,
    tracks: [],
    resolutionLabel: 'Geen directe stream',
  };
}

/**
 * Checks whether a single film still exists AND has a browser-playable video stream.
 */
export async function checkFilmAvailability(film: Film): Promise<{
  status: FilmStatus;
  httpStatus: number | null;
  outcome: 'active' | 'unavailable' | 'unknown';
}> {
  const iaId = extractIAIdentifier(film);

  // Internet Archive check via official metadata endpoint: must exist, not be dark, and contain playable video
  if (iaId) {
    try {
      const resp = await fetch(`https://archive.org/metadata/${encodeURIComponent(iaId)}`);
      if (!resp.ok) {
        return {
          status: resp.status === 404 || resp.status === 410 ? 'unavailable' : 'needs_review',
          httpStatus: resp.status,
          outcome: resp.status === 404 || resp.status === 410 ? 'unavailable' : 'unknown',
        };
      }
      const data = (await resp.json()) as IAMetadataResponse;
      const isEmpty = !data || Object.keys(data).length === 0;
      const isDark = Boolean(data?.is_dark || data?.metadata?.is_dark);
      const files = Array.isArray(data?.files) ? data.files : [];
      const hasPlayableVideo = files.some((f) => {
        const name = (f.name || '').toLowerCase();
        if (!/\.(mp4|m4v|webm|ogv)$/.test(name)) return false;
        if (name.includes('preview') || name.includes('sample') || name.includes('_thumbs')) {
          return false;
        }
        const sz = Number(f.size || 0);
        return sz === 0 || sz >= 120_000;
      });

      if (isEmpty || isDark || files.length === 0 || !hasPlayableVideo) {
        return { status: 'unavailable', httpStatus: resp.status, outcome: 'unavailable' };
      }
      return { status: 'active', httpStatus: resp.status, outcome: 'active' };
    } catch {
      return { status: film.status, httpStatus: null, outcome: 'unknown' };
    }
  }

  // Wikimedia Commons check via API
  if (film.source === 'wm' && film.pageUrl) {
    try {
      const titleMatch = film.pageUrl.match(/wiki\/(File:[^?#]+)/i);
      if (titleMatch?.[1]) {
        const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
          decodeURIComponent(titleMatch[1])
        )}&prop=imageinfo&iiprop=url&format=json&origin=*`;
        const resp = await fetch(apiUrl);
        if (resp.ok) {
          const json = (await resp.json()) as {
            query?: { pages?: Record<string, { missing?: string; imageinfo?: { url: string }[] }> };
          };
          const pages = json.query?.pages || {};
          const firstPage = Object.values(pages)[0];
          if (!firstPage || 'missing' in firstPage || !firstPage.imageinfo?.length) {
            return { status: 'unavailable', httpStatus: 404, outcome: 'unavailable' };
          }
          return { status: 'active', httpStatus: 200, outcome: 'active' };
        }
      }
    } catch {
      return { status: film.status, httpStatus: null, outcome: 'unknown' };
    }
  }

  // Generic direct URL HEAD/GET check with no-cors fallback
  const targetUrl = film.directUrl || film.pageUrl;
  if (!targetUrl) {
    return { status: 'needs_review', httpStatus: null, outcome: 'unknown' };
  }

  try {
    const resp = await fetch(targetUrl, { method: 'HEAD' });
    if (resp.ok) {
      return { status: 'active', httpStatus: resp.status, outcome: 'active' };
    }
    if (resp.status === 404 || resp.status === 410) {
      return { status: 'unavailable', httpStatus: resp.status, outcome: 'unavailable' };
    }
    return { status: 'needs_review', httpStatus: resp.status, outcome: 'unknown' };
  } catch {
    // Fallback to no-cors probe to distinguish network unreachable vs CORS restriction
    try {
      await fetch(targetUrl, { method: 'GET', mode: 'no-cors' });
      return { status: film.status, httpStatus: null, outcome: 'unknown' };
    } catch {
      return { status: 'unavailable', httpStatus: 0, outcome: 'unavailable' };
    }
  }
}

export async function runBatchAvailabilityCheck(
  films: Film[],
  batchSize: number,
  onFilmChecked: (filmId: string, status: FilmStatus, httpStatus: number | null) => Promise<void> | void,
  onProgress: (progress: LinkCheckProgress) => void,
  shouldAbort: () => boolean
): Promise<LinkCheckProgress> {
  const safeBatch = Math.max(2, Math.min(10, batchSize || 6));
  const state: LinkCheckProgress = {
    running: true,
    total: films.length,
    checked: 0,
    active: 0,
    unavailable: 0,
    unknown: 0,
    currentTitle: '',
  };
  onProgress({ ...state });

  for (let i = 0; i < films.length; i += safeBatch) {
    if (shouldAbort()) break;
    const batch = films.slice(i, i + safeBatch);

    await Promise.all(
      batch.map(async (film) => {
        if (shouldAbort()) return;
        state.currentTitle = film.title;
        onProgress({ ...state });
        const result = await checkFilmAvailability(film);
        if (result.outcome === 'active') state.active += 1;
        else if (result.outcome === 'unavailable') state.unavailable += 1;
        else state.unknown += 1;
        state.checked += 1;
        await onFilmChecked(film.id, result.status, result.httpStatus);
        onProgress({ ...state });
      })
    );

    if (i + safeBatch < films.length && !shouldAbort()) {
      await new Promise((r) => setTimeout(r, 450));
    }
  }

  state.running = false;
  state.currentTitle = '';
  onProgress({ ...state });
  return state;
}

function detectLanguageFromStrings(raw: string, isSilentHint: boolean): FilmLanguage {
  const lower = raw.toLowerCase();
  if (isSilentHint || /\bsilent\b|\bstille film\b|\bintertitles\b/.test(lower)) return 'silent';
  if (/\bdutch\b|\bnederlands\b|\bnld\b|\bdut\b/.test(lower)) return 'nl';
  if (/\benglish\b|\beng\b|\ben\b/.test(lower) || !raw.trim()) return 'en';
  return 'overig';
}

/**
 * Live search on Internet Archive. Automatically excludes Mosfilm / Lenfilm / 5tvrussia.
 */
export async function searchInternetArchive(
  queryText: string,
  typeFilter: 'all' | 'films' | 'cartoons',
  yearFrom?: number | null,
  yearTo?: number | null,
  page = 1,
  rows = 24
): Promise<Film[]> {
  const qClean = queryText.trim();
  const clauses: string[] = ['mediatype:(movies)'];

  if (qClean) {
    clauses.push(`(${qClean})`);
  }
  if (typeFilter === 'cartoons') {
    clauses.push('(collection:(animationandcartoons) OR subject:(cartoon OR animation))');
  } else if (typeFilter === 'films') {
    clauses.push('NOT subject:(cartoon) AND NOT collection:(animationandcartoons)');
  }
  if (yearFrom || yearTo) {
    const from = yearFrom || 1890;
    const to = yearTo || 2030;
    clauses.push(`year:[${from} TO ${to}]`);
  }

  // Exclude blocked studios right in the query too
  clauses.push('NOT (mosfilm OR lenfilm OR 5tvrussia)');

  const params = new URLSearchParams({
    q: clauses.join(' AND '),
    output: 'json',
    rows: String(Math.max(10, Math.min(50, rows))),
    page: String(Math.max(1, page)),
  });
  for (const field of ['identifier', 'title', 'year', 'creator', 'description', 'subject', 'language']) {
    params.append('fl[]', field);
  }
  params.append('sort[]', 'downloads desc');

  const resp = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`);
  if (!resp.ok) throw new Error(`Internet Archive gaf status ${resp.status}`);
  const data = (await resp.json()) as {
    response?: {
      docs?: Array<{
        identifier?: string;
        title?: string;
        year?: string | number;
        creator?: string | string[];
        description?: string | string[];
        subject?: string | string[];
        language?: string | string[];
      }>;
    };
  };

  const docs = data.response?.docs || [];
  const results: Film[] = [];

  for (const docItem of docs) {
    if (!docItem.identifier || !docItem.title) continue;
    const rawDesc = Array.isArray(docItem.description)
      ? docItem.description.join(' ')
      : docItem.description || '';
    const cleanDesc = rawDesc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const rawCreator = Array.isArray(docItem.creator)
      ? docItem.creator.join(', ')
      : docItem.creator || '';
    const rawSubjects = Array.isArray(docItem.subject)
      ? docItem.subject
      : docItem.subject
      ? [docItem.subject]
      : [];
    const rawLang = Array.isArray(docItem.language)
      ? docItem.language.join(' ')
      : docItem.language || '';

    if (
      isBlockedStudio({
        id: docItem.identifier,
        title: docItem.title,
        director: rawCreator,
        description: cleanDesc,
        tags: rawSubjects,
      })
    ) {
      continue;
    }

    const joinedMeta = `${docItem.title} ${cleanDesc} ${rawSubjects.join(' ')}`.toLowerCase();
    const isCartoon =
      typeFilter === 'cartoons' ||
      /\b(cartoon|animation|animated|popeye|betty boop|fleischer|looney tunes|felix the cat|mickey mouse)\b/.test(
        joinedMeta
      );

    const parsedYear = Number(docItem.year);
    const validYear =
      Number.isFinite(parsedYear) && parsedYear >= 1880 && parsedYear <= 2035 ? parsedYear : null;
    const isSilent = (validYear !== null && validYear <= 1928) || /\bsilent\b/.test(joinedMeta);
    const language = detectLanguageFromStrings(rawLang, isSilent);

    const director = extractDirectorFromText(cleanDesc, rawCreator);

    let category = isCartoon ? 'Cartoons & Animatie' : 'Arthouse & Drama';
    if (!isCartoon) {
      if (/noir|crime|thriller|detective|mystery/.test(joinedMeta)) category = 'Film Noir & Thriller';
      else if (/horror|vampire|zombie|monster|haunted/.test(joinedMeta)) category = 'Horror & Mysterie';
      else if (/comedy|slapstick|chaplin|keaton|laurel/.test(joinedMeta)) category = 'Komedie & Slapstick';
      else if (/sci-fi|science fiction|outer space|alien/.test(joinedMeta))
        category = 'Sciencefiction & Fantasie';
      else if (/documentary|newsreel|prelinger/.test(joinedMeta)) category = 'Documentaire';
      else if (isSilent) category = 'Stille Film & Klassiekers';
      else if (/short|experimental|avant-garde/.test(joinedMeta))
        category = 'Korte Film & Experimenteel';
    }

    const film = sanitizeFilm({
      id: sanitizeId(docItem.identifier),
      title: docItem.title,
      year: validYear,
      director,
      category,
      description: cleanDesc || 'Gevonden via Internet Archive.',
      tags: rawSubjects.slice(0, 8),
      poster: `https://archive.org/services/img/${encodeURIComponent(docItem.identifier)}`,
      pageUrl: `https://archive.org/details/${encodeURIComponent(docItem.identifier)}`,
      directUrl: '',
      source: 'ia',
      platformId: isCartoon ? 'ia-animation-shorts' : 'internet-archive',
      isCartoon,
      language,
      subtitleStatus:
        language === 'en'
          ? 'not_needed'
          : language === 'silent'
          ? 'intertitles'
          : /\benglish subtitle|eng sub\b/.test(joinedMeta)
          ? 'en'
          : 'unknown',
      status: 'active',
    });

    results.push(film);
  }

  return results;
}

/**
 * Live search on Wikimedia Commons for playable public-domain video files.
 */
export async function searchWikimediaCommons(
  queryText: string,
  typeFilter: 'all' | 'films' | 'cartoons'
): Promise<Film[]> {
  const q = queryText.trim();
  if (!q) return [];
  const searchTerm =
    typeFilter === 'cartoons' ? `${q} cartoon OR animation filetype:video` : `${q} filetype:video`;

  const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srlimit=12&srsearch=${encodeURIComponent(
    searchTerm
  )}&format=json&origin=*`;

  const resp = await fetch(searchUrl);
  if (!resp.ok) throw new Error(`Wikimedia Commons gaf status ${resp.status}`);
  const data = (await resp.json()) as {
    query?: { search?: Array<{ title: string; snippet: string }> };
  };
  const hits = data.query?.search || [];
  if (hits.length === 0) return [];

  const titles = hits.map((h) => h.title).join('|');
  const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    titles
  )}&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=640&format=json&origin=*`;

  const infoResp = await fetch(infoUrl);
  if (!infoResp.ok) return [];
  const infoJson = (await infoResp.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          title: string;
          imageinfo?: Array<{
            url: string;
            thumburl?: string;
            descriptionurl?: string;
            mime?: string;
            extmetadata?: {
              ImageDescription?: { value: string };
              Artist?: { value: string };
              DateTimeOriginal?: { value: string };
            };
          }>;
        }
      >;
    };
  };

  const results: Film[] = [];
  for (const page of Object.values(infoJson.query?.pages || {})) {
    const info = page.imageinfo?.[0];
    if (!info || !info.url) continue;
    if (info.mime && !info.mime.startsWith('video/') && !/\.(webm|ogv|mp4)$/i.test(info.url)) {
      continue;
    }

    const cleanTitle = page.title
      .replace(/^File:/i, '')
      .replace(/\.(webm|ogv|ogg|mp4)$/i, '')
      .replace(/_/g, ' ');
    const rawDesc = (info.extmetadata?.ImageDescription?.value || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const rawArtist = (info.extmetadata?.Artist?.value || '')
      .replace(/<[^>]+>/g, ' ')
      .trim();
    const rawDate = info.extmetadata?.DateTimeOriginal?.value || cleanTitle;
    const yearMatch = rawDate.match(/\b(18[89]\d|19\d\d|20[0-2]\d)\b/);
    const year = yearMatch ? Number(yearMatch[1]) : null;

    if (
      isBlockedStudio({
        title: cleanTitle,
        director: rawArtist,
        description: rawDesc,
        url: info.url,
      })
    ) {
      continue;
    }

    const isCartoon =
      typeFilter === 'cartoons' || /cartoon|animation|animated|disney|fleischer/i.test(cleanTitle);

    results.push(
      sanitizeFilm({
        id: sanitizeId(`wm_${cleanTitle}`),
        title: cleanTitle,
        year,
        director: extractDirectorFromText(rawDesc, rawArtist),
        category: isCartoon ? 'Cartoons & Animatie' : 'Stille Film & Klassiekers',
        description: rawDesc || 'Publiek videobestand uit Wikimedia Commons.',
        tags: ['Wikimedia Commons', isCartoon ? 'Cartoon' : 'Archieffilm'],
        poster: info.thumburl || '',
        pageUrl:
          info.descriptionurl ||
          `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
        directUrl: info.url,
        source: 'wm',
        platformId: 'wikimedia-commons',
        isCartoon,
        language: year && year <= 1928 ? 'silent' : 'en',
        subtitleStatus: year && year <= 1928 ? 'intertitles' : 'not_needed',
        status: 'active',
      })
    );
  }

  return results;
}

/**
 * Live search on Dutch & English Wikipedia for film background context.
 */
export async function searchWikipediaBackground(queryText: string): Promise<WikiResult[]> {
  const q = queryText.trim();
  if (!q) return [];

  const fetchWiki = async (lang: 'nl' | 'en'): Promise<WikiResult[]> => {
    try {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=4&srsearch=${encodeURIComponent(
        `${q} film`
      )}&format=json&origin=*`;
      const resp = await fetch(url);
      if (!resp.ok) return [];
      const json = (await resp.json()) as {
        query?: { search?: Array<{ title: string; snippet: string }> };
      };
      return (json.query?.search || [])
        .filter((item) => !isBlockedStudio(`${item.title} ${item.snippet}`))
        .map((item) => ({
          title: item.title,
          snippet: item.snippet.replace(/<[^>]+>/g, ''),
          url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(
            item.title.replace(/ /g, '_')
          )}`,
          lang,
        }));
    } catch {
      return [];
    }
  };

  const [nlRes, enRes] = await Promise.all([fetchWiki('nl'), fetchWiki('en')]);
  return [...nlRes, ...enRes];
}

export interface DiscoveryTopic {
  id: string;
  label: string;
  query: string;
  typeFilter: 'all' | 'films' | 'cartoons';
  yearFrom?: number;
  yearTo?: number;
}

export const DISCOVERY_TOPICS: DiscoveryTopic[] = [
  {
    id: 'film-noir',
    label: 'Film Noir & Thriller',
    query: 'collection:(feature_films) AND (subject:"film noir" OR subject:thriller OR subject:mystery)',
    typeFilter: 'films',
    yearFrom: 1935,
    yearTo: 1975,
  },
  {
    id: 'classic-cartoons',
    label: 'Klassieke Cartoons & Animatie',
    query: 'collection:(animationandcartoons) AND (subject:cartoon OR subject:animation)',
    typeFilter: 'cartoons',
    yearFrom: 1920,
    yearTo: 1970,
  },
  {
    id: 'silent-classics',
    label: 'Stille Film & Klassiekers',
    query: 'collection:(silent_films OR feature_films)',
    typeFilter: 'films',
    yearFrom: 1912,
    yearTo: 1929,
  },
  {
    id: 'comedy-slapstick',
    label: 'Komedie & Slapstick',
    query: 'collection:(feature_films OR comedy_films) AND (subject:comedy OR subject:slapstick)',
    typeFilter: 'films',
    yearFrom: 1920,
    yearTo: 1970,
  },
  {
    id: 'horror-scifi',
    label: 'Horror & Sciencefiction',
    query: 'collection:(sci_fi_horror OR feature_films) AND (subject:horror OR subject:"science fiction")',
    typeFilter: 'films',
    yearFrom: 1925,
    yearTo: 1980,
  },
  {
    id: 'arthouse-drama',
    label: 'Arthouse & Drama',
    query: 'collection:(feature_films) AND (subject:drama OR subject:classic)',
    typeFilter: 'films',
    yearFrom: 1930,
    yearTo: 1980,
  },
  {
    id: 'documentary-archive',
    label: 'Documentaires & Filmarchief',
    query: 'collection:(prelinger OR documentary) AND subject:documentary',
    typeFilter: 'films',
    yearFrom: 1930,
    yearTo: 1985,
  },
];

export interface AutoDiscoverResult {
  addedFilms: Film[];
  topicId: string;
  topicLabel: string;
  nextPageForTopic: number;
  scanned: number;
  skippedExisting: number;
  skippedUnplayable: number;
  skippedLanguage: number;
  aborted: boolean;
}

/**
 * Automatically searches Internet Archive for public-domain films/cartoons in a topic,
 * skips duplicates, blocked studios, and disallowed languages, verifies real playability
 * via archive.org/metadata/{id}, and returns only live-verified playable films.
 */
export async function runAutoDiscoverFilms(params: {
  topic: DiscoveryTopic;
  startPage: number;
  targetCount: number;
  existingIds: Set<string>;
  retiredIds: Set<string>;
  settings: AppSettings;
  onProgress: (progress: DiscoveryProgress) => void;
  shouldAbort: () => boolean;
}): Promise<AutoDiscoverResult> {
  const target = Math.max(1, Math.min(25, params.targetCount || 10));
  const seenIds = new Set<string>([...params.existingIds, ...params.retiredIds]);
  const addedFilms: Film[] = [];
  let page = Math.max(1, params.startPage || 1);
  const maxPagesToTry = 3;

  const progress: DiscoveryProgress = {
    running: true,
    topicLabel: params.topic.label,
    scanned: 0,
    verified: 0,
    added: 0,
    skippedExisting: 0,
    skippedUnplayable: 0,
    skippedLanguage: 0,
    targetCount: target,
    currentTitle: 'Zoeken in Internet Archive…',
  };
  params.onProgress({ ...progress });

  for (let p = 0; p < maxPagesToTry; p += 1) {
    if (params.shouldAbort() || addedFilms.length >= target) break;

    const candidates = await searchInternetArchive(
      params.topic.query,
      params.topic.typeFilter,
      params.topic.yearFrom,
      params.topic.yearTo,
      page,
      30
    );

    if (candidates.length === 0) {
      // Wrap back to page 1 on future runs if we reached the end of this topic
      page = 1;
      break;
    }

    // Verify candidates in small parallel batches of 3 to stay fast and polite to archive.org
    for (let i = 0; i < candidates.length; i += 3) {
      if (params.shouldAbort() || addedFilms.length >= target) break;
      const slice = candidates.slice(i, i + 3);
      const toCheck: Film[] = [];

      for (const candidate of slice) {
        progress.scanned += 1;
        if (isBlockedStudio(candidate) || seenIds.has(candidate.id)) {
          progress.skippedExisting += 1;
          continue;
        }
        seenIds.add(candidate.id);
        if (!isFilmAllowedByLanguage(candidate, params.settings)) {
          progress.skippedLanguage += 1;
          continue;
        }
        toCheck.push(candidate);
      }

      if (toCheck.length === 0) {
        params.onProgress({ ...progress });
        continue;
      }

      progress.currentTitle = toCheck[0].title;
      params.onProgress({ ...progress });

      const checked = await Promise.all(
        toCheck.map(async (film) => ({
          film,
          check: await checkFilmAvailability(film),
        }))
      );

      const nowIso = new Date().toISOString();
      for (const { film, check } of checked) {
        if (params.shouldAbort() || addedFilms.length >= target) break;
        progress.verified += 1;
        if (check.outcome === 'active') {
          addedFilms.push({
            ...film,
            status: 'active',
            lastCheckedAt: nowIso,
            checkHttpStatus: check.httpStatus,
            updatedAt: nowIso,
          });
          progress.added += 1;
        } else {
          progress.skippedUnplayable += 1;
        }
      }

      params.onProgress({ ...progress });
      if (!params.shouldAbort() && addedFilms.length < target) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }

    page += 1;
  }

  progress.running = false;
  progress.currentTitle = '';
  params.onProgress({ ...progress });

  return {
    addedFilms,
    topicId: params.topic.id,
    topicLabel: params.topic.label,
    nextPageForTopic: page > 12 ? 1 : page,
    scanned: progress.scanned,
    skippedExisting: progress.skippedExisting,
    skippedUnplayable: progress.skippedUnplayable,
    skippedLanguage: progress.skippedLanguage,
    aborted: params.shouldAbort(),
  };
}

