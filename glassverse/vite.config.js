import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    rollupOptions: { output: { manualChunks: { three: ['three'], motion: ['gsap'] } } },
    chunkSizeWarningLimit: 650,
  },
});
