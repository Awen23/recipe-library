import { defineConfig } from 'orval'

// Types and fetch functions for the API, made from its OpenAPI schema.
export default defineConfig({
  recipes: {
    input: './openapi.json',
    output: {
      target: './src/api/generated.ts',
      client: 'fetch',
      baseUrl: '/api',
      override: {
        mutator: { path: './src/api/fetch.ts', name: 'apiFetch' },
        fetch: { includeHttpResponseReturnType: false },
      },
    },
  },
})
