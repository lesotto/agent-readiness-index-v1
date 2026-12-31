import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The host serves the page from an opaque origin (sandboxed iframe, origin "null").
// Module scripts and crossorigin tags always use CORS there, so the build ships one classic,
// deferred script and plain tags with no crossorigin attribute.
const opaqueOriginSafe = () => ({
  name: 'opaque-origin-safe',
  enforce: 'post',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html
      .replace(/\s+crossorigin(=(""|"anonymous"))?(?=[\s>])/g, '')
      .replace(/<script type="module"(\s+src=)/g, '<script defer$1'),
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), opaqueOriginSafe()],
  build: {
    outDir: 'dist', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, modulePreload: false,
    rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } },
  },
});
