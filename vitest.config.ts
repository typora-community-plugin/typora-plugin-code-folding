import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'


const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      // `@typora-community-plugin/core` is a types-only package (no runtime
      // entry), so point vitest at a stub.
      '@typora-community-plugin/core': fromRoot('./test/mocks/typora-core.ts'),
      // `typora` is provided by the host app at runtime.
      'typora': fromRoot('./test/mocks/typora.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
})
