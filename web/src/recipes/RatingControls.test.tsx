import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { RecipeSummaryResponse } from '../api/generated'
import { renderApp } from '../test/render'
import { recipes, server } from '../test/server'

const lasagne = recipes.find((r) => r.name === 'Hearty vegan lasagne')!

/** A fake API that keeps the ratings it's sent and lists them, hiding "not for
 * me" like the real one. Each save waits `saveMs`, and fails if `fail` is set. */
function fakeRatings({ saveMs = 0, fail = false } = {}) {
  let stored: RecipeSummaryResponse[] = recipes
  const sent: unknown[] = []
  server.use(
    http.get('/api/recipes', () =>
      HttpResponse.json(stored.filter((r) => r.interest !== 'not_for_me')),
    ),
    http.put('/api/recipes/:id/:rating', async ({ params, request }) => {
      const id = Number(params.id)
      const body = (await request.json()) as Record<string, string | null>
      sent.push({ id, ...body })
      await delay(saveMs)
      if (fail) {
        return HttpResponse.json(
          { detail: `No recipe has the ID ${id}.` },
          { status: 404 },
        )
      }
      stored = stored.map((r) => (r.id === id ? { ...r, ...body } : r))
      return HttpResponse.json({
        interest: null,
        verdict: null,
        ...body,
        updated_at: '',
      })
    }),
  )
  return sent
}

async function lasagneCard() {
  const name = await screen.findByRole('heading', {
    name: 'Hearty vegan lasagne',
  })
  return within(name.closest('article')!)
}

function expectPressed(button: HTMLElement, pressed: boolean) {
  expect(button).toHaveAttribute('aria-pressed', String(pressed))
}

describe('rating a recipe', () => {
  it('shows the interest at once, and saves it', async () => {
    const sent = fakeRatings({ saveMs: 200 })
    renderApp()
    const card = await lasagneCard()

    await userEvent.click(card.getByRole('button', { name: 'Curious' }))

    await waitFor(() =>
      expectPressed(card.getByRole('button', { name: 'Curious' }), true),
    )
    await waitFor(() =>
      expect(sent).toEqual([{ id: lasagne.id, interest: 'curious' }]),
    )
  })

  it('clears the interest when it’s tapped again', async () => {
    const sent = fakeRatings()
    renderApp()
    const card = await lasagneCard()
    const want = card.getByRole('button', { name: 'Want to cook' })

    await userEvent.click(want)
    await waitFor(() => expectPressed(want, true))
    await userEvent.click(want)

    await waitFor(() =>
      expect(sent.at(-1)).toEqual({ id: lasagne.id, interest: null }),
    )
    expectPressed(want, false)
  })

  it('keeps a card rated “not for me” in place, faded, until the list changes', async () => {
    fakeRatings()
    const { router } = renderApp()
    const card = await lasagneCard()

    await userEvent.click(card.getByRole('button', { name: 'Not for me' }))

    expect(
      await card.findByText('Hidden from the library from now on.'),
    ).toBeInTheDocument()
    router.history.push('/?search=lasagne')
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Hearty vegan lasagne' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('sets a verdict after cooking', async () => {
    const sent = fakeRatings()
    renderApp()
    const card = await lasagneCard()
    const verdict = card.getByRole('combobox', {
      name: 'Verdict on Hearty vegan lasagne',
    })

    await userEvent.selectOptions(verdict, 'Cooked: Regularly')

    expect(verdict).toHaveValue('regularly')
    await waitFor(() =>
      expect(sent).toEqual([{ id: lasagne.id, verdict: 'regularly' }]),
    )
  })

  it('goes back and says so when the API refuses it', async () => {
    fakeRatings({ saveMs: 100, fail: true })
    renderApp()
    const card = await lasagneCard()
    const curious = card.getByRole('button', { name: 'Curious' })

    await userEvent.click(curious)
    await waitFor(() => expectPressed(curious, true))

    expect(
      await card.findByText('That rating couldn’t be saved.'),
    ).toBeInTheDocument()
    await waitFor(() => expectPressed(curious, false))
  })
})
