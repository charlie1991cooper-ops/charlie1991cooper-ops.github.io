import { supabase, getSessionId, type ProjectRow } from './supabase';

const DB_NAME = 'tuftify-offline';
const DB_VERSION = 1;
const STORE_OUTBOX = 'outbox';
const STORE_GALLERY = 'gallery_cache';

export type OutboxOp =
  | { id: string; kind: 'upsert'; localId: string; remoteId: string | null; payload: Record<string, unknown>; createdAt: number }
  | { id: string; kind: 'delete'; remoteId: string; createdAt: number }
  | { id: string; kind: 'preset_insert'; payload: Record<string, unknown>; createdAt: number }
  | { id: string; kind: 'preset_delete'; remoteId: string; createdAt: number };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_GALLERY)) {
        db.createObjectStore(STORE_GALLERY, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txPromise<T>(tx: IDBTransaction, result: T): Promise<T> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function enqueueOp(op: OutboxOp): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  tx.objectStore(STORE_OUTBOX).put(op);
  await txPromise(tx, undefined);
}

export async function listOps(): Promise<OutboxOp[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readonly');
    const req = tx.objectStore(STORE_OUTBOX).getAll();
    req.onsuccess = () => resolve((req.result as OutboxOp[]).sort((a, b) => a.createdAt - b.createdAt));
    req.onerror = () => reject(req.error);
  });
}

export async function removeOp(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  tx.objectStore(STORE_OUTBOX).delete(id);
  await txPromise(tx, undefined);
}

export async function saveGalleryCache(rows: ProjectRow[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_GALLERY, 'readwrite');
  const store = tx.objectStore(STORE_GALLERY);
  store.clear();
  for (const row of rows) store.put(row);
  await txPromise(tx, undefined);
}

export async function readGalleryCache(): Promise<ProjectRow[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GALLERY, 'readonly');
    const req = tx.objectStore(STORE_GALLERY).getAll();
    req.onsuccess = () => resolve((req.result as ProjectRow[]).sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    ));
    req.onerror = () => reject(req.error);
  });
}

export async function upsertGalleryCacheRow(row: ProjectRow): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_GALLERY, 'readwrite');
  tx.objectStore(STORE_GALLERY).put(row);
  await txPromise(tx, undefined);
}

export async function deleteGalleryCacheRow(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_GALLERY, 'readwrite');
  tx.objectStore(STORE_GALLERY).delete(id);
  await txPromise(tx, undefined);
}

function uid(): string {
  return crypto.randomUUID();
}

export function makeLocalId(): string {
  return `local_${uid()}`;
}

export function isLocalId(id: string): boolean {
  return id.startsWith('local_');
}

export async function queueProjectSave(
  localId: string,
  remoteId: string | null,
  payload: Record<string, unknown>,
): Promise<void> {
  await enqueueOp({
    id: uid(),
    kind: 'upsert',
    localId,
    remoteId,
    payload,
    createdAt: Date.now(),
  });
}

export async function queueProjectDelete(remoteId: string): Promise<void> {
  await enqueueOp({
    id: uid(),
    kind: 'delete',
    remoteId,
    createdAt: Date.now(),
  });
}

export async function queuePresetInsert(payload: Record<string, unknown>): Promise<void> {
  await enqueueOp({ id: uid(), kind: 'preset_insert', payload, createdAt: Date.now() });
}

export async function queuePresetDelete(remoteId: string): Promise<void> {
  await enqueueOp({ id: uid(), kind: 'preset_delete', remoteId, createdAt: Date.now() });
}

let flushing = false;

export async function flushOutbox(): Promise<{ synced: number; remaining: number }> {
  if (flushing || !navigator.onLine) return { synced: 0, remaining: (await listOps()).length };
  flushing = true;
  let synced = 0;
  try {
    const ops = await listOps();
    const sid = getSessionId();
    for (const op of ops) {
      try {
        if (op.kind === 'upsert') {
          const payload = { ...op.payload, anon_session_id: sid };
          if (op.remoteId) {
            const { error } = await supabase.from('projects').update(payload).eq('id', op.remoteId);
            if (error) throw error;
          } else {
            const { data, error } = await supabase.from('projects').insert(payload).select().maybeSingle();
            if (error) throw error;
            if (data) {
              const row = data as ProjectRow;
              await deleteGalleryCacheRow(op.localId);
              await upsertGalleryCacheRow(row);
            }
          }
        } else if (op.kind === 'delete') {
          const { error } = await supabase.from('projects').delete().eq('id', op.remoteId);
          if (error) throw error;
        } else if (op.kind === 'preset_insert') {
          const payload = { ...op.payload, anon_session_id: sid };
          const { error } = await supabase.from('palette_presets').insert(payload);
          if (error) throw error;
        } else if (op.kind === 'preset_delete') {
          const { error } = await supabase.from('palette_presets').delete().eq('id', op.remoteId);
          if (error) throw error;
        }
        await removeOp(op.id);
        synced += 1;
      } catch {
        break;
      }
    }
  } finally {
    flushing = false;
  }
  const remaining = (await listOps()).length;
  return { synced, remaining };
}

export async function pendingCount(): Promise<number> {
  return (await listOps()).length;
}
