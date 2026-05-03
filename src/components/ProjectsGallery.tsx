import { Trash2, FolderOpen, CloudOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { supabase, type ProjectRow } from '../lib/supabase';
import {
  readGalleryCache, saveGalleryCache, deleteGalleryCacheRow,
  queueProjectDelete, isLocalId,
} from '../lib/offline';

type Props = {
  onOpen: (project: ProjectRow) => void;
  refreshKey: number;
};

export function ProjectsGallery({ onOpen, refreshKey }: Props) {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromCache, setFromCache] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const cached = await readGalleryCache();
      if (!cancelled && cached.length) {
        setProjects(cached);
        setFromCache(true);
      }
      if (navigator.onLine) {
        const { data, error } = await supabase
          .from('projects')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(48);
        if (!cancelled && !error && data) {
          const remote = data as ProjectRow[];
          const localOnly = cached.filter((c) => isLocalId(c.id));
          const merged = [...localOnly, ...remote].sort(
            (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
          );
          setProjects(merged);
          setFromCache(false);
          await saveGalleryCache(remote);
        }
      }
      if (!cancelled) setLoading(false);
    };
    load();
    return () => { cancelled = true; };
  }, [refreshKey]);

  const remove = async (id: string) => {
    setProjects((p) => p.filter((x) => x.id !== id));
    await deleteGalleryCacheRow(id);
    if (isLocalId(id)) return;
    if (navigator.onLine) {
      const { error } = await supabase.from('projects').delete().eq('id', id);
      if (!error) return;
    }
    await queueProjectDelete(id);
  };

  if (loading && projects.length === 0) {
    return <div className="text-sm text-neutral-500 dark:text-neutral-400">Loading your projects...</div>;
  }
  if (projects.length === 0) {
    return (
      <div className="text-sm text-neutral-500 dark:text-neutral-400 text-center py-8">
        No saved projects yet. Upload an image to create your first stencil.
      </div>
    );
  }

  return (
    <>
      {fromCache && (
        <div className="mb-4 inline-flex items-center gap-2 text-xs text-amber-800 bg-amber-100 rounded-full px-3 py-1">
          <CloudOff size={12} /> Showing cached projects
        </div>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {projects.map((p) => (
          <div key={p.id} className="group relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
            <div className="aspect-square bg-neutral-50 dark:bg-neutral-800 flex items-center justify-center">
              {p.thumbnail ? (
                <img src={p.thumbnail} alt={p.name} className="w-full h-full object-cover" />
              ) : (
                <div className="text-neutral-300 dark:text-neutral-600 text-xs">No preview</div>
              )}
              {isLocalId(p.id) && (
                <div className="absolute top-2 left-2 inline-flex items-center gap-1 bg-white/90 dark:bg-neutral-900/90 text-neutral-700 dark:text-neutral-300 text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full">
                  <CloudOff size={10} /> pending
                </div>
              )}
            </div>
            <div className="p-2">
              <div className="text-sm font-medium truncate text-neutral-800 dark:text-neutral-100">{p.name}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {new Date(p.updated_at).toLocaleDateString()}
              </div>
            </div>
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
              <button
                onClick={() => onOpen(p)}
                className="px-3 py-1.5 rounded-full bg-white text-neutral-900 text-xs font-medium inline-flex items-center gap-1"
              >
                <FolderOpen size={14} /> Open
              </button>
              <button
                onClick={() => remove(p.id)}
                className="px-3 py-1.5 rounded-full bg-white text-red-600 text-xs font-medium inline-flex items-center gap-1"
              >
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
