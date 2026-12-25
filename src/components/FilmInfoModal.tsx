import React, { useState } from 'react';
import {
  ExternalLink,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Film, FilmLanguage, SubtitleStatus } from '../types/cinema';
import { formatDutchDate, languageLabel, subtitleLabel } from '../utils/contentPolicy';
import { FilmPoster } from './FilmPoster';

interface FilmInfoModalProps {
  film: Film | null;
  onClose: () => void;
  onPlay: (film: Film) => void;
  onSaveFilm: (film: Film) => Promise<void>;
  onAddTag?: (filmId: string, tag: string) => void;
  onTagClick?: (tag: string) => void;
  onCheckSingleFilm: (film: Film) => Promise<void>;
  onSearchAgain: (film: Film) => void;
  onDeleteFilm: (filmId: string) => void;
}

export const FilmInfoModal: React.FC<FilmInfoModalProps> = ({
  film,
  onClose,
  onPlay,
  onSaveFilm,
  onAddTag,
  onTagClick,
  onCheckSingleFilm,
  onSearchAgain,
  onDeleteFilm,
}) => {
  const [checking, setChecking] = useState(false);
  const [language, setLanguage] = useState<FilmLanguage>(film?.language || 'en');
  const [subtitleStatus, setSubtitleStatus] = useState<SubtitleStatus>(
    film?.subtitleStatus || 'not_needed'
  );
  const [override, setOverride] = useState<boolean>(Boolean(film?.manualLanguageOverride));
  const [saving, setSaving] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState('');

  if (!film) return null;

  const handleSavePolicy = async () => {
    setSaving(true);
    try {
      await onSaveFilm({
        ...film,
        language,
        subtitleStatus,
        manualLanguageOverride: override,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSingleCheck = async () => {
    setChecking(true);
    try {
      await onCheckSingleFilm(film);
    } finally {
      setChecking(false);
    }
  };

  const wikiHref = `https://nl.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(
    `${film.title} ${film.year || ''} film`.trim()
  )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Informatie over ${film.title}`}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#16110e] border border-[#332922] rounded-xl overflow-hidden shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#332922] bg-[#120d0a]">
          <h2 className="font-serif-cinema text-xl text-[#f5efe6] truncate">{film.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#b5a795] hover:text-[#f5efe6] hover:bg-[#1e1713] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[80dvh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
            <div className="sm:col-span-5 space-y-3">
              <FilmPoster
                src={film.poster}
                alt={film.title}
                isCartoon={film.isCartoon}
                aspectClass="aspect-[16/10]"
                className="rounded-lg border border-[#332922]"
              />
              <dl className="text-xs space-y-1.5 text-[#b5a795]">
                <div className="flex justify-between gap-2">
                  <dt>Jaar</dt>
                  <dd className="text-[#f5efe6] tabular-nums">{film.year ?? 'Onbekend'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Regisseur</dt>
                  <dd className="text-[#f5efe6] text-right">{film.director}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Categorie</dt>
                  <dd className="text-[#f5efe6] text-right">{film.category}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Bron</dt>
                  <dd className="text-[#f5efe6] uppercase">{film.source}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Status</dt>
                  <dd
                    className={
                      film.status === 'unavailable' ? 'text-amber-400' : 'text-emerald-400'
                    }
                  >
                    {film.status === 'unavailable' ? '⚠ Niet beschikbaar' : 'Actief'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Gecontroleerd</dt>
                  <dd className="text-[#f5efe6] text-right tabular-nums">
                    {formatDutchDate(film.lastCheckedAt)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="sm:col-span-7 space-y-4">
              <p className="text-sm text-[#f5efe6]/90 leading-relaxed">
                {film.description || 'Geen omschrijving beschikbaar.'}
              </p>

              {/* Clickable Tags + Add Tag */}
              <div className="flex flex-wrap items-center gap-1.5">
                {film.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTagClick?.(tag)}
                    className="px-2.5 py-1 text-xs rounded-md bg-[#120d0a] border border-[#332922] text-[#b5a795] hover:text-[#e2b659] hover:border-[#e2b659]/50 transition-colors cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
                {onAddTag && !addingTag && (
                  <button
                    type="button"
                    onClick={() => setAddingTag(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-dashed border-[#e2b659]/50 text-[#e2b659] hover:bg-[#e2b659]/10 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Tag</span>
                  </button>
                )}
                {onAddTag && addingTag && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!tagDraft.trim()) return;
                      onAddTag(film.id, tagDraft.trim());
                      setTagDraft('');
                      setAddingTag(false);
                    }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      placeholder="Nieuwe tag…"
                      maxLength={60}
                      autoFocus
                      className="px-2.5 py-1 text-xs w-32"
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 text-xs rounded bg-[#e2b659] text-[#090706] font-medium cursor-pointer"
                    >
                      Voeg toe
                    </button>
                  </form>
                )}
              </div>

              {/* Language & Manual Override Section */}
              <div className="bg-[#120d0a] border border-[#332922] rounded-lg p-3.5 space-y-3">
                <div className="text-xs font-semibold text-[#e2b659]">
                  Taal, ondertiteling &amp; handmatige override
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-xs text-[#b5a795]">
                    <span>Spreektaal ({languageLabel(language)})</span>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as FilmLanguage)}
                      className="w-full px-2.5 py-1.5 text-xs"
                    >
                      <option value="en">Engels (altijd toegestaan)</option>
                      <option value="nl">Nederlands</option>
                      <option value="silent">Stille film</option>
                      <option value="overig">Overige taal</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs text-[#b5a795]">
                    <span>Ondertiteling ({subtitleLabel(subtitleStatus)})</span>
                    <select
                      value={subtitleStatus}
                      onChange={(e) => setSubtitleStatus(e.target.value as SubtitleStatus)}
                      className="w-full px-2.5 py-1.5 text-xs"
                    >
                      <option value="not_needed">Niet nodig (Engels)</option>
                      <option value="en">Engelse ondertiteling</option>
                      <option value="nl">Nederlandse ondertiteling</option>
                      <option value="intertitles">Tussentitels (stille film)</option>
                      <option value="unknown">Onbekend</option>
                    </select>
                  </label>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#f5efe6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={override}
                    onChange={(e) => setOverride(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Handmatige override: toon deze film altijd in het programma, ongeacht het
                    taal- en ondertitelingsbeleid.
                  </span>
                </label>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSavePolicy}
                  className="px-3 py-1.5 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Opslaan…' : 'Taalinstelling opslaan'}
                </button>
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                <a
                  href={wikiHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#e2b659] hover:underline"
                >
                  <span>Wikipedia</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {film.pageUrl && (
                  <a
                    href={film.pageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#b5a795] hover:text-[#f5efe6] hover:underline"
                  >
                    <span>Bronpagina</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Modal Action Footer */}
          <div className="pt-4 border-t border-[#332922] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onPlay(film);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Speel in theater</span>
              </button>

              <button
                type="button"
                disabled={checking}
                onClick={handleSingleCheck}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                <span>{checking ? 'Controleren…' : 'Controleer link nu'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {film.status === 'unavailable' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onSearchAgain(film);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Opnieuw zoeken</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveFilm({
                        ...film,
                        status: 'active',
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Herstellen</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  onDeleteFilm(film.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-rose-300 hover:border-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Verwijderen</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
