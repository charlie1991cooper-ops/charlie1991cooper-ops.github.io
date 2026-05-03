import { Layers, Palette, Wand2, Brush, Grid3x3, Hash, Minus, Plus, Gauge } from 'lucide-react';
import type { ProjectSettings } from '../lib/supabase';

type Props = {
  settings: ProjectSettings;
  onChange: (s: ProjectSettings) => void;
  grid: boolean;
  numbers: boolean;
  onToggleGrid: () => void;
  onToggleNumbers: () => void;
  accent: string;
};

const COLOR_PRESETS = [2, 4, 6, 8, 12, 16];
const MIN_COLORS = 2;
const MAX_COLORS = 24;

export function Controls({ settings, onChange, grid, numbers, onToggleGrid, onToggleNumbers, accent }: Props) {
  const detailOpts: Array<ProjectSettings['detail']> = ['low', 'medium', 'high'];

  const setColors = (n: number) => {
    const clamped = Math.max(MIN_COLORS, Math.min(MAX_COLORS, Math.round(n)));
    onChange({ ...settings, colors: clamped });
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-100 font-medium mb-2">
          <Layers size={16} /> Detail level
        </div>
        <div className="grid grid-cols-3 gap-2">
          {detailOpts.map((d) => {
            const active = settings.detail === d;
            return (
              <button
                key={d}
                onClick={() => onChange({ ...settings, detail: d })}
                style={active ? { backgroundColor: accent, color: '#fff', borderColor: accent } : {}}
                className={`py-2 rounded-xl border text-sm capitalize transition
                  ${active ? '' : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800'}`}
              >
                {d}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-100 font-medium">
            <Palette size={16} /> Colors
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setColors(settings.colors - 1)}
              className="w-7 h-7 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800 dark:text-neutral-200 flex items-center justify-center"
              aria-label="Decrease colors"
            >
              <Minus size={13} />
            </button>
            <input
              type="number"
              min={MIN_COLORS}
              max={MAX_COLORS}
              value={settings.colors}
              onChange={(e) => setColors(parseInt(e.target.value) || MIN_COLORS)}
              className="w-12 h-7 text-center border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 rounded-lg text-sm"
            />
            <button
              onClick={() => setColors(settings.colors + 1)}
              className="w-7 h-7 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800 dark:text-neutral-200 flex items-center justify-center"
              aria-label="Increase colors"
            >
              <Plus size={13} />
            </button>
          </div>
        </div>
        <input
          type="range"
          min={MIN_COLORS}
          max={MAX_COLORS}
          value={settings.colors}
          onChange={(e) => setColors(parseInt(e.target.value))}
          style={{ accentColor: accent }}
          className="w-full"
        />
        <div className="flex flex-wrap gap-1 mt-2">
          {COLOR_PRESETS.map((n) => {
            const active = settings.colors === n;
            return (
              <button
                key={n}
                onClick={() => setColors(n)}
                style={active ? { backgroundColor: accent, color: '#fff', borderColor: accent } : {}}
                className={`px-2.5 py-1 text-xs rounded-full border transition
                  ${active ? '' : 'bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800'}`}
              >{n}</button>
            );
          })}
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2">
          {settings.customPalette ? 'Using a custom palette.' : 'Fewer colors tuft faster.'}
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-100 font-medium">
            <Gauge size={16} /> Faithfulness
          </div>
          <span className="text-sm text-neutral-500 dark:text-neutral-400">{Math.round(settings.faithfulness * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(settings.faithfulness * 100)}
          onChange={(e) => onChange({ ...settings, faithfulness: parseInt(e.target.value) / 100 })}
          style={{ accentColor: accent }}
          className="w-full"
        />
        <div className="flex justify-between text-[10px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mt-1">
          <span>Simpler</span><span>Faithful</span>
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-100 font-medium mb-2">
          <Wand2 size={16} /> Style
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(['cartoon', 'realistic'] as const).map((m) => {
            const active = settings.mode === m;
            const label = m === 'cartoon' ? 'Simplified' : 'Realistic';
            return (
              <button
                key={m}
                onClick={() => onChange({ ...settings, mode: m })}
                style={active ? { backgroundColor: accent, color: '#fff', borderColor: accent } : {}}
                className={`py-2 rounded-xl border text-sm transition
                  ${active ? '' : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800'}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-100 font-medium">
            <Brush size={16} /> Outline
          </div>
          <span className="text-sm text-neutral-500 dark:text-neutral-400">{settings.outline}px</span>
        </div>
        <input
          type="range"
          min={1}
          max={5}
          value={settings.outline}
          onChange={(e) => onChange({ ...settings, outline: parseInt(e.target.value) })}
          style={{ accentColor: accent }}
          className="w-full"
        />
      </div>

      <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 space-y-2">
        <button
          onClick={onToggleGrid}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border transition text-sm
            ${grid ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-neutral-900 dark:border-neutral-100' : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800'}`}
        >
          <span className="flex items-center gap-2"><Grid3x3 size={16} /> Grid overlay</span>
          <span className="text-xs opacity-70">{grid ? 'On' : 'Off'}</span>
        </button>
        <button
          onClick={onToggleNumbers}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border transition text-sm
            ${numbers ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-neutral-900 dark:border-neutral-100' : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800'}`}
        >
          <span className="flex items-center gap-2"><Hash size={16} /> Numbers</span>
          <span className="text-xs opacity-70">{numbers ? 'On' : 'Off'}</span>
        </button>
      </div>
    </div>
  );
}
