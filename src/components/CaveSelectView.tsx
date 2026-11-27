import React, { useMemo, useState } from 'react';
import { getCaveText, UI_TEXT } from '../game/i18n';
import { CaveDefinition, Language } from '../game/types';

interface CaveSelectViewProps {
  lang: Language;
  caves: CaveDefinition[];
  clearedCaves: number[];
  onSelectCave: (caveIndex: number) => void;
}

type ChapterFilter = 'all' | 'act1' | 'act2' | 'act3' | 'custom';

export const CaveSelectView: React.FC<CaveSelectViewProps> = ({
  lang,
  caves,
  clearedCaves,
  onSelectCave,
}) => {
  const t = UI_TEXT[lang].caves;
  const [filter, setFilter] = useState<ChapterFilter>('all');

  const campaignTotal = useMemo(
    () => caves.filter((c) => c.id < 100).length,
    [caves]
  );
  const campaignCleared = useMemo(
    () => caves.filter((c) => c.id < 100 && clearedCaves.includes(c.id)).length,
    [caves, clearedCaves]
  );

  const filteredCaves = useMemo(() => {
    return caves
      .map((cave, idx) => ({ cave, originalIndex: idx }))
      .filter(({ cave }) => {
        if (filter === 'act1') return cave.id >= 1 && cave.id <= 12;
        if (filter === 'act2') return cave.id >= 13 && cave.id <= 24;
        if (filter === 'act3') return cave.id >= 25 && cave.id <= 36;
        if (filter === 'custom') return cave.id >= 100;
        return true;
      });
  }, [caves, filter]);

  const filterTabs: Array<{ id: ChapterFilter; label: string }> = [
    { id: 'all', label: t.tabs.all },
    { id: 'act1', label: t.tabs.act1 },
    { id: 'act2', label: t.tabs.act2 },
    { id: 'act3', label: t.tabs.act3 },
    { id: 'custom', label: t.tabs.custom },
  ];

  return (
    <section className="w-full max-w-[960px] mx-auto">
      <div className="mb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mb-2 text-balance">
            {t.heading}
          </h1>
          <p className="text-sm text-slate-400">{t.subtitle(caves.length)}</p>
        </div>
        <div className="text-xs font-mono tabular-nums text-emerald-400 bg-[#131720] border border-slate-800 rounded-md px-3 py-1.5 self-start sm:self-auto whitespace-nowrap">
          {t.progressLabel(campaignCleared, campaignTotal)}
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-1.5 p-1 bg-[#131720] border border-slate-800 rounded-lg w-fit">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              filter === tab.id
                ? 'bg-[#00E5FF] text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredCaves.length === 0 ? (
        <div className="bg-[#131720] border border-slate-800 rounded-lg p-8 text-center text-sm text-slate-400">
          {t.emptyCustom}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCaves.map(({ cave, originalIndex }) => {
            const isCleared = clearedCaves.includes(cave.id);
            const isCustom = cave.id >= 100;
            const localized = getCaveText(cave, lang);
            const shortTitle = localized.title
              .replace(`Пещера ${cave.id}: `, '')
              .replace(`Cave ${cave.id}: `, '');

            return (
              <div
                key={cave.id}
                className="bg-[#131720] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-2">
                    <span>{isCustom ? t.customLabel : t.levelLabel(cave.id)}</span>
                    <span className={isCleared ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                      {isCleared ? t.cleared : t.open}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-100 mb-1">
                    {shortTitle}
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed mb-3">
                    {localized.hint}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-300">
                    <span>{cave.diamondsRequired} {t.diamUnit}</span>
                    <span aria-hidden="true">·</span>
                    <span>{cave.timeLimit} {t.secUnit}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectCave(originalIndex)}
                    className="px-4 py-1.5 rounded-md bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {t.play}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
