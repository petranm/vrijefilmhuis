import React, { useMemo, useState } from 'react';
import {
  Database,
  Edit3,
  ExternalLink,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Platform } from '../types/cinema';
import { isBlockedStudio, sanitizeId } from '../utils/contentPolicy';

interface PlatformsViewProps {
  platforms: Platform[];
  onSavePlatform: (platform: Platform) => Promise<void>;
  onDeletePlatform: (platformId: string) => Promise<void>;
  onSeedPlatforms: () => Promise<void>;
  seeding: boolean;
}

interface PlatformDraft {
  id: string;
  naam: string;
  domein: string;
  url: string;
  categorie: string;
  isCartoonPlatform: boolean;
  ondertiteling: string;
  accountvrij_kijken: string;
  regiobeperking: string;
  algemeen: string;
  actief: boolean;
  status: Platform['status'];
}

const EMPTY_DRAFT: PlatformDraft = {
  id: '',
  naam: '',
  domein: '',
  url: '',
  categorie: 'Arthouse & Filmarchief',
  isCartoonPlatform: false,
  ondertiteling: '',
  accountvrij_kijken: 'Ja, zonder account',
  regiobeperking: 'Geen',
  algemeen: '',
  actief: true,
  status: 'unknown',
};

export const PlatformsView: React.FC<PlatformsViewProps> = ({
  platforms,
  onSavePlatform,
  onDeletePlatform,
  onSeedPlatforms,
  seeding,
}) => {
  const [search, setSearch] = useState('');
  const [onlyCartoons, setOnlyCartoons] = useState(false);
  const [showInactive, setShowInactive] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlatformDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return platforms
      .filter((p) => {
        if (isBlockedStudio(p)) return false;
        if (!showInactive && !p.actief) return false;
        if (onlyCartoons && !p.isCartoonPlatform) return false;
        if (q) {
          const hay = `${p.naam} ${p.domein} ${p.categorie} ${p.opmerkingen.algemeen} ${p.opmerkingen.ondertiteling}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.actief) - Number(a.actief) || a.naam.localeCompare(b.naam, 'nl'));
  }, [platforms, search, onlyCartoons, showInactive]);

  const openNewForm = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (p: Platform) => {
    setEditingId(p.id);
    setDraft({
      id: p.id,
      naam: p.naam,
      domein: p.domein,
      url: p.url,
      categorie: p.categorie,
      isCartoonPlatform: p.isCartoonPlatform,
      ondertiteling: p.opmerkingen.ondertiteling,
      accountvrij_kijken: p.opmerkingen.accountvrij_kijken,
      regiobeperking: p.opmerkingen.regiobeperking,
      algemeen: p.opmerkingen.algemeen,
      actief: p.actief,
      status: p.status,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!draft.naam.trim() || !draft.url.trim()) {
      setFormError('Vul ten minste een platformnaam en URL in.');
      return;
    }

    let domain = draft.domein.trim();
    if (!domain) {
      try {
        domain = new URL(draft.url.trim()).hostname.replace(/^www\./, '');
      } catch {
        domain = '';
      }
    }

    const candidate: Platform = {
      id: editingId || sanitizeId(draft.naam),
      naam: draft.naam.trim(),
      domein: domain,
      url: draft.url.trim(),
      categorie: draft.categorie.trim() || 'Publiek Domein & Archief',
      isCartoonPlatform: draft.isCartoonPlatform,
      opmerkingen: {
        ondertiteling: draft.ondertiteling.trim(),
        accountvrij_kijken: draft.accountvrij_kijken.trim(),
        regiobeperking: draft.regiobeperking.trim(),
        algemeen: draft.algemeen.trim(),
      },
      actief: draft.actief,
      lastCheckedAt: null,
      status: draft.status,
      updatedAt: new Date().toISOString(),
      visibility: 'public',
    };

    if (isBlockedStudio(candidate)) {
      setFormError('Dit platform valt onder een geblokkeerde studio (Mosfilm / Lenfilm / 5tvrussia) en mag niet worden toegevoegd.');
      return;
    }

    await onSavePlatform(candidate);
    setFormOpen(false);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#332922] pb-4">
        <div>
          <h2 className="font-serif-cinema text-2xl sm:text-3xl text-[#f5efe6]">
            Gratis Streamingplatforms
          </h2>
          <p className="text-sm text-[#b5a795] mt-1">
            Collectie <span className="font-mono-cinema text-xs">vrijefilmhuis_platforms</span> ·{' '}
            <span className="tabular-nums">{platforms.filter((p) => p.actief).length}</span> actief
            van <span className="tabular-nums">{platforms.length}</span> opgeslagen platforms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedPlatforms}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16110e] border border-[#332922] text-xs sm:text-sm text-[#f5efe6] hover:border-[#e2b659] disabled:opacity-50 cursor-pointer"
          >
            <Database className="w-4 h-4 text-[#e2b659]" />
            <span>{seeding ? 'Bezig met vullen…' : 'Seed 29 gratis platforms'}</span>
          </button>

          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] font-semibold text-xs sm:text-sm hover:bg-[#ecd088] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Platform toevoegen</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Platform Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#16110e] border border-[#e2b659]/45 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#332922] pb-3">
            <h3 className="font-serif-cinema text-lg text-[#e2b659]">
              {editingId ? 'Streamingplatform bewerken' : 'Nieuw gratis streamingplatform'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-[#b5a795] hover:text-[#f5efe6] cursor-pointer"
              aria-label="Sluit formulier"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {formError && (
            <div className="bg-amber-950/50 border border-amber-500/40 rounded-lg px-3.5 py-2 text-xs text-amber-200">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs text-[#b5a795]">
              <span>Naam *</span>
              <input
                type="text"
                required
                value={draft.naam}
                onChange={(e) => setDraft({ ...draft, naam: e.target.value })}
                placeholder="Bijv. Eye Film Player"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs text-[#b5a795]">
              <span>URL *</span>
              <input
                type="url"
                required
                value={draft.url}
                onChange={(e) => setDraft({ ...draft, url: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs text-[#b5a795]">
              <span>Domein</span>
              <input
                type="text"
                value={draft.domein}
                onChange={(e) => setDraft({ ...draft, domein: e.target.value })}
                placeholder="Automatisch uit URL"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs text-[#b5a795]">
              <span>Categorie</span>
              <input
                type="text"
                value={draft.categorie}
                onChange={(e) => setDraft({ ...draft, categorie: e.target.value })}
                placeholder="Arthouse / Cartoons / Documentaire"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-[#b5a795]">
              <span>Opmerking: Ondertiteling</span>
              <input
                type="text"
                value={draft.ondertiteling}
                onChange={(e) => setDraft({ ...draft, ondertiteling: e.target.value })}
                placeholder="Bijv. Engels/Nederlands CC"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs text-[#b5a795]">
              <span>Opmerking: Accountvrij kijken</span>
              <input
                type="text"
                value={draft.accountvrij_kijken}
                onChange={(e) => setDraft({ ...draft, accountvrij_kijken: e.target.value })}
                placeholder="Ja, zonder account"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs text-[#b5a795]">
              <span>Opmerking: Regiobeperking</span>
              <input
                type="text"
                value={draft.regiobeperking}
                onChange={(e) => setDraft({ ...draft, regiobeperking: e.target.value })}
                placeholder="Geen / EU"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs text-[#b5a795]">
              <span>Opmerking: Algemeen</span>
              <input
                type="text"
                value={draft.algemeen}
                onChange={(e) => setDraft({ ...draft, algemeen: e.target.value })}
                placeholder="Korte beschrijving van het aanbod"
                className="w-full px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap items-center gap-5 text-sm text-[#f5efe6]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.isCartoonPlatform}
                  onChange={(e) => setDraft({ ...draft, isCartoonPlatform: e.target.checked })}
                />
                <span>Cartoonplatform</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.actief}
                  onChange={(e) => setDraft({ ...draft, actief: e.target.checked })}
                />
                <span>Actief</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#120d0a] border border-[#332922] text-sm text-[#b5a795] hover:text-[#f5efe6] cursor-pointer"
              >
                Annuleren
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#e2b659] text-[#090706] font-semibold text-sm hover:bg-[#ecd088] cursor-pointer"
              >
                Opslaan in Firestore &amp; lokaal
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#b5a795] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Zoek platform, domein of opmerking…"
            className="w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#f5efe6] cursor-pointer">
          <input
            type="checkbox"
            checked={onlyCartoons}
            onChange={(e) => setOnlyCartoons(e.target.checked)}
          />
          <span>Alleen cartoonplatforms</span>
        </label>
        <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#f5efe6] cursor-pointer">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
          />
          <span>Toon uitgeschakelde</span>
        </label>
      </div>

      {/* Platform Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((plat) => (
          <article
            key={plat.id}
            className={`bg-[#16110e] border rounded-xl p-4 flex flex-col gap-3 transition-opacity ${
              plat.actief ? 'border-[#332922]' : 'border-[#332922]/60 opacity-65'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-serif-cinema text-lg text-[#f5efe6] leading-snug">
                  {plat.naam}
                </h3>
                <p className="text-xs text-[#b5a795] mt-0.5 truncate">
                  {plat.domein} · {plat.categorie}
                  {plat.isCartoonPlatform ? ' · Cartoons' : ''}
                </p>
              </div>
              <span
                className={`text-[11px] font-medium whitespace-nowrap ${
                  !plat.actief
                    ? 'text-[#b5a795]'
                    : plat.status === 'online'
                    ? 'text-emerald-400'
                    : plat.status === 'unreachable'
                    ? 'text-amber-400'
                    : 'text-[#b5a795]'
                }`}
              >
                {!plat.actief
                  ? 'Uitgeschakeld'
                  : plat.status === 'online'
                  ? '● Online'
                  : plat.status === 'unreachable'
                  ? '⚠ Onbereikbaar'
                  : '○ Onbekend'}
              </span>
            </div>

            {plat.opmerkingen.algemeen && (
              <p className="text-xs text-[#f5efe6]/85 leading-relaxed">
                {plat.opmerkingen.algemeen}
              </p>
            )}

            <dl className="text-[11px] space-y-1 text-[#b5a795] border-t border-[#332922]/70 pt-2.5">
              {plat.opmerkingen.ondertiteling && (
                <div>
                  <span className="text-[#f5efe6]/70">Ondertiteling: </span>
                  {plat.opmerkingen.ondertiteling}
                </div>
              )}
              {plat.opmerkingen.accountvrij_kijken && (
                <div>
                  <span className="text-[#f5efe6]/70">Accountvrij: </span>
                  {plat.opmerkingen.accountvrij_kijken}
                </div>
              )}
              {plat.opmerkingen.regiobeperking && (
                <div>
                  <span className="text-[#f5efe6]/70">Regio: </span>
                  {plat.opmerkingen.regiobeperking}
                </div>
              )}
            </dl>

            <div className="mt-auto pt-3 border-t border-[#332922]/80 flex flex-wrap items-center gap-1.5">
              <a
                href={plat.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#e2b659] text-[#090706] text-xs font-semibold hover:bg-[#ecd088]"
              >
                <span>Bezoek</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <button
                type="button"
                onClick={() => openEditForm(plat)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>Bewerk</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onSavePlatform({
                    ...plat,
                    actief: !plat.actief,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#120d0a] border border-[#332922] text-xs text-[#b5a795] hover:text-[#f5efe6] hover:border-[#e2b659] cursor-pointer"
              >
                <Power className="w-3 h-3" />
                <span>{plat.actief ? 'Uitschakelen' : 'Inschakelen'}</span>
              </button>

              <button
                type="button"
                onClick={() => onDeletePlatform(plat.id)}
                aria-label={`Verwijder ${plat.naam}`}
                className="ml-auto w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#120d0a] border border-[#332922] text-[#b5a795] hover:text-rose-300 hover:border-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
