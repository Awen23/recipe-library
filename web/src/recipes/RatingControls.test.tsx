import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { RecipeSummaryResponse } from '../api/generated'
import { renderApp } from '../test/render'
import { recipes, server } from '../test/server'

const lasagne = recipes.find((r) => r.name === 'Hearty vegan lasagne')!

/** A fake API that keeps the ratings it's sent, and answers lists with them. */
function rememberRatings(answer: () => Promise<void> = async () => {}) {
  let stored: RecipeSummaryResponse[] = recipes
  const sent: unknown[] = []
  server.use(
    http.get('/api/recipes', () => HttpResponse.json(stored)),
    http.put('/api/recipes/:id/:rating', async ({ params, request }) => {
      const body = (await request.json()) as Record<string, string | null>
      sent.push({ id: Number(params.id), ...body })
      await answer()
      stored = stored.map((r) =>
        r.id === Number(params.id) ? { ...r, ...body } : r,
      )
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

describe('rating a recipe', () => {
  it('shows the interest at once, and saves it', async () => {
    const sent = rememberRatings(() => delay(200))
    renderApp()
    const card = await lasagneCard()

    await userEvent.click(card.getByRole('button', { name: 'Curious' }))

    expect(card.getByRole('button', { name: 'Curious' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(sent).toEqual([{ id: lasagne.id, interest: 'curious' }])
  })

  it('clears the interest when it’s tapped again', async () => {
    const sent = rememberRatings()
    renderApp()
    const card = await lasagneCard()

    await userEvent.click(card.getByRole('button', { name: 'Want to cook' }))
    await userEvent.click(card.getByRole('button', { name: 'Want to cook' }))

    await waitFor(() =>
      expect(sent.at(-1)).toEqual({ id: lasagne.id, interest: null }),
    )
    expect(card.getByRole('button', { name: 'Want to cook' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('sets a verdict after cooking', async () => {
    const sent = rememberRatings()
    renderApp()
    const card = await lasagneCard()

    await userEvent.selectOptions(
      card.getByRole('combobox', { name: 'Verdict on Hearty vegan lasagne' }),
      'Cooked: Regularly',
    )

    expect(sent).toEqual([{ id: lasagne.id, verdict: 'regularly' }])
  })

  it('goes back and says so when the API refuses it', async () => {
    server.use(
      http.put('/api/recipes/:id/interest', () =>
        HttpResponse.json({ detail: 'No recipe has the ID.' }, { status: 404 }),
      ),
    )
    renderApp()
    const card = await lasagneCard()

    await userEvent.click(card.getByRole('button', { name: 'Curious' }))

    expect(await card.findByRole('alert')).toHaveTextContent(
      'That rating couldn’t be saved.',
    )
    expect(card.getByRole('button', { name: 'Curious' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })
})
