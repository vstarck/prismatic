// Filesystem API for the flow viewer. Plain functions (no HTTP), so they are testable;
// ./plugin.mjs wires them into the Vite dev server.

import { readdirSync, readFileSync, statSync, writeFileSync, existsSync, renameSync, lstatSync, realpathSync } from 'node:fs';
import { join, relative, resolve, sep, basename, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { userInfo } from 'node:os';
import { randomBytes } from 'node:crypto';
import { parse, stringify } from 'yaml';

export const NOTES_SUFFIX = '.review.yaml';
const YAML_RE = /\.ya?ml$/i;

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Case-insensitive: on macOS/Windows `x.Review.yaml` and `x.review.yaml` are the same file.
export const isExport = (p) => YAML_RE.test(p) && !p.toLowerCase().endsWith(NOTES_SUFFIX);
export const notesPathFor = (exportPath) => exportPath.replace(YAML_RE, NOTES_SUFFIX);

const within = (p, root) => p === root || p.startsWith(root + sep);
const realRoots = (cfg) =>
  cfg.roots.flatMap((r) => {
    try {
      return [realpathSync(resolve(cfg.repoRoot, r))];
    } catch {
      return [];
    }
  });
const isLink = (p) => {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
};

/**
 * Resolve a repo-relative path to an existing export inside one of the allowed roots.
 * Symlinks are refused (a committed link could point anywhere on disk), and the real path of
 * the file and its folder must stay inside a root.
 * @param {{ repoRoot: string, roots: string[] }} cfg
 */
export function resolveExport(cfg, relPath) {
  if (typeof relPath !== 'string' || !relPath || relPath.includes('\0')) throw new ApiError(400, 'Missing path');
  const abs = resolve(cfg.repoRoot, relPath);
  if (!cfg.roots.some((r) => within(abs, resolve(cfg.repoRoot, r)))) {
    throw new ApiError(403, `Path outside allowed roots (${cfg.roots.join(', ')}): ${relPath}`);
  }
  if (!isExport(abs)) throw new ApiError(400, `Not an integration export (.yaml/.yml, not ${NOTES_SUFFIX}): ${relPath}`);
  if (!existsSync(abs)) throw new ApiError(404, `Not found: ${relPath}`);
  const roots = realRoots(cfg);
  if (isLink(abs) || !roots.some((r) => within(realpathSync(abs), r)) || !roots.some((r) => within(realpathSync(dirname(abs)), r))) {
    throw new ApiError(403, `Symlinks are not followed: ${relPath}`);
  }
  return abs;
}

/** The notes sidecar of an export; refuses a symlinked sidecar (reads would follow it). */
function notesFor(exportAbs) {
  const abs = notesPathFor(exportAbs);
  if (isLink(abs)) throw new ApiError(403, `Symlinks are not followed: ${basename(abs)}`);
  return abs;
}

/**
 * `Open in editor` target: a repo file (any type), as `path[:line[:col]]`. Returns the absolute
 * path with the same suffix, or throws. Used to gate Vite's /__open-in-editor endpoint.
 */
export function resolveEditorTarget(cfg, spec) {
  const m = /^(.*?)((?::\d+){0,2})$/.exec(String(spec ?? ''));
  const file = m?.[1];
  if (!file || file.includes('\0')) throw new ApiError(400, 'Missing file');
  const abs = resolve(cfg.repoRoot, file);
  if (!existsSync(abs)) throw new ApiError(404, 'Not found');
  if (!within(realpathSync(abs), realpathSync(cfg.repoRoot))) throw new ApiError(403, 'Only files inside the repo can be opened');
  return `${abs}${m[2]}`;
}

const toRel = (cfg, abs) => relative(cfg.repoRoot, abs).split(sep).join('/');

/** All exports under the configured roots, sorted by path. */
export function listExports(cfg) {
  const out = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const abs = join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (e.isFile() && isExport(e.name)) {
        const st = statSync(abs);
        const notesAbs = notesPathFor(abs);
        let openNotes = 0;
        if (existsSync(notesAbs) && !isLink(notesAbs)) {
          try {
            openNotes = readNotesFile(notesAbs).notes.filter((n) => n.status !== 'resolved').length;
          } catch {
            openNotes = -1; // unreadable notes file; surfaced when opened
          }
        }
        out.push({ path: toRel(cfg, abs), size: st.size, mtimeMs: st.mtimeMs, openNotes });
      }
    }
  };
  for (const r of cfg.roots) walk(resolve(cfg.repoRoot, r));
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function readExport(cfg, relPath) {
  const abs = resolveExport(cfg, relPath);
  // No absolute path in responses: the client only needs the repo-relative one.
  return { path: toRel(cfg, abs), text: readFileSync(abs, 'utf8'), mtimeMs: statSync(abs).mtimeMs };
}

