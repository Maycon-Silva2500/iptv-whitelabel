import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@iptv/core': path.resolve(__dirname, './packages/core/src/index.ts'),
      '@iptv/player-engine': path.resolve(__dirname, './packages/player-engine/src/index.ts'),
      '@iptv/ui': path.resolve(__dirname, './packages/ui/src/index.ts'),
      '@iptv/config': path.resolve(__dirname, './config'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
