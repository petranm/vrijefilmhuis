import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { FILM_CATEGORIES, Film } from '../types/cinema';
import { FilmCard } from './FilmCard';

interface ProgrammaViewProps {
  title: string;
  subtitle: string;
  films: Film[];
  currentFilmId: string | null;
  favorites: Set<string>;
  playlist: string[];
  activeCategory: string;
  activeTag: string;
  showUnavailableOnly: boolean;
  onCategoryChange: (cat: string) => void;
  onClearFilters: () => void;
  onPlay: (film: Film) => void;
  onInfo: (film: Film) => void;
  onTogglePlaylist: (filmId: string) => void;
  onToggleFavorite: (filmId: string) => void;
  onTagClick: (tag: string) => void;
  onSearchAgain: (film: Film) => void;
  onRestoreFilm: (filmId: string) => void;
  onDeleteFilm: (filmId: string) => void;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
}

export const ProgrammaView: React.FC<ProgrammaViewProps> = ({
  title,
  subtitle,
  films,
  currentFilmId,
  favorites,
  playlist,
  activeCategory,
  activeTag,
  showUnavailableOnly,
  onCategoryChange,
  onClearFilters,
  onPlay,
  onInfo,
  onTogglePlaylist,
  onToggleFavorite,
  onTagClick,
  onSearchAgain,
  onRestoreFilm,
  onDeleteFilm,
  emptyActionLabel,
  onEmptyAction,
}) => {
  const [quickFilter, setQuickFilter] = useState('');
  const [sortBy, setSortBy] = useState<'year-asc' | 'year-desc' | 'title' | 'recent'>('year-asc');

  const filteredFilms = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    const list = films.filter((film) => {
      if (showUnavailableOnly && film.status !== 'unavailable') return false;
      if (activeCategory && activeCategory !== 'Alle' && film.category !== activeCategory) {
        return false;
      }
      if (activeTag && !film.tagsLower.includes(activeTag.toLowerCase())) {
        return false;
      }
      if (q) {
        const hay = `${film.title} ${film.director} ${film.description} ${film.tags.join(' ')} ${
          film.year || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'nl');
      if (sortBy === 'year-desc') return (b.year ?? 0) - (a.year ?? 0);
      if (sortBy === 'recent') return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      return (a.year ?? 9999) - (b.year ?? 9999);
    });
  }, [films, quickFilter, activeCategory, activeTag, showUnavailableOnly, sortBy]);

  const hasActiveFilters =
    Boolean(activeTag) ||
    Boolean(showUnavailableOnly) ||
    (Boolean(activeCategory) && activeCategory !== 'Alle') ||
    Boolean(quickFilter.trim());

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#332922] pb-4">
        <div>
          <h2 className="font-serif-cinema text-2xl sm:text-3xl text-[#f5efe6]">{title}</h2>
          <p className="text-sm text-[#b5a795] mt-1">
            {subtitle} · <span className="tabular-nums">{filteredFilms.length}</span>{' '}
            {filteredFilms.length === 1 ? 'titel' : 'titels'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial min-w-[200px]">
            <Search className="w-4 h-4 text-[#b5a795] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={quickFilter}
              onChange={(e) => setQuickFilter(e.target.value)}
              placeholder="Filter op titel, regisseur…"
              className="w-full pl-9 pr-3 py-2 text-sm"
            />
          </div>

          <select
            aria-label="Categorie filter"
            value={activeCategory || 'Alle'}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="px-3 py-2 text-sm min-w-[165px]"
          >
            <option value="Alle">Alle categorieën</option>
            {FILM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Sorteervolgorde"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2 text-sm"
          >
            <option value="year-asc">Jaar (oud → nieuw)</option>
            <option value="year-desc">Jaar (nieuw → oud)</option>
            <option value="title">Titel (A–Z)</option>
            <option value="recent">Recent bijgewerkt</option>
          </select>
        </div>
      </div>

      {/* Active filter indicator */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#b5a795]">
          <span>Actieve filters:</span>
          {activeCategory && activeCategory !== 'Alle' && (
            <span className="text-[#f5efe6] font-medium">Categorie: {activeCategory}</span>
          )}
          {activeTag && (
            <span className="text-[#e2b659] font-medium">Tag: {activeTag}</span>
          )}
          {showUnavailableOnly && (
            <span className="text-amber-300 font-medium">Alleen niet meer beschikbare links</span>
          )}
          <button
            type="button"
            onClick={() => {
              setQuickFilter('');
              onClearFilters();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#16110e] border border-[#332922] text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Filters wissen</span>
          </button>
        </div>
      )}

      {/* Responsive 1 / 2 / 3 / 4 Column Grid */}
      {filteredFilms.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredFilms.map((film) => (
            <FilmCard
              key={film.id}
              film={film}
              isCurrent={currentFilmId === film.id}
              isFavorite={favorites.has(film.id)}
              isInPlaylist={playlist.includes(film.id)}
              onPlay={onPlay}
              onInfo={onInfo}
              onTogglePlaylist={onTogglePlaylist}
              onToggleFavorite={onToggleFavorite}
              onTagClick={onTagClick}
              onSearchAgain={onSearchAgain}
              onRestoreFilm={onRestoreFilm}
              onDeleteFilm={onDeleteFilm}
            />
          ))}
        </div>
      ) : (
        <div className="bg-[#16110e] border border-[#332922] rounded-xl p-10 text-center space-y-3">
          <p className="font-serif-cinema text-xl text-[#f5efe6]">Geen films gevonden</p>
          <p className="text-sm text-[#b5a795] max-w-md mx-auto">
            Pas je zoekfilter of taalinstellingen aan, of zoek nieuwe publieke domein-titels via
            de Filmzoeker.
          </p>
          {emptyActionLabel && onEmptyAction && (
            <button
              type="button"
              onClick={onEmptyAction}
              className="mt-2 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] font-semibold text-sm hover:bg-[#ecd088] cursor-pointer"
            >
              {emptyActionLabel}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
