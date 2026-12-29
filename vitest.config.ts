import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'backend/test/**/*.test.ts', 'shared/**/*.test.ts'],
    exclude: ['node_modules', 'dist', 'github-app-no-soure'],
  },
});
