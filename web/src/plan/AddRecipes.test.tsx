import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { fakePlan } from '../test/plan'
import { renderApp } from '../test/render'
import { plan, recipeNamed, recipes, server } from '../test/server'

const lasagne = recipeNamed('Hearty vegan lasagne')
const oats = recipeNamed('Overnight oats')

/** Lasagne and oats are starred; a search finds names that include it. */
function answerStarredAndSearches() {
  server.use(
    http.get('/api/recipes', ({ request }) => {
      const params = new URL(request.url).searchParams
      const search = params.get('search')?.toLowerCase()
      if (search) {
        return HttpResponse.json(
          recipes.filter((r) => r.name.toLowerCase().includes(search)),
        )
      }
      const starred = [lasagne.id, oats.id]
      return HttpResponse.json(
        params.get('starred') === 'true'
          ? recipes.filter((r) => starred.includes(r.id))
          : recipes,
      )
    }),
  )
}

const panel = () => within(screen.getByText('Add recipes').closest('details')!)

describe('adding recipes from the plan', () => {
  it('opens with my starred recipes when nothing’s planned, to add them all', async () => {
    answerStarredAndSearches()
    const sent = fakePlan([])
    renderApp('/plan')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Add all 2 starred' }),
    )

    expect(
      await screen.findByRole('link', { name: /^Plan\W*2 to cook$/ }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect([...sent].sort()).toEqual(
        [`add ${lasagne.id}`, `add ${oats.id}`].sort(),
      ),
    )
  })

  it('finds any recipe by searching, to add it', async () => {
    answerStarredAndSearches()
    const sent = fakePlan([])
    renderApp('/plan')

    await userEvent.type(
      await screen.findByRole('searchbox', { name: 'Search recipes to add' }),
      'focaccia',
    )
    await userEvent.click(
      await panel().findByRole('button', {
        name: 'Add to plan: Overnight focaccia',
      }),
    )

    await waitFor(() =>
      expect(sent).toEqual([`add ${recipeNamed('Overnight focaccia').id}`]),
    )
  })

  it('is folded away once something’s planned', async () => {
    fakePlan(plan)
    renderApp('/plan')
    await screen.findByRole('region', { name: 'To cook' })

    expect(
      screen.getByText('Add recipes').closest('details'),
    ).not.toHaveAttribute('open')
    expect(
      screen.queryByRole('searchbox', { name: 'Search recipes to add' }),
    ).toBeNull()
  })
})
