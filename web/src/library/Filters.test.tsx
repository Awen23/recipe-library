import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'
import { recordQueries, server } from '../test/server'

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

    // In the order the API lists them, whatever order they were chosen in.
    expect(router.state.location.searchStr).toBe(
      '?interest=want_to_cook&interest=curious',
    )
    await waitFor(() =>
      expect(queries.at(-1)).toBe(
        '?interest=want_to_cook&interest=curious&sort=added',
      ),
    )
  })

  it('ask for cooked or not, and with ingredients or not', async () => {
    const queries = recordQueries()
    renderApp()
    await openFilters()

    await userEvent.click(screen.getByRole('radio', { name: 'Not yet' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Listed' }))

    await waitFor(() =>
      expect(queries.at(-1)).toBe(
        '?cooked=false&has_ingredients=true&sort=added',
      ),
    )
  })

  it('ask for starred recipes, and say the filter is on', async () => {
    const queries = recordQueries()
    renderApp()
    await openFilters()

    await userEvent.click(screen.getByRole('radio', { name: 'Starred' }))

    await waitFor(() => expect(queries.at(-1)).toBe('?starred=true&sort=added'))
    expect(screen.getByText(/^Filters/)).toHaveTextContent('Filters: Starred')
  })

  it('hide verdicts once “not yet” cooked is chosen, and clear them', async () => {
    const { router } = renderApp('/?verdict=regularly')

    await userEvent.click(await screen.findByRole('radio', { name: 'Not yet' }))

    expect(
      screen.queryByRole('group', { name: 'Verdict' }),
    ).not.toBeInTheDocument()
    expect(router.state.location.searchStr).toBe('?cooked=false')
  })

  it('start open and chosen from the URL, and say which are on', async () => {
    renderApp('/?search=oat&verdict=regularly&has_ingredients=true')

    expect(await screen.findByLabelText('Regularly')).toBeVisible()
    expect(screen.getByLabelText('Regularly')).toBeChecked()
    expect(screen.getByText(/^Filters/)).toHaveTextContent(
      'Filters: Regularly · Ingredients listed',
    )
  })

  it('stay open when the last one is cleared, keeping the keyboard’s place', async () => {
    const { router } = renderApp('/?search=oat&interest=curious')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Clear filters' }),
    )

    expect(router.state.location.searchStr).toBe('?search=oat')
    expect(screen.getByLabelText('Curious')).toBeVisible()
    expect(screen.getByText('Filters')).toHaveFocus()
  })

  it('can each be undone with the back button', async () => {
    const { router } = renderApp('/?search=leek')
    await openFilters()

    await userEvent.click(screen.getByRole('radio', { name: 'Listed' }))
    expect(router.state.location.searchStr).toBe(
      '?search=leek&has_ingredients=true',
    )
    router.history.back()

    await waitFor(() =>
      expect(router.state.location.searchStr).toBe('?search=leek'),
    )
    const ingredients = screen.getByRole('group', { name: 'Ingredients' })
    expect(
      within(ingredients).getByRole('radio', { name: 'Any' }),
    ).toBeChecked()
  })

  it('ignore what they don’t know in the URL', async () => {
    const queries = recordQueries()
    renderApp('/?interest=5_stars&cooked=maybe&sort=rating&page=2')

    await screen.findByText('14 recipes')
    expect(queries).toEqual(['?sort=added'])
  })

  it('say when they leave nothing, and offer to clear them', async () => {
    server.use(http.get('/api/recipes', () => HttpResponse.json([])))
    const { router } = renderApp('/?verdict=not_again')

    expect(
      await screen.findByText('No recipes with these filters.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Rating filters only find recipes you’ve rated.'),
    ).toBeInTheDocument()

    const clear = screen.getAllByRole('button', { name: 'Clear filters' })
    await userEvent.click(clear.at(-1)!)
    expect(router.state.location.searchStr).toBe('')
  })

  it('show only starred recipes with one tap, and all of them with another', async () => {
    const queries = recordQueries()
    const { router } = renderApp()
    const starred = await screen.findByRole('button', { name: 'Starred' })

    await userEvent.click(starred)

    expect(router.state.location.searchStr).toBe('?starred=true')
    await waitFor(() => expect(queries.at(-1)).toBe('?starred=true&sort=added'))
    expect(starred).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(starred)
    expect(router.state.location.searchStr).toBe('')
  })

  it('show only what’s not rated yet, without the rating filters', async () => {
    const queries = recordQueries()
    const { router } = renderApp('/?interest=curious')
    const unrated = await screen.findByRole('button', { name: 'Not rated yet' })

    await userEvent.click(unrated)

    expect(router.state.location.searchStr).toBe('?rated=false')
    await waitFor(() => expect(queries.at(-1)).toBe('?rated=false&sort=added'))
    expect(await screen.findByText('14 unrated recipes')).toBeInTheDocument()
    expect(unrated).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.queryByRole('group', { name: 'Interest' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText(/^Filters/)).toHaveTextContent(/^Filters$/)

    await userEvent.click(unrated)
    expect(router.state.location.searchStr).toBe('')
  })

  it('say when everything is rated', async () => {
    server.use(http.get('/api/recipes', () => HttpResponse.json([])))
    renderApp('/?rated=false')

    expect(
      await screen.findByText('Every recipe is rated.'),
    ).toBeInTheDocument()
  })
})
