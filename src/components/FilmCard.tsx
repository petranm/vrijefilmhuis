import React from 'react';
import {
  AlertTriangle,
  Check,
  Heart,
  Info,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { Film } from '../types/cinema';
import { extractDirectorFromText } from '../utils/contentPolicy';
import { FilmPoster } from './FilmPoster';

interface FilmCardProps {
  film: Film;
  isCurrent: boolean;
  isFavorite: boolean;
  isInPlaylist: boolean;
  onPlay: (film: Film) => void;
  onInfo: (film: Film) => void;
  onTogglePlaylist: (filmId: string) => void;
  onToggleFavorite: (filmId: string) => void;
  onTagClick: (tag: string) => void;
  onSearchAgain?: (film: Film) => void;
  onRestoreFilm?: (filmId: string) => void;
  onDeleteFilm?: (filmId: string) => void;
}

export const FilmCard: React.FC<FilmCardProps> = ({
  film,
  isCurrent,
  isFavorite,
  isInPlaylist,
  onPlay,
  onInfo,
  onTogglePlaylist,
  onToggleFavorite,
  onTagClick,
  onSearchAgain,
  onRestoreFilm,
  onDeleteFilm,
}) => {
  const director = extractDirectorFromText(film.description, film.director);
  const isUnavailable = film.status === 'unavailable';
  const isCurated = film.source === 'curated' || film.platformId === 'eigen-archief';

  return (
    <article
      className={`group flex flex-col bg-[#16110e] border rounded-xl overflow-hidden transition-colors ${
        isCurrent
          ? 'border-[#e2b659]'
          : isUnavailable
          ? 'border-amber-500/45'
          : 'border-[#332922] hover:border-[#4e3f34]'
      }`}
    >
      {/* 16:10 Poster with click-to-play */}
      <button
        type="button"
        onClick={() => onPlay(film)}
        className="relative block w-full text-left cursor-pointer"
        aria-label={`Speel ${film.title}`}
      >
        <FilmPoster
          src={film.poster}
          alt={`Still uit ${film.title}`}
          isCartoon={film.isCartoon}
          aspectClass="aspect-[16/10]"
        />

        {/* Quiet corner origin label */}
        <span
          className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[11px] font-medium backdrop-blur-sm ${
            isCurated
              ? 'bg-[#090706]/80 text-[#e2b659] border border-[#e2b659]/35'
              : 'bg-[#090706]/80 text-[#f5efe6] border border-[#332922]'
          }`}
        >
          {isCurated ? '★ Gecureerd' : '● Live'}
        </span>

        {film.year && (
          <span className="absolute bottom-2 right-2.5 text-xs font-mono-cinema text-[#f5efe6]/90 drop-shadow">
            {film.year}
          </span>
        )}
      </button>

      {/* Unavailable Warning Banner */}
      {isUnavailable && (
        <div className="bg-amber-950/50 border-y border-amber-500/35 px-3.5 py-2 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>⚠ Niet meer beschikbaar</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {onSearchAgain && (
              <button
                type="button"
                onClick={() => onSearchAgain(film)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#16110e] border border-[#332922] text-[11px] text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
              >
                <Search className="w-3 h-3" />
                <span>Opnieuw zoeken</span>
              </button>
            )}
            {onRestoreFilm && (
              <button
                type="button"
                onClick={() => onRestoreFilm(film.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#16110e] border border-[#332922] text-[11px] text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Herstellen</span>
              </button>
            )}
            {onDeleteFilm && (
              <button
                type="button"
                onClick={() => onDeleteFilm(film.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#16110e] border border-[#332922] text-[11px] text-rose-300 hover:border-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Verwijderen</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 flex flex-col p-4 gap-3">
        <div>
          <h3 className="font-serif-cinema text-lg font-semibold text-[#f5efe6] leading-snug line-clamp-2">
            {film.title}
          </h3>
          <p className="mt-1 text-xs text-[#b5a795] truncate">
            <span>{film.year ?? 'Onbekend'}</span>
            <span aria-hidden="true"> · </span>
            <span>{director}</span>
            <span aria-hidden="true"> · </span>
            <span>{film.category}</span>
          </p>
        </div>

        <p className="text-xs sm:text-[13px] text-[#f5efe6]/80 leading-relaxed line-clamp-3">
          {film.description || 'Geen omschrijving beschikbaar.'}
        </p>

        {/* Clickable Tags */}
        {film.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-auto pt-1">
            {film.tags.slice(0, 4).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                className="px-2 py-0.5 text-[11px] rounded bg-[#120d0a] border border-[#332922] text-[#b5a795] hover:text-[#e2b659] hover:border-[#e2b659]/45 transition-colors cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>
        )}

        {/* Action Row */}
        <div className="pt-3 mt-1 border-t border-[#332922]/80 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPlay(film)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e2b659] text-[#090706] font-semibold text-xs hover:bg-[#ecd088] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Speel</span>
          </button>

          <button
            type="button"
            onClick={() => onInfo(film)}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659]/60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Info</span>
          </button>

          <button
            type="button"
            onClick={() => onTogglePlaylist(film.id)}
            className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs transition-colors whitespace-nowrap cursor-pointer ${
              isInPlaylist
                ? 'bg-[#e2b659]/15 border-[#e2b659]/50 text-[#e2b659]'
                : 'bg-[#120d0a] border-[#332922] text-[#f5efe6] hover:border-[#e2b659]/60'
            }`}
          >
            {isInPlaylist ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>Lijst</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleFavorite(film.id)}
            aria-label={isFavorite ? 'Verwijder uit favorieten' : 'Voeg toe aan favorieten'}
            className={`ml-auto w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              isFavorite
                ? 'bg-[#6e0c18]/40 border-[#e2b659]/60 text-[#e2b659]'
                : 'bg-[#120d0a] border-[#332922] text-[#b5a795] hover:text-[#e2b659] hover:border-[#e2b659]/60'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>
    </article>
  );
};
