import { defineConfig } from 'vite';

export default defineConfig({
  // Relative Pfade, damit das Spiel unter https://<user>.github.io/<repo>/ läuft.
  base: './',
  build: {
    chunkSizeWarningLimit: 1000,
  },
});
