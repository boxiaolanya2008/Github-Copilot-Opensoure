import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'frontend/src'),
      '@shared': resolve(__dirname, 'shared/src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'backend/test/**/*.test.ts', 'shared/**/*.test.ts'],
    exclude: ['node_modules', 'dist', 'github-app-no-soure'],
  },
});
