import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { FILM_CATEGORIES, Film, StorageStatusMode } from '../types/cinema';

interface TagsCategoriesViewProps {
  allFilms: Film[];
  excludedByLanguageCount: number;
  storageMode: StorageStatusMode;
  onSelectCategory: (category: string) => void;
  onSelectTag: (tag: string) => void;
  onShowUnavailable: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => Promise<void>;
  onSearchAgain: (film: Film) => void;
  onRestoreFilm: (filmId: string) => void;
  onDeleteFilm: (filmId: string) => void;
}

export const TagsCategoriesView: React.FC<TagsCategoriesViewProps> = ({
  allFilms,
  excludedByLanguageCount,
  storageMode,
  onSelectCategory,
  onSelectTag,
  onShowUnavailable,
  onExportJson,
  onImportJson,
  onSearchAgain,
  onRestoreFilm,
  onDeleteFilm,
}) => {
  const [tagSearch, setTagSearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const unavailableFilms = useMemo(
    () => allFilms.filter((f) => f.status === 'unavailable'),
    [allFilms]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const cat of FILM_CATEGORIES) map.set(cat, 0);
    for (const film of allFilms) {
      map.set(film.category, (map.get(film.category) || 0) + 1);
    }
    return FILM_CATEGORIES.map((cat) => ({
      name: cat,
      count: map.get(cat) || 0,
    }));
  }, [allFilms]);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const film of allFilms) {
      for (const tag of film.tags) {
        const lower = tag.toLowerCase();
        const existing = counts.get(lower);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(lower, { label: tag, count: 1 });
        }
      }
    }
    return Array.from(counts.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'nl')
    );
  }, [allFilms]);

  const filteredTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return tagCounts;
    return tagCounts.filter((t) => t.label.toLowerCase().includes(q));
  }, [tagCounts, tagSearch]);

  const storageLabel =
    storageMode === 'firebase-connected'
      ? 'Firebase Firestore + IndexedDB'
      : storageMode === 'firebase-readonly'
      ? 'Firebase (lezen) + IndexedDB'
      : 'Lokaal (IndexedDB)';

  return (
    <section className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#332922] pb-4">
        <div>
          <h2 className="font-serif-cinema text-2xl sm:text-3xl text-[#f5efe6]">
            Tags &amp; Categorieën
          </h2>
          <p className="text-sm text-[#b5a795] mt-1">
            Overzicht van je volledige filmarchief, 9 hoofdcategorieën, tag-wolk en JSON-beheer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16110e] border border-[#332922] text-xs sm:text-sm text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#e2b659]" />
            <span>JSON-export</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16110e] border border-[#332922] text-xs sm:text-sm text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#e2b659]" />
            <span>JSON-import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportJson(file);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>

      {/* 5 Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-[#16110e] border border-[#332922] rounded-xl p-4">
          <div className="text-xs text-[#b5a795]">Geïndexeerde films</div>
          <div className="mt-1 font-serif-cinema text-2xl text-[#f5efe6] tabular-nums">
            {allFilms.length}
          </div>
        </div>
        <div className="bg-[#16110e] border border-[#332922] rounded-xl p-4">
          <div className="text-xs text-[#b5a795]">Unieke tags</div>
          <div className="mt-1 font-serif-cinema text-2xl text-[#e2b659] tabular-nums">
            {tagCounts.length}
          </div>
        </div>
        <div className="bg-[#16110e] border border-[#332922] rounded-xl p-4">
          <div className="text-xs text-[#b5a795]">Uitgesloten op taal</div>
          <div className="mt-1 font-serif-cinema text-2xl text-[#f5efe6] tabular-nums">
            {excludedByLanguageCount}
          </div>
        </div>
        <button
          type="button"
          onClick={onShowUnavailable}
          className="text-left bg-[#16110e] border border-[#332922] hover:border-amber-500/60 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#b5a795]">Niet-beschikbare links</div>
          <div
            className={`mt-1 font-serif-cinema text-2xl tabular-nums ${
              unavailableFilms.length > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {unavailableFilms.length}
          </div>
        </button>
        <div className="col-span-2 sm:col-span-1 bg-[#16110e] border border-[#332922] rounded-xl p-4">
          <div className="text-xs text-[#b5a795]">Opslagstatus</div>
          <div className="mt-1.5 text-sm font-medium text-[#f5efe6] leading-snug">
            {storageLabel}
          </div>
        </div>
      </div>

      {/* 9 Categories with Counters */}
      <div className="space-y-3">
        <h3 className="font-serif-cinema text-xl text-[#f5efe6]">9 Categorieën</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {categoryCounts.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-[#16110e] border border-[#332922] hover:border-[#e2b659]/60 text-left transition-colors cursor-pointer"
            >
              <span className="text-sm font-medium text-[#f5efe6]">{cat.name}</span>
              <span className="font-mono-cinema text-sm text-[#e2b659] tabular-nums">
                {cat.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Searchable Tag Cloud */}
      <div className="bg-[#16110e] border border-[#332922] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-serif-cinema text-xl text-[#f5efe6]">Doorzoekbare tag-wolk</h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#b5a795] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={tagSearch}
              onChange={(e) => setTagSearch(e.target.value)}
              placeholder="Zoek tag…"
              className="w-full pl-9 pr-3 py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {filteredTags.length === 0 ? (
            <p className="text-sm text-[#b5a795]">Geen overeenkomende tags gevonden.</p>
          ) : (
            filteredTags.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onSelectTag(item.label)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#120d0a] border border-[#332922] hover:border-[#e2b659] text-xs sm:text-sm text-[#f5efe6] transition-colors cursor-pointer"
              >
                <span>{item.label}</span>
                <span className="font-mono-cinema text-[11px] text-[#e2b659] tabular-nums">
                  {item.count}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Unavailable Links Review Section */}
      {unavailableFilms.length > 0 && (
        <div className="bg-[#16110e] border border-amber-500/40 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            <h3 className="font-serif-cinema text-lg">
              Niet meer beschikbare films ({unavailableFilms.length})
            </h3>
          </div>
          <div className="divide-y divide-[#332922]">
            {unavailableFilms.map((film) => (
              <div
                key={film.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-[#f5efe6]">
                    {film.title} {film.year ? `(${film.year})` : ''}
                  </div>
                  <div className="text-xs text-[#b5a795]">
                    {film.director} · HTTP {film.checkHttpStatus ?? 'n.v.t.'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSearchAgain(film)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Opnieuw zoeken</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestoreFilm(film.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Herstellen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFilm(film.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#120d0a] border border-[#332922] text-xs text-rose-300 hover:border-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Verwijderen</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
