import { Lock, Unlock, Pipette, RotateCcw, Save, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { RGB } from '../lib/processor';
import { contrastColor, rgbToCss, rgbToHex } from '../lib/processor';
import type { PalettePresetRow } from '../lib/supabase';

type Props = {
  palette: RGB[];
  lockedColors: number[];
  overrides: Record<number, string>;
  onChangeColor: (index: number, hex: string) => void;
  onToggleLock: (index: number) => void;
  onStartEyedropper: (index: number) => void;
  onResetPalette: () => void;
  customPalette: string[] | null;
  onClearCustomPalette: () => void;
  presets: PalettePresetRow[];
  onApplyPreset: (colors: string[]) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  eyedropperActive: number | null;
};

const BUILT_IN_PRESETS: { name: string; colors: string[] }[] = [
  { name: 'Warm', colors: ['#2b1d14', '#a5462c', '#e07b3a', '#f3c17a', '#f7ebd4', '#ffffff'] },
  { name: 'Cool', colors: ['#0f1e2d', '#1e4a6e', '#3b82a8', '#8fbfd6', '#d7ecf5', '#ffffff'] },
  { name: 'Pastel', colors: ['#f7c7d5', '#f9e2ae', '#bfe3c6', '#a9d2f0', '#d8c6ef', '#fefaf4'] },
  { name: 'High contrast', colors: ['#000000', '#ffffff', '#e63946', '#f1c40f', '#2a9d8f', '#264653'] },
  { name: 'Grayscale', colors: ['#111111', '#3f3f3f', '#6e6e6e', '#a3a3a3', '#d4d4d4', '#ffffff'] },
];

export function PaletteLegend({
  palette, lockedColors, overrides, onChangeColor, onToggleLock, onStartEyedropper,
  onResetPalette, customPalette, onClearCustomPalette,
  presets, onApplyPreset, onSavePreset, onDeletePreset, eyedropperActive,
}: Props) {
  const [showPresets, setShowPresets] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [savingOpen, setSavingOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShowPresets(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const lockedSet = new Set(lockedColors);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400">Color legend</div>
        <div className="flex items-center gap-2 relative" ref={menuRef}>
          <button
            onClick={onResetPalette}
            className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 rounded-full px-2.5 py-1"
          >
            <RotateCcw size={12} /> Reset
          </button>
          <button
            onClick={() => setShowPresets((v) => !v)}
            className="inline-flex items-center gap-1 text-xs text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 rounded-full px-2.5 py-1 hover:bg-neutral-50 dark:hover:bg-neutral-800"
          >
            Palettes <ChevronDown size={12} />
          </button>
          {showPresets && (
            <div className="absolute right-0 top-full mt-1 w-72 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-lg p-3 z-30">
              <div className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">Built-in</div>
              <div className="space-y-1 mb-3">
                {BUILT_IN_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    onClick={() => { onApplyPreset(p.colors); setShowPresets(false); }}
                    className="w-full flex items-center gap-2 p-1.5 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-800"
                  >
                    <div className="flex h-6 rounded overflow-hidden flex-1">
                      {p.colors.map((c, i) => (
                        <div key={i} style={{ backgroundColor: c, flex: 1 }} />
                      ))}
                    </div>
                    <span className="text-xs text-neutral-700 dark:text-neutral-300">{p.name}</span>
                  </button>
                ))}
              </div>

              {presets.length > 0 && (
                <>
                  <div className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">My palettes</div>
                  <div className="space-y-1 mb-3 max-h-44 overflow-auto">
                    {presets.map((p) => (
                      <div key={p.id} className="flex items-center gap-1">
                        <button
                          onClick={() => { onApplyPreset(p.colors); setShowPresets(false); }}
                          className="flex-1 flex items-center gap-2 p-1.5 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-800"
                        >
                          <div className="flex h-6 rounded overflow-hidden flex-1">
                            {p.colors.map((c, i) => (
                              <div key={i} style={{ backgroundColor: c, flex: 1 }} />
                            ))}
                          </div>
                          <span className="text-xs text-neutral-700 dark:text-neutral-300 truncate max-w-[80px]">{p.name}</span>
                        </button>
                        <button
                          onClick={() => onDeletePreset(p.id)}
                          className="text-xs text-red-500 px-1"
                        >x</button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div className="border-t border-neutral-100 dark:border-neutral-800 pt-2">
                {savingOpen ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder="Palette name"
                      className="flex-1 text-xs border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 rounded-lg px-2 py-1"
                      autoFocus
                    />
                    <button
                      onClick={() => {
                        if (presetName.trim()) {
                          onSavePreset(presetName.trim());
                          setPresetName('');
                          setSavingOpen(false);
                        }
                      }}
                      className="text-xs bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 rounded-lg px-2 py-1"
                    >Save</button>
                  </div>
                ) : (
                  <button
                    onClick={() => setSavingOpen(true)}
                    className="w-full text-xs inline-flex items-center justify-center gap-1 text-neutral-700 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-neutral-100 py-1"
                  >
                    <Save size={12} /> Save current as preset
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {customPalette && (
        <div className="flex items-center justify-between bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3 py-2 text-xs">
          <span className="text-neutral-700 dark:text-neutral-300">Using custom palette ({customPalette.length} colors)</span>
          <button onClick={onClearCustomPalette} className="text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 underline">
            Back to auto
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
        {palette.map((c, i) => {
          const locked = lockedSet.has(i);
          const overridden = overrides[i] !== undefined;
          const isEyedropping = eyedropperActive === i;
          return (
            <div
              key={i}
              className={`flex items-center gap-2 rounded-xl border p-2 transition
                ${isEyedropping ? 'border-neutral-900 ring-2 ring-neutral-900 dark:border-neutral-100 dark:ring-neutral-100' : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'}`}
            >
              <label
                className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm flex-shrink-0 cursor-pointer relative overflow-hidden"
                style={{ backgroundColor: rgbToCss(c), color: contrastColor(c) }}
                title="Click to pick exact color"
              >
                {i + 1}
                <input
                  type="color"
                  value={rgbToHex(c)}
                  onChange={(e) => onChangeColor(i, e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </label>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                  Color {i + 1}
                  {overridden && <span className="text-[10px] bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 rounded px-1">custom</span>}
                </div>
                <div className="text-xs font-mono text-neutral-800 dark:text-neutral-200 truncate">{rgbToHex(c).toUpperCase()}</div>
              </div>
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => onToggleLock(i)}
                  title={locked ? 'Unlock' : 'Lock'}
                  className={`w-6 h-6 rounded-md flex items-center justify-center text-xs
                    ${locked ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'}`}
                >
                  {locked ? <Lock size={11} /> : <Unlock size={11} />}
                </button>
                <button
                  onClick={() => onStartEyedropper(i)}
                  title="Pick from image"
                  className={`w-6 h-6 rounded-md flex items-center justify-center text-xs
                    ${isEyedropping ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'}`}
                >
                  <Pipette size={11} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
