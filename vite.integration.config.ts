import { defineConfig } from 'vite';

// Integration/QA server without HMR so in-progress team edits do not reload the page.
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5174, strictPort: true, hmr: false },
});
