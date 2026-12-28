import type { ClipSource, EffectParams, PresetId, SavedProjectMeta } from "../domain/types";

export const PROJECTS_DB_NAME = "voice-lab-projects";
export const PROJECTS_STORE = "projects";
export const PROJECTS_DB_VERSION = 1;
export const MAX_PROJECT_NAME = 40;

export type StoredProject = SavedProjectMeta & {
  /** Mono PCM channels (usually one Float32Array) copied from the clip at save time. */
  pcm: Float32Array[];
};

export function projectsSupported(): boolean {
  return typeof indexedDB !== "undefined";
}

export function makeProjectId(): string {
  return `project-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function sanitizeProjectName(name: string, fallback = "프로젝트"): string {
  const cleaned = String(name ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_PROJECT_NAME);
  return cleaned || fallback;
}

export function buildProjectRecord(input: {
  name: string;
  pcm: Float32Array[];
  sampleRate: number;
  durationSec: number;
  originalSource: ClipSource;
  originalName?: string;
  presetId: PresetId | null;
  resultParams: EffectParams | null;
}): StoredProject {
  return {
    id: makeProjectId(),
    name: sanitizeProjectName(input.name),
    savedAt: Date.now(),
    durationSec: input.durationSec,
    sampleRate: input.sampleRate,
    channels: input.pcm.length,
    originalSource: input.originalSource,
    originalName: input.originalName,
    presetId: input.presetId,
    resultParams: input.resultParams ? { ...input.resultParams } : null,
    pcm: input.pcm.map((channel) => new Float32Array(channel)),
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!projectsSupported()) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(PROJECTS_DB_NAME, PROJECTS_DB_VERSION);
    } catch (error) {
      reject(error instanceof Error ? error : new Error("IndexedDB open failed"));
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
    request.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

export async function listProjects(): Promise<SavedProjectMeta[]> {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(PROJECTS_STORE, "readonly");
      const all = await reqToPromise(tx.objectStore(PROJECTS_STORE).getAll() as IDBRequest<StoredProject[]>);
      return all
        .map(({ pcm: _pcm, ...meta }) => meta)
        .sort((a, b) => b.savedAt - a.savedAt);
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function loadProject(id: string): Promise<StoredProject | null> {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(PROJECTS_STORE, "readonly");
      const record = await reqToPromise(tx.objectStore(PROJECTS_STORE).get(id) as IDBRequest<StoredProject | undefined>);
      return record ?? null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function saveProject(record: StoredProject): Promise<boolean> {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(PROJECTS_STORE, "readwrite");
      tx.objectStore(PROJECTS_STORE).put(record);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted"));
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export async function deleteProject(id: string): Promise<boolean> {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(PROJECTS_STORE, "readwrite");
      tx.objectStore(PROJECTS_STORE).delete(id);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed"));
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export async function clearProjects(): Promise<boolean> {
  try {
    const db = await openDb();
    try {
      const tx = db.transaction(PROJECTS_STORE, "readwrite");
      tx.objectStore(PROJECTS_STORE).clear();
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB clear failed"));
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}
