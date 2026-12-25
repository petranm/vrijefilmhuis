import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Play,
  Plus,
  Search,
} from 'lucide-react';
import {
  searchInternetArchive,
  searchWikimediaCommons,
  searchWikipediaBackground,
} from '../services/archiveService';
import { Film, Platform, WikiResult } from '../types/cinema';
import { isBlockedStudio } from '../utils/contentPolicy';
import { FilmPoster } from './FilmPoster';

interface FilmzoekerViewProps {
  initialQuery: string;
  indexedFilms: Film[];
  platforms: Platform[];
  onPlayFilm: (film: Film) => void;
  onAddFilmToIndex: (film: Film) => Promise<boolean>;
}

function buildExternalSearchUrl(platform: Platform, query: string): string {
  const q = encodeURIComponent(query.trim());
  if (!q) return platform.url;
  const domain = platform.domein.toLowerCase();
  if (domain.includes('archive.org')) {
    return `https://archive.org/search?query=${q}`;
  }
  if (domain.includes('wikimedia.org')) {
    return `https://commons.wikimedia.org/w/index.php?search=${q}+filetype%3Avideo`;
  }
  if (domain.includes('supercartoons.net')) {
    return `https://www.supercartoons.net/?s=${q}`;
  }
  if (domain.includes('youtube.com')) {
    return `https://www.youtube.com/@KoreanFilm/search?query=${q}`;
  }
  if (domain.includes('eyefilm.nl')) {
    return `https://player.eyefilm.nl/search?q=${q}`;
  }
  if (domain.includes('arte.tv')) {
    return `https://www.arte.tv/en/search/?q=${q}`;
  }
  if (domain.includes('npo.nl')) {
    return `https://npo.nl/start/zoeken?q=${q}`;
  }
  if (domain.includes('nfb.ca')) {
    return `https://www.nfb.ca/search/?q=${q}`;
  }
  if (domain.includes('rarefilmm.com')) {
    return `https://rarefilmm.com/?s=${q}`;
  }
  if (domain.includes('openbeelden.nl')) {
    return `https://www.openbeelden.nl/search?q=${q}`;
  }
  return `https://duckduckgo.com/?q=site%3A${encodeURIComponent(platform.domein)}+${q}`;
}

