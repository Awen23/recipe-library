import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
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
      const starred = recipes
        .filter((r) => [lasagne.id, oats.id].includes(r.id))
        .map((r) => ({ ...r, starred: true }))
      return HttpResponse.json(
        params.get('starred') === 'true' ? starred : recipes,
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
    // Still open to add more, with nothing starred left to add.
    expect(screen.getByText('Add recipes').closest('details')).toHaveAttribute(
      'open',
    )
    expect(screen.queryByRole('button', { name: /^Add all/ })).toBeNull()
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

  it('says it’s searching until the answer comes', async () => {
    answerStarredAndSearches()
    server.use(
      http.get('/api/recipes', async ({ request }) => {
        if (!new URL(request.url).searchParams.get('search')) return
        await delay(300)
        return HttpResponse.json([])
      }),
    )
    fakePlan([])
    renderApp('/plan')
    await screen.findByRole('button', { name: 'Add all 2 starred' })

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search recipes to add' }),
      'zzz',
    )

    expect(await screen.findByText('Searching…')).toBeInTheDocument()
    expect(
      await screen.findByText('No recipes match “zzz”.'),
    ).toBeInTheDocument()
  })

  it('puts a recipe taken off and back on where it belongs now', async () => {
    fakePlan(plan) // the enchiladas are cooked
    renderApp('/plan?add=true&find=enchiladas')
    const enchiladas = 'Tofu enchiladas'
    const toggle = async (name: RegExp) =>
      userEvent.click(await panel().findByRole('button', { name }))
    await screen.findByRole('searchbox', { name: 'Search recipes to add' })

    await toggle(new RegExp(`^On the plan: ${enchiladas}`))
    await toggle(new RegExp(`^Add to plan: ${enchiladas}`))

    const toCook = within(
      await screen.findByRole('region', { name: 'To cook' }),
    )
    expect(
      await toCook.findByRole('heading', { name: enchiladas }),
    ).toBeInTheDocument()
  })

  it('says when some of “Add all” couldn’t be saved', async () => {
    answerStarredAndSearches()
    fakePlan([])
    server.use(
      http.put(`/api/plan/recipes/${lasagne.id}`, () =>
        HttpResponse.json({ detail: 'Down' }, { status: 500 }),
      ),
    )
    renderApp('/plan')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Add all 2 starred' }),
    )

    expect(
      await screen.findByText('A change to the plan couldn’t be saved.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: /^Plan\W*1 to cook$/ }),
    ).toBeInTheDocument()
  })

  it('comes back as it was after opening one of its recipes', async () => {
    answerStarredAndSearches()
    fakePlan(plan)
    renderApp('/plan')
    await userEvent.click(await screen.findByText('Add recipes'))
    await userEvent.type(
      await screen.findByRole('searchbox', { name: 'Search recipes to add' }),
      'focaccia',
    )

    await userEvent.click(
      await panel().findByRole('link', { name: 'Overnight focaccia' }),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Close' }))

    expect(
      await screen.findByRole('searchbox', { name: 'Search recipes to add' }),
    ).toHaveValue('focaccia')
    expect(
      await panel().findByRole('button', { name: /Overnight focaccia$/ }),
    ).toBeInTheDocument()
  })

  it('stays closed once I close it, even with nothing planned', async () => {
    answerStarredAndSearches()
    fakePlan([])
    renderApp('/plan')
    await screen.findByRole('button', { name: 'Add all 2 starred' })

    await userEvent.click(screen.getByText('Add recipes'))

    await waitFor(() =>
      expect(
        screen.getByText('Add recipes').closest('details'),
      ).not.toHaveAttribute('open'),
    )
    expect(
      screen.queryByRole('searchbox', { name: 'Search recipes to add' }),
    ).toBeNull()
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
