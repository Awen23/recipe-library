import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory } from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'

import { App } from '../App'
import { createAppRouter } from '../router'

/** Render the whole app at `url`, with a fresh cache and no retries. */
export function renderApp(url = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createAppRouter(createMemoryHistory({ initialEntries: [url] }))
  render(<App queryClient={queryClient} router={router} />)
  return { router }
}

/** The card of the recipe called `name`, once it's shown. */
export async function card(name: string) {
  const heading = await screen.findByRole('heading', { name })
  return within(heading.closest('article')!)
}
