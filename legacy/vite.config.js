import { defineConfig } from 'vite';

export default defineConfig({
  // relative base so `dist/` also works from a sub-folder (GitHub Pages, shared hosting)
  base: './',
  server: { port: 5174 },
  preview: { port: 4174 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200, // three.js alone is ~700 kB
    rollupOptions: {
      output: { manualChunks: { three: ['three'] } },
    },
  },
});
