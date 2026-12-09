import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'web', include: ['tests/**/*.test.ts'], environment: 'node' } },
      // Neon "test" branch: migrated once, files run serially because every test TRUNCATEs
      { test: { name: 'api', include: ['apps/api/test/**/*.test.ts'], environment: 'node', globalSetup: ['apps/api/test/globalSetup.ts'], fileParallelism: false, testTimeout: 20_000, hookTimeout: 60_000 } },
    ],
  },
});
