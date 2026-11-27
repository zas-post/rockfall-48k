import React, { useState } from 'react';
import { UI_TEXT } from '../game/i18n';
import { CAVES } from '../game/levels';
import { CaveDefinition, CavePalette, Language } from '../game/types';

interface CaveEditorViewProps {
  lang: Language;
  customCaves: CaveDefinition[];
  onSaveCave: (cave: CaveDefinition) => void;
  onDeleteCave: (id: number) => void;
  onTestCave: (cave: CaveDefinition) => void;
}

const COLS = 32;
const ROWS = 18;

const BRUSH_DEFS: Array<{ char: string; color: string }> = [
  { char: '.', color: '#D97706' },
  { char: ' ', color: '#090D16' },
  { char: 'O', color: '#94A3B8' },
  { char: '*', color: '#00F5FF' },
  { char: 'W', color: '#DC2626' },
  { char: 'M', color: '#38BDF8' },
  { char: '#', color: '#475569' },
  { char: 'F', color: '#F97316' },
  { char: 'B', color: '#E879F9' },
  { char: 'A', color: '#22C55E' },
  { char: 'P', color: '#FACC15' },
  { char: 'E', color: '#FFFFFF' },
];

const PALETTE_PRESETS: CavePalette[] = [
  CAVES[0].palette,
  CAVES[1].palette,
  CAVES[2].palette,
  CAVES[10].palette,
];

function createEmptyTemplate(): string[][] {
  const grid: string[][] = [];
  for (let y = 0; y < ROWS; y++) {
    const row: string[] = [];
    for (let x = 0; x < COLS; x++) {
      if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) {
        row.push('#');
      } else {
        row.push('.');
      }
    }
    grid.push(row);
  }
  grid[1][1] = 'P';
  grid[15][29] = 'E';
  grid[2][5] = 'O';
  grid[2][8] = '*';
  grid[4][8] = '*';
  grid[6][12] = '*';
  return grid;
}

