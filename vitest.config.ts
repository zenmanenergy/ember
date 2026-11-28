import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Several tests run whole matches or big maps. 5 s (vitest's default) is
    // too tight on a small server, where deploy.sh runs the tests.
    testTimeout: 60_000,
    include: ['Shared/test/**/*.test.ts', 'Server/test/**/*.test.ts', 'tools/**/test/**/*.test.ts'],
  },
});
