import type { ExportFile, NotesFile, NotesOp } from './types';

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body as T;
}

const q = (path: string) => `?path=${encodeURIComponent(path)}`;

export const api = {
  files: () => call<{ roots: string[]; files: ExportFile[] }>('/api/files'),
  file: (path: string) => call<{ path: string; abs: string; text: string; mtimeMs: number }>(`/api/file${q(path)}`),
  notes: (path: string) => call<NotesFile>(`/api/notes${q(path)}`),
  notesOp: (path: string, op: NotesOp) =>
    call<NotesFile>(`/api/notes${q(path)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op) }),
  whoami: () => call<{ name: string; source: string }>('/api/whoami'),
  /** Vite's built-in endpoint: opens the file in the editor running locally ($LAUNCH_EDITOR / detected). */
  openInEditor: (abs: string, line = 1) => fetch(`/__open-in-editor?file=${encodeURIComponent(`${abs}:${line}:1`)}`),
};
