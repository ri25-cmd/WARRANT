import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Custom UI is served from a sub-path: assets must be relative.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'build', emptyOutDir: true, sourcemap: false, chunkSizeWarningLimit: 900 },
});
