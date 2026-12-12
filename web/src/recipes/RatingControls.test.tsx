import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'
import { fakeRatings } from '../test/ratings'
import { fixture } from '../test/server'

const lasagne = fixture('Hearty vegan lasagne')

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
