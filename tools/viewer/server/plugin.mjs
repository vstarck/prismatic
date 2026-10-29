// Vite plugin: mounts the viewer's /api endpoints on the dev server and pushes file-change
// events to the browser over Vite's HMR websocket (event name: "prismatic:changed").

import { resolve, relative, sep } from 'node:path';
import { ApiError, applyNotesOp, isExport, listExports, NOTES_SUFFIX, readExport, readNotes, whoami } from './api.mjs';

export const CHANGE_EVENT = 'prismatic:changed';

/** @param {{ repoRoot: string, roots?: string[] }} options */
export function prismaticApi({ repoRoot, roots = ['examples', 'integrations'] }) {
  const cfg = { repoRoot: resolve(repoRoot), roots };

  const readBody = (req) =>
    new Promise((ok, fail) => {
      let data = '';
      req.on('data', (c) => {
        data += c;
        if (data.length > 1_000_000) fail(new ApiError(413, 'Body too large'));
      });
      req.on('end', () => {
        try {
          ok(data ? JSON.parse(data) : {});
        } catch {
          fail(new ApiError(400, 'Body must be JSON'));
        }
      });
    });

  const send = (res, status, payload) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  };

  return {
    name: 'prismatic-viewer-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://local');
        const path = url.searchParams.get('path');
        try {
          if (req.method === 'GET' && url.pathname === '/files') return send(res, 200, { roots: cfg.roots, files: listExports(cfg) });
          if (req.method === 'GET' && url.pathname === '/file') return send(res, 200, readExport(cfg, path));
          if (req.method === 'GET' && url.pathname === '/notes') return send(res, 200, readNotes(cfg, path));
          if (req.method === 'POST' && url.pathname === '/notes') return send(res, 200, applyNotesOp(cfg, path, await readBody(req)));
          if (req.method === 'GET' && url.pathname === '/whoami') return send(res, 200, whoami(cfg));
          return send(res, 404, { error: `No route ${req.method} /api${url.pathname}` });
        } catch (e) {
          const status = e instanceof ApiError ? e.status : 500;
          if (status === 500) server.config.logger.error(`[viewer api] ${e.stack ?? e}`);
          return send(res, status, { error: e.message });
        }
      });

      // Watch export roots (they live outside Vite's root, so add them explicitly).
      const rootAbs = cfg.roots.map((r) => resolve(cfg.repoRoot, r));
      server.watcher.add(rootAbs);
      const onFs = (kind) => (abs) => {
        if (!rootAbs.some((r) => abs === r || abs.startsWith(r + sep))) return;
        const isNotes = abs.endsWith(NOTES_SUFFIX);
        if (!isNotes && !isExport(abs)) return;
        const rel = relative(cfg.repoRoot, abs).split(sep).join('/');
        server.ws.send({ type: 'custom', event: CHANGE_EVENT, data: { path: rel, kind, isNotes } });
      };
      server.watcher.on('change', onFs('change'));
      server.watcher.on('add', onFs('add'));
      server.watcher.on('unlink', onFs('unlink'));
    },
  };
}
