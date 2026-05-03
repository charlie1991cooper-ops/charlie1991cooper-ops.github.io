import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Scissors, Download, Combine, Trash2, Undo2, RotateCcw, Save,
  FolderOpen, ChevronLeft, Check, Coffee, Sun, Moon,
} from 'lucide-react';
import { UploadZone } from './components/UploadZone';
import { Controls } from './components/Controls';
import { Preview } from './components/Preview';
import { PaletteLegend } from './components/PaletteLegend';
import { ProjectsGallery } from './components/ProjectsGallery';
import {
  processImage, mostSaturated, rgbToCss, rgbToHex, renderStencilToCanvas,
  renderColoredStencilToCanvas,
  mergeRegions, deleteRegion,
  type ProcessResult, type RGB,
} from './lib/processor';
import {
  supabase, getSessionId, DEFAULT_SETTINGS,
  type ProjectSettings, type ProjectRow, type PalettePresetRow,
} from './lib/supabase';
import {
  queueProjectSave, upsertGalleryCacheRow, makeLocalId, isLocalId,
  queuePresetInsert, queuePresetDelete,
} from './lib/offline';
import { usePWA } from './lib/pwa';
import { useTheme } from './lib/theme';
import { WifiOff, Download as InstallIcon, RefreshCw } from 'lucide-react';

type View = 'home' | 'editor' | 'gallery';
type EditMode = 'none' | 'merge' | 'delete';

