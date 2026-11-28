import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['Shared/test/**/*.test.ts', 'Server/test/**/*.test.ts', 'tools/**/test/**/*.test.ts'],
  },
});
