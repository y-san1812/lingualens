import { defineConfig } from 'vite';

export default defineConfig({
  optimizeDeps: {
    include: ['tesseract.js']
  },
  server: {
    port: 5173,
    open: true
  },
  build: {
    target: 'esnext'
  }
});