// ---------------------------------------------------------------- review notes

const HEADER = (name) =>
  `# Review notes for ${name}. Written by tools/viewer; safe to edit by hand (keep the structure).\n` +
  `# Anchor: flow = flow name; step = step id (derived from the step name), omit for flow-level notes.\n`;

function readNotesFile(abs) {
  const doc = parse(readFileSync(abs, 'utf8')) ?? {};
  const notes = Array.isArray(doc.notes) ? doc.notes : [];
  return { version: doc.version ?? 1, notes };
}

export function readNotes(cfg, exportRel) {
  const abs = notesFor(resolveExport(cfg, exportRel));
  if (!existsSync(abs)) return { path: toRel(cfg, abs), exists: false, notes: [] };
  try {
    return { path: toRel(cfg, abs), exists: true, ...readNotesFile(abs) };
  } catch (e) {
    throw new ApiError(422, `Cannot parse ${toRel(cfg, abs)}: ${e.message}`);
  }
}

const STATUSES = new Set(['open', 'resolved']);

function cleanNote(n) {
  if (!n || typeof n !== 'object') throw new ApiError(400, 'note must be an object');
  if (typeof n.flow !== 'string' || !n.flow) throw new ApiError(400, 'note.flow (flow name) is required');
  if (n.step != null && typeof n.step !== 'string') throw new ApiError(400, 'note.step must be a string');
  if (typeof n.text !== 'string' || !n.text.trim()) throw new ApiError(400, 'note.text is required');
  const status = n.status ?? 'open';
  if (!STATUSES.has(status)) throw new ApiError(400, `note.status must be one of ${[...STATUSES].join(', ')}`);
  // Fixed key order keeps diffs stable.
  const out = { id: n.id, flow: n.flow };
  if (n.step) out.step = n.step;
  out.status = status;
  out.author = String(n.author ?? 'unknown');
  out.created = n.created;
  if (n.updated) out.updated = n.updated;
  out.text = n.text.replace(/\r\n/g, '\n').trimEnd();
  return out;
}

/**
 * Apply one operation to the notes file (read-modify-write, so concurrent edits by
 * agents or humans to other notes are preserved).
 *   { op: 'add', note: { flow, step?, text, author? } }
 *   { op: 'update', id, patch: { text?, status? } }
 *   { op: 'delete', id }
 */
export function applyNotesOp(cfg, exportRel, body, now = new Date()) {
  const exportAbs = resolveExport(cfg, exportRel); // 404 for missing exports: no orphan sidecars
  const abs = notesFor(exportAbs);
  const current = existsSync(abs) ? readNotesFile(abs) : { version: 1, notes: [] };
  const notes = current.notes.slice();
  const ts = now.toISOString();
  const idx = (id) => {
    const i = notes.findIndex((n) => n.id === id);
    if (i === -1) throw new ApiError(404, `No note with id ${id}`);
    return i;
  };

  switch (body?.op) {
    case 'add': {
      const id = `${ts.slice(0, 10).replace(/-/g, '')}-${randomBytes(3).toString('hex')}`;
      notes.push(cleanNote({ ...body.note, id, created: ts, status: 'open' }));
      break;
    }
    case 'update': {
      const i = idx(body.id);
      const patch = body.patch ?? {};
      const next = { ...notes[i], updated: ts };
      if (patch.text !== undefined) next.text = patch.text;
      if (patch.status !== undefined) next.status = patch.status;
      notes[i] = cleanNote(next);
      break;
    }
    case 'delete':
      notes.splice(idx(body.id), 1);
      break;
    default:
      throw new ApiError(400, 'op must be add | update | delete');
  }

  const text = HEADER(basename(exportAbs)) + stringify({ version: 1, notes }, { lineWidth: 0, blockQuote: 'literal' });
  const tmp = `${abs}.tmp-${process.pid}`;
  writeFileSync(tmp, text);
  renameSync(tmp, abs); // atomic replace: watchers never see a half-written file
  return { path: toRel(cfg, abs), exists: true, version: 1, notes };
}

// ---------------------------------------------------------------- misc

export function whoami(cfg) {
  try {
    const name = execFileSync('git', ['config', 'user.name'], { cwd: cfg.repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (name) return { name, source: 'git' };
  } catch {
    /* not a git repo or no git */
  }
  return { name: userInfo().username, source: 'os' };
}
