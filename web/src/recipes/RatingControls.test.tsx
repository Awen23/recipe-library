import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { describe, expect, it } from 'vitest'

import { card as cardOf, renderApp } from '../test/render'
import { fakeRatings } from '../test/ratings'
import { recipeNamed } from '../test/server'

const lasagne = recipeNamed('Hearty vegan lasagne')

function expectPressed(button: HTMLElement, pressed: boolean) {
  expect(button).toHaveAttribute('aria-pressed', String(pressed))
}

describe('rating a recipe', () => {
  it('shows the interest at once, and saves it', async () => {
    const sent = fakeRatings({ saveMs: 200 })
    renderApp()
    const card = await cardOf('Hearty vegan lasagne')

    await userEvent.click(card.getByRole('button', { name: 'Curious' }))

    await waitFor(() =>
      expectPressed(card.getByRole('button', { name: 'Curious' }), true),
    )
    await waitFor(() =>
      expect(sent).toEqual([{ id: lasagne.id, interest: 'curious' }]),
    )
  })

  it('stars a recipe to make next, and takes the star off again', async () => {
    const sent = fakeRatings()
    renderApp()
    const card = await cardOf('Hearty vegan lasagne')
    const star = card.getByRole('button', { name: 'Star Hearty vegan lasagne' })

    await userEvent.click(star)
    await waitFor(() => expectPressed(star, true))
    await userEvent.click(star)

    await waitFor(() => expectPressed(star, false))
    await waitFor(() =>
      expect(sent).toEqual([
        { id: lasagne.id, starred: true },
        { id: lasagne.id, starred: false },
      ]),
    )
  })

  it('clears the interest when it’s tapped again', async () => {
    const sent = fakeRatings()
    renderApp()
    const card = await cardOf('Hearty vegan lasagne')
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
    const card = await cardOf('Hearty vegan lasagne')

    await userEvent.click(card.getByRole('button', { name: 'Not for me' }))

    expect(
      await card.findByText(
        'Hearty vegan lasagne is hidden from the library from now on.',
      ),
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
    const card = await cardOf('Hearty vegan lasagne')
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
    const card = await cardOf('Hearty vegan lasagne')
    const curious = card.getByRole('button', { name: 'Curious' })

    await userEvent.click(curious)
    await waitFor(() => expectPressed(curious, true))

    expect(await card.findByText('That couldn’t be saved.')).toBeInTheDocument()
    await waitFor(() => expectPressed(curious, false))
  })

  it('takes a star off again when the API refuses it', async () => {
    fakeRatings({ saveMs: 100, fail: true })
    renderApp()
    const card = await cardOf('Hearty vegan lasagne')
    const star = card.getByRole('button', { name: 'Star Hearty vegan lasagne' })

    await userEvent.click(star)
    await waitFor(() => expectPressed(star, true))

    expect(await card.findByText('That couldn’t be saved.')).toBeInTheDocument()
    await waitFor(() => expectPressed(star, false))
  })

  it('counts down what’s left to rate, keeping the card in place', async () => {
    fakeRatings()
    renderApp('/?rated=false')
    const card = await cardOf('Hearty vegan lasagne')
    expect(await screen.findByText('14 unrated recipes')).toBeInTheDocument()

    await userEvent.click(card.getByRole('button', { name: 'Curious' }))

    expect(await screen.findByText('13 unrated recipes')).toBeInTheDocument()
    expect(card.getByRole('button', { name: 'Curious' })).toBeInTheDocument()
  })

  it('keeps showing the last tap while an earlier one is still saving', async () => {
    fakeRatings({ saveMs: 300 })
    renderApp()
    const card = await cardOf('Hearty vegan lasagne')
    const curious = card.getByRole('button', { name: 'Curious' })

    await userEvent.click(curious)
    await waitFor(() => expectPressed(curious, true))
    await userEvent.click(curious)
    await waitFor(() => expectPressed(curious, false))

    // The first save finishes while the second is still saving.
    await delay(350)
    expectPressed(curious, false)
  })
})