export const FilmzoekerView: React.FC<FilmzoekerViewProps> = ({
  initialQuery,
  indexedFilms,
  platforms,
  onPlayFilm,
  onAddFilmToIndex,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [srcIndex, setSrcIndex] = useState(true);
  const [srcIA, setSrcIA] = useState(true);
  const [srcWM, setSrcWM] = useState(true);
  const [srcWiki, setSrcWiki] = useState(true);

  const [typeFilter, setTypeFilter] = useState<'all' | 'films' | 'cartoons'>('all');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');

  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [iaResults, setIaResults] = useState<Film[]>([]);
  const [wmResults, setWmResults] = useState<Film[]>([]);
  const [wikiResults, setWikiResults] = useState<WikiResult[]>([]);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  const [externalPanelOpen, setExternalPanelOpen] = useState(false);
  const [onlyCartoonPlatforms, setOnlyCartoonPlatforms] = useState(false);

  const indexedIdSet = useMemo(() => new Set(indexedFilms.map((f) => f.id)), [indexedFilms]);

  const localResults = useMemo(() => {
    if (!srcIndex) return [];
    const q = query.trim().toLowerCase();
    const minY = yearFrom ? Number(yearFrom) : null;
    const maxY = yearTo ? Number(yearTo) : null;

    return indexedFilms.filter((f) => {
      if (isBlockedStudio(f)) return false;
      if (typeFilter === 'films' && f.isCartoon) return false;
      if (typeFilter === 'cartoons' && !f.isCartoon) return false;
      if (minY && f.year && f.year < minY) return false;
      if (maxY && f.year && f.year > maxY) return false;
      if (!q) return false;
      const hay = `${f.title} ${f.director} ${f.description} ${f.tags.join(' ')} ${f.category}`.toLowerCase();
      return hay.includes(q);
    });
  }, [indexedFilms, srcIndex, query, typeFilter, yearFrom, yearTo]);

  const runLiveSearch = async (searchText: string) => {
    const clean = searchText.trim();
    if (!clean) return;
    if (isBlockedStudio(clean)) {
      setErrorMsg('Zoekopdrachten voor geblokkeerde studio’s (Mosfilm / Lenfilm / 5tvrussia) worden uitgesloten.');
      setIaResults([]);
      setWmResults([]);
      setWikiResults([]);
      setHasSearched(true);
      return;
    }

    setSearching(true);
    setErrorMsg(null);
    setHasSearched(true);

    const minY = yearFrom ? Number(yearFrom) : null;
    const maxY = yearTo ? Number(yearTo) : null;

    try {
      const [ia, wm, wiki] = await Promise.all([
        srcIA ? searchInternetArchive(clean, typeFilter, minY, maxY).catch(() => []) : Promise.resolve([]),
        srcWM ? searchWikimediaCommons(clean, typeFilter).catch(() => []) : Promise.resolve([]),
        srcWiki ? searchWikipediaBackground(clean).catch(() => []) : Promise.resolve([]),
      ]);

      const filteredWm = wm.filter((f) => {
        if (minY && f.year && f.year < minY) return false;
        if (maxY && f.year && f.year > maxY) return false;
        return true;
      });

      setIaResults(ia);
      setWmResults(filteredWm);
      setWikiResults(wiki);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Zoeken mislukt.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      setQuery(initialQuery);
      runLiveSearch(initialQuery);
    }
  }, [initialQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runLiveSearch(query);
  };

  const handleAdd = async (film: Film) => {
    const ok = await onAddFilmToIndex(film);
    if (ok) {
      setAddedIds((prev) => new Set(prev).add(film.id));
    }
  };

  const activePlatforms = useMemo(() => {
    return platforms.filter((p) => {
      if (!p.actief || isBlockedStudio(p)) return false;
      if (onlyCartoonPlatforms && !p.isCartoonPlatform) return false;
      return true;
    });
  }, [platforms, onlyCartoonPlatforms]);

  return (
    <section className="space-y-6">
      <div className="border-b border-[#332922] pb-4">
        <h2 className="font-serif-cinema text-2xl sm:text-3xl text-[#f5efe6]">Filmzoeker</h2>
        <p className="text-sm text-[#b5a795] mt-1">
          Doorzoek tegelijk je eigen Firestore-index, Internet Archive, Wikimedia Commons en
          Wikipedia. Mosfilm, Lenfilm en 5tvrussia worden automatisch geweerd.
        </p>
      </div>

      {/* Direct Live Search Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-[#16110e] border border-[#332922] rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#b5a795] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek op filmtitel, regisseur, acteur of cartoon (bijv. Chaplin, Noir, Fleischer)…"
              className="w-full pl-10 pr-4 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="px-5 py-2.5 rounded-lg bg-[#e2b659] text-[#090706] font-semibold text-sm hover:bg-[#ecd088] disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            {searching ? 'Zoeken…' : 'Zoek live'}
          </button>
        </div>

        {/* Toggleable Sources */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs sm:text-sm text-[#f5efe6]">
          <span className="text-[#b5a795] text-xs">Bronnen:</span>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={srcIndex}
              onChange={(e) => setSrcIndex(e.target.checked)}
            />
            <span>Eigen index &amp; Firestore</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={srcIA}
              onChange={(e) => setSrcIA(e.target.checked)}
            />
            <span>Internet Archive</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={srcWM}
              onChange={(e) => setSrcWM(e.target.checked)}
            />
            <span>Wikimedia Commons</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={srcWiki}
              onChange={(e) => setSrcWiki(e.target.checked)}
            />
            <span>Wikipedia achtergrond</span>
          </label>
        </div>

        {/* Type Filter + Year Range */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#332922]/80">
          <div className="inline-flex items-center gap-1 p-1 bg-[#120d0a] border border-[#332922] rounded-lg">
            {(
              [
                ['all', 'Alles'],
                ['films', 'Alleen films'],
                ['cartoons', 'Alleen cartoons'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTypeFilter(val)}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  typeFilter === val
                    ? 'bg-[#e2b659] text-[#090706]'
                    : 'text-[#b5a795] hover:text-[#f5efe6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-[#b5a795]">
            <span>Jaartal:</span>
            <input
              type="number"
              min={1890}
              max={2030}
              value={yearFrom}
              onChange={(e) => setYearFrom(e.target.value)}
              placeholder="Van (bijv. 1920)"
              className="w-28 px-2.5 py-1.5 text-xs tabular-nums"
            />
            <span>–</span>
            <input
              type="number"
              min={1890}
              max={2030}
              value={yearTo}
              onChange={(e) => setYearTo(e.target.value)}
              placeholder="Tot (bijv. 1969)"
              className="w-28 px-2.5 py-1.5 text-xs tabular-nums"
            />
          </div>
        </div>
      </form>

      {/* Collapsible External Firestore Platforms Search Panel */}
      <div className="bg-[#16110e] border border-[#332922] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setExternalPanelOpen((o) => !o)}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#1e1713] transition-colors cursor-pointer"
        >
          <div>
            <span className="text-sm font-medium text-[#f5efe6]">
              Zoek direct op opgeslagen externe platforms ({activePlatforms.length})
            </span>
            <span className="block text-xs text-[#b5a795] mt-0.5">
              Gebruikt je actieve lijst uit Firestore (`vrijefilmhuis_platforms`) met je huidige
              zoekterm
            </span>
          </div>
          {externalPanelOpen ? (
            <ChevronUp className="w-4 h-4 text-[#e2b659]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#b5a795]" />
          )}
        </button>

        {externalPanelOpen && (
          <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-[#332922] space-y-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#b5a795] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyCartoonPlatforms}
                onChange={(e) => setOnlyCartoonPlatforms(e.target.checked)}
              />
              <span>Toon alleen cartoonplatforms</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {activePlatforms.map((plat) => (
                <a
                  key={plat.id}
                  href={buildExternalSearchUrl(plat, query)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#120d0a] border border-[#332922] hover:border-[#e2b659]/60 text-xs transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[#f5efe6] font-medium truncate">{plat.naam}</div>
                    <div className="text-[#b5a795] truncate">{plat.domein}</div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-[#e2b659] shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="bg-amber-950/40 border border-amber-500/40 rounded-lg px-4 py-3 text-sm text-amber-200">
          {errorMsg}
        </div>
      )}

      {/* Results Sections */}
      {hasSearched && (
        <div className="space-y-8">
          {/* 1. Local Index / Firestore */}
          {srcIndex && (
            <div className="space-y-3">
              <h3 className="font-serif-cinema text-xl text-[#f5efe6]">
                Eigen index &amp; Firestore ({localResults.length})
              </h3>
              {localResults.length === 0 ? (
                <p className="text-sm text-[#b5a795]">
                  Geen directe overeenkomsten in je lokale/Firestore-index voor &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {localResults.map((film) => (
                    <div
                      key={film.id}
                      className="bg-[#16110e] border border-[#332922] rounded-xl p-3.5 flex gap-3.5 items-start"
                    >
                      <FilmPoster
                        src={film.poster}
                        alt={film.title}
                        isCartoon={film.isCartoon}
                        aspectClass="aspect-[16/10]"
                        className="w-28 rounded-md shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h4 className="font-serif-cinema text-base text-[#f5efe6] truncate">
                          {film.title}
                        </h4>
                        <p className="text-xs text-[#b5a795]">
                          {film.year ?? 'Onbekend'} · {film.director}
                        </p>
                        <button
                          type="button"
                          onClick={() => onPlayFilm(film)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Speel direct</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2. Internet Archive Live */}
          {srcIA && (
            <div className="space-y-3">
              <h3 className="font-serif-cinema text-xl text-[#f5efe6]">
                Internet Archive ({iaResults.length})
              </h3>
              {searching ? (
                <p className="text-sm text-[#b5a795]">Internet Archive wordt doorzocht…</p>
              ) : iaResults.length === 0 ? (
                <p className="text-sm text-[#b5a795]">
                  Geen Internet Archive-resultaten gevonden voor deze filters.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {iaResults.map((film) => {
                    const alreadyIn = indexedIdSet.has(film.id) || addedIds.has(film.id);
                    return (
                      <div
                        key={film.id}
                        className="bg-[#16110e] border border-[#332922] rounded-xl overflow-hidden flex flex-col"
                      >
                        <FilmPoster
                          src={film.poster}
                          alt={film.title}
                          isCartoon={film.isCartoon}
                          aspectClass="aspect-[16/10]"
                        />
                        <div className="p-4 flex-1 flex flex-col gap-2">
                          <h4 className="font-serif-cinema text-base text-[#f5efe6] line-clamp-2">
                            {film.title}
                          </h4>
                          <p className="text-xs text-[#b5a795]">
                            {film.year ?? 'Onbekend'} · {film.director} ·{' '}
                            {film.isCartoon ? 'Cartoon' : film.category}
                          </p>
                          <p className="text-xs text-[#f5efe6]/75 line-clamp-3">
                            {film.description}
                          </p>
                          <div className="mt-auto pt-3 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onPlayFilm(film)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Direct spelen</span>
                            </button>
                            <button
                              type="button"
                              disabled={alreadyIn}
                              onClick={() => handleAdd(film)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                                alreadyIn
                                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                                  : 'bg-[#120d0a] border-[#332922] text-[#f5efe6] hover:border-[#e2b659]'
                              }`}
                            >
                              {alreadyIn ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>In index</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Bewaar in index</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3. Wikimedia Commons Live */}
          {srcWM && (
            <div className="space-y-3">
              <h3 className="font-serif-cinema text-xl text-[#f5efe6]">
                Wikimedia Commons ({wmResults.length})
              </h3>
              {searching ? (
                <p className="text-sm text-[#b5a795]">Wikimedia Commons wordt doorzocht…</p>
              ) : wmResults.length === 0 ? (
                <p className="text-sm text-[#b5a795]">
                  Geen directe videobestanden gevonden op Wikimedia Commons.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {wmResults.map((film) => {
                    const alreadyIn = indexedIdSet.has(film.id) || addedIds.has(film.id);
                    return (
                      <div
                        key={film.id}
                        className="bg-[#16110e] border border-[#332922] rounded-xl p-4 flex flex-col gap-2"
                      >
                        <h4 className="font-serif-cinema text-base text-[#f5efe6]">{film.title}</h4>
                        <p className="text-xs text-[#b5a795]">
                          {film.year ?? 'Onbekend'} · {film.director} · HTML5 Direct
                        </p>
                        <p className="text-xs text-[#f5efe6]/75 line-clamp-3">{film.description}</p>
                        <div className="mt-auto pt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onPlayFilm(film)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Speel</span>
                          </button>
                          <button
                            type="button"
                            disabled={alreadyIn}
                            onClick={() => handleAdd(film)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                              alreadyIn
                                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                                : 'bg-[#120d0a] border-[#332922] text-[#f5efe6] hover:border-[#e2b659]'
                            }`}
                          >
                            {alreadyIn ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>In index</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                <span>Bewaar in index</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. Wikipedia Background */}
          {srcWiki && (
            <div className="space-y-3">
              <h3 className="font-serif-cinema text-xl text-[#f5efe6]">
                Wikipedia achtergrond ({wikiResults.length})
              </h3>
              {wikiResults.length === 0 ? (
                <p className="text-sm text-[#b5a795]">Geen Wikipedia-artikelen gevonden.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {wikiResults.map((w) => (
                    <a
                      key={w.url}
                      href={w.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block bg-[#16110e] border border-[#332922] hover:border-[#e2b659]/60 rounded-xl p-4 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif-cinema text-base text-[#f5efe6]">
                          {w.title}
                        </span>
                        <span className="text-[11px] font-mono-cinema text-[#e2b659] uppercase">
                          {w.lang}
                        </span>
                      </div>
                      <p className="text-xs text-[#b5a795] mt-1.5 leading-relaxed">{w.snippet}…</p>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