export const CaveEditorView: React.FC<CaveEditorViewProps> = ({
  lang,
  customCaves,
  onSaveCave,
  onDeleteCave,
  onTestCave,
}) => {
  const t = UI_TEXT[lang].editor;

  const [grid, setGrid] = useState<string[][]>(() => createEmptyTemplate());
  const [brush, setBrush] = useState<string>('*');
  const [painting, setPainting] = useState<boolean>(false);
  const [title, setTitle] = useState<string>(t.defaultTitle);
  const [diamondsRequired, setDiamondsRequired] = useState<number>(8);
  const [timeLimit, setTimeLimit] = useState<number>(140);
  const [paletteIdx, setPaletteIdx] = useState<number>(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [jsonText, setJsonText] = useState<string>('');

  const applyBrush = (x: number, y: number) => {
    if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) return;
    setGrid((prev) => {
      const next = prev.map((r) => [...r]);
      if (brush === 'P' || brush === 'E') {
        for (let ry = 1; ry < ROWS - 1; ry++) {
          for (let rx = 1; rx < COLS - 1; rx++) {
            if (next[ry][rx] === brush) next[ry][rx] = '.';
          }
        }
      }
      next[y][x] = brush;
      return next;
    });
  };

  const buildCaveObject = (): CaveDefinition => {
    const id = editingId ?? Math.max(1000, Date.now());
    return {
      id,
      title: title.trim() || `Cave #${id}`,
      subtitle: lang === 'en' ? 'Custom level' : 'Пользовательский уровень',
      hint:
        lang === 'en'
          ? 'Created in the Rockfall 48K Cave Editor.'
          : 'Уровень создан в редакторе пещер Rockfall 48K.',
      diamondsRequired: Math.max(1, Math.min(99, diamondsRequired)),
      diamondValue: 150,
      bonusDiamondValue: 250,
      timeLimit: Math.max(30, Math.min(600, timeLimit)),
      magicWallDuration: 25,
      amoebaMaxSize: 90,
      palette: PALETTE_PRESETS[paletteIdx],
      grid: grid.map((r) => r.join('')),
    };
  };

  const validateGrid = (): string | null => {
    let hasP = false;
    let hasE = false;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === 'P') hasP = true;
        if (grid[y][x] === 'E') hasE = true;
      }
    }
    if (!hasP) return t.needPlayer;
    if (!hasE) return t.needExit;
    return null;
  };

  const handleSave = () => {
    const err = validateGrid();
    if (err) {
      setStatusMsg(err);
      return;
    }
    const cave = buildCaveObject();
    setEditingId(cave.id);
    onSaveCave(cave);
    setStatusMsg(t.savedMsg);
  };

  const handleTest = () => {
    const err = validateGrid();
    if (err) {
      setStatusMsg(err);
      return;
    }
    onTestCave(buildCaveObject());
  };

  const handleExportJson = () => {
    const cave = buildCaveObject();
    setJsonText(JSON.stringify(cave, null, 2));
    setStatusMsg(t.jsonReady);
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(jsonText) as CaveDefinition;
      if (
        !Array.isArray(parsed.grid) ||
        parsed.grid.length !== ROWS ||
        parsed.grid.some((r) => typeof r !== 'string' || r.length !== COLS)
      ) {
        setStatusMsg(t.jsonBadFormat);
        return;
      }
      setGrid(parsed.grid.map((r) => r.split('')));
      if (parsed.title) setTitle(parsed.title);
      if (typeof parsed.diamondsRequired === 'number') setDiamondsRequired(parsed.diamondsRequired);
      if (typeof parsed.timeLimit === 'number') setTimeLimit(parsed.timeLimit);
      setStatusMsg(t.jsonImported);
    } catch {
      setStatusMsg(t.jsonParseErr);
    }
  };

  const getBrushColor = (ch: string) => {
    return BRUSH_DEFS.find((b) => b.char === ch)?.color ?? '#090D16';
  };

  return (
    <section
      className="w-full max-w-[1040px] mx-auto space-y-6"
      onPointerUp={() => setPainting(false)}
      onPointerLeave={() => setPainting(false)}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white mb-1">
            {t.heading}
          </h1>
          <p className="text-sm text-slate-400">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTest}
            className="px-4 py-2 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            {t.testBtn}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            {t.saveBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              setGrid(createEmptyTemplate());
              setEditingId(null);
              setStatusMsg(t.clearedMsg);
            }}
            className="px-3 py-2 rounded-lg bg-slate-800/70 hover:bg-slate-700 text-slate-300 text-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            {t.clearBtn}
          </button>
        </div>
      </div>

      {/* Settings row */}
      <div className="bg-[#131720] border border-slate-800 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-4">
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          {t.caveName}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={40}
            className="bg-[#0B0D12] border border-slate-700 rounded-md px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          {t.diamondsReq}
          <input
            type="number"
            min={1}
            max={99}
            value={diamondsRequired}
            onChange={(e) => setDiamondsRequired(Number(e.target.value) || 1)}
            className="bg-[#0B0D12] border border-slate-700 rounded-md px-3 py-1.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-400"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          {t.timeLimit}
          <input
            type="number"
            min={30}
            max={600}
            value={timeLimit}
            onChange={(e) => setTimeLimit(Number(e.target.value) || 60)}
            className="bg-[#0B0D12] border border-slate-700 rounded-md px-3 py-1.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-400"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          {t.paletteLabel}
          <select
            value={paletteIdx}
            onChange={(e) => setPaletteIdx(Number(e.target.value))}
            className="bg-[#0B0D12] border border-slate-700 rounded-md px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
          >
            {t.palettes.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Palette Brushes */}
      <div className="flex flex-wrap items-center gap-2">
        {BRUSH_DEFS.map((b) => (
          <button
            key={b.char}
            type="button"
            onClick={() => setBrush(b.char)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 border transition-colors cursor-pointer ${
              brush === b.char
                ? 'bg-slate-800 border-cyan-400 text-white'
                : 'bg-[#131720] border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <span
              className="w-3 h-3 rounded-sm inline-block border border-slate-600"
              style={{ backgroundColor: b.color }}
            />
            <span>{t.brushes[b.char]}</span>
          </button>
        ))}
      </div>

      {/* Interactive 32x18 Grid */}
      <div className="bg-black border border-slate-800 rounded-lg p-2 overflow-x-auto select-none">
        <div
          className="grid gap-px mx-auto"
          style={{
            gridTemplateColumns: `repeat(${COLS}, minmax(18px, 1fr))`,
            maxWidth: '920px',
          }}
        >
          {grid.map((row, y) =>
            row.map((ch, x) => (
              <button
                key={`${x}-${y}`}
                type="button"
                onPointerDown={() => {
                  setPainting(true);
                  applyBrush(x, y);
                }}
                onPointerEnter={() => {
                  if (painting) applyBrush(x, y);
                }}
                className="aspect-square flex items-center justify-center text-[10px] font-mono font-bold text-slate-950 cursor-crosshair"
                style={{
                  backgroundColor: getBrushColor(ch),
                  color: ch === ' ' || ch === '#' || ch === 'W' ? '#E2E8F0' : '#020617',
                }}
                title={`(${x}, ${y}): ${ch}`}
              >
                {ch === ' ' || ch === '.' ? '' : ch}
              </button>
            ))
          )}
        </div>
      </div>

      {statusMsg && (
        <p className="text-xs text-cyan-300 bg-[#131720] border border-slate-800 rounded-md px-4 py-2.5">
          {statusMsg}
        </p>
      )}

      {/* Saved Custom Caves + JSON Export/Import */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#131720] border border-slate-800 rounded-lg p-4 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-100">
            {t.savedCavesTitle(customCaves.length)}
          </h2>
          {customCaves.length === 0 ? (
            <p className="text-xs text-slate-400">{t.noSavedCaves}</p>
          ) : (
            <div className="space-y-2">
              {customCaves.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 bg-[#0B0D12] border border-slate-800 rounded-md px-3 py-2 text-xs"
                >
                  <span className="text-slate-200 truncate">{c.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setGrid(c.grid.map((r) => r.split('')));
                        setTitle(c.title);
                        setDiamondsRequired(c.diamondsRequired);
                        setTimeLimit(c.timeLimit);
                        setEditingId(c.id);
                      }}
                      className="text-cyan-400 hover:underline cursor-pointer"
                    >
                      {t.open}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCave(c.id)}
                      className="text-rose-400 hover:underline cursor-pointer"
                    >
                      {t.del}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#131720] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-100">
              {t.exportImport}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                {t.exportBtn}
              </button>
              <button
                type="button"
                onClick={handleImportJson}
                className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 cursor-pointer"
              >
                {t.importBtn}
              </button>
            </div>
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            placeholder={t.jsonPlaceholder}
            rows={4}
            className="w-full bg-[#0B0D12] border border-slate-700 rounded-md p-2.5 text-xs font-mono text-slate-300 focus:outline-none focus:border-cyan-400"
          />
        </div>
      </div>
    </section>
  );
};
