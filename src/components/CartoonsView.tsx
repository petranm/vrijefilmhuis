import React, { useMemo, useState } from 'react';
import { ExternalLink, LayoutGrid, ListOrdered, Play, Search } from 'lucide-react';
import { CARTOON_CHRONOLOGY } from '../data/seedFilms';
import { Film } from '../types/cinema';
import { FilmCard } from './FilmCard';

interface CartoonsViewProps {
  cartoons: Film[];
  currentFilmId: string | null;
  favorites: Set<string>;
  playlist: string[];
  onPlay: (film: Film) => void;
  onInfo: (film: Film) => void;
  onTogglePlaylist: (filmId: string) => void;
  onToggleFavorite: (filmId: string) => void;
  onTagClick: (tag: string) => void;
  onSearchInFilmzoeker: (query: string) => void;
  onSearchAgain: (film: Film) => void;
  onRestoreFilm: (filmId: string) => void;
  onDeleteFilm: (filmId: string) => void;
}

export const CartoonsView: React.FC<CartoonsViewProps> = ({
  cartoons,
  currentFilmId,
  favorites,
  playlist,
  onPlay,
  onInfo,
  onTogglePlaylist,
  onToggleFavorite,
  onTagClick,
  onSearchInFilmzoeker,
  onSearchAgain,
  onRestoreFilm,
  onDeleteFilm,
}) => {
  const [viewMode, setViewMode] = useState<'cards' | 'chrono'>('cards');
  const [chronoFilter, setChronoFilter] = useState<'all' | 'streamable' | 'missing'>('all');

  const chronologyRows = useMemo(() => {
    const byId = new Map(cartoons.map((c) => [c.id, c]));
    const byTitle = new Map(cartoons.map((c) => [c.title.toLowerCase(), c]));
    const matchedIds = new Set<string>();

    const rows = CARTOON_CHRONOLOGY.map((entry) => {
      const matched =
        (entry.filmId ? byId.get(entry.filmId) : undefined) ||
        byTitle.get(entry.title.toLowerCase());
      if (matched) matchedIds.add(matched.id);
      return {
        key: `${entry.year}_${entry.title}`,
        year: entry.year,
        title: entry.title,
        studio: entry.studio,
        director: entry.director,
        notes: entry.notes,
        film: matched || null,
      };
    });

    // Also merge any extra user-indexed cartoons into the chronological publication list
    for (const c of cartoons) {
      if (!matchedIds.has(c.id)) {
        rows.push({
          key: c.id,
          year: c.year ?? 1930,
          title: c.title,
          studio: c.platformId === 'ia-animation-shorts' ? 'Internet Archive' : c.source.toUpperCase(),
          director: c.director,
          notes: c.description.slice(0, 140),
          film: c,
        });
      }
    }

    rows.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title, 'nl'));
    return rows;
  }, [cartoons]);

  const filteredChrono = useMemo(() => {
    if (chronoFilter === 'streamable') return chronologyRows.filter((r) => Boolean(r.film));
    if (chronoFilter === 'missing') return chronologyRows.filter((r) => !r.film);
    return chronologyRows;
  }, [chronologyRows, chronoFilter]);

  const streamableCount = chronologyRows.filter((r) => Boolean(r.film)).length;
  const missingCount = chronologyRows.length - streamableCount;

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#332922] pb-4">
        <div>
          <h2 className="font-serif-cinema text-2xl sm:text-3xl text-[#f5efe6]">
            Klassieke Cartoons &amp; Animatie
          </h2>
          <p className="text-sm text-[#b5a795] mt-1">
            <span className="tabular-nums">{cartoons.length}</span> streambare tekenfilms in je
            archief · <span className="tabular-nums">{missingCount}</span> historische mijlpalen om
            op te sporen
          </p>
        </div>

        {/* View Switcher: Kaartenoverzicht vs. Chronologische publicatielijst */}
        <div className="inline-flex items-center gap-1 p-1 bg-[#16110e] border border-[#332922] rounded-lg self-start md:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'cards'
                ? 'bg-[#e2b659] text-[#090706]'
                : 'text-[#b5a795] hover:text-[#f5efe6]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Kaartenoverzicht</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('chrono')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'chrono'
                ? 'bg-[#e2b659] text-[#090706]'
                : 'text-[#b5a795] hover:text-[#f5efe6]'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5" />
            <span>Chronologische publicatielijst</span>
          </button>
        </div>
      </div>

      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {cartoons.map((film) => (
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
        <div className="space-y-4">
          {/* Status filter bar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setChronoFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                chronoFilter === 'all'
                  ? 'bg-[#e2b659]/15 border-[#e2b659] text-[#e2b659]'
                  : 'bg-[#16110e] border-[#332922] text-[#b5a795] hover:text-[#f5efe6]'
              }`}
            >
              Alles ({chronologyRows.length})
            </button>
            <button
              type="button"
              onClick={() => setChronoFilter('streamable')}
              className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                chronoFilter === 'streamable'
                  ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                  : 'bg-[#16110e] border-[#332922] text-[#b5a795] hover:text-[#f5efe6]'
              }`}
            >
              ● Streambaar ({streamableCount})
            </button>
            <button
              type="button"
              onClick={() => setChronoFilter('missing')}
              className={`px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                chronoFilter === 'missing'
                  ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                  : 'bg-[#16110e] border-[#332922] text-[#b5a795] hover:text-[#f5efe6]'
              }`}
            >
              ○ Nog mist ({missingCount})
            </button>
          </div>

          <div className="bg-[#16110e] border border-[#332922] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#332922] text-xs text-[#b5a795] bg-[#120d0a]">
                    <th className="py-3 px-4 font-medium w-20">Jaar</th>
                    <th className="py-3 px-4 font-medium">Titel &amp; achtergrond</th>
                    <th className="py-3 px-4 font-medium hidden md:table-cell">Studio / Regie</th>
                    <th className="py-3 px-4 font-medium w-36">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Acties</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#332922]/70 text-sm">
                  {filteredChrono.map((row) => {
                    const isStreamable = Boolean(row.film);
                    const iaSearchHref = `https://archive.org/search?query=${encodeURIComponent(
                      `${row.title} ${row.year} cartoon`
                    )}`;
                    const superCartoonsHref = `https://www.supercartoons.net/?s=${encodeURIComponent(
                      row.title
                    )}`;
                    return (
                      <tr key={row.key} className="hover:bg-[#1e1713]/60 transition-colors">
                        <td className="py-3.5 px-4 font-mono-cinema text-[#e2b659] align-top">
                          {row.year}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-serif-cinema text-base text-[#f5efe6]">
                            {row.title}
                          </div>
                          <p className="text-xs text-[#b5a795] mt-0.5 max-w-xl">{row.notes}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#b5a795] hidden md:table-cell align-top">
                          <div className="text-[#f5efe6]/90">{row.studio}</div>
                          <div>{row.director}</div>
                        </td>
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          {isStreamable ? (
                            <span className="text-xs font-medium text-emerald-400">
                              ● Streambaar
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-[#b5a795]">
                              ○ Nog mist
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {row.film && (
                              <button
                                type="button"
                                onClick={() => onPlay(row.film!)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>Speel</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onSearchInFilmzoeker(row.title)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                              title="Zoek direct in Filmzoeker (Internet Archive)"
                            >
                              <Search className="w-3 h-3" />
                              <span>Internet Archive</span>
                            </button>
                            <a
                              href={iaSearchHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-[#120d0a] border border-[#332922] text-xs text-[#b5a795] hover:text-[#f5efe6] hover:border-[#e2b659]"
                              title="Open op Archive.org"
                            >
                              <span>IA</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <a
                              href={superCartoonsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#120d0a] border border-[#332922] text-xs text-[#b5a795] hover:text-[#e2b659] hover:border-[#e2b659]"
                            >
                              <span>SuperCartoons</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
