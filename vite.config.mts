import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Only in the built page: the dev server needs inline scripts for live reload.
const contentSecurityPolicy = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'" },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  root: 'src/ui',
  // Relative paths, so the built page loads from disk.
  base: './',
  plugins: [react(), contentSecurityPolicy],
  build: {
    outDir: '../../dist/ui',
    emptyOutDir: true,
  },
});
