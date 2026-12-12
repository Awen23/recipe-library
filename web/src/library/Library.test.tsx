import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'
import { recipes, server } from '../test/server'

const enchiladas = recipes.filter((recipe) => recipe.name === 'Tofu enchiladas')

/** Answer "leek" with the enchiladas, which have a leek line, and anything else
 * with every recipe. Records each search the API is sent. */
function answerLeek(searches: (string | null)[] = []) {
  server.use(
    http.get('/api/recipes', ({ request }) => {
      const search = new URL(request.url).searchParams.get('search')
      searches.push(search)
      return HttpResponse.json(search === 'leek' ? enchiladas : recipes)
    }),
  )
  return searches
}

describe('the library', () => {
  it('shows every recipe as a card', async () => {
    renderApp()

    expect(await screen.findByText('14 recipes')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(14)
  })

  it('searches once typing pauses, and keeps the search in the URL', async () => {
    const searches = answerLeek()
    const { router } = renderApp()
    await screen.findByText('14 recipes')

    await userEvent.type(screen.getByRole('searchbox'), 'leek')

    expect(
      await screen.findByText('1 recipe matches “leek”'),
    ).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ search: 'leek' })
    expect(searches).toEqual([null, 'leek'])
  })

  it('says it’s searching while the last results are still shown', async () => {
    server.use(
      http.get('/api/recipes', async ({ request }) => {
        if (new URL(request.url).searchParams.has('search'))
          await delay('infinite')
        return HttpResponse.json(recipes)
      }),
    )
    renderApp()
    await screen.findByText('14 recipes')

    await userEvent.type(screen.getByRole('searchbox'), 'leek')

    expect(await screen.findByText('Searching…')).toBeInTheDocument()
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true')
  })

  it('clearing the search takes it out of the URL', async () => {
    answerLeek()
    const { router } = renderApp('/?search=leek')
    await screen.findByText('1 recipe matches “leek”')

    await userEvent.clear(screen.getByRole('searchbox'))

    expect(await screen.findByText('14 recipes')).toBeInTheDocument()
    expect(router.state.location.search).toEqual({})
  })

  it('keeps a space being typed when the search arrives', async () => {
    renderApp()
    const box = await screen.findByRole('searchbox')

    await userEvent.type(box, 'tofu ')
    await screen.findByText(/match “tofu”/)
    await userEvent.type(box, 'burger')

    expect(box).toHaveValue('tofu burger')
  })

  it('follows the URL when it changes from elsewhere', async () => {
    answerLeek()
    const { router } = renderApp('/?search=leek')
    const box = await screen.findByRole('searchbox')
    expect(box).toHaveValue('leek')

    await router.navigate({ to: '/', search: {} })

    await waitFor(() => expect(box).toHaveValue(''))
  })

  it('reads a number in the URL as a search', async () => {
    renderApp('/?search=123')

    expect(await screen.findByRole('searchbox')).toHaveValue('123')
  })

  it('says when nothing matches', async () => {
    server.use(http.get('/api/recipes', () => HttpResponse.json([])))
    renderApp('/?search=tahini')

    expect(
      await screen.findByText('No recipes match “tahini”.'),
    ).toBeInTheDocument()
  })

  it('says when the API can’t be reached', async () => {
    server.use(http.get('/api/recipes', () => HttpResponse.error()))
    renderApp()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The recipes couldn’t be loaded. Is the API running?',
    )
  })
})
