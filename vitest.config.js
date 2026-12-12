// Unit tests: src/ and tools/ (*.test.js beside the code) and tests/*.test.mjs (the server). The
// browser tests in tests/browsers/ are Playwright's, not Vitest's.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.js', 'tools/**/*.test.js', 'tests/**/*.test.mjs'],
    exclude: ['node_modules/**', 'dist/**', 'tests/browsers/**'],
  },
});
