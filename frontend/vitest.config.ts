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
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: './test/vitest.setup.ts',
    // clear mock calls, restore vi.spyOn spies and undo vi.stubGlobal before each test
    clearMocks: true,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
