// Vite plugin: mounts the viewer's /api endpoints on the dev server and pushes file-change
// events to the browser over Vite's HMR websocket (event name: "prismatic:changed").
//
// Security model (the API reads exports, which may hold credentials, and writes review notes,
// which agents treat as requests):
// - every /api request needs the per-start token that is injected into index.html; other
//   origins can't read the page (CORS is off), so they can't get it (CSRF / cross-origin reads);
// - browser requests flagged cross-site by Sec-Fetch-Site are refused, and POST bodies must be
//   application/json (no CORS-simple form or text/plain posts);
// - Vite's /__open-in-editor only opens files inside the repo, and only for same-origin callers.

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { resolve, relative, sep } from 'node:path';
import { ApiError, applyNotesOp, isExport, listExports, NOTES_SUFFIX, readExport, readNotes, resolveEditorTarget, whoami } from './api.mjs';

export const CHANGE_EVENT = 'prismatic:changed';
export const TOKEN_HEADER = 'x-viewer-token';
const MAX_BODY = 1_000_000;

/** True when the browser says the request came from another site. Non-browser clients send no header. */
export function isCrossSite(req) {
  const site = req.headers['sec-fetch-site'];
  return site !== undefined && site !== 'same-origin' && site !== 'none';
}

export function tokenOk(req, token) {
  const got = Buffer.from(String(req.headers[TOKEN_HEADER] ?? ''));
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** @param {{ repoRoot: string, roots?: string[], token?: string }} options */
export function prismaticApi({ repoRoot, roots = ['examples', 'integrations'], token = randomBytes(32).toString('hex') }) {
  const cfg = { repoRoot: resolve(repoRoot), roots };

  const readBody = (req) =>
    new Promise((ok, fail) => {
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > MAX_BODY) {
          req.destroy(); // stop reading; don't buffer the rest
          fail(new ApiError(413, 'Body too large'));
        } else chunks.push(c);
      });
      req.on('end', () => {
        try {
          const data = Buffer.concat(chunks).toString('utf8');
          ok(data ? JSON.parse(data) : {});
        } catch {
          fail(new ApiError(400, 'Body must be JSON'));
        }
      });
      req.on('error', fail);
    });

  const send = (res, status, payload) => {
    if (res.headersSent || res.writableEnded) return;
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(JSON.stringify(payload));
  };

  /** Shared guard for /api: cross-site refusal, token, JSON bodies. Throws ApiError. */
  const guard = (req) => {
    if (isCrossSite(req)) throw new ApiError(403, 'Cross-site requests are not allowed');
    if (!tokenOk(req, token)) throw new ApiError(403, 'Missing or invalid viewer token (reload the page)');
    if (req.method === 'POST' && !/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) {
      throw new ApiError(415, 'Content-Type must be application/json');
    }
  };

  return {
    name: 'prismatic-viewer-api',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace('</head>', `    <meta name="viewer-token" content="${token}" />\n  </head>`);
    },
    configureServer(server) {
      // Registered before Vite's internal middlewares, so these run first.
      server.middlewares.use('/__open-in-editor', (req, res, next) => {
        try {
          if (isCrossSite(req)) throw new ApiError(403, 'Cross-site requests are not allowed');
          const url = new URL(req.url ?? '/', 'http://local');
          const target = resolveEditorTarget(cfg, url.searchParams.get('file'));
          req.url = `/?file=${encodeURIComponent(target)}`; // Vite gets the vetted absolute path
          next();
        } catch (e) {
          send(res, e instanceof ApiError ? e.status : 500, { error: e.message });
        }
      });

      server.middlewares.use('/api', async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://local');
        const path = url.searchParams.get('path');
        try {
          guard(req);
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
        const isNotes = abs.toLowerCase().endsWith(NOTES_SUFFIX);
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
