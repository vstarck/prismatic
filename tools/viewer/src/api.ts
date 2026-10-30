import type { ExportFile, NotesFile, NotesOp } from './types';

// Per-server-start token, injected into index.html by the dev server (server/plugin.mjs).
// Other origins can't read the page, so they can't call the API (CSRF / cross-origin protection).
const token = document.querySelector<HTMLMetaElement>('meta[name="viewer-token"]')?.content ?? '';
const headers = (extra: Record<string, string> = {}) => ({ 'X-Viewer-Token': token, ...extra });

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: headers(init.headers as Record<string, string>) });
  const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body as T;
}

const q = (path: string) => `?path=${encodeURIComponent(path)}`;

export const api = {
  files: () => call<{ roots: string[]; files: ExportFile[] }>('/api/files'),
  file: (path: string) => call<{ path: string; text: string; mtimeMs: number }>(`/api/file${q(path)}`),
  notes: (path: string) => call<NotesFile>(`/api/notes${q(path)}`),
  notesOp: (path: string, op: NotesOp) =>
    call<NotesFile>(`/api/notes${q(path)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op) }),
  whoami: () => call<{ name: string; source: string }>('/api/whoami'),
  /** Vite's built-in endpoint, gated by our middleware: repo-relative path, opened in $LAUNCH_EDITOR. */
  openInEditor: (repoPath: string, line = 1) =>
    fetch(`/__open-in-editor?file=${encodeURIComponent(`${repoPath}:${line}:1`)}`, { headers: headers() }),
};
