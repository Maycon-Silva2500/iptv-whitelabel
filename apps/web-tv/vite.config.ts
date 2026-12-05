import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@iptv/core': path.resolve(__dirname, '../../packages/core/src/index.ts'),
      '@iptv/player-engine': path.resolve(__dirname, '../../packages/player-engine/src/index.ts'),
      '@iptv/ui': path.resolve(__dirname, '../../packages/ui/src/index.ts'),
      '@iptv/config': path.resolve(__dirname, '../../config'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          hls: ['hls.js'],
        },
      },
    },
  },
});
