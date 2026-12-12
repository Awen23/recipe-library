import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'
import { recipes, server } from '../test/server'

describe('the library', () => {
  it('shows every recipe as a card', async () => {
    renderApp()

    expect(await screen.findByText('14 recipes')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(14)
  })

  it('links each recipe to where it starts in its video', async () => {
    renderApp()

    const link = await screen.findByRole('link', {
      name: /Hearty vegan lasagne on YouTube/,
    })
    expect(link).toHaveTextContent('Watch from 14:17')
    expect(link).toHaveAttribute('href', 'https://youtu.be/whr7iOKRXTA?t=857')
  })

  it('searches once typing pauses, and keeps the search in the URL', async () => {
    const searches: (string | null)[] = []
    server.use(
      http.get('/api/recipes', ({ request }) => {
        const search = new URL(request.url).searchParams.get('search')
        searches.push(search)
        return HttpResponse.json(
          search === 'leek'
            ? recipes.filter((r) => r.name === 'Tofu enchiladas')
            : recipes,
        )
      }),
    )
    const { router } = renderApp()
    await screen.findByText('14 recipes')

    await userEvent.type(screen.getByRole('searchbox'), 'leek')

    expect(await screen.findByText('1 recipe match “leek”')).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ q: 'leek' })
    expect(searches).toEqual([null, 'leek'])
  })

  it('keeps a space being typed when the search arrives', async () => {
    renderApp()
    const box = await screen.findByRole('searchbox')

    await userEvent.type(box, 'tofu ')
    await screen.findByText(/match “tofu”/)
    await userEvent.type(box, 'burger')

    expect(box).toHaveValue('tofu burger')
  })

  it('follows the URL back to an earlier search', async () => {
    const { router } = renderApp('/?q=leek')
    const box = await screen.findByRole('searchbox')

    await router.navigate({ to: '/', search: {} })

    await waitFor(() => expect(box).toHaveValue(''))
  })

  it('starts with the search in the URL', async () => {
    renderApp('/?q=leek')

    expect(await screen.findByRole('searchbox')).toHaveValue('leek')
  })

  it('says when nothing matches', async () => {
    server.use(http.get('/api/recipes', () => HttpResponse.json([])))
    renderApp('/?q=tahini')

    expect(
      await screen.findByText('No recipes match “tahini”.'),
    ).toBeInTheDocument()
  })

  it('says when the API can’t be reached', async () => {
    server.use(http.get('/api/recipes', () => HttpResponse.error()))
    renderApp()

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
  })
})
