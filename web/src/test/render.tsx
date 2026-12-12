import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'

import { App } from '../App'
import { createAppRouter } from '../router'

function testQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

/** Render the whole app at `url`, with a fresh cache and no retries. */
export function renderApp(url = '/') {
  const queryClient = testQueryClient()
  const router = createAppRouter(createMemoryHistory({ initialEntries: [url] }))
  render(<App queryClient={queryClient} router={router} />)
  return { router }
}

/** Render one component that talks to the API, with a fresh cache. */
export function renderWithQueries(ui: ReactNode) {
  render(
    <QueryClientProvider client={testQueryClient()}>{ui}</QueryClientProvider>,
  )
}
