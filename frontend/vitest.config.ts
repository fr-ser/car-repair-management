import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
      '@shared': path.resolve(import.meta.dirname, '../backend/src/common'),
      'decimal.js': path.resolve(
        import.meta.dirname,
        'node_modules/decimal.js/decimal.mjs',
      ),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.test.tsx'],
    setupFiles: './test/vitest.setup.ts',
  },
});
