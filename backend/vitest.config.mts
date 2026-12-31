import { resolve } from 'path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // nest.js requires "swc" so we disable oxc
  oxc: false,
  test: {
    setupFiles: ['src/test-setup.ts'],
    include: ['**/*.{spec,e2e-spec}.[jt]s'],
    environment: 'node',
    // node:sqlite prints an ExperimentalWarning in Node.js 22, which the app stays on
    execArgv: ['--disable-warning=ExperimentalWarning'],
    // clear mock calls, restore vi.spyOn spies and undo vi.stubGlobal before each test
    clearMocks: true,
    restoreMocks: true,
    unstubGlobals: true,
    env: {
      CONFIG_PATH: '.env.test',
      // Override one key per service so real .envrc credentials cannot be used in tests
      APP_MAIL_HOST: 'test-placeholder',
      DROPBOX_CLIENT_ID: 'test-placeholder',
    },
  },
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, '.'),
    },
  },
  // the swc part is required for nest e2e tests
  // module type must be overridden: .swcrc sets commonjs for nest build,
  // but vitest requires ESM
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
