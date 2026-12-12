import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'
import { recipes, server } from '../test/server'

describe('sorting', () => {
  it('asks for the sort chosen, and either way round', async () => {
    const queries: string[] = []
    server.use(
      http.get('/api/recipes', ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(recipes)
      }),
    )
    const { router } = renderApp()

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Sort by' }),
      'Interest',
    )
    await userEvent.click(screen.getByRole('button', { name: /Keenest first/ }))

    expect(router.state.location.searchStr).toBe(
      '?sort=interest&descending=true',
    )
    await waitFor(() =>
      expect(queries.at(-1)).toBe('?sort=interest&descending=true'),
    )
    expect(
      screen.getByRole('button', { name: /Least keen first/ }),
    ).toHaveAttribute('aria-pressed', 'true')
  })
})
