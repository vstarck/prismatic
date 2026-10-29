import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { prismaticApi } from './server/plugin.mjs';

const viewerRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: viewerRoot,
  plugins: [react(), prismaticApi({ repoRoot, roots: ['examples', 'integrations'] })],
  server: {
    port: 5173,
    // The shared core (tools/core) and node_modules live outside the viewer root.
    fs: { allow: [repoRoot] },
  },
  build: {
    outDir: fileURLToPath(new URL('../../.tmp/viewer-dist', import.meta.url)),
    emptyOutDir: true,
  },
});
