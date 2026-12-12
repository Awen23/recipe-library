import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'
import { recipes, server } from '../test/server'

/** Record the query of each list the API is asked for. */
function recordQueries() {
  const queries: string[] = []
  server.use(
    http.get('/api/recipes', ({ request }) => {
      queries.push(new URL(request.url).search)
      return HttpResponse.json(recipes)
    }),
  )
  return queries
}

async function openFilters() {
  await userEvent.click(await screen.findByText('Filters'))
}

describe('filters', () => {
  it('ask the API for each interest chosen, and keep them in the URL', async () => {
    const queries = recordQueries()
    const { router } = renderApp()
    await openFilters()

    const interest = screen.getByRole('group', { name: 'Interest' })
    await userEvent.click(within(interest).getByLabelText('Curious'))
    await userEvent.click(within(interest).getByLabelText('Want to cook'))

    // In the order the levels are listed, whatever order they were chosen in.
    expect(router.state.location.searchStr).toBe(
      '?interest=want_to_cook&interest=curious',
    )
    await waitFor(() =>
      expect(queries.at(-1)).toBe('?interest=want_to_cook&interest=curious'),
    )
  })

  it('ask for cooked or not, and with ingredients or not', async () => {
    const queries = recordQueries()
    renderApp()
    await openFilters()

    await userEvent.click(screen.getByRole('radio', { name: 'Not yet' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Written down' }))

    await waitFor(() =>
      expect(queries.at(-1)).toBe('?cooked=false&has_ingredients=true'),
    )
  })

  it('start open and chosen from the URL, and clear together', async () => {
    const { router } = renderApp(
      '/?search=oat&verdict=regularly&include_not_for_me=true',
    )

    expect(await screen.findByLabelText('Regularly')).toBeChecked()
    expect(
      screen.getByLabelText('Show recipes that are not for me'),
    ).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(router.state.location.searchStr).toBe('?search=oat')
  })

  it('ignore what they don’t know in the URL', async () => {
    const queries = recordQueries()
    renderApp('/?interest=5_stars&cooked=maybe&sort=rating&page=2')

    await screen.findByText('14 recipes')
    expect(queries).toEqual([''])
  })

  it('say when they leave nothing', async () => {
    server.use(http.get('/api/recipes', () => HttpResponse.json([])))
    renderApp('/?verdict=not_again')

    expect(
      await screen.findByText('No recipes with these filters.'),
    ).toBeInTheDocument()
  })
})

describe('sorting', () => {
  it('asks for the sort chosen, and either way round', async () => {
    const queries = recordQueries()
    renderApp()

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Sort by' }),
      'Interest',
    )
    expect(screen.getByRole('button', { name: /Keenest first/ })).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: /Keenest first/ }))

    await waitFor(() =>
      expect(queries.at(-1)).toBe('?sort=interest&descending=true'),
    )
    expect(
      screen.getByRole('button', { name: /Least keen first/ }),
    ).toBeVisible()
  })
})