function App() {
  const pwa = usePWA();
  const { theme, toggle: toggleTheme } = useTheme();
  const [iosHintDismissed, setIosHintDismissed] = useState<boolean>(() => {
    return localStorage.getItem('tuftify_ios_hint_dismissed') === '1';
  });
  const dismissIosHint = () => {
    setIosHintDismissed(true);
    localStorage.setItem('tuftify_ios_hint_dismissed', '1');
  };

  const [view, setView] = useState<View>('home');
  const [originalSrc, setOriginalSrc] = useState<string | null>(null);
  const [settings, setSettings] = useState<ProjectSettings>(DEFAULT_SETTINGS);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [grid, setGrid] = useState(false);
  const [numbers, setNumbers] = useState(true);
  const [editMode, setEditMode] = useState<EditMode>('none');
  const [mergeSelected, setMergeSelected] = useState<number | null>(null);
  const [history, setHistory] = useState<ProcessResult[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('Untitled Stencil');
  const [galleryRefresh, setGalleryRefresh] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [eyedropperActive, setEyedropperActive] = useState<number | null>(null);
  const [presets, setPresets] = useState<PalettePresetRow[]>([]);

  const processTimer = useRef<number | null>(null);
  const processToken = useRef(0);

  const accent = useMemo(() => {
    if (result && result.palette.length) {
      const c: RGB = mostSaturated(result.palette);
      return rgbToCss(c);
    }
    return '#111827';
  }, [result]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  };

  const loadPresets = useCallback(async () => {
    const sid = getSessionId();
    const { data } = await supabase
      .from('palette_presets')
      .select('*')
      .eq('anon_session_id', sid)
      .order('created_at', { ascending: false });
    if (data) setPresets(data as PalettePresetRow[]);
  }, []);

  useEffect(() => { loadPresets(); }, [loadPresets]);

  const runProcess = useCallback(async (src: string, s: ProjectSettings) => {
    const token = ++processToken.current;
    setProcessing(true);
    try {
      const r = await processImage(src, s);
      if (token !== processToken.current) return;
      setResult(r);
      setHistory([]);
    } finally {
      if (token === processToken.current) setProcessing(false);
    }
  }, []);

  useEffect(() => {
    if (!originalSrc) return;
    if (processTimer.current) window.clearTimeout(processTimer.current);
    processTimer.current = window.setTimeout(() => {
      runProcess(originalSrc, settings);
    }, 250);
  }, [originalSrc, settings, runProcess]);

  const handleFile = (src: string) => {
    setOriginalSrc(src);
    setProjectId(null);
    setProjectName('Untitled Stencil');
    setSettings({ ...DEFAULT_SETTINGS });
    setView('editor');
    setEditMode('none');
    setMergeSelected(null);
    setEyedropperActive(null);
  };

  const handleRegionClick = (regionId: number) => {
    if (!result) return;
    if (editMode === 'delete') {
      setHistory((h) => [...h, result]);
      setResult(deleteRegion(result, regionId));
    } else if (editMode === 'merge') {
      if (mergeSelected === null) setMergeSelected(regionId);
      else if (mergeSelected === regionId) setMergeSelected(null);
      else {
        setHistory((h) => [...h, result]);
        setResult(mergeRegions(result, mergeSelected, regionId));
        setMergeSelected(null);
      }
    }
  };

  const undo = () => {
    if (history.length === 0) return;
    setResult(history[history.length - 1]);
    setHistory(history.slice(0, -1));
  };

  const resetAll = () => {
    if (!originalSrc) return;
    runProcess(originalSrc, settings);
    setMergeSelected(null);
  };

  const exportPng = (kind: 'clean' | 'numbered' | 'colored') => {
    if (!result) return;
    const c = kind === 'colored'
      ? renderColoredStencilToCanvas(result, { withNumbers: false, grid: grid ? 16 : 0, scale: 3 })
      : renderStencilToCanvas(result, { withNumbers: kind === 'numbered', grid: grid ? 16 : 0, scale: 3 });
    const link = document.createElement('a');
    link.download = `${projectName.replace(/\s+/g, '_')}_${kind}.png`;
    link.href = c.toDataURL('image/png');
    link.click();
  };

  const saveProject = async () => {
    if (!result || !originalSrc) return;
    setSaving(true);
    try {
      const thumbCanvas = renderColoredStencilToCanvas(result, { withNumbers: false, grid: 0, scale: 1 });
      const thumb = thumbCanvas.toDataURL('image/png');
      const cleanCanvas = renderStencilToCanvas(result, { withNumbers: false, grid: 0, scale: 2 });
      const numberedCanvas = renderStencilToCanvas(result, { withNumbers: true, grid: 0, scale: 2 });
      const coloredCanvas = renderColoredStencilToCanvas(result, { withNumbers: false, grid: 0, scale: 2 });
      const sid = getSessionId();
      const nowIso = new Date().toISOString();
      const payload = {
        anon_session_id: sid,
        name: projectName,
        settings,
        palette: result.palette.map(rgbToHex),
        thumbnail: thumb,
        stencil_png: cleanCanvas.toDataURL('image/png'),
        numbered_png: numberedCanvas.toDataURL('image/png'),
        colored_png: coloredCanvas.toDataURL('image/png'),
        updated_at: nowIso,
      };

      const existingId = projectId && !isLocalId(projectId) ? projectId : null;
      const localIdForCache = projectId ?? makeLocalId();

      const cacheRow: ProjectRow = {
        id: existingId ?? localIdForCache,
        anon_session_id: sid,
        name: projectName,
        settings,
        palette: result.palette.map(rgbToHex),
        thumbnail: thumb,
        stencil_png: payload.stencil_png,
        numbered_png: payload.numbered_png,
        colored_png: payload.colored_png,
        created_at: nowIso,
        updated_at: nowIso,
      };
      await upsertGalleryCacheRow(cacheRow);
      if (!projectId) setProjectId(cacheRow.id);

      if (navigator.onLine) {
        try {
          if (existingId) {
            const { error } = await supabase.from('projects').update(payload).eq('id', existingId);
            if (error) throw error;
          } else {
            const { data, error } = await supabase.from('projects').insert(payload).select().maybeSingle();
            if (error) throw error;
            if (data) {
              const row = data as ProjectRow;
              setProjectId(row.id);
              await upsertGalleryCacheRow(row);
            }
          }
          setGalleryRefresh((k) => k + 1);
          showToast('Project saved');
          return;
        } catch {
          // fall through to queue
        }
      }

      await queueProjectSave(cacheRow.id, existingId, payload);
      setGalleryRefresh((k) => k + 1);
      showToast(navigator.onLine ? 'Saved - will sync' : 'Saved offline');
    } catch {
      showToast('Save failed');
    } finally {
      setSaving(false);
    }
  };

  const openProject = (p: ProjectRow) => {
    setProjectId(p.id);
    setProjectName(p.name);
    setSettings({ ...DEFAULT_SETTINGS, ...(p.settings as ProjectSettings) });
    setOriginalSrc(p.stencil_png || p.thumbnail);
    setView('editor');
  };

  // palette controls
  const changeColor = (index: number, hex: string) => {
    setSettings((s) => ({
      ...s,
      paletteOverrides: { ...s.paletteOverrides, [index]: hex },
    }));
  };

  const toggleLock = (index: number) => {
    setSettings((s) => {
      const locked = new Set(s.lockedColors);
      if (locked.has(index)) locked.delete(index);
      else {
        locked.add(index);
        // capture current palette color as override if not already
        if (!s.paletteOverrides[index] && result?.palette[index]) {
          return {
            ...s,
            lockedColors: Array.from(locked),
            paletteOverrides: { ...s.paletteOverrides, [index]: rgbToHex(result.palette[index]) },
          };
        }
      }
      return { ...s, lockedColors: Array.from(locked) };
    });
  };

  const startEyedropper = (index: number) => {
    setEyedropperActive((cur) => (cur === index ? null : index));
  };

  const handleEyedropperPick = (hex: string) => {
    if (eyedropperActive === null) return;
    changeColor(eyedropperActive, hex);
    setEyedropperActive(null);
    showToast('Color picked');
  };

  const resetPalette = () => {
    setSettings((s) => ({ ...s, paletteOverrides: {}, lockedColors: [], customPalette: null }));
    showToast('Palette reset');
  };

  const applyPreset = (colors: string[]) => {
    setSettings((s) => ({
      ...s,
      customPalette: colors,
      colors: colors.length,
      paletteOverrides: {},
      lockedColors: [],
    }));
    showToast('Palette applied');
  };

  const clearCustomPalette = () => {
    setSettings((s) => ({ ...s, customPalette: null }));
  };

  const savePreset = async (name: string) => {
    if (!result) return;
    const colors = result.palette.map(rgbToHex);
    const payload = { anon_session_id: getSessionId(), name, colors };
    if (navigator.onLine) {
      const { error } = await supabase.from('palette_presets').insert(payload);
      if (!error) {
        await loadPresets();
        showToast('Preset saved');
        return;
      }
    }
    await queuePresetInsert(payload);
    const localPreset: PalettePresetRow = {
      id: makeLocalId(),
      anon_session_id: payload.anon_session_id,
      name,
      colors,
      created_at: new Date().toISOString(),
    };
    setPresets((p) => [localPreset, ...p]);
    showToast('Preset saved offline');
  };

  const deletePreset = async (id: string) => {
    setPresets((p) => p.filter((x) => x.id !== id));
    if (isLocalId(id)) return;
    if (navigator.onLine) {
      const { error } = await supabase.from('palette_presets').delete().eq('id', id);
      if (!error) return;
    }
    await queuePresetDelete(id);
  };

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100 transition-colors">
      <header className="sticky top-0 z-30 bg-white/80 dark:bg-neutral-950/80 backdrop-blur border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <button onClick={() => setView('home')} className="flex items-center gap-2 font-semibold">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white" style={{ backgroundColor: accent }}>
              <Scissors size={16} />
            </div>
            <span>Tuftify</span>
          </button>
          <nav className="flex items-center gap-1">
            {!pwa.online && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-amber-100 text-amber-800">
                <WifiOff size={12} /> Offline
              </span>
            )}
            {pwa.pending > 0 && pwa.online && (
              <button
                onClick={pwa.syncNow}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                title="Sync pending changes"
              >
                <RefreshCw size={12} /> {pwa.pending} pending
              </button>
            )}
            {pwa.canInstall && !pwa.isStandalone && (
              <button
                onClick={pwa.promptInstall}
                className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border border-neutral-900 text-neutral-900 hover:bg-neutral-900 hover:text-white dark:border-neutral-200 dark:text-neutral-200 dark:hover:bg-neutral-200 dark:hover:text-neutral-900 transition"
              >
                <InstallIcon size={12} /> Install app
              </button>
            )}
            <button onClick={() => setView('home')} className={`px-3 py-1.5 rounded-full text-sm ${view === 'home' ? 'bg-neutral-100 dark:bg-neutral-800' : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>Home</button>
            <button onClick={() => setView('gallery')} className={`px-3 py-1.5 rounded-full text-sm inline-flex items-center gap-1 ${view === 'gallery' ? 'bg-neutral-100 dark:bg-neutral-800' : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>
              <FolderOpen size={14} /> Projects
            </button>
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="ml-1 w-9 h-9 rounded-full inline-flex items-center justify-center text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 transition"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </nav>
        </div>
      </header>

      {view === 'home' && (
        <main className="py-10 sm:py-16">
          <div className="max-w-3xl mx-auto text-center px-4 mb-10">
            <div className="inline-flex items-center gap-1 text-xs uppercase tracking-widest rounded-full px-3 py-1 mb-4" style={{ backgroundColor: accent + '18', color: accent }}>
              <Scissors size={12} /> for rug tufters
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold leading-tight tracking-tight">
              Turn any photo into a tuftable rug design.
            </h1>
            <p className="mt-4 text-lg text-neutral-600 dark:text-neutral-400">
              Upload an image. We edit and vectorize it into a bold, flat-color stencil with
              adjustable outlines, ready to project and tuft.
            </p>
          </div>
          <UploadZone onFile={handleFile} accent={accent} />
        </main>
      )}

      {view === 'gallery' && (
        <main className="max-w-7xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-semibold">My Projects</h2>
            <button onClick={() => setView('home')} className="text-sm text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 inline-flex items-center gap-1">
              <ChevronLeft size={16} /> Back
            </button>
          </div>
          <ProjectsGallery onOpen={openProject} refreshKey={galleryRefresh} />
        </main>
      )}

      {view === 'editor' && originalSrc && (
        <main className="max-w-7xl mx-auto px-4 py-6">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <button onClick={() => setView('home')} className="text-sm text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 inline-flex items-center gap-1">
              <ChevronLeft size={16} /> Home
            </button>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="flex-1 min-w-[150px] bg-transparent text-lg font-semibold focus:outline-none border-b border-transparent focus:border-neutral-300 dark:focus:border-neutral-600 py-1"
            />
            <button
              onClick={saveProject}
              disabled={saving || !result}
              style={{ backgroundColor: accent }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-white text-sm font-medium disabled:opacity-60"
            >
              {saving ? <Check size={14} /> : <Save size={14} />}
              {saving ? 'Saving' : 'Save'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
            <aside className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 h-fit order-2 lg:order-1">
              <Controls
                settings={settings}
                onChange={setSettings}
                grid={grid}
                numbers={numbers}
                onToggleGrid={() => setGrid((g) => !g)}
                onToggleNumbers={() => setNumbers((n) => !n)}
                accent={accent}
              />
            </aside>

            <section className="order-1 lg:order-2 space-y-5">
              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4">
                <Preview
                  originalSrc={originalSrc}
                  result={result}
                  grid={grid}
                  numbers={numbers}
                  processing={processing}
                  editMode={editMode}
                  mergeSelected={mergeSelected}
                  onRegionClick={handleRegionClick}
                  eyedropperActive={eyedropperActive}
                  onEyedropperPick={handleEyedropperPick}
                />

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => { setEditMode(editMode === 'merge' ? 'none' : 'merge'); setMergeSelected(null); }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition ${editMode === 'merge' ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-neutral-900 dark:border-neutral-100' : 'bg-white border-neutral-200 hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800'}`}
                  ><Combine size={14} /> Merge</button>
                  <button
                    onClick={() => { setEditMode(editMode === 'delete' ? 'none' : 'delete'); setMergeSelected(null); }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition ${editMode === 'delete' ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-neutral-900 dark:border-neutral-100' : 'bg-white border-neutral-200 hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800'}`}
                  ><Trash2 size={14} /> Remove</button>
                  <button
                    onClick={undo}
                    disabled={history.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border border-neutral-200 bg-white hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800 disabled:opacity-50"
                  ><Undo2 size={14} /> Undo</button>
                  <button
                    onClick={resetAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border border-neutral-200 bg-white hover:bg-neutral-50 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
                  ><RotateCcw size={14} /> Reset</button>

                  <div className="ml-auto flex flex-wrap gap-2">
                    <button
                      onClick={() => exportPng('clean')}
                      disabled={!result}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium border border-neutral-900 text-neutral-900 hover:bg-neutral-900 hover:text-white dark:border-neutral-200 dark:text-neutral-200 dark:hover:bg-neutral-200 dark:hover:text-neutral-900 transition disabled:opacity-50"
                    ><Download size={14} /> Clean</button>
                    <button
                      onClick={() => exportPng('numbered')}
                      disabled={!result}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium border border-neutral-900 text-neutral-900 hover:bg-neutral-900 hover:text-white dark:border-neutral-200 dark:text-neutral-200 dark:hover:bg-neutral-200 dark:hover:text-neutral-900 transition disabled:opacity-50"
                    ><Download size={14} /> Numbered</button>
                    <button
                      onClick={() => exportPng('colored')}
                      disabled={!result}
                      style={{ backgroundColor: accent }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium text-white disabled:opacity-50"
                    ><Download size={14} /> Colored</button>
                  </div>
                </div>
              </div>

              {result && (
                <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4">
                  <PaletteLegend
                    palette={result.palette}
                    lockedColors={settings.lockedColors}
                    overrides={settings.paletteOverrides}
                    onChangeColor={changeColor}
                    onToggleLock={toggleLock}
                    onStartEyedropper={startEyedropper}
                    onResetPalette={resetPalette}
                    customPalette={settings.customPalette}
                    onClearCustomPalette={clearCustomPalette}
                    presets={presets}
                    onApplyPreset={applyPreset}
                    onSavePreset={savePreset}
                    onDeletePreset={deletePreset}
                    eyedropperActive={eyedropperActive}
                  />
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 text-sm px-4 py-2 rounded-full shadow-lg">
          {toast}
        </div>
      )}

      {pwa.updateReady && (
        <div className="fixed bottom-6 right-6 z-40 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-lg rounded-2xl p-3 flex items-center gap-3 max-w-xs">
          <div className="text-sm">
            <div className="font-medium text-neutral-900 dark:text-neutral-100">New version available</div>
            <div className="text-neutral-500 dark:text-neutral-400 text-xs">Reload to get the latest updates.</div>
          </div>
          <button
            onClick={pwa.applyUpdate}
            className="px-3 py-1.5 rounded-full text-sm font-medium bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            Reload
          </button>
        </div>
      )}

      {pwa.isIos && !pwa.isStandalone && !iosHintDismissed && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-sm z-40 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-lg rounded-2xl p-3">
          <div className="flex items-start gap-3">
            <div className="text-sm flex-1">
              <div className="font-medium text-neutral-900 dark:text-neutral-100">Install Tuftify on your iPhone</div>
              <div className="text-neutral-600 dark:text-neutral-400 text-xs mt-0.5">Tap the Share button, then choose Add to Home Screen.</div>
            </div>
            <button
              onClick={dismissIosHint}
              className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 text-xs px-2 py-1"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <footer className="mt-12 border-t border-neutral-200 dark:border-neutral-800 py-6">
        <div className="max-w-6xl mx-auto px-4 flex items-center justify-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
          <span>Enjoying Tuftify?</span>
          <a
            href="https://buymeacoffee.com/coopers"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-neutral-700 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-neutral-100 font-medium transition"
          >
            <Coffee size={14} /> Buy me a coffee
          </a>
        </div>
      </footer>
    </div>
  );
}

export default App;
