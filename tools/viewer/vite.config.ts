import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { prismaticApi } from './server/plugin.mjs';

const viewerRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const at = (p: string) => fileURLToPath(new URL(p, new URL('../../', import.meta.url)));

export default defineConfig({
  root: viewerRoot,
  plugins: [react(), prismaticApi({ repoRoot, roots: ['examples', 'integrations'] })],
  server: {
    port: 5173,
    // Loopback only, and no CORS: Vite's default lets any localhost origin (another dev server,
    // a page on *.localhost) read responses. The API adds a token on top (server/plugin.mjs).
    host: 'localhost',
    cors: false,
    // Raw file serving (/@fs/...) limited to what the app needs: the shared core and deps.
    // Exports are served only through the /api endpoints, never as raw files.
    fs: { strict: true, allow: [at('tools/'), at('node_modules/')] },
  },
  build: {
    outDir: fileURLToPath(new URL('../../.tmp/viewer-dist', import.meta.url)),
    emptyOutDir: true,
  },
});
